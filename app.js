// Hauptweg: Foto der Zutatenliste -> Texterkennung (foto.js) -> Bewertung (zutaten.js) -> Anzeige.
// Zweiter Weg: Kamera -> Barcode -> Abfrage bei Open Food Facts -> Anzeige.
// Die Entscheidung über das Ergebnis steht in regeln.js und zutaten.js.
const el = (id) => document.getElementById(id);
const API = "https://world.openfoodfacts.org/api/v3.6/product/";
const FELDER = [
  "code", "product_type", "product_name", "product_name_de", "brands", "quantity",
  "allergens_tags", "traces_tags", "labels_tags", "ingredients_tags",
  "ingredients_text", "ingredients_text_de", "ingredients_text_en", "ingredients_text_fr",
  "ingredients_text_it", "ingredients_text_es", "ingredients_text_nl", "lang", "ingredients_n",
  "unknown_ingredients_n", "categories_tags", "last_modified_t",
].join(",");
const LESE_OPTIONEN = { formats: ["EAN13", "EAN8", "UPCA"], maxNumberOfSymbols: 1, tryHarder: true };

// Die Barcode-Erkennung liegt bei uns im Ordner lib, nicht bei einem fremden Server.
ZXingWASM.prepareZXingModule({
  overrides: { locateFile: (pfad, vorsatz) => (pfad.endsWith(".wasm") ? "lib/zxing_reader.wasm" : vorsatz + pfad) },
});

let kamera = null;   // laufender Kamerastrom
let durchgang = 0;   // zählt Scans und Abfragen, damit alte Antworten nichts überschreiben

function melde(text) { el("meldung").textContent = text; }

function stoppeKamera() {
  if (kamera) kamera.getTracks().forEach((spur) => spur.stop());
  kamera = null;
  el("video").srcObject = null;
  el("video").hidden = el("stopp").hidden = el("rahmen").hidden = true;
  el("start").hidden = el("listenfoto").hidden = false;
}

function zeigeStart(text) {
  el("ergebnis").hidden = true;
  el("scanner").hidden = false;
  zeigeLeiste(false);
  melde(text);
}

// Der Knopf "Nächstes Produkt fotografieren" klebt unten am Bildschirm, solange ein Ergebnis zu sehen ist.
function zeigeLeiste(an) {
  el("leiste").hidden = !an;
  document.body.classList.toggle("mitLeiste", an);
}

async function starteKamera() {
  const meiner = ++durchgang;
  stoppeKamera();
  zeigeStart("");
  scrollTo(0, 0);
  if (!navigator.mediaDevices?.getUserMedia) return melde("Dieser Browser gibt die Kamera nicht frei. Bitte tippe die Nummer ein.");
  el("start").hidden = el("listenfoto").hidden = true;
  melde("Kamera startet …");
  try {
    const strom = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (meiner !== durchgang) return strom.getTracks().forEach((spur) => spur.stop());
    kamera = strom;
    el("video").srcObject = strom;
    el("video").hidden = el("stopp").hidden = el("rahmen").hidden = false;
    await el("video").play();
    melde("Halte den Barcode in den Rahmen.");
    await leseSchleife(meiner);
  } catch (fehler) {
    if (meiner !== durchgang) return;
    stoppeKamera();
    melde(fehler.name === "NotAllowedError"
      ? "Die Kamera ist nicht erlaubt. Erlaube sie in den Browser-Einstellungen oder tippe die Nummer ein."
      : "Die Kamera ließ sich nicht nutzen. Bitte tippe die Nummer ein.");
  }
}

async function leseSchleife(meiner) {
  const video = el("video");
  const flaeche = document.createElement("canvas");
  const stift = flaeche.getContext("2d", { willReadFrequently: true });
  let letzte = null;
  const beginn = Date.now();
  while (meiner === durchgang && kamera) {
    if (video.videoWidth) {
      flaeche.width = video.videoWidth;
      flaeche.height = video.videoHeight;
      stift.drawImage(video, 0, 0);
      const nummer = await leseBarcode(stift.getImageData(0, 0, flaeche.width, flaeche.height));
      if (meiner !== durchgang) return;
      // Erst wenn zweimal dieselbe Nummer erkannt wurde, gilt sie. Das verhindert Lesefehler.
      if (nummer && nummer === letzte) return pruefe(nummer);
      if (nummer) letzte = nummer;
      // Aus der Nähe wird das Kamerabild oft unscharf. Nach 6 Sekunden kommt deshalb ein Tipp.
      if (Date.now() - beginn > 6000) melde("Noch nichts erkannt. Halte etwas mehr Abstand und sorge für Licht.");
    }
    await new Promise((weiter) => setTimeout(weiter, 120));
  }
}

