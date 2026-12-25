// Zutatenliste auswerten: glutenhaltige Stoffe markieren und Fotos von Zutatenlisten bewerten.
// Nutzt die Wortlisten aus regeln.js.
if (typeof require !== "undefined") Object.assign(globalThis, require("./regeln.js"));

// Diese Wörter bedeuten sicher Gluten. Weizenstärke kann glutenfrei verarbeitet sein, sie zählt als "möglich".
const SICHER = /weizen(?!st[äa]rke)|roggen|gerste|dinkel|gr[uü]nkern|\bemmer\b|einkorn|kamut|khorasan|triticale|seitan|bulgur|couscous|\bwheat(?! starch)|barley|\brye\b|\bspelt|froment|\bbl[eé]\b|\borge\b|seigle|[eé]peautre|frumento|\btrigo\b|tarwe|gluten/gi;
const SPUREN = /\b(kann|können|könnte)\b[^.]{0,80}?(spuren|enthalten)|\bspuren\b|\btraces?\b|\bmay contain\b|\bpeut contenir\b/i;

// Lesefehler: Wörter, die einem Getreide bis auf einen Buchstaben gleichen, zum Beispiel "Weizcn".
const GETREIDE = ["weizen", "roggen", "gerste", "dinkel", "gluten", "hafer"];
const VERWECHSELBAR = /dunkel|dunkle|geröst|gerüst|hefer|magerst|hergest|herstell|gestell|hydrogen|weingeist|r[eé]frig/i;
function abstandHoechstensEins(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
function klingtNachGetreide(wort) {
  const w = wort.toLowerCase().replace(/vv/g, "w").replace(/[1|!]/g, "i").replace(/0/g, "o");
  if (VERWECHSELBAR.test(w)) return false;
  return GETREIDE.some((g) => {
    for (let i = 0; i <= w.length - g.length + 1; i++)
      for (const l of [g.length - 1, g.length, g.length + 1])
        if (i + l <= w.length && abstandHoechstensEins(w.slice(i, i + l), g)) return true;
    return false;
  });
}

// Macht den Text lesbar: getrennte Wörter zusammensetzen, Unterstriche und Zeilenumbrüche entfernen.
function glaette(text) {
  return String(text).normalize("NFC").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[_\u00ad]/g, "")
    .replace(/([a-zäöüß])\s*[-¬]\s+(?!und\b|oder\b|bzw)([a-zäöüß])/g, "$1$2").replace(/\s+/g, " ").trim();
}

// Zerlegt den Text in Stücke. art: "gluten", "moeglich" oder "" für normalen Text.
// ausFoto: auch Wörter markieren, die wie ein falsch gelesenes Getreide aussehen.
function markiere(roh, { ausFoto = false } = {}) {
  const text = glaette(roh);
  // Harmlose Ausdrücke wie "Buchweizen" durch gleich viele Punkte ersetzen, damit die Stellen stimmen
  let suche = text;
  for (const harmlos of HARMLOS) suche = suche.replace(harmlos, (t) => "·".repeat(t.length));
  const art = new Array(text.length).fill("");
  const setze = (von, bis, a) => {
    while (von > 0 && /[a-zäöüß]/i.test(suche[von - 1])) von--; // auf ganze Wörter ausdehnen
    while (bis < text.length && /[a-zäöüß]/i.test(suche[bis])) bis++;
    for (let i = von; i < bis; i++) if (art[i] !== "gluten") art[i] = a;
  };
  const alle = (ausdruck, a) => {
    for (const t of suche.matchAll(new RegExp(ausdruck.source, "gi"))) setze(t.index, t.index + t[0].length, a);
  };
  alle(UNGENAU, "moeglich");
  alle(VERDACHT, "moeglich");
  if (ausFoto) for (const t of suche.matchAll(/[a-zäöüß0-9|!]{5,}/gi)) if (klingtNachGetreide(t[0])) setze(t.index, t.index + t[0].length, "moeglich");
  alle(SICHER, "gluten");
  // Hinter "Kann Spuren von ... enthalten" ist Gluten nur möglich, bis zum Satzende.
  for (let ab = 0; ;) {
    const t = suche.slice(ab).match(SPUREN);
    if (!t) break;
    const von = ab + t.index;
    const punkt = suche.indexOf(".", von + t[0].length);
    const bis = punkt < 0 ? text.length : punkt;
    for (let i = von; i < bis; i++) if (art[i]) art[i] = "moeglich";
    ab = Math.max(bis, von + 1);
  }
  const stuecke = [];
  for (let i = 0; i < text.length; i++) {
    const letztes = stuecke[stuecke.length - 1];
    if (letztes && letztes.art === art[i]) letztes.text += text[i];
    else stuecke.push({ text: text[i], art: art[i] });
  }
  return stuecke;
}

