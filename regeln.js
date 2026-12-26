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
const UNGENAU = /paniermehl|panade|paniert|semmel|br[oö]sel|br[oö]tchen|\bmehl\b|\bbrot(?!aufstrich)|\w{3,}(?<!johannis)brot\b|nudel|teigware|\bpasta\b|keks|biskuit|biscuit|cookie|cracker|crouton|crisp|crunch|flakes|zwieback|(?<!reis|mais|linsen)waffel|getreide|cereal|c[eé]r[eé]ale|\bbier\b|\bbeer\b|m[uü]sli|breadcrumb|\bbread\b|(?<!(rice|corn|maize|potato) )\bflour\b|\bfarine\b(?! de (riz|ma[iï]s))|chapelure/i;

// Produktgruppen, die üblicherweise Gluten enthalten
const GLUTEN_GRUPPEN = new Set([
  "en:breads", "en:beers", "en:pastas", "en:biscuits", "en:biscuits-and-cakes", "en:cakes",
  "en:breakfast-cereals", "en:cereals-and-their-products", "en:flours", "en:pizzas", "en:pastries",
  "en:viennoiseries", "en:crackers", "en:noodles", "en:breaded-products", "en:plant-based-milk-from-oat",
  "en:oat-based-drinks", "en:mueslis",
]);

// Harmlose Ausdrücke, die solche Wörter enthalten. Sie werden vor der Suche entfernt.
const HARMLOS = [
  /(mais|reis|hirse|kichererbsen|linsen)[\s-]?grie(ß|ẞ|ss)[a-zäöüß]*/gi,
  /gluten[\s-]?frei\w*[\s-]+hafer[\wäöüß]*/gi,
  /gluten[\s-]?free[\s-]+oats?\b/gi,
  /gluten[\s-]?frei\w*/gi, /gluten[\s-]?free/gi,
  /gluten[\s-]?fr[a-z|]{1,2}\b/gi, // auch falsch gelesen, zum Beispiel "gluten fres"
  /sans[\s-]gluten/gi, /senza[\s-]glutine/gi,
  /sin[\s-]gluten/gi, /no-gluten/gi,
  // Werbesätze wie "garantiert frei von Gluten" oder "ohne Weizen", aber nicht "kann nicht frei von Gluten sein"
  /(?<!\b(nicht|kann|können|not|cannot)\b[^.]{0,60})\b(frei von|ohne|free from|free of|without)\s+(gluten|weizen|wheat)\b(?!-)/gi,
  /(?<!\bnicht\b[^.]{0,40})\bverzichte[nt]?\b[^.]{0,25}\bauf gluten\b/gi,
  /buchweizen[a-zäöüß]*/gi, /buckwheat/gi, /bl[eé][\s-]noir/gi,
  /malto[\s-]?dextrin\w*/gi, /maltit\w*/gi, /maltose/gi,
];

// Hafer, der ausdrücklich als glutenfrei bezeichnet ist: "Haferflocken glutenfrei", "glutenfreier Hafer",
// "oat flour¹ gluten free", "copos de avena sin gluten". Dazwischen darf kein Komma stehen.
const HAFERWORT = "(?![a-zäöüß-]*(?:weizen|gerste|roggen|dinkel|malz))(?:[a-zäöüß]*-)?(?:[a-zäöüß]*ha[fv]er[a-zäöüß]*|oats?|avoine|avena)";
const FREI = "(?:gluten[\\s-]?frei[a-z]*|gluten[\\s-]?free|sans[\\s-]gluten|sin[\\s-]gluten|senza[\\s-]glutine)";
const HAFER_GLUTENFREI = new RegExp(
  `(?<![a-zäöüß-])${HAFERWORT}(?:\\s+(?:flour|flakes|bran|integrales?|suaves?|complets?|integrali|delicati))*[\\s¹²³*'’"()\\d-]{0,8}${FREI}` +
  `|${FREI}[\\s-]+(?:(?!weizen|gerste|roggen|dinkel|wheat|barley|rye)[a-zäöüß]+[\\s-]+)?${HAFERWORT}`, "gi");