async function leseBarcode(bild) {
  const [treffer] = await ZXingWASM.readBarcodes(bild, LESE_OPTIONEN);
  return treffer ? pruefeBarcode(treffer.text) : null;
}

async function pruefe(nummer) {
  const meiner = ++durchgang;
  stoppeKamera();
  zeigeStart(`Suche ${nummer} …`);
  const abbruch = new AbortController();
  const uhr = setTimeout(() => abbruch.abort(), 12000);
  let ausgang;
  try {
    const antwort = await fetch(`${API}${nummer}?fields=${FELDER}`, {
      signal: abbruch.signal, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    });
    if (antwort.status === 404) {
      ausgang = { ergebnis: "unklar", gruende: ["Dieses Produkt steht nicht in der Datenbank."] };
    } else if (antwort.status === 429 || antwort.status === 503) {
      ausgang = { ergebnis: "fehler", gruende: ["Open Food Facts nimmt gerade keine weiteren Anfragen an. Warte eine Minute und versuche es noch einmal."] };
    } else if (!antwort.ok) {
      throw new Error("HTTP " + antwort.status);
    } else {
      const produkt = (await antwort.json()).product;
      ausgang = { ...bewerte(produkt, nummer), produkt };
    }
  } catch {
    ausgang = { ergebnis: "fehler", gruende: ["Open Food Facts ist nicht erreichbar. Prüfe deine Internetverbindung und versuche es noch einmal."] };
  } finally {
    clearTimeout(uhr);
  }
  if (meiner === durchgang) zeigeProdukt(ausgang, nummer);
}

const TEXTE = {
  glutenfrei: ["✓", "Laut Angaben glutenfrei", "Vergleiche trotzdem mit der Packung."],
  gluten: ["✕", "Enthält Gluten", "Laut den gefundenen Angaben."],
  keine: ["i", "Keine glutenhaltigen Zutaten gefunden", "Nicht als glutenfrei bestätigt. Spuren sind möglich, bitte Packung prüfen."],
  frage: ["?", "Ist es dieses Produkt?", "Vergleiche Name und Marke mit der Packung."],
  pruefen: ["?", "Stimmt die Liste?", "Vergleiche den Text unten mit der Packung. Ist er richtig und vollständig, auch beim Hinweis auf Spuren?"],
  hafer: ["i", "Enthält glutenfreien Hafer", "Sonst wurde kein Gluten gefunden. Spuren sind möglich, bitte Packung prüfen."],
  packung: ["i", "Auf der Packung steht „glutenfrei“", "Automatisch gelesen. Es gilt, was auf der Packung steht."],
  wein: ["i", "Wein ist normalerweise glutenfrei", "Auf dem Etikett wurde kein Hinweis auf Gluten gefunden."],
  normalhafer: ["!", "Hafer, nicht glutenfrei gekennzeichnet", "Normaler Hafer ist oft mit Weizen oder Gerste vermischt. Bei Zöliakie nicht geeignet."],
  spuren: ["!", "Kann Spuren von Gluten enthalten", "Bei Zöliakie besser nicht essen."],
  foto: ["!", "Foto noch einmal machen", ""],
  unklar: ["?", "Unklar", "Bitte Packung prüfen."],
  fehler: ["!", "Keine Antwort", "Es gibt noch kein Ergebnis."],
};
let fotos = []; // Lesungen der bisherigen Fotos dieses Produkts, falls noch ein Stück der Liste fehlt
let warnung = null; // Hinweis auf Gluten aus dem letzten Barcode-Scan, zählt auch nach einem Foto weiter

