// Die Regeln der App. Hier steht, wann welches der drei Ergebnisse erscheint.
// Grundsatz: Im Zweifel immer "unklar". Ein falsches "glutenfrei" kann schaden.

// Zutaten-Kennungen von Open Food Facts, die sicher Gluten bedeuten
const GLUTEN_ZUTATEN = new Set([
  "en:gluten", "en:wheat", "en:wheat-gluten", "en:wheat-protein", "en:rye", "en:barley",
  "en:malted-barley", "en:spelt", "en:khorasan-wheat", "en:triticale", "en:emmer",
  "en:einkorn", "en:durum-wheat", "en:wheat-flour", "en:seitan", "en:bulgur",
  "en:cereals-containing-gluten",
]);

// Wörter, bei denen "glutenfrei" nicht mehr ohne Zweifel gelten kann
const VERDACHT = /gluten|weizen|wheat|\bbl[eé]s?\b|froment|frumento|\btrigo|tarwe|roggen|\brye\b|seigle|segale|centeno|gerste|barley|\borge\b|\borzo\b|cebada|dinkel|spelt|[eé]peautre|farro|hafer|\boats?\b|avoine|avena|malz|\bmalt|gr[uü]nkern|emmer\b|einkorn|kamut|khorasan|triticale|seitan|bulgur|couscous|semolina|grie(ß|ss)/i;

// Harmlose Ausdrücke, die solche Wörter enthalten. Sie werden vor der Suche entfernt.
const HARMLOS = [
  /gluten[\s-]?frei\w*[\s-]+hafer[\wäöüß]*/gi,
  /gluten[\s-]?free[\s-]+oats?\b/gi,
  /gluten[\s-]?frei\w*/gi, /gluten[\s-]?free/gi, /sans[\s-]gluten/gi, /senza[\s-]glutine/gi,
  /sin[\s-]gluten/gi, /no-gluten/gi,
  /buchweizen/gi, /buckwheat/gi, /bl[eé][\s-]noir/gi,
  /malto[\s-]?dextrin\w*/gi, /maltit\w*/gi, /maltose/gi,
];

function verdachtsWort(text) {
  const verneint = String(text).match(/\b(nicht|not|non|pas)[\s-]+(gluten[\s-]?fr|sans[\s-]gluten)[a-z]*/i);
  if (verneint) return verneint[0];
  let rest = String(text);
  for (const ausdruck of HARMLOS) rest = rest.replace(ausdruck, " ");
  const treffer = rest.match(VERDACHT);
  return treffer ? treffer[0] : null;
}

// Prüft Länge und Prüfziffer. Gibt die Nummer zurück oder null.
function pruefeBarcode(eingabe) {
  let nummer = String(eingabe).replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(nummer)) return null;
  if (nummer.length === 12) nummer = "0" + nummer; // US-Barcode auf 13 Stellen bringen
  const ziffern = [...nummer].map(Number);
  const pruefziffer = ziffern.pop();
  const summe = ziffern.reverse().reduce((s, z, i) => s + z * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (summe % 10)) % 10 === pruefziffer ? nummer : null;
}

// Händler vergeben diese Nummern selbst. Zwei Läden können dieselbe Nummer nutzen.
function istHaendlernummer(nummer) {
  return nummer.length === 8 ? /^[02]/.test(nummer) : /^(2|02|04)/.test(nummer);
}

// Kern der App: aus den Produktdaten eines der drei Ergebnisse machen.
function bewerte(produkt, nummer) {
  const unklar = (...gruende) => ({ ergebnis: "unklar", gruende });
  if (!produkt || typeof produkt !== "object") return unklar("Zu diesem Produkt gibt es keine Daten.");

  const ohneNullen = (n) => String(n ?? "").replace(/^0+/, "");
  if (ohneNullen(produkt.code) !== ohneNullen(nummer))
    return unklar("Die Datenbank hat ein anderes Produkt geliefert als angefragt.");
  if (produkt.product_type && produkt.product_type !== "food")
    return unklar("Dieser Eintrag ist nicht als Lebensmittel erfasst.");

  const liste = (feld) => (Array.isArray(produkt[feld]) ? produkt[feld].map(String) : []);
  const allergene = liste("allergens_tags");
  const spuren = liste("traces_tags");
  const labels = liste("labels_tags");
  const zutaten = liste("ingredients_tags");
  const texte = Object.keys(produkt)
    .filter((feld) => /^ingredients_text(_[a-z]{2})?$/.test(feld))
    .map((feld) => String(produkt[feld] ?? "").trim())
    .filter(Boolean);

  const sagtGlutenfrei = labels.includes("en:no-gluten");
  const belege = [];
  if (allergene.includes("en:gluten")) belege.push("Glutenhaltiges Getreide ist als Allergen eingetragen.");
  if (labels.includes("en:contains-gluten")) belege.push("Der Eintrag trägt den Hinweis „enthält Gluten“.");
  if (zutaten.some((z) => GLUTEN_ZUTATEN.has(z))) belege.push("In der Zutatenliste steht glutenhaltiges Getreide.");

  if (belege.length && sagtGlutenfrei)
    return unklar("Die Angaben widersprechen sich: Das Produkt ist als glutenfrei eingetragen, aber es gibt auch Hinweise auf Gluten.", ...belege);
  if (belege.length) return { ergebnis: "gluten", gruende: belege };

  // Ab hier gibt es keinen sicheren Beleg für Gluten. Jeder Zweifel führt zu "unklar".
  const zweifel = [];
  if (spuren.includes("en:gluten")) zweifel.push("Das Produkt kann Spuren von Gluten enthalten.");
  const wort = [...texte, ...allergene, ...spuren, ...zutaten, ...labels].map(verdachtsWort).find(Boolean);
  if (wort && !zweifel.length) zweifel.push(`In den Angaben steht „${wort}“. Das kann auf Gluten hinweisen.`);
  if (!sagtGlutenfrei) zweifel.push("Das Produkt ist nicht als glutenfrei eingetragen.");
  if (!texte.length) zweifel.push("Die Zutatenliste fehlt.");
  if (istHaendlernummer(nummer))
    zweifel.push("Diese Nummer vergibt der Händler selbst. Ein anderer Laden kann sie für ein anderes Produkt nutzen.");
  if (zweifel.length) return unklar(...zweifel);

  return {
    ergebnis: "glutenfrei",
    gruende: ["Das Produkt ist als glutenfrei eingetragen.", "In Zutaten, Allergenen und Spuren steht kein Hinweis auf Gluten."],
  };
}

if (typeof module !== "undefined") module.exports = { bewerte, pruefeBarcode, istHaendlernummer, verdachtsWort };