const kommaListe = (stuecke) => [...new Set(stuecke.map((s) => s.text))].slice(0, 4).join(", ");

// Bewertet den Text von einem Foto. Das Ergebnis ist höchstens "keine" (blau), nie "glutenfrei".
//   gelesen   { text, woerter } aus foto.js
//   warnung   Hinweis auf Gluten aus einem vorherigen Barcode-Scan oder null
function bewerteFoto(gelesen, warnung = null, bestaetigt = false) {
  const ganz = glaette(gelesen.text);
  const anfang = ganz.search(/zutat(en)?\b|ingredients|ingr[eé]dients/i);
  const text = anfang < 0 ? ganz : ganz.slice(anfang);
  const stuecke = markiere(text, { ausFoto: true });
  const antwort = (ergebnis, ...gruende) => ({ ergebnis, gruende, liste: text });
  const fund = (...gruende) => ({ ...antwort("unklar", ...gruende), fund: true }); // unklar wegen eines Hinweises auf Gluten
  const sicher = stuecke.filter((s) => s.art === "gluten");
  const moeglich = stuecke.filter((s) => s.art === "moeglich");

  if (sicher.length && /gluten[\s-]?frei/i.test(ganz))
    return fund("Auf dem Foto steht „glutenfrei“ und zugleich glutenhaltiges Getreide.", `Gefunden: ${kommaListe(sicher)}.`);
  if (sicher.length) return antwort("gluten", `In der Zutatenliste steht: ${kommaListe(sicher)}.`);
  if (warnung) return fund("Auf dem Foto steht kein Gluten, die Datenbank warnt aber.", warnung);
  if (moeglich.length) return fund(`Das kann auf Gluten hinweisen: ${kommaListe(moeglich)}.`);

  const woerter = (text.match(/[a-zäöüß]{4,}/gi) || []);
  const bekannt = woerter.filter((w) => BEKANNT.test(w) || FUELLWORT.test(w)).length;
  if (anfang < 0) return antwort("unklar", "Das Wort „Zutaten“ war nicht zu erkennen.", "Fotografiere die ganze Liste, von „Zutaten“ bis zum Ende.");
  if (bekannt < 1 || bekannt / woerter.length < 0.3 || leseSicherheit(gelesen.woerter) < 60)
    return antwort("unklar", "Die Zutatenliste war schlecht zu lesen.", "Versuche es mit mehr Licht, geradem Blick und etwas Abstand.");
  if (!bestaetigt) return antwort("pruefen", "Auf dem Foto wurde kein Gluten gefunden. Texterkennung macht aber Fehler.");
  return antwort("keine", "In der fotografierten Zutatenliste steht kein glutenhaltiges Getreide.", "Du hast den gelesenen Text mit der Packung verglichen.");
}

// Bewertet mehrere Lesedurchgänge desselben Fotos. Der vorsichtigste Fund zählt.
function bewerteFotos(durchgaenge, warnung = null, bestaetigt = false) {
  const alle = durchgaenge.map((g) => ({ ...bewerteFoto(g, warnung, bestaetigt), lesbar: leseSicherheit(g.woerter) }));
  alle.sort((a, b) => b.lesbar - a.lesbar);
  const suche = (pruefung) => alle.find(pruefung);
  return suche((e) => e.ergebnis === "gluten")
    || suche((e) => e.ergebnis === "unklar" && e.fund)
    || suche((e) => e.ergebnis !== "unklar")
    || alle[0];
}

const zaehleBekannte = (text) => (glaette(text).match(/[a-zäöüß]{4,}/gi) || []).filter((w) => BEKANNT.test(w)).length;

function leseSicherheit(woerter) {
  const lang = woerter.filter((w) => /[a-zäöüß]{4,}/i.test(w.text));
  return lang.length ? lang.reduce((s, w) => s + w.sicher, 0) / lang.length : 0;
}

if (typeof module !== "undefined") module.exports = { markiere, bewerteFoto, bewerteFotos, glaette, klingtNachGetreide, leseSicherheit };