// Zeigt ein Ergebnis an.
//   produkt, nummer  nach einem Barcode-Scan
//   liste, herkunft  gelesener oder eingefügter Text der Zutatenliste und woher er kommt
//   ohneListe        auf dem Foto war keine Zutatenliste, der gelesene Text wird dann nicht gezeigt
//   mitUeberschrift  das Wort "Zutaten" wurde gefunden, sonst heißt der Text nur "Gelesener Text"
//   titel, rat       ersetzen den üblichen Text, zum Beispiel "Foto ist unscharf"
//   ja, nein         was die Knöpfe einer Rückfrage tun
function zeige({ ergebnis, gruende, produkt, nummer, liste, stuecke, herkunft, ja, nein, ohneListe = false, mitUeberschrift = true, titel, rat }) {
  const [zeichen] = TEXTE[ergebnis];
  titel ??= TEXTE[ergebnis][1];
  rat ??= TEXTE[ergebnis][2];
  zeigeStart("");
  el("scanner").hidden = true;
  zeigeLeiste(true);
  el("ergebnis").className = ergebnis;
  el("zeichen").textContent = zeichen;
  el("titel").textContent = titel;
  // Bei "unklar" steht der wichtigste Grund gleich oben.
  el("rat").textContent = ergebnis === "unklar" ? `${gruende[0]} ${ohneListe ? "Bitte fotografiere die Zutatenliste." : rat}` : rat;
  if (ergebnis === "unklar") gruende = gruende.slice(1);
  // textContent zeigt fremde Daten immer als reinen Text an, nie als Programmcode.
  const marke = Array.isArray(produkt?.brands) ? produkt.brands.join(", ") : produkt?.brands;
  const name = [produkt?.product_name_de || produkt?.product_name, marke, produkt?.quantity].filter(Boolean).join(", ");
  el("produkt").textContent = name || (nummer ? `Barcode ${nummer}` : herkunft?.includes("Foto") ? (ohneListe || !mitUeberschrift ? "Dein Foto" : "Foto der Zutatenliste") : "Eingefügter Text");
  el("gruende").replaceChildren(...gruende.map((grund) => {
    const punkt = document.createElement("li");
    punkt.textContent = grund;
    return punkt;
  }));
  const zeit = Number(produkt?.last_modified_t);
  el("stand").textContent = zeit ? `Barcode ${nummer}. Eintrag zuletzt geändert am ${new Date(zeit * 1000).toLocaleDateString("de-DE")}.` : "";
  el("quelle").href = nummer ? `https://world.openfoodfacts.org/product/${nummer}` : "";
  el("quelle").hidden = !produkt;
  if (ohneListe) liste = null;
  el("listentitel").textContent = mitUeberschrift ? "Zutatenliste" : "Gelesener Text";
  zeigeListe(ergebnis, liste, produkt, stuecke, herkunft);
  el("rueckfrage").hidden = !ja;
  el("ja").onclick = ja;
  el("nein").onclick = nein;
  el("listenfoto2").hidden = ["gluten", "glutenfrei", "wein"].includes(ergebnis) || Boolean(ja);
  // Taugt das Foto nicht, ist ein weiteres Foto der nächste Schritt. Dann tauschen die beiden Fotoknöpfe ihre Plätze.
  const nochEins = ergebnis === "foto";
  el("nochmal").textContent = nochEins ? "Noch ein Foto machen" : "Nächstes Produkt fotografieren";
  el("nochmal").onclick = () => waehleListenfoto("listendatei", !nochEins);
  el("listenfoto2").onclick = () => waehleListenfoto("listendatei", nochEins);
  // Fehlt nur die Zutatenliste, ist das Foto der nächste Schritt: Knopf hervorheben
  const listeFehlt = ergebnis === "unklar" && produkt && el("listenteil").hidden;
  el("listenfoto2").classList.toggle("leise", nochEins || (!listeFehlt && !ohneListe));
  if (listeFehlt) {
    const tipp = document.createElement("li");
    tipp.textContent = "Fotografiere die Zutatenliste auf der Packung, dann prüft die App sie.";
    el("gruende").append(tipp);
  }
  el("listenfoto2").textContent = nochEins ? "Nächstes Produkt fotografieren" : liste ? "Zutatenliste neu fotografieren" : "Zutatenliste fotografieren";
  el("ergebnis").hidden = false;
  el("ergebnis").focus({ preventScroll: true });
  scrollTo(0, 0);
}

function zeigeListe(ergebnis, fotoText, produkt, stuecke, herkunft) {
  const text = fotoText || ["ingredients_text_de", "ingredients_text", "ingredients_text_en", "ingredients_text_fr"]
    .map((feld) => String(produkt?.[feld] ?? "").trim()).find(Boolean);
  el("listenteil").hidden = !text;
  if (!text) return;
  stuecke ??= markiere(text);
  // Bei "glutenfrei" hat die Prüfung alle Zweifel ausgeräumt, zum Beispiel bei "Mehl" aus Reis.
  // Ist das ganze Produkt glutenfrei eingetragen und Hafer das einzig Auffällige, gehört die Markierung zu "als glutenfrei bezeichnet"
  if (ergebnis === "hafer") stuecke = stuecke.map((s) => ({ ...s, art: s.art && HAFER.test(s.text) ? "frei" : "" }));
  if (ergebnis === "glutenfrei") stuecke = stuecke.map((s) => ({ ...s, art: s.art === "frei" ? "frei" : "" }));
  el("liste").replaceChildren(...stuecke.map((stueck) => {
    if (!stueck.art) return document.createTextNode(stueck.text);
    const farbe = document.createElement("mark");
    farbe.className = stueck.art;
    farbe.textContent = stueck.text;
    return farbe;
  }));
  const hat = (art) => stuecke.some((s) => s.art === art);
  el("legendeGluten").hidden = !hat("gluten");
  el("legendeMoeglich").hidden = !hat("moeglich");
  el("legendeFrei").hidden = !hat("frei");
  el("legende").hidden = !stuecke.some((s) => s.art);
  el("herkunft").textContent = fotoText ? herkunft : "Aus der Datenbank Open Food Facts.";
}

