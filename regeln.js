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
const VERDACHT = /gluten|weizen|wheat|\bbl[eé]s?\b|froment|frumento|\btrigo|tarwe|roggen|\brye\b|seigle|segale|centeno|gerste|barley|\borge\b|\borzo\b|cebada|dinkel|spelt|[eé]peautre|farro|hafer|\boats?\b|avoine|avena|malz|\bmalt|gr[uü]nkern|emmer\b|einkorn|kamut|khorasan|triticale|seitan|bulgur|couscous|semolina|grie(ß|ss)|graupen/i;

// Zutaten, die oft Gluten enthalten, ohne dass das Getreide genannt ist.
// Ohne den Eintrag "glutenfrei" bleibt das Ergebnis dann "unklar".
const UNGENAU = /paniermehl|panade|paniert|semmel|br[oö]sel|\bmehl\b|\bbrot(?!aufstrich)|\w{3,}(?<!johannis)brot\b|nudel|teigware|\bpasta\b|keks|biskuit|biscuit|cookie|cracker|zwieback|(?<!reis|mais|linsen)waffel|getreide|cereal|c[eé]r[eé]ale|\bbier\b|\bbeer\b|m[uü]sli|breadcrumb|\bbread\b|(?<!(rice|corn|maize|potato) )\bflour\b|\bfarine\b(?! de (riz|ma[iï]s))|chapelure/i;

// Produktgruppen, die üblicherweise Gluten enthalten
const GLUTEN_GRUPPEN = new Set([
  "en:breads", "en:beers", "en:pastas", "en:biscuits", "en:biscuits-and-cakes", "en:cakes",
  "en:breakfast-cereals", "en:cereals-and-their-products", "en:flours", "en:pizzas", "en:pastries",
  "en:viennoiseries", "en:crackers", "en:noodles", "en:breaded-products", "en:plant-based-milk-from-oat",
  "en:oat-based-drinks", "en:mueslis",
]);

// Harmlose Ausdrücke, die solche Wörter enthalten. Sie werden vor der Suche entfernt.
const HARMLOS = [
  /gluten[\s-]?frei\w*[\s-]+hafer[\wäöüß]*/gi,
  /gluten[\s-]?free[\s-]+oats?\b/gi,
  /gluten[\s-]?frei\w*/gi, /gluten[\s-]?free/gi, /sans[\s-]gluten/gi, /senza[\s-]glutine/gi,
  /sin[\s-]gluten/gi, /no-gluten/gi,
  /buchweizen/gi, /buckwheat/gi, /bl[eé][\s-]noir/gi,
  /malto[\s-]?dextrin\w*/gi, /maltit\w*/gi, /maltose/gi,
];

function sucheWort(text, ausdruck) {
  // Unterstriche und weiche Trennzeichen stören die Suche. Getrennte Wörter
  // wie "Wei- zenmehl" werden zusätzlich zusammengesetzt durchsucht.
  const sauber = String(text).normalize("NFC").replace(/[_\u00ad]/g, "");
  for (let rest of [sauber, sauber.replace(/\s*-\s+/g, "")]) {
    const verneint = rest.match(/\b(nicht|not|non|pas)[\s-]+(gluten[\s-]?fr|sans[\s-]gluten)[a-z]*/i);
    if (verneint) return verneint[0];
    for (const harmlos of HARMLOS) rest = rest.replace(harmlos, " ");
    const treffer = rest.match(ausdruck);
    if (treffer) return treffer[0];
  }
  return null;
}
const verdachtsWort = (text) => sucheWort(text, VERDACHT);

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

// Nummern für die Frischetheke. Sie stehen für Gewicht oder Preis, nicht für ein Produkt.
const istThekennummer = (nummer) => nummer.length === 13 && /^(2|02|04)/.test(nummer);
// Kurze Nummern vergeben Händler selbst. Zwei Läden können dieselbe Nummer nutzen.
const istHaendlernummer = (nummer) => nummer.length === 8 && /^[02]/.test(nummer);

// Sprachen, in denen die Wortsuche oben zuverlässig ist
const SPRACHEN = ["de", "en", "fr"];

