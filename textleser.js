// Texterkennung (PP-OCRv6 über ONNX Runtime). Läuft als eigener Hintergrundprozess, damit die Seite bedienbar bleibt.
// Schritt 1: Textzeilen auf dem Foto finden. Schritt 2: jede Zeile gerade ausschneiden und lesen.
// Schritt 3: Zeilen zu Textblöcken ordnen. Bekommt Bildpunkte, gibt { text, woerter } zurück.
import * as ort from "./lib/leser/ort.wasm.bundle.min.mjs";

const ORDNER = new URL("./lib/leser/", import.meta.url).href;
const ZEILENHOEHE = 48; // so hoch erwartet das Modell jede Zeile

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: ORDNER + "ort-wasm-simd-threaded.wasm" };

const bereit = (async () => {
  const lade = async (name) => {
    const antwort = await fetch(ORDNER + name);
    if (!antwort.ok) throw new Error(name + " nicht geladen");
    return antwort;
  };
  const [zeilenModell, zeichenModell, zeichen] = await Promise.all([
    lade("zeilen.onnx").then((a) => a.arrayBuffer()), lade("zeichen.onnx").then((a) => a.arrayBuffer()), lade("zeichen.txt").then((a) => a.text()),
  ]);
  const optionen = { executionProviders: ["wasm"], enableCpuMemArena: false, enableMemPattern: false };
  return {
    zeilen: await ort.InferenceSession.create(new Uint8Array(zeilenModell), optionen),
    zeichen: await ort.InferenceSession.create(new Uint8Array(zeichenModell), optionen),
    alphabet: ["", ...zeichen, " "],
  };
})();

// --- Schritt 1: Zeilen finden ---

async function findeZeilen(modell, { daten, breite, hoehe }) {
  const n = breite * hoehe, eingabe = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) eingabe[k * n + i] = daten[i * 4 + 2 - k] / 127.5 - 1; // Blau, Grün, Rot
  const tensor = new ort.Tensor("float32", eingabe, [1, 3, hoehe, breite]);
  const ausgabe = Object.values(await modell.run({ x: tensor }))[0];
  const karte = ausgabe.data, gesehen = new Uint8Array(n), stapel = new Int32Array(n), zeilen = [];
  for (let start = 0; start < n; start++) {
    if (gesehen[start] || karte[start] <= 0.3) continue;
    // Zusammenhängenden Fleck einsammeln und den Rand merken
    let hoch = 0, summe = 0, anzahl = 0;
    const rand = [], punkte = [];
    stapel[hoch++] = start;
    gesehen[start] = 1;
    while (hoch) {
      const i = stapel[--hoch], x = i % breite, y = (i / breite) | 0;
      summe += karte[i];
      anzahl++;
      punkte.push(i);
      let innen = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= breite || ny >= hoehe) continue;
        const j = ny * breite + nx;
        if (karte[j] <= 0.3) continue;
        innen++;
        if (!gesehen[j]) { gesehen[j] = 1; stapel[hoch++] = j; }
      }
      if (innen < 9) rand.push([x, y]);
    }
    if (anzahl < 12 || summe / anzahl < 0.5) continue;
    const kasten = kleinstesRechteck(rand);
    if (Math.min(kasten.b, kasten.h) < 3) continue;
    if (kasten.b > 4 * kasten.h || kasten.b > 60) biege(kasten, punkte, breite);
    const plus = (kasten.b * kasten.h * 1.6) / (kasten.b + kasten.h); // das Modell markiert nur den Kern der Zeile
    zeilen.push({ ...kasten, b: kasten.b + plus, h: kasten.h + plus });
  }
  ausgabe.dispose?.();
  return zeilen;
}