function zeigeProdukt(ausgang, nummer) {
  const { ergebnis, gruende, produkt } = ausgang;
  // Spuren, Verdachtswörter und Widersprüche aus der Datenbank gelten auch nach einem Foto weiter.
  warnung = ["unklar", "spuren", "normalhafer"].includes(ergebnis) && ausgang.warnt ? gruende[0] : null;
  if (ergebnis !== "frage") return zeige({ ...ausgang, nummer });
  zeige({
    ...ausgang, nummer,
    ja: () => zeigeProdukt({ ...bewerte(produkt, nummer, true), produkt }, nummer),
    nein: () => zeigeProdukt({ ergebnis: "unklar", gruende: ["Die Datenbank kennt unter dieser Nummer nur ein anderes Produkt."] }, nummer),
  });
}

// Während ein Foto gelesen wird: Foto mit laufendem Strich, Balken und Text. Die übrigen Knöpfe sind so lange weg.
function zeigeArbeit(datei) {
  el("scanner").classList.add("arbeitet");
  el("vorschau").src = URL.createObjectURL(datei);
  zeigeFortschritt({ text: "Foto wird vorbereitet …", anteil: 0.01 });
}
function beendeArbeit() {
  if (!el("scanner").classList.contains("arbeitet")) return;
  el("scanner").classList.remove("arbeitet");
  URL.revokeObjectURL(el("vorschau").src); // Foto wieder aus dem Speicher nehmen
  el("vorschau").removeAttribute("src");
}
function zeigeFortschritt({ text, anteil, zeile, zeilen }) {
  if (el("meldung").textContent !== text) melde(text); // nur bei Änderung, sonst liest die Sprachausgabe es ständig vor
  el("zeilen").textContent = zeile ? `Zeile ${zeile} von ${zeilen}` : "";
  el("balken").classList.toggle("offen", anteil === undefined);
  el("fuellung").style.transform = `scaleX(${anteil ?? 1})`;
}

async function pruefeListenfoto(datei) {
  const meiner = ++durchgang;
  stoppeKamera();
  beendeArbeit();
  zeigeStart("");
  zeigeArbeit(datei);
  scrollTo(0, 0);
  let gelesen;
  try {
    gelesen = await leseText(datei, (stand) => { if (meiner === durchgang) zeigeFortschritt(stand); });
  } catch {
    if (meiner !== durchgang) return;
    beendeArbeit();
    melde("Das Foto ließ sich nicht lesen. Prüfe die Internetverbindung und versuche es noch einmal.");
    return;
  }
  if (meiner !== durchgang) return;
  beendeArbeit();
  fotos = [...fotos.slice(-3), gelesen];
  bewerteGelesenes(fotos, gelesen.ersatz ? "Mit der Ersatz-Texterkennung vom Foto gelesen, kann Fehler enthalten." : "Automatisch vom Foto gelesen, kann Fehler enthalten.");
}

// Prüft Text, den der Nutzer eingefügt hat, zum Beispiel aus der Texterkennung des iPhones.
function pruefeText(eingabe) {
  durchgang++;
  stoppeKamera();
  const mitAnfang = /zutat(en)?(liste|verzeichnis)?\b|ingredients/i.test(eingabe); // ohne "Zutaten" fehlt vielleicht der Anfang, dann nachfragen
  const text = mitAnfang ? eingabe : "Zutaten: " + eingabe;
  fotos = [];
  bewerteGelesenes([[{ text, woerter: text.split(/\s+/).map((wort) => ({ text: wort, sicher: 100 })), unvollstaendig: !mitAnfang }]], "Aus deinem eingefügten Text.");
}