// Hinweis auf Spuren, zum Beispiel "Kann Spuren von Weizen enthalten"
const SPUREN = /\b(kann|können|könnte)\b[^.]{0,80}?(spuren|enthalten)|\bspuren\b|\btraces?\b|\bmay contain\b|\bpeut contenir\b/i;
const HAFER = /ha[fv]er|\boats?\b|avoine|avena/i;

// Wein und Sekt führt die Deutsche Zöliakie-Gesellschaft als glutenfrei. Das gilt nicht für alles, worin Wein steckt.
const KEIN_WEIN = /bier|malz|brau(?:er|t)|hopfen|\bbeer\b|gl[uü]h|punsch|sangria|aromatisi|weinhalt|cocktail|lik[oö]r|schorle|wermut|verm(?:o|ou)th|\bhugo\b|spritz|aperiti|apfelwein|frucht(?:schaum)?wein|obstwein|cid(?:er|re)|\bmet\b|honigwein|reiswein|\bsake\b|mischgetr|weinmisch|spirituose|whisk|brandy|weinbrand|branntwein|nat[uü]rliche[mns]? aroma|(?:mit|zugesetzte?) aroma|[a-zäöü]{3,}(?:aroma|geschmack)\b|flavou?red|mulled/i;
const WEIN_GRUENDE = ["Die Deutsche Zöliakie-Gesellschaft führt Wein und Sekt als glutenfrei.", "Wein hat oft keine Zutatenliste. Enthält er Gluten, muss es trotzdem auf dem Etikett stehen."];

const glattFuerSuche = (text) => String(text).normalize("NFC").replace(/[_\u00ad]/g, "").replace(/([a-zäöüß])\s*-\s+(?=[a-zäöüß])(?!und|oder)/g, "$1");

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

// Eigene Prüfung der Zutatenliste, falls die Datenbank sie nicht lesen konnte. Das kommt vor,
// wenn Verpackungstext dahinter hängt oder die Sprache falsch eingetragen ist.
// Jedes Wort der Liste muss hier bekannt sein. Ein einziges fremdes Wort genügt für "unklar".
const ENDE_DER_LISTE = /(^|[.!;:*]\s*)(mindestens haltbar|zu verbrauchen|ungeöffnet|nach dem öffnen|nach öffnen|gekühlt|kühl |trocken lagern|bei raum|vor wärme|füllmenge|nettofüllmenge|abtropfgewicht|so trennt|wiederverwenden|recycel|bitte recyc|nährwert|durchschnittliche|ohne zusatz|unter schutzatmosphäre|hergestellt in|abgefüllt)/i;
const BEKANNT = /wasser|salz|zucker|tomate|öl$|öle$|fett|butter|milch|molke|rahm|sahne|joghurt|käse|quark|skyr|kefir|lab$|kultur|bakterien|eigelb|eiklar|ei$|eier$|essig|senf|zwiebel|knoblauch|gurke|paprika|karotte|möhre|kartoffel|mais|reis(?!s)|soja|bohne|erbse|linse|kichererbse|bambus|spross|spinat|sellerie|kürbis|zucchini|aubergine|pilz|champignon|olive|kapern|kokos|mandel|nuss|nüsse|cashew|pistazie|sesam|sonnenblume|raps|palm|leinsamen|kakao|kaffee|tee$|vanill|honig|apfel|äpfel|birne|erdbeer|himbeer|kirsch|brombeer|heidelbeer|johannisbeer|traube|orange|zitrone|limette|limone|mango|maracuja|ananas|banane|pfirsich|aprikose|pflaume|dattel|feige|rosine|cranberr|thunfisch|lachs|hering|makrele|sardine|fisch|garnele|fleisch|speck|leber|gelatine|gewürz|kräuter|pfeffer|chili|curry|kurkuma|ingwer|zimt|basilikum|petersilie|oregano|thymian|rosmarin|dill|schnittlauch|koriander|kümmel|muskat|säure|säuerungs|citrat|pektin|carrageen|guarkern|johannisbrotkern|xanthan|cellulose|lecithin|glyceride|speisefett|emulgator|stabilisator|verdickungs|geliermittel|antioxidations|konservierungs|regulator|ascorb|sorbat|benzoat|carbonat|phosphat|chlorid|farbstoff|carotin|süßungsmittel|aspartam|acesulfam|sucralose|stevio|kohlensäure|taurin|koffein|vitamin|glukose|glucose|fruktose|fructose|laktose|lactose|dextrose|sirup|saft|konzentrat|püree|mark$/i;
const FUELLWORT = /^(aus|mit|ohne|von|und|oder|in|im|der|die|das|zum|zur|enthält|davon|passiert\w*|gehackt\w*|geschält\w*|getrocknet\w*|geröstet\w*|gemahlen\w*|pasteurisiert\w*|gesalzen\w*|gehärtet\w*|ganz|teilweise|stark|entölt\w*|entrahmt\w*|fettarm\w*|mager\w*|natürlich\w*|pflanzlich\w*|tierisch\w*|mikrobiell\w*|färbend\w*|roh\w*|rot\w*|grün\w*|gelb\w*|schwarz\w*|weiß\w*|frisch\w*|ganze\w*|stücke|scheiben|streifen|pulver|extrakt\w*|mild\w*|nativ\w*|extra|wechselnden|veränderlichen|gewichtsanteilen|anteilen|mono|bio|kontrolliert\w*|biologisch\w*|ökologisch\w*|anbau|landwirtschaft|mittel|farb|säure|prozent)$/i;