// Auf Dosen, Gläsern und Bechern sind Zeilen gebogen. Statt eines geraden Rechtecks folgt der Ausschnitt dann der Mittellinie:
// v(u) = bogen[0] + bogen[1] * u + bogen[2] * u², u läuft entlang der Zeile ab ihrer Mitte.
function biege(kasten, punkte, breite) {
  const c = Math.cos(kasten.w), s = Math.sin(kasten.w), breiteSpalte = Math.max(2, kasten.b / 60), spalten = new Map();
  for (const i of punkte) {
    const x = i % breite - kasten.x, y = ((i / breite) | 0) - kasten.y, u = x * c + y * s, v = y * c - x * s, nr = Math.round(u / breiteSpalte);
    let spalte = spalten.get(nr);
    if (!spalte) spalten.set(nr, spalte = { u: nr * breiteSpalte, oben: v, unten: v });
    spalte.oben = Math.min(spalte.oben, v);
    spalte.unten = Math.max(spalte.unten, v);
  }
  const alle = [...spalten.values()].sort((a, b) => a.u - b.u).slice(1, -1); // die runden Enden stören
  if (alle.length < 6) return;
  // Ausgleichsparabel (kleinste Quadrate), u auf -1 bis 1 gebracht
  const m = kasten.b / 2, S = [0, 0, 0, 0, 0], T = [0, 0, 0];
  for (const p of alle) {
    const u = p.u / m, v = (p.oben + p.unten) / 2;
    for (let k = 0; k < 5; k++) S[k] += u ** k;
    for (let k = 0; k < 3; k++) T[k] += v * u ** k;
  }
  const det = (a, b, c2) => a[0] * (b[1] * c2[2] - b[2] * c2[1]) - a[1] * (b[0] * c2[2] - b[2] * c2[0]) + a[2] * (b[0] * c2[1] - b[1] * c2[0]);
  const z = [[S[0], S[1], S[2]], [S[1], S[2], S[3]], [S[2], S[3], S[4]]], D = det(...z);
  if (Math.abs(D) < 1e-9) return;
  const mit = (k) => det(...z.map((zeile, i) => zeile.map((wert, j) => (j === k ? T[i] : wert)))) / D;
  const [p0, p1, p2] = [mit(0), mit(1), mit(2)];
  const dicke = alle.map((p) => p.unten - p.oben + 1).sort((a, b) => a - b)[Math.floor(alle.length * 0.6)];
  if (dicke > 0.85 * kasten.h) return; // Zeile ist gerade
  kasten.bogen = [p0, p1 / m, p2 / (m * m)];
  kasten.h = Math.max(3, dicke);
}