function bewerteGelesenes(gelesen, herkunft) {
  const vomFoto = herkunft.includes("Foto");
  const zeigeGelesenes = (optionen) => {
    const ausgang = bewerteFotoReihe(gelesen, { warnung, ...optionen });
    // Nur solange etwas fehlt, zählt das nächste Foto dazu. Sonst ersetzt ein neues Foto das alte.
    const offen = vomFoto && !ausgang.fund && ["unklar", "pruefen"].includes(ausgang.ergebnis);
    const fehler = offen && gelesen.length < 3 ? findeFotofehler(gelesen[gelesen.length - 1], ausgang) : null;
    if (!offen) fotos = [];
    if (fehler) return zeige({ ...ausgang, ...fehler, herkunft, ergebnis: "foto", gruende: gelesen.length > 1 ? ["Beide Fotos zusammen reichen noch nicht für ein Ergebnis."] : [] });
    if (!vomFoto) ausgang.gruende = ausgang.gruende.map((g) => g.replace("Auf dem Foto", "Im Text").replace("fotografierten ", "").replace("Ein Teil der Liste war aber schwer zu lesen.", "Der Text ist aber vielleicht unvollständig.").replace("Fotografiere sie ganz", "Kopiere sie ganz"));
    const falschGelesen = () => zeige({ ...ausgang, herkunft, ergebnis: "unklar", gruende: ["Der gelesene Text stimmt nicht mit der Packung überein.", vomFoto ? "Fotografiere die Liste noch einmal, mit mehr Licht und geradem Blick." : "Kopiere die Liste noch einmal vollständig."] });
    zeige({
      ...ausgang, herkunft,
      ja: ausgang.ergebnis === "pruefen" ? () => zeigeGelesenes({ bestaetigt: true }) : null,
      nein: falschGelesen,
    });
  };
  zeigeGelesenes({});
}

async function pruefeBarcodefoto(datei) {
  const meiner = ++durchgang;
  stoppeKamera();
  zeigeStart("Foto wird gelesen …");
  const nummer = await fotoZuFlaeche(datei, 2000)
    .then((f) => leseBarcode(f.getContext("2d").getImageData(0, 0, f.width, f.height))).catch(() => null);
  if (meiner !== durchgang) return;
  if (nummer) pruefe(nummer);
  else melde("Auf dem Foto war kein Barcode zu erkennen. Versuche es schärfer und mit etwas mehr Abstand.");
}

function neuesProdukt() { warnung = null; fotos = []; starteKamera(); }
el("start").addEventListener("click", neuesProdukt);
el("nochmalBarcode").addEventListener("click", neuesProdukt);
el("stopp").addEventListener("click", () => { durchgang++; stoppeKamera(); melde(""); });
el("abbruch").addEventListener("click", () => { durchgang++; brichLesenAb(); beendeArbeit(); melde(""); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && kamera) { durchgang++; stoppeKamera(); melde("Kamera wurde ausgeschaltet."); }
});
// Die Texterkennung schon laden, während der Nutzer fotografiert
// "listendatei" öffnet direkt die Kamera, "mediathekdatei" die Auswahl vorhandener Fotos.
// Die Warnung der Datenbank fällt erst weg, wenn wirklich ein Foto vom nächsten Produkt da ist, nicht schon beim Tippen.
let anderesProdukt = false;
function waehleListenfoto(eingabe, neu) { anderesProdukt = neu; starteLeser(); el(eingabe).click(); }
el("listenfoto").addEventListener("click", () => waehleListenfoto("listendatei", true));
el("mediathek").addEventListener("click", () => waehleListenfoto("mediathekdatei", true));
el("barcodefoto").addEventListener("click", () => el("barcodedatei").click());
for (const [id, pruefung] of [["listendatei", pruefeListenfoto], ["mediathekdatei", pruefeListenfoto], ["barcodedatei", pruefeBarcodefoto]]) {
  el(id).addEventListener("change", () => {
    const datei = el(id).files[0];
    el(id).value = "";
    if (!datei) return;
    if (pruefung === pruefeListenfoto && anderesProdukt) { warnung = null; fotos = []; }
    if (pruefung === pruefeBarcodefoto) fotos = [];
    pruefung(datei);
  });
}
el("formular").addEventListener("submit", (ereignis) => {
  ereignis.preventDefault();
  const nummer = pruefeBarcode(el("nummer").value);
  if (!nummer) {
    durchgang++;
    stoppeKamera();
    return zeigeStart("Diese Nummer stimmt nicht. Bitte prüfe die Ziffern. Es müssen 8, 12 oder 13 sein.");
  }
  fotos = [];
  el("nummer").blur();
  el("nummer").value = "";
  pruefe(nummer);
});
el("textformular").addEventListener("submit", (ereignis) => {
  ereignis.preventDefault();
  const text = el("listentext").value.trim();
  if (!text) return el("listentext").focus();
  el("listentext").blur();
  el("listentext").value = "";
  warnung = null;
  pruefeText(text);
});