function listeSelbstPruefen(text) {
  let liste = text.normalize("NFC").replace(/&\w+;/g, " ").replace(/[_\u00ad]/g, "").replace(/\s+-\s+(?!und|oder)/g, "");
  const teile = liste.split(/\bzutaten\s*:/i);
  if (teile.length > 2) return false;               // mehrere Listen, zum Beispiel für eine Soße
  liste = teile[teile.length - 1];
  const ende = liste.search(ENDE_DER_LISTE);
  const rest = ende < 0 ? "" : liste.slice(ende);
  // Steht hinten etwas zu Allergenen oder Spuren, soll das ein Mensch lesen.
  if (/spur|allergi|allergen|enthalten|enthält|trace|contain/i.test(rest)) return false;
  if (ende >= 0) liste = liste.slice(0, ende);
  if (liste.split(/[,;]/).length < 3) return false; // zu kurz, um sicher eine echte Liste zu sein
  const woerter = liste.match(/[a-zäöüßéèêàâîôç]{2,}/gi) || [];
  return woerter.some((w) => BEKANNT.test(w)) && woerter.every((w) => BEKANNT.test(w) || FUELLWORT.test(w));
}

// Kern der App: aus den Produktdaten eines der Ergebnisse machen.
//   "gluten"     enthält Gluten
//   "glutenfrei" ist als glutenfrei eingetragen, nichts spricht dagegen
//   "keine"      nicht als glutenfrei eingetragen, aber in den Zutaten wurde kein Gluten gefunden
//   "frage"      Händlernummer: erst fragen, ob es wirklich dieses Produkt ist
//   "unklar"     alles andere, mit Grund
//   "wein"       Wein oder Sekt ohne Zutatenliste und ohne Hinweis auf Gluten
//   "spuren"     Hinweis auf Spuren, die Zutaten selbst sind unauffällig
//   "normalhafer" enthält Hafer ohne den Hinweis "glutenfrei"
//   "hafer"      enthält als glutenfrei bezeichneten Hafer, sonst wurde kein Gluten gefunden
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

  // Hafer zählt bei Allergenen immer als "glutenhaltiges Getreide", auch glutenfreier. Darum gesondert prüfen:
  // Bleibt ohne Hafer nichts Verdächtiges übrig, und ist der Hafer oder das ganze Produkt als glutenfrei bezeichnet?
  const ohneFreienHafer = texte.map((t) => glattFuerSuche(t).replace(HAFER_GLUTENFREI, " "));
  const hatHafer = texte.some((t) => HAFER.test(t));
  const freierHafer = hatHafer && ohneFreienHafer.every((t) => !HAFER.test(t));
  const nurHafer = hatHafer && (freierHafer || sagtGlutenfrei)
    && ohneFreienHafer.every((t) => !verdachtsWort(t.replace(new RegExp(HAFERWORT, "gi"), " ")));

  const nurAllergenEintrag = belege.length === 1 && allergene.includes("en:gluten");
  if (nurHafer && nurAllergenEintrag && !sagtGlutenfrei)
    return { ...unklar("Gluten ist als Allergen eingetragen, in der Liste steht aber nur glutenfreier Hafer.", "Schau auf der Packung nach der Angabe „glutenfrei“."), warnt: false };
  if (nurHafer && nurAllergenEintrag) belege.length = 0;
  if (belege.length && sagtGlutenfrei)
    return { ...unklar("Die Angaben widersprechen sich.", "Das Produkt ist als glutenfrei eingetragen.", ...belege), warnt: true };
  if (belege.length) return { ergebnis: "gluten", gruende: belege };

  // Ab hier gibt es keinen sicheren Beleg für Gluten. Jeder Zweifel führt zu "unklar".
  const zweifel = [];
  if (spuren.includes("en:gluten")) zweifel.push("Das Produkt kann Spuren von Gluten enthalten.");
  const nichtHafer = (kennungen) => nurHafer ? kennungen.filter((k) => !HAFER.test(k) && k !== "en:gluten") : kennungen;
  const wort = [...(nurHafer ? [] : texte), ...nichtHafer(allergene), ...spuren, ...nichtHafer(zutaten), ...labels].map(verdachtsWort).find(Boolean);
  if (wort && !zweifel.length) zweifel.push(`In den Angaben steht „${wort}“. Das kann auf Gluten hinweisen.`);
  const warnt = zweifel.length > 0 && !(spuren.length === 0 && wort && HAFER.test(wort)); // echter Hinweis auf Gluten, nicht nur fehlende Daten

  // Normaler Hafer und reine Spurenhinweise sind klare Fälle und bekommen ein eigenes Ergebnis.
  const ohneSpurensatz = texte.map((t) => t.replace(new RegExp(`(?:${SPUREN.source})[^.]*`, "gi"), " "));
  const rest = [...ohneSpurensatz, ...allergene, ...zutaten, ...labels];
  const nurSpuren = !rest.some(verdachtsWort) && (spuren.includes("en:gluten") || (wort && !spuren.some(verdachtsWort)));
  const ohneHafer = rest.map((t) => t.replace(new RegExp(HAFERWORT, "gi"), " "));
  if (!sagtGlutenfrei && !freierHafer && [...ohneSpurensatz, ...zutaten].some((t) => HAFER.test(t)) && !ohneHafer.some(verdachtsWort)
    && !texte.some((t) => /gluten[\s-]?fr/i.test(t)) && !istThekennummer(nummer)) return {
    ergebnis: "normalhafer", warnt: zweifel.some((z) => z.includes("Spuren")),
    gruende: ["In der Zutatenliste steht Hafer ohne den Hinweis „glutenfrei“.", ...zweifel.filter((z) => z.includes("Spuren"))],
  };
  if (!texte.length) zweifel.push("Die Zutatenliste fehlt in der Datenbank.");
  if (istThekennummer(nummer)) zweifel.push("Das ist eine Nummer der Frischetheke. Sie steht nicht für ein bestimmtes Produkt.");

  // Ohne den Eintrag "glutenfrei" muss die Zutatenliste selbst verlässlich sein.
  if (!sagtGlutenfrei && (!zweifel.length || (nurSpuren && zweifel.length === 1))) {
    const lesbar = SPRACHEN.some((s) => text("ingredients_text_" + s) || (produkt.lang === s && text("ingredients_text")));
    const anzahl = Number(produkt.ingredients_n) || 0;
    const unbekannt = Number(produkt.unknown_ingredients_n) || 0;
    // "Hafer-Müsli" im Namen ist erklärt, wenn die Liste glutenfreien Hafer nennt
    const name = (feld) => nurHafer ? text(feld).replace(/hafer[a-zäöüß]*|m[uü]e?sli|flocken|cerealien|oats?\b/gi, " ") : text(feld);
    const imNamen = [name("product_name"), name("product_name_de")].map((n) => verdachtsWort(n) || sucheWort(n, UNGENAU)).find(Boolean);
    const erklaert = nurHafer ? ["en:breakfast-cereals", "en:cereals-and-their-products", "en:mueslis"] : [];
    const ungenau = ohneSpurensatz.map((t) => sucheWort(t, UNGENAU)).find(Boolean);
    const gelesen = lesbar && anzahl > 0 && unbekannt / anzahl <= 0.34;
    const selbstGelesen = !gelesen && texte.every(listeSelbstPruefen);
    if (!gelesen && !selbstGelesen && !lesbar) zweifel.push("Die Zutatenliste gibt es nur in einer Sprache, die die App nicht prüfen kann.");
    else if (!gelesen && !selbstGelesen) zweifel.push("Die Zutatenliste in der Datenbank ist unvollständig oder schlecht lesbar.");
    else if (ungenau) zweifel.push(`In den Zutaten steht „${ungenau}“, ohne dass das Getreide klar ist.`);
    else if (imNamen) zweifel.push(`Der Produktname enthält „${imNamen}“, die Zutatenliste erklärt das nicht.`);
    else if (liste("categories_tags").some((k) => GLUTEN_GRUPPEN.has(k) && !erklaert.includes(k)))
      zweifel.push("Solche Produkte enthalten meist Gluten, in der Zutatenliste steht aber nichts dazu.");
  }
  const gruppen = liste("categories_tags");
  if (!texte.length && zweifel.length === 1 && gruppen.includes("en:wines") && ![...gruppen.map((k) => k.replace(/-/g, " ")), text("product_name"), text("product_name_de")].some((t) => KEIN_WEIN.test(t)))
    return { ergebnis: "wein", gruende: WEIN_GRUENDE };
  if (nurSpuren && zweifel.length === 1 && !sagtGlutenfrei) return {
    ergebnis: "spuren", warnt, gruende: ["In der Datenbank steht ein Hinweis auf Spuren.", "In den Zutaten selbst steht kein glutenhaltiges Getreide."],
  };
  if (zweifel.length) return { ...unklar(...zweifel), warnt };

  if (istHaendlernummer(nummer) && !bestaetigt) {
    if (!(text("product_name") || text("product_name_de")) || !text("brands"))
      return unklar("Diese Nummer vergibt der Händler selbst, und Name oder Marke fehlen in der Datenbank.");
    return { ergebnis: "frage", gruende: ["Diese Nummer vergibt der Händler selbst. Ein anderer Laden kann sie für ein anderes Produkt nutzen."] };
  }
  const haferHinweis = "Enthält Hafer. Auch glutenfreien Hafer vertragen nicht alle mit Zöliakie. Frag im Zweifel deinen Arzt.";
  if (nurHafer && !(sagtGlutenfrei && freierHafer)) return {
    ergebnis: "hafer",
    gruende: [sagtGlutenfrei ? "Das Produkt ist als glutenfrei eingetragen." : "Der Hafer ist in der Zutatenliste als glutenfrei bezeichnet. Das gilt nur für den Hafer.",
      "Andere glutenhaltige Zutaten stehen nicht in der Liste.", haferHinweis],
  };
  if (sagtGlutenfrei) return {
    ergebnis: "glutenfrei",
    gruende: [...(nurHafer ? [haferHinweis] : []), "Das Produkt ist als glutenfrei eingetragen.", "In Zutaten, Allergenen und Spuren steht kein Hinweis auf Gluten."],
  };
  return {
    ergebnis: "keine",
    gruende: ["In der Zutatenliste steht kein glutenhaltiges Getreide.", "Das Produkt ist nicht als glutenfrei eingetragen.", "Hinweise auf Spuren fehlen in der Datenbank oft."],
  };
}

if (typeof module !== "undefined") module.exports = { bewerte, pruefeBarcode, istHaendlernummer, verdachtsWort, listeSelbstPruefen, HARMLOS, VERDACHT, UNGENAU, BEKANNT, FUELLWORT, HAFER_GLUTENFREI, HAFER, SPUREN, KEIN_WEIN, WEIN_GRUENDE };