// Kleinstes gedrehtes Rechteck um die Punkte: Mitte, Breite (lange Seite), Höhe, Winkel
function kleinstesRechteck(punkte) {
  punkte.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const kreuz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const halb = (liste) => {
    const h = [];
    for (const p of liste) { while (h.length > 1 && kreuz(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }
    h.pop();
    return h;
  };
  const huelle = [...halb(punkte), ...halb([...punkte].reverse())];
  if (huelle.length < 2) return { x: punkte[0][0], y: punkte[0][1], b: 1, h: 1, w: 0 };
  let bestes = null;
  for (let i = 0; i < huelle.length; i++) {
    const p = huelle[i], q = huelle[(i + 1) % huelle.length], w = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const c = Math.cos(w), s = Math.sin(w);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of huelle) {
      const u = x * c + y * s, v = y * c - x * s;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const b = u1 - u0 + 1, h = v1 - v0 + 1;
    if (bestes && b * h >= bestes.b * bestes.h) continue;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    bestes = { x: u * c - v * s, y: u * s + v * c, b, h, w };
  }
  if (bestes.h > bestes.b) bestes = { ...bestes, b: bestes.h, h: bestes.b, w: bestes.w + Math.PI / 2 };
  return bestes;
}

// --- Schritt 2: Zeile ausschneiden und lesen ---

async function leseZeile({ zeichen: modell, alphabet }, { daten, breite, hoehe }, kasten, winkel) {
  const { x: mx, y: my, b, h } = kasten;
  const laenge = Math.max(16, Math.min(3200, Math.ceil((b / h) * ZEILENHOEHE)));
  const voll = Math.ceil(laenge / 8) * 8, n = voll * ZEILENHOEHE, eingabe = new Float32Array(3 * n);
  const c = Math.cos(winkel), s = Math.sin(winkel), schritt = h / ZEILENHOEHE;
  const lage = Math.cos(winkel - kasten.w), vz = lage > 0 ? 1 : -1; // vz: Zeile wird andersherum gelesen
  const [k0, k1, k2] = kasten.bogen && Math.abs(lage) > 0.9 ? [vz * kasten.bogen[0], kasten.bogen[1], vz * kasten.bogen[2]] : [0, 0, 0];
  const proben = Math.max(1, Math.min(3, Math.round(schritt))); // große Schrift beim Verkleinern mitteln
  for (let zy = 0; zy < ZEILENHOEHE; zy++) for (let zx = 0; zx < laenge; zx++) {
    let r = 0, g = 0, bl = 0;
    for (let py = 0; py < proben; py++) for (let px = 0; px < proben; px++) {
      const u = (zx + (px + 0.5) / proben) * schritt - b / 2, v = (zy + (py + 0.5) / proben) * schritt - h / 2 + k0 + u * (k1 + u * k2);
      const x = Math.max(0, Math.min(breite - 1.001, mx + u * c - v * s - 0.5)), y = Math.max(0, Math.min(hoehe - 1.001, my + u * s + v * c - 0.5));
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * breite + x0) * 4, j = i + breite * 4;
      const a1 = (1 - fx) * (1 - fy), a2 = fx * (1 - fy), a3 = (1 - fx) * fy, a4 = fx * fy;
      r += daten[i] * a1 + daten[i + 4] * a2 + daten[j] * a3 + daten[j + 4] * a4;
      g += daten[i + 1] * a1 + daten[i + 5] * a2 + daten[j + 1] * a3 + daten[j + 5] * a4;
      bl += daten[i + 2] * a1 + daten[i + 6] * a2 + daten[j + 2] * a3 + daten[j + 6] * a4;
    }
    const z = zy * voll + zx, teiler = proben * proben * 127.5;
    eingabe[z] = bl / teiler - 1;
    eingabe[n + z] = g / teiler - 1;
    eingabe[2 * n + z] = r / teiler - 1;
  }
  const schaerfe = messeSchaerfe(eingabe.subarray(n, 2 * n), voll, laenge);
  const ausgabe = Object.values(await modell.run({ x: new ort.Tensor("float32", eingabe, [1, 3, ZEILENHOEHE, voll]) }))[0];
  const [, schritte, anzahl] = ausgabe.dims, werte = ausgabe.data;
  let text = "", summe = 0, gezaehlt = 0, vorher = 0;
  for (let t = 0; t < schritte; t++) {
    let bester = 0;
    for (let k = 1; k < anzahl; k++) if (werte[t * anzahl + k] > werte[t * anzahl + bester]) bester = k;
    if (bester && bester !== vorher) { text += alphabet[bester]; summe += werte[t * anzahl + bester]; gezaehlt++; }
    vorher = bester;
  }
  ausgabe.dispose?.();
  return { text: text.trim(), sicher: gezaehlt ? summe / gezaehlt : 0, schaerfe };
}

// Wie steil sind die Kanten der Buchstaben? Der stärkste Helligkeitssprung zwischen Nachbarpunkten, geteilt durch den Kontrast der Zeile.
// Alle Zeilen sind hier gleich hoch. Zu kleine Schrift gilt deshalb ebenso als unscharf wie ein verwackeltes Foto.
function messeSchaerfe(werte, breite, bis) {
  const hell = new Uint32Array(256), sprung = new Uint32Array(256);
  let anzahl = 0;
  for (let y = 8; y < ZEILENHOEHE - 8; y++) for (let x = 1; x < bis; x++) {
    const i = y * breite + x;
    hell[Math.min(255, (werte[i] + 1) * 127.5) | 0]++;
    sprung[Math.min(255, Math.abs(werte[i] - werte[i - 1]) * 127.5) | 0]++;
    anzahl++;
  }
  const stelle = (haeufig, anteil) => { let k = 0; for (let summe = haeufig[0]; summe < anteil * anzahl && k < 255;) summe += haeufig[++k]; return k; };
  const kontrast = stelle(hell, 0.97) - stelle(hell, 0.03);
  return kontrast < 12 ? 0 : stelle(sprung, 0.97) / kontrast;
}

// Stehen die Zeilen richtig herum oder auf dem Kopf? Die längsten in beide Richtungen lesen und vergleichen.
async function findeRichtung(modelle, bild, kaesten) {
  const lange = [...kaesten].sort((a, b) => b.b - a.b).slice(0, 5);
  const winkel = lange.map((k) => k.w).sort((a, b) => a - b)[lange.length >> 1];
  let punkte = 0;
  for (const kasten of lange) {
    const w = naheBei(kasten.w, winkel);
    const vor = await leseZeile(modelle, bild, kasten, w), zurueck = await leseZeile(modelle, bild, kasten, w + Math.PI);
    punkte += vor.sicher * vor.text.length - zurueck.sicher * zurueck.text.length;
  }
  return punkte >= 0 ? winkel : winkel + Math.PI;
}
const naheBei = (w, ziel) => w - Math.round((w - ziel) / Math.PI) * Math.PI;

// --- Schritt 3: Zeilen ordnen ---

// Setzt Stücke derselben Zeile zusammen und verbindet Zeilen, die untereinander stehen, zu Blöcken.
// So geraten Nährwerttabellen neben der Liste nicht mitten in die Zutaten.
function ordne(stuecke, richtung) {
  const c = Math.cos(richtung), s = Math.sin(richtung);
  const zeilen = [];
  const teile = stuecke.map((t) => {
    const u = t.x * c + t.y * s, v = t.y * c - t.x * s;
    return { ...t, links: u - t.b / 2, rechts: u + t.b / 2, v, neigung: Math.tan(t.winkel - richtung) };
  }).sort((a, b) => a.links - b.links);
  // Beginnen mehrere Stücke untereinander an derselben Stelle, fängt dort eine neue Spalte an, etwa die Nährwerttabelle.
  // Bei Text, der nur in der Zeile getrennt wurde, liegen die Anfänge verstreut.
  const beginntSpalte = (t) => teile.filter((a) => a !== t && Math.abs(a.links - t.links) < 0.7 * t.h
    && Math.abs(a.v - t.v) > 0.7 * t.h && Math.abs(a.v - t.v) < 7 * t.h && Math.max(a.h, t.h) < 1.7 * Math.min(a.h, t.h)).length >= 2;
  for (const t of teile) {
    const spalte = beginntSpalte(t);
    const nachbar = zeilen.filter((z) => {
      const letztes = z.teile[z.teile.length - 1], h = Math.min(t.h, letztes.h);
      const luecke = t.links - letztes.rechts;
      const vHier = letztes.v + letztes.neigung * (t.links - (letztes.links + letztes.rechts) / 2), vDort = t.v - t.neigung * (t.b / 2);
      return luecke > -h && luecke < (spalte ? 0.15 : 1.2) * h && Math.abs(vHier - vDort) < 0.45 * h && Math.max(t.h, letztes.h) < 1.7 * h;
    })[0];
    if (nachbar) nachbar.teile.push(t); else zeilen.push({ teile: [t] });
  }
  for (const z of zeilen) {
    z.links = z.teile[0].links;
    z.rechts = z.teile[z.teile.length - 1].rechts;
    z.h = z.teile.reduce((a, t) => a + t.h, 0) / z.teile.length;
    z.v = z.teile.reduce((a, t) => a + t.v * t.b, 0) / z.teile.reduce((a, t) => a + t.b, 0);
    z.text = z.teile.map((t) => t.text).join(" ");
  }
  zeilen.sort((a, b) => a.v - b.v);
  // Jede Zeile an den nächsten Block darüber hängen, der ähnlich groß ist und an derselben Stelle steht
  const bloecke = [];
  for (const z of zeilen) {
    let bester = null, naehe = Infinity;
    for (const block of bloecke) {
      const oben = block[block.length - 1], h = Math.min(z.h, oben.h), abstand = z.v - oben.v;
      const deckung = Math.min(z.rechts, oben.rechts) - Math.max(z.links, oben.links);
      if (abstand < 0.4 * h || abstand > 2.2 * h || Math.max(z.h, oben.h) > 1.5 * h) continue;
      if (deckung < 0.5 * Math.min(z.rechts - z.links, oben.rechts - oben.links)) continue;
      const punkte = abstand + Math.abs(z.links - oben.links) * 0.5;
      if (punkte < naehe) { naehe = punkte; bester = block; }
    }
    if (bester) bester.push(z); else bloecke.push([z]);
  }
  return bloecke.map((block) => ({ text: block.map((z) => z.text).join("\n"), teile: block.flatMap((z) => z.teile) }));
}

// Wo auf dem Foto steht die Zutatenliste? Anteile von 0 bis 1, damit foto.js den Ausschnitt heranzoomen kann.
// klar: alle Zeilen der Liste wurden sicher gelesen, ein zweiter Blick ist nicht nötig.
function findeListenbereich(bloecke, { breite, hoehe }) {
  const block = bloecke.find((b) => /zuta[a-z]{2,3}(?:liste|verzeichnis)?\b|ingredients/i.test(b.text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
  const teile = (block ? [block] : bloecke).flatMap((b) => b.teile);
  if (!teile.length) return null;
  const h = Math.max(...teile.map((t) => t.h));
  let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
  for (const t of teile) {
    const u = (Math.abs(Math.cos(t.winkel)) * t.b + Math.abs(Math.sin(t.winkel)) * t.h) / 2, v = (Math.abs(Math.sin(t.winkel)) * t.b + Math.abs(Math.cos(t.winkel)) * t.h) / 2;
    x0 = Math.min(x0, t.x - u); x1 = Math.max(x1, t.x + u); y0 = Math.min(y0, t.y - v); y1 = Math.max(y1, t.y + v);
  }
  const rand = block ? 3 * h : h; // ringsum etwas mehr, falls Zeilen fehlen
  return {
    links: Math.max(0, x0 - rand) / breite, oben: Math.max(0, y0 - rand) / hoehe,
    rechts: Math.min(breite, x1 + rand) / breite, unten: Math.min(hoehe, y1 + rand) / hoehe,
    ...messeGuete(teile, bloecke.flatMap((b) => b.teile), { breite, hoehe }),
    gefunden: Boolean(block), klar: Boolean(block) && teile.every((t) => t.text !== "[…]") && teile.reduce((summe, t) => summe + t.sicher * t.b, 0) / teile.reduce((summe, t) => summe + t.b, 0) >= 0.95,
  };
}

// Taugt das Foto? schaerfe und schrift (Zeilenhöhe in Bildpunkten) sind mittlere Werte der Liste,
// unten: der Text reicht bis an den unteren Bildrand. amRand: Text der Zeilen, die links oder rechts am Bildrand enden.
function messeGuete(teile, alle, { breite, hoehe }) {
  const lang = teile.filter((t) => t.b > 4 * t.h), zeilen = lang.length ? lang : teile;
  const mitte = (werte) => werte.sort((a, b) => a - b)[werte.length >> 1];
  const zumRand = (x, y, t) => Math.min(x, breite - x, y, hoehe - y) / t.h; // in Zeilenhöhen
  const amEnde = (t, seite) => zumRand(t.x + seite * Math.cos(t.winkel) * t.b / 2, t.y + seite * Math.sin(t.winkel) * t.b / 2, t) < 0.1;
  const tiefe = (t) => t.y * Math.cos(t.winkel) - t.x * Math.sin(t.winkel);
  let letzte = zeilen.reduce((a, t) => (tiefe(t) > tiefe(a) ? t : a));
  // Die letzten Zeilen landen manchmal in einem eigenen Block: gleich große Schrift direkt darunter gehört noch dazu
  for (let naechste = letzte; naechste; ) {
    letzte = naechste;
    const quer = (t) => Math.abs((t.x - letzte.x) * Math.cos(letzte.winkel) + (t.y - letzte.y) * Math.sin(letzte.winkel));
    naechste = alle.find((t) => tiefe(t) - tiefe(letzte) > 0.4 * letzte.h && tiefe(t) - tiefe(letzte) < 2.2 * letzte.h
      && Math.max(t.h, letzte.h) < 1.5 * Math.min(t.h, letzte.h) && quer(t) < (t.b + letzte.b) / 2);
  }
  const unten = zumRand(letzte.x - Math.sin(letzte.winkel) * letzte.h / 2, letzte.y + Math.cos(letzte.winkel) * letzte.h / 2, letzte) < 1;
  return {
    schaerfe: mitte(zeilen.map((t) => t.schaerfe)), schrift: mitte(zeilen.map((t) => t.h)),
    unten, amRand: zeilen.filter((t) => amEnde(t, -1) || amEnde(t, 1)).map((t) => t.text),
  };
}

// Meldet zwischendurch { zeile, zeilen, anteil }, damit die Seite den Fortschritt zeigen kann.
async function lies({ gross, klein }, melde) {
  const modelle = await bereit;
  const zeiten = [performance.now()];
  const kaesten = await findeZeilen(modelle.zeilen, klein);
  zeiten.push(performance.now());
  if (!kaesten.length) return { text: "", woerter: [] };
  const fx = gross.breite / klein.breite, fy = gross.hoehe / klein.hoehe, f = (fx + fy) / 2;
  const auswahl = kaesten.map((k) => ({ x: k.x * fx, y: k.y * fy, b: k.b * f, h: k.h * f, w: k.w, bogen: k.bogen && [k.bogen[0] * f, k.bogen[1], k.bogen[2] / f] }))
    .filter((k) => k.h >= 6).sort((a, b) => b.b - a.b).slice(0, 220);
  if (!auswahl.length) return { text: "", woerter: [] };
  // Auf einer Packung kann Text längs und quer stehen. Beide Gruppen werden getrennt gelesen, die größere zuerst.
  const lange = auswahl.filter((k) => k.b > 2 * k.h);
  const bezug = (lange[0] || auswahl[0]).w;
  const istQuer = (k) => Math.abs(naheBei(k.w - bezug, 0)) > Math.PI / 4;
  const gruppen = [lange.filter((k) => !istQuer(k)), lange.filter(istQuer)];
  if (!lange.length) gruppen[0] = [...auswahl];
  const laenge = (g) => g.reduce((a, k) => a + k.b / k.h, 0);
  gruppen.sort((a, b) => laenge(b) - laenge(a));
  const bloecke = [], gelesen = [];
  // Lange Zeilen dauern länger, darum zählt für den Anteil die Länge
  const arbeit = laenge(auswahl);
  let zeile = 0, geschafft = 0, unlesbar = 0;
  melde({ zeile, zeilen: auswahl.length, anteil: 0 });
  for (const [nr, gruppe] of gruppen.entries()) {
    if (!gruppe.length) continue;
    const richtung = await findeRichtung(modelle, gross, gruppe), stuecke = [];
    // Kurze Stücke wie "3 g" haben keine verlässliche Lage, sie folgen der Hauptrichtung
    const kurze = nr === 0 && lange.length ? auswahl.filter((k) => !lange.includes(k)) : [];
    for (const kasten of [...gruppe, ...kurze]) {
      let k = kasten, winkel = richtung + naheBei(kasten.w - richtung, 0);
      if (Math.abs(winkel - richtung) > Math.PI / 4) {
        winkel += winkel > richtung ? -Math.PI / 2 : Math.PI / 2;
        k = { ...kasten, b: kasten.h, h: kasten.b };
      }
      const { text, sicher, schaerfe } = await leseZeile(modelle, gross, k, winkel);
      geschafft += kasten.b / kasten.h;
      if (sicher < 0.5 && k.b > 4 * k.h) unlesbar++;
      melde({ zeile: ++zeile, zeilen: auswahl.length, anteil: Math.min(1, geschafft / arbeit) });
      if (text && sicher >= 0.5) stuecke.push({ ...k, winkel, text, sicher, schaerfe });
      else if (text.length > 4 && k.b > 4 * k.h) stuecke.push({ ...k, winkel, text: "[…]", sicher, schaerfe }); // unlesbare Zeile sichtbar machen
    }
    bloecke.push(...ordne(stuecke, richtung));
    gelesen.push(...stuecke);
  }
  zeiten.push(performance.now());
  return {
    text: bloecke.map((b) => b.text).join("\n\n"), liste: findeListenbereich(bloecke, gross), unlesbar,
    woerter: gelesen.flatMap((g) => g.text.split(/\s+/).map((text) => ({ text, sicher: g.sicher * 100 }))),
    zeiten: [zeiten[1] - zeiten[0], zeiten[2] - zeiten[1]].map(Math.round), zeilen: auswahl.length,
  };
}

bereit.then(() => postMessage({ bereit: true }), (fehler) => postMessage({ fehler: fehler.message }));
onmessage = async ({ data }) => {
  try { postMessage({ ergebnis: await lies(data, (fortschritt) => postMessage({ fortschritt })) }); } catch (fehler) { postMessage({ fehler: String(fehler?.message || fehler) }); }
};