// Kern der App: aus den Produktdaten eines der Ergebnisse machen.
//   "gluten"     enthält Gluten
//   "glutenfrei" ist als glutenfrei eingetragen, nichts spricht dagegen
//   "keine"      nicht als glutenfrei eingetragen, aber in den Zutaten wurde kein Gluten gefunden
//   "frage"      Händlernummer: erst fragen, ob es wirklich dieses Produkt ist
//   "unklar"     alles andere, mit Grund
function bewerte(produkt, nummer, bestaetigt = false) {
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
  const text = (feld) => String(produkt[feld] ?? "").trim();
  const texte = Object.keys(produkt)
    .filter((feld) => /^ingredients_text(_[a-z]{2})?$/.test(feld)).map(text).filter(Boolean);

  const sagtGlutenfrei = labels.includes("en:no-gluten");
  const belege = [];
  if (allergene.includes("en:gluten")) belege.push("Glutenhaltiges Getreide ist als Allergen eingetragen.");
  if (labels.includes("en:contains-gluten")) belege.push("Der Eintrag trägt den Hinweis „enthält Gluten“.");
  if (zutaten.some((z) => GLUTEN_ZUTATEN.has(z))) belege.push("In der Zutatenliste steht glutenhaltiges Getreide.");

  if (belege.length && sagtGlutenfrei)
    return unklar("Die Angaben widersprechen sich.", "Das Produkt ist als glutenfrei eingetragen.", ...belege);
  if (belege.length) return { ergebnis: "gluten", gruende: belege };

  // Ab hier gibt es keinen sicheren Beleg für Gluten. Jeder Zweifel führt zu "unklar".
  const zweifel = [];
  if (spuren.includes("en:gluten")) zweifel.push("Das Produkt kann Spuren von Gluten enthalten.");
  const wort = [...texte, ...allergene, ...spuren, ...zutaten, ...labels].map(verdachtsWort).find(Boolean);
  if (wort && !zweifel.length) zweifel.push(`In den Angaben steht „${wort}“. Das kann auf Gluten hinweisen.`);
  if (!texte.length) zweifel.push("Die Zutatenliste fehlt in der Datenbank.");
  if (istThekennummer(nummer)) zweifel.push("Das ist eine Nummer der Frischetheke. Sie steht nicht für ein bestimmtes Produkt.");

  // Ohne den Eintrag "glutenfrei" muss die Zutatenliste selbst verlässlich sein.
  if (!sagtGlutenfrei && !zweifel.length) {
    const lesbar = SPRACHEN.some((s) => text("ingredients_text_" + s) || (produkt.lang === s && text("ingredients_text")));
    const anzahl = Number(produkt.ingredients_n) || 0;
    const unbekannt = Number(produkt.unknown_ingredients_n) || 0;
    const imNamen = [text("product_name"), text("product_name_de")].map((n) => verdachtsWort(n) || sucheWort(n, UNGENAU)).find(Boolean);
    const ungenau = texte.map((t) => sucheWort(t, UNGENAU)).find(Boolean);
    if (!lesbar) zweifel.push("Die Zutatenliste gibt es nur in einer Sprache, die die App nicht prüfen kann.");
    else if (!anzahl || unbekannt / anzahl > 0.34) zweifel.push("Die Zutatenliste in der Datenbank ist unvollständig oder schlecht lesbar.");
    else if (ungenau) zweifel.push(`In den Zutaten steht „${ungenau}“, ohne dass das Getreide klar ist.`);
    else if (imNamen) zweifel.push(`Der Produktname enthält „${imNamen}“, die Zutatenliste erklärt das nicht.`);
    else if (liste("categories_tags").some((k) => GLUTEN_GRUPPEN.has(k)))
      zweifel.push("Solche Produkte enthalten meist Gluten, in der Zutatenliste steht aber nichts dazu.");
  }
  if (zweifel.length) return unklar(...zweifel);

  if (istHaendlernummer(nummer) && !bestaetigt) {
    if (!(text("product_name") || text("product_name_de")) || !text("brands"))
      return unklar("Diese Nummer vergibt der Händler selbst, und Name oder Marke fehlen in der Datenbank.");
    return { ergebnis: "frage", gruende: ["Diese Nummer vergibt der Händler selbst. Ein anderer Laden kann sie für ein anderes Produkt nutzen."] };
  }
  if (sagtGlutenfrei) return {
    ergebnis: "glutenfrei",
    gruende: ["Das Produkt ist als glutenfrei eingetragen.", "In Zutaten, Allergenen und Spuren steht kein Hinweis auf Gluten."],
  };
  return {
    ergebnis: "keine",
    gruende: ["In der Zutatenliste steht kein glutenhaltiges Getreide.", "Das Produkt ist nicht als glutenfrei eingetragen.", "Hinweise auf Spuren fehlen in der Datenbank oft."],
  };
}

if (typeof module !== "undefined") module.exports = { bewerte, pruefeBarcode, istHaendlernummer, verdachtsWort };
