// Zutatenliste auswerten: glutenhaltige Stoffe markieren und Fotos von Zutatenlisten bewerten.
// Nutzt die Wortlisten aus regeln.js.
if (typeof require !== "undefined") Object.assign(globalThis, require("./regeln.js"));

// Diese Wörter bedeuten sicher Gluten. Weizenstärke kann glutenfrei verarbeitet sein, sie zählt als "möglich".
const SICHER = /we[il1|]zen(?!st[äa]rke)|roggen|gerste|dinkel|gr[uü]nkern|\bemmer\b|einkorn|kamut|khorasan|triticale|seitan|bulgur|couscous|\bwheat(?! starch)|barley|\brye\b|\bspelt|froment|\bbl[eé]\b|\borge\b|seigle|[eé]peautre|frumento|\btrigo\b|tarwe|gluten/gi;
const SICHER_WORT = new RegExp(SICHER.source + "|malz", "i");

// Lesefehler: Wörter, die einem Getreide bis auf einen Buchstaben gleichen, zum Beispiel "Weizcn".
const GETREIDE = ["weizen", "roggen", "gerste", "dinkel", "gluten", "hafer"];
const VERWECHSELBAR = /dunkel|dunkle|geröst|gerüst|hefer|magerst|hergest|herstell|gestell|hydrogen|geist|r[eé]frig/i;
// "Weiße Bohnen", "Weißenfels" und "Weißenstephan" sind kein verlesener Weizen, "Weißenmehl" schon.
const WEISS = /^wei(ß|ss|b)e([rsm]?$|n(?!m|gl|k|st[aä]r|eiw|prot|vol|flo|gri))/i;
// Mitten im Wort zählt die Ähnlichkeit nur hinter solchen Silben ("Vollkornwcizen"), nicht in "Nordenhamer" oder "vorheizen".
const GETREIDE_DAVOR = /(k[o0]r?[rnm]n?|voll?|hart|weich|bio|m[ai][ls][zc]h?|quell|w[ea][il1]z[ec]n|rogg[ec]n|gerst[ec]n|dink[ec]l|haf[ec]r|und|aus|mit|von|oder)$/i;
function abstandHoechstensEins(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
function klingtNachGetreide(wort) {
  const gross = wort.replace(/vv/g, "w").replace(/V[Vv]/g, "W"), w = gross.toLowerCase().replace(/[1|!]/g, "i").replace(/0/g, "o");
  if (VERWECHSELBAR.test(w) || WEISS.test(w)) return false;
  // Ein Getreide beginnt am Wortanfang, hinter einer passenden Silbe oder nach einem verlorenen Leerzeichen ("ausWeizcn")
  const beginnt = (i) => i === 0 || GETREIDE_DAVOR.test(w.slice(0, i)) || /[a-zäöüß][A-ZÄÖÜ]/.test(gross.slice(i - 1, i + 1));
  return GETREIDE.some((g) => {
    for (let i = 0; i <= w.length - g.length + 1; i++) if (beginnt(i))
      for (const l of [g.length - 1, g.length, g.length + 1])
        if (i + l <= w.length && abstandHoechstensEins(w.slice(i, i + l), g)) return true;
    return false;
  });
}

// Adresse, Lagerhinweis oder Werbung: nennt kaum Zutaten und nichts zu Allergenen
function klingtNachNebentext(satz) {
  if (/spuren|enth[aä]lt|zutat|ingred|allerg|contain|contenir/i.test(satz) || (satz.match(/,/g) || []).length >= 3) return false;
  const lang = satz.match(/[a-zäöüß]{4,}/gi) || [];
  return lang.filter((w) => BEKANNT.test(w)).length < Math.max(1, lang.length * 0.25);
}

// "Begleiter von Pasta", "passt zu Brot": Was man dazu isst, ist nicht im Produkt.
const DAZU = /\b(begleite[rnt]*|pass(?:t|en|end)|harmonier\w*|empfehl\w*|empfohlen|schmeckt|ideal\w*|perfekt\w*|hervorragend|genie(?:ß|ss)en|serviervorschlag)\b[^.!:]{0,80}\b(zu[mr]?|von|für|mit|bei)\b[^.!:]{0,80}$/i;

// Ist das Etikett sicher ein Wein? Dafür müssen Alkoholgehalt, Sulfite und ein Weinwort zu lesen sein.
// Bei den Sulfiten stünde auch Gluten, falls es enthalten wäre. Ist diese Stelle nicht lesbar, bleibt es bei "unklar".
const WEINWORT = /\b(?:wein|rotwein|wei(?:ß|ss)wein|ros[eé]wein|qualit[aä]tswein|landwein|pr[aä]dikatswein|perlwein|schaumwein|sekt|weingut|winzer\w*|vino|vin|wine|spumante|prosecco|champagne|cr[eé]mant|cava|riesling|m[uü]ller-thurgau|silvaner|grauburgunder|wei(?:ß|ss)burgunder|sp[aä]tburgunder|dornfelder|lemberger|trollinger|chardonnay|sauvignon|merlot|primitivo|pinot|syrah|shiraz|tempranillo|sangiovese|chianti|rioja|bordeaux|indicazione geografica|denominazione|denominaci[oó]n|appellation)\b/i;
function istWein(text) {
  const alkohol = [...text.matchAll(/(\d{1,2})(?:[.,]\d)?\s*%\s*vol/gi)].map((t) => Number(t[1]));
  return alkohol.length > 0 && alkohol.every((a) => a >= 6 && a <= 15) && /\bs[uo]l(?:f|ph)?it/i.test(text) && WEINWORT.test(text) && !KEIN_WEIN.test(text);
}

// Macht den Text lesbar: getrennte Wörter zusammensetzen, Unterstriche und Zeilenumbrüche entfernen.
function glaette(text) {
  return String(text).normalize("NFC").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[_\u00ad]/g, "")
    .replace(/([a-zäöüß])[-¬]\s+(?!und\b|oder\b|bzw)([a-zäöüß])/g, "$1$2").replace(/\s+/g, " ").trim();
}

// Texterkennung setzt manchmal falsche Akzente, zum Beispiel "WÉIZEN". Umlaute und ß bleiben, die Länge auch.
const ohneAkzente = (text) => text.replace(/[À-ſ]/g, (z) => /[äöüß]/i.test(z) ? z : z.normalize("NFD")[0]);

// Zerlegt den Text in Stücke. art: "gluten", "moeglich", "frei" (Hafer, bei dem "glutenfrei" steht) oder "" für normalen Text.
// ausFoto: auch Wörter markieren, die wie ein falsch gelesenes Getreide aussehen.
// listenende: dahinter zählen ungenaue und verlesene Wörter nicht mehr, wenn der Satz nach Adresse oder Werbung klingt
// ohneListe: im ganzen Text zählen ungenaue Wörter nicht, wenn sie nur sagen, wozu das Produkt passt
// alsGlutenfreiAusgewiesen: ungenaue Wörter wie "Mehl" oder "Cerealien" nicht mehr markieren
function markiere(roh, { ausFoto = false, alsGlutenfreiAusgewiesen = false, listenende = Infinity, ohneListe = false } = {}) {
  const text = glaette(roh);
  // Harmlose Ausdrücke wie "Buchweizen" durch gleich viele Punkte ersetzen, damit die Stellen stimmen
  let suche = ausFoto ? ohneAkzente(text) : text;
  // Hafer, der ausdrücklich glutenfrei ist, merken und getrennt behandeln
  const freierHafer = [...suche.matchAll(HAFER_GLUTENFREI)].map((t) => {
    const anfang = suche.slice(0, t.index).match(/[a-zäöüß-]*$/i)[0].length, ende = suche.slice(t.index + t[0].length).match(/^[a-zäöüß]*/i)[0].length;
    return [t.index - anfang, t.index + t[0].length + ende];
  });
  // "Haferzubereitung (Wasser, glutenfreier Hafer)": die Klammer erklärt, welcher Hafer gemeint ist
  const zubereitung = [...suche.matchAll(/(?<![a-zäöüß-])hafer[a-zäöüß]*(?=[\s\d,%*]{0,10}\([^()]*\))/gi)].filter((t) =>
    suche.slice(t.index + t[0].length).match(/\(([^()]*)\)/)[1].match(HAFER_GLUTENFREI) && !SICHER_WORT.test(t[0]));
  for (const t of zubereitung) freierHafer.push([t.index, t.index + t[0].length]);
  suche = suche.replace(HAFER_GLUTENFREI, (t) => "·".repeat(t.length));
  for (const t of zubereitung) suche = suche.slice(0, t.index) + "·".repeat(t[0].length) + suche.slice(t.index + t[0].length);
  if (ausFoto) suche = suche.replace(/\bgl[a-zäöü]{3,4}[\s-]?fr(e[ei]|[a-z|]{1,2})\b/gi, (t) => "·".repeat(t.length)); // "Gluton free"
  // "Kein Gluten" ist kein Fund, "nicht frei von Gluten" schon. Getreide bleibt immer markiert, auch in "ohne Weizen".
  if (ausFoto) suche = suche.replace(/(?<!\bnicht\s+)\b(?:kein|ohne|frei von)\s+gluten\b/gi, (t) => "·".repeat(t.length));
  for (const harmlos of HARMLOS) suche = suche.replace(harmlos, (t) => "·".repeat(t.length));
  const art = new Array(text.length).fill("");
  const spur = [];
  const setze = (von, bis, a) => {
    while (von > 0 && /[a-zäöüß]/i.test(suche[von - 1])) von--; // auf ganze Wörter ausdehnen
    while (bis < text.length && /[a-zäöüß]/i.test(suche[bis])) bis++;
    for (let i = von; i < bis; i++) if (art[i] !== "gluten") art[i] = a;
  };
  const istNebentext = (ort) => (ort >= listenende || ohneListe) && DAZU.test(suche.slice(Math.max(0, ort - 180), ort)) || ort >= listenende && klingtNachNebentext(suche.slice(Math.max(listenende, suche.lastIndexOf(".", ort) + 1)).split(".")[0]);
  const alle = (ausdruck, a, ueberall = true) => {
    for (const t of suche.matchAll(new RegExp(ausdruck.source, "gi"))) if (ueberall || !istNebentext(t.index)) setze(t.index, t.index + t[0].length, a);
  };
  if (!alsGlutenfreiAusgewiesen) alle(UNGENAU, "moeglich", false);
  alle(VERDACHT, "moeglich");
  if (ausFoto) for (const t of suche.matchAll(/[a-zäöüß0-9|!]{5,}/gi)) if (klingtNachGetreide(t[0]) && !istNebentext(t.index)) setze(t.index, t.index + t[0].length, "moeglich");
  alle(SICHER, "gluten");
  // Hinter "Kann Spuren von ... enthalten" ist Gluten nur möglich, bis zum Satzende.
  for (let ab = 0; ;) {
    const t = suche.slice(ab).match(SPUREN);
    if (!t) break;
    const von = ab + t.index;
    const punkt = suche.indexOf(".", von + t[0].length);
    const bis = punkt < 0 ? text.length : punkt;
    for (let i = von; i < bis; i++) if (art[i]) { art[i] = "moeglich"; spur[i] = true; }
    ab = Math.max(bis, von + 1);
  }
  for (const [von, bis] of freierHafer) for (let i = von; i < bis; i++) if (!art[i]) art[i] = "frei";
  const stuecke = [];
  for (let i = 0; i < text.length; i++) {
    const letztes = stuecke[stuecke.length - 1];
    if (letztes && letztes.art === art[i]) letztes.text += text[i];
    else stuecke.push({ text: text[i], art: art[i], spur: Boolean(spur[i]) });
  }
  return stuecke;
}

const kommaListe = (stuecke) => [...new Set(stuecke.map((s) => s.text))].slice(0, 4).join(", ");

// Sucht die Angabe "glutenfrei" zum ganzen Produkt. Sie muss vor der Zutatenliste stehen.
// "Hafermehl glutenfrei" in der Liste gilt nur für den Hafer, "glutenfreie Rezepte" ist Werbung.
// Der Nutzer wird nicht gefragt. Darum gilt die Angabe schon bei einer Verneinung im selben Satz nicht, auch verlesen ("nlcht").
const KEINE_ANGABE = /nicht|kein|auch|fast|weitere|andere|sortiment|rezept|leben|ernähr|back|koch|küche|seit|erhältlich|hafer|oats?\b|mehl|flour|stärke|starch|\bnot\b|non[\s-]/i;
function findeAngabeGlutenfrei(roh) {
  const text = glaette(roh);
  // Vor der ersten Liste zählt der ganze Text, vor weiteren Listen (andere Sprachen) nur das Stück direkt davor.
  if (findeListe(text) < 0) return false;
  const listen = [...text.slice(findeListe(text)).matchAll(/zutat(en)?\b|ingredients/gi)].map((l) => ({ index: l.index + findeListe(text) }));
  return listen.some((l, i) => angabeIn(text.slice(i ? Math.max(0, l.index - 30) : 0, l.index)));
}
// "Glutenfreies Vollkorn-Hafermüsli" am Anfang der Packung benennt das ganze Produkt, "glutenfreie Haferflocken" nur eine Zutat.
const PRODUKTNAME = /\bgluten[\s-]?freie[srn]?\s+(?:[a-zäöüß]+-?\s?){0,2}?[a-zäöüß]*(müsli|granola|porridge|brot|brötchen|toast|riegel|kekse?|cookies?|nudeln|pasta|spaghetti|pizza|kuchen|waffeln?|gebäck|cracker|cerealien|snacks?|backmischung|mehlmischung)\b/gi;
const VERNEINT = /\bn[il1|í]ch[tl]\b|\bnie(mals)?\b|\bkein|\bnein\b|\bnot?\b|\bohne\s*$|\bweder\b|leider/i;
function istVerneint(text, von, bis) {
  const satzDavor = text.slice(Math.max(0, von - 70), von).split(/[.!]/).pop();
  const satzDanach = text.slice(bis, bis + 70).split(/[.!]/)[0];
  return VERNEINT.test(satzDavor) || VERNEINT.test(satzDanach);
}
function angabeIn(davor) {
  for (const t of davor.matchAll(PRODUKTNAME)) {
    const vorher = davor.slice(Math.max(0, t.index - 40), t.index).split(/[.!?:;–—|]/).pop();
    if (!istVerneint(davor, t.index, t.index + t[0].length) && !KEINE_ANGABE.test(vorher) && !/\b(unser|viele|mehr|entdeck|für|alle)/i.test(vorher)) return true;
  }
  for (const t of davor.matchAll(/\bgluten[\s-]?(frei|free)\b/gi)) {
    // Bis zum nächsten Satzzeichen oder Gedankenstrich schauen, höchstens 25 Zeichen weit
    const vorher = davor.slice(Math.max(0, t.index - 25), t.index).split(/[.!?:;–—|]/).pop();
    const nachher = davor.slice(t.index + t[0].length, t.index + t[0].length + 25).split(/[.!:;–—|]/)[0];
    if (!istVerneint(davor, t.index, t.index + t[0].length) && !KEINE_ANGABE.test(vorher) && !KEINE_ANGABE.test(nachher) && !nachher.includes("?")) return true;
  }
  return false;
}

// Sucht den Anfang der Zutatenliste. "Zutaten für 6 Stück" oder "die restlichen Zutaten" gehören zu einem Rezept.
const REZEPT = /zutaten\s+für\b|zubereitung|backzeit|umluft|unterhitze/i;
function findeListe(text) {
  // Auch verlesen: "Žutaten", "Zutater", "Zulaten", "Zuten:"
  const treffer = [...ohneAkzente(text).matchAll(/zutat(en)?(?:liste|verzeichnis)?\b|\bzu[tl]at[eo][nrm]\b|\bzuten\s*:|ingredients/gi)].filter((t) => {
    const vorher = text.slice(Math.max(0, t.index - 14), t.index), nachher = text.slice(t.index + t[0].length, t.index + t[0].length + 16);
    return !/^\s*(für|zum|unterr|verm|verr|misch|geben|gut )/i.test(nachher) && !/(teig|restlichen?|weiteren?|übrigen?|alle|trockenen?)\s*$/i.test(vorher);
  });
  return treffer.length ? treffer[0].index : -1;
}

// Sucht vor der Liste nach Getreide, etwa im Namen "Weizenmischbrot". "Ohne Weizen" und "frei von Gluten" zählen nicht.
function findeWarnungDavor(text) {
  const hinweis = text.match(/glutenhaltig[a-z]*|enthält (?:[a-zäöüß]+ )?gluten\b/i);
  if (hinweis) return hinweis[0];
  let vorher = "";
  for (const s of markiere(text, { ausFoto: true })) {
    if (s.spur && s.art) return "Spuren: " + s.text;
    if (s.art === "gluten" && !/gluten/i.test(s.text) && !/(ohne|frei von|kein|keine|keinen|statt|verzichte[nt]? auf)\s*$/i.test(vorher)) return s.text;
    vorher = s.text;
  }
  return null;
}

// Nennt das Foto ohne Zutatenliste ein glutenfreies Produkt, etwa "Glutenfreies Hafer-Müsli"? Das ist nur ein Hinweis, kein Ergebnis:
// Werbung und Rezepte nennen oft auch andere Produkte.
function findeNameGlutenfrei(text, woerter) {
  const treffer = [...text.matchAll(PRODUKTNAME)].find((t) => !istVerneint(text, t.index, t.index + t[0].length)
    && t[0].split(" ").every((teil) => woerter.some((w) => w.text.includes(teil) && w.sicher >= 90)));
  return treffer ? [`Auf dem Foto steht auch „${treffer[0]}“. Ob dieses Produkt gemeint ist, siehst du vorne auf der Packung.`] : [];
}

// Hinter der Liste folgt oft Fließtext: Anleitung, Werbung, Adresse. Die Liste endet vor dem ersten Satz, der kaum Zutaten nennt.
// Undeutlich gelesene Sätze und Aufzählungen mit vielen Kommas bleiben drin, das könnten noch Zutaten sein.
function findeSatzNachListe(text, ende, woerter) {
  for (const t of text.slice(0, ende).matchAll(/[a-zäöüß)\]*%]\.\s+(?=[A-ZÄÖÜ0-9*„(])/g)) {
    if (/\b[a-z]\.\s+$/i.test(t.input.slice(0, t.index + t[0].length))) continue; // Abkürzung wie "S. thermophilus"
    const von = t.index + t[0].length, satz = text.slice(von, ende).split(/[a-zäöüß)]\.(?:\s|$)/)[0];
    const lang = satz.match(/[a-zäöüß]{4,}/gi) || [];
    const zutaten = lang.filter((w) => BEKANNT.test(w)).length;
    const gelesen = woerter.filter((w) => /[a-zäöüß]{4,}/i.test(w.text) && satz.includes(w.text));
    if (lang.length >= 3 && zutaten / lang.length < 0.25 && (satz.match(/,/g) || []).length < 3 && !satz.includes("[…]")
      && gelesen.length && gelesen.every((w) => w.sicher >= 80)) return von;
  }
  return ende;
}

// Für die Anzeige: nur die Zutatenliste, dazu jeder Satz dahinter mit einer Markierung oder einem "Kann ... enthalten".
// Bewertet wird immer der ganze Text. Bricht die Liste ohne Punkt ab, wird nichts weggelassen, es könnte noch etwas folgen.
function kuerze(stuecke, text, ende) {
  if (!/[.*)\]]\s*$/.test(text.slice(0, ende)) || ende >= text.length) return stuecke;
  const zeigen = [[0, ende]];
  const saetze = [...text.slice(ende).matchAll(/[^.]+\.?/g)].map((t) => [ende + t.index, ende + t.index + t[0].length]);
  let ort = 0;
  const marken = stuecke.map((s) => [ort, ort += s.text.length, s.art]).filter((m) => m[2]);
  for (const [von, bis] of saetze)
    if (marken.some((m) => m[0] < bis && m[1] > von) || /\b(kann|können)\b.*(enthalten|spuren)/i.test(text.slice(von, bis))) zeigen.push([von, bis]);
  const kurz = [];
  let vorher = 0;
  for (const [von, bis] of zeigen) {
    if (von > vorher) kurz.push({ text: " … ", art: "", spur: false });
    let p = 0;
    for (const s of stuecke) {
      const teil = s.text.slice(Math.max(0, von - p), Math.max(0, bis - p));
      if (teil) kurz.push({ ...s, text: teil });
      p += s.text.length;
    }
    vorher = bis;
  }
  return kurz;
}

// Bewertet den Text von einem Foto. Das Ergebnis ist höchstens blau, nie "glutenfrei" in Grün.
//   gelesen   { text, woerter } aus foto.js
//   warnung   Hinweis auf Gluten aus einem vorherigen Barcode-Scan oder null
//   angabe    auf der Packung steht "glutenfrei" zum ganzen Produkt
function bewerteFoto(gelesen, { warnung = null, bestaetigt = false, angabe = false, keinWein = false } = {}) {
  const ganz = glaette(gelesen.text);
  const anfang = findeListe(ganz);
  const text = anfang < 0 ? ganz : ganz.slice(anfang);
  const davor = anfang > 0 ? findeWarnungDavor(ganz.slice(0, anfang)) : null;
  // Nur die deutsche Liste zählt für die Lesbarkeit, nicht Hinweise, Tabellen oder andere Sprachen dahinter.
  // Endet der Textblock der Liste mit einem Punkt, ist sie vollständig. Unlesbares daneben spielt dann keine Rolle.
  const schnitt = text.search(/ingr[eé]dients|kann spuren|hinweis|nach dem öffnen|mindestens haltbar|(?:durchschnittliche )?nährwert|brennwert|referenzmenge|bezogen auf|\bzubereitung[a-zäöü]*\s*:|\b(?:netto)?füllmenge|\bungeöffnet\b|\b(?:trocken|kühl|gekühlt|dunkel) (?:und |lagern|aufbewahren)/i);
  const roh = String(gelesen.text), block = glaette(roh.slice(Math.max(0, findeListe(roh))).split(/\n\s*\n/)[0]);
  let ende = schnitt > 0 ? schnitt : text.length;
  if (block.endsWith(".") && text.startsWith(block)) ende = Math.min(ende, block.length);
  ende = findeSatzNachListe(text, ende, gelesen.woerter);
  // Bricht die Liste ohne Satzzeichen ab, könnte sie dahinter weitergehen. Dann zählt alles.
  const listenende = anfang >= 0 && /[.*)\]]\s*$/.test(text.slice(0, ende)) ? ende : Infinity;
  const stuecke = markiere(text, { ausFoto: true, alsGlutenfreiAusgewiesen: angabe, listenende, ohneListe: anfang < 0 });
  const antwort = (ergebnis, ...gruende) => ({ ergebnis, gruende, liste: text, mitUeberschrift: anfang >= 0, abgeschnitten, stuecke: anfang < 0 ? stuecke : kuerze(stuecke, text, ende) });
  const fund = (...gruende) => ({ ...antwort("unklar", ...gruende), fund: true }); // unklar wegen eines Hinweises auf Gluten
  const sicher = stuecke.filter((s) => s.art === "gluten");
  const spuren = stuecke.filter((s) => s.spur && s.art);
  let moeglich = stuecke.filter((s) => s.art === "moeglich");
  const ausSpuren = moeglich.every((s) => s.spur), freierHafer = stuecke.some((s) => s.art === "frei");
  const verdacht = moeglich.filter((s) => !s.spur);

  // Wie gut war die Liste zu lesen?
  const liste = text.slice(0, ende);
  const langeWoerter = (liste.match(/[a-zäöüß]{4,}/gi) || []);
  const inListe = gelesen.woerter.filter((w) => liste.includes(w.text));
  const sicherheit = leseSicherheit(inListe.length ? inListe : gelesen.woerter); // nur die Liste zählt, nicht verschnörkelte Logos
  const bekannt = langeWoerter.filter((w) => BEKANNT.test(w) || FUELLWORT.test(w)).length;
  const lesbar = anfang >= 0 && bekannt >= 1 && bekannt / langeWoerter.length >= 0.3 && sicherheit >= 60;
  // Endet das Foto direkt unter der Liste, kann dort noch etwas stehen, auch wenn das letzte Zeichen wie ein Punkt aussieht.
  const amRand = (gelesen.liste?.amRand ?? []).map((zeile) => glaette(zeile).replace(/[-¬]$/, "")).filter((zeile) => liste.includes(zeile));
  const abgeschnitten = amRand.join(" ").length > 0.4 * liste.length ? "seite" : gelesen.liste?.unten && (!/[.*)\]]\s*$/.test(liste) || text.length - ende < 15) ? "unten" : null;

  // Ohne Zutatenliste wird der Text nicht angezeigt. Er wäre nur verwirrend, Funde stehen in den Gründen.
  const ohneListe = (...gruende) => ({ ...antwort("unklar", ...gruende), ohneListe: true });
  if (anfang < 0 && REZEPT.test(ganz)) {
    const gruende = ["Das ist ein Rezept, nicht die Zutatenliste."];
    if (warnung) gruende.push(warnung);
    if (spuren.length) return { ...ohneListe(`Möglicherweise Spuren: ${kommaListe(spuren)}.`, ...gruende), fund: true };
    if (sicher.length) gruende.push(`Auf dem Foto steht auch: ${kommaListe(sicher)}. Das kann zum Rezept gehören oder zum Produkt.`);
    else gruende.push(...findeNameGlutenfrei(ganz, gelesen.woerter));
    return ohneListe(...gruende, "Die Zutatenliste steht an einer anderen Stelle der Packung, oft an der Seite. Sie beginnt mit „Zutaten:“.");
  }
  if (sicher.length && (angabe || /gluten[\s-]?frei\b/i.test(ganz)))
    return fund("Auf dem Foto steht „glutenfrei“ und zugleich glutenhaltiges Getreide.", `Gefunden: ${kommaListe(sicher)}.`);
  if (sicher.length) return antwort("gluten", `${anfang < 0 ? "Auf dem Foto" : "In der Zutatenliste"} steht: ${kommaListe(sicher)}.`);

  // Normaler Hafer und reine Spurenhinweise sind klare Fälle und bekommen ein eigenes Ergebnis.
  // Steht irgendwo "glutenfrei" oder etwas Verdächtiges vor der Liste, bleibt es bei "unklar".
  const eindeutig = anfang >= 0 && !davor && !angabe && !freierHafer && !/gluten[\s-]?fr/i.test(ganz);
  let ort = 0;
  const hafer = stuecke.filter((s) => (ort += s.text.length) - s.text.length < ende && s.art === "moeglich" && !s.spur && HAFER.test(s.text));
  const spurenHinweis = spuren.length ? [`Hinweis auf Spuren: ${kommaListe(spuren)}.`] : [];
  if (eindeutig && hafer.length) {
    const andere = verdacht.filter((s) => !HAFER.test(s.text));
    return { ...antwort("normalhafer", `In der Zutatenliste steht: ${kommaListe(hafer)}.`, ...spurenHinweis,
      ...(andere.length ? [`Das kann auch auf Gluten hinweisen: ${kommaListe(andere)}.`] : []), ...(warnung ? [warnung] : [])), fund: true };
  }
  if (eindeutig && spuren.length && ausSpuren && lesbar) return { ...antwort("spuren", `Im Hinweis auf Spuren steht: ${kommaListe(spuren)}.`,
    abgeschnitten || gelesen.unvollstaendig || liste.includes("[…]") || sicherheit < 90 ? "Die Liste war nicht vollständig zu lesen. Prüfe sie auf der Packung." : "In den Zutaten selbst wurde kein Gluten gefunden.",
    ...(warnung ? [warnung] : [])), fund: true };
  if (warnung) return antwort("unklar", "Auf dem Foto steht kein Gluten, die Datenbank warnt aber.", warnung);
  if (spuren.length) return { ...fund(`Möglicherweise Spuren: ${kommaListe(spuren)}.`, ...(verdacht.length ? [`Das kann auch auf Gluten hinweisen: ${kommaListe(verdacht)}.`] : [])), nurSpuren: !verdacht.length && !davor };

  if (davor) return fund(`Außerhalb der Zutatenliste steht „${davor}“.`);

  // Ist das ganze Produkt als glutenfrei ausgewiesen, gilt das auch für Hafer und Weizenstärke darin.
  const hinweise = [];
  const haferHinweis = "Enthält Hafer. Auch glutenfreien Hafer vertragen nicht alle mit Zöliakie. Frag im Zweifel deinen Arzt.";
  if (freierHafer) hinweise.push("Beim Hafer in der Liste steht „glutenfrei“.", haferHinweis);
  if (angabe) {
    const istHafer = (s) => /ha[fv]er|ho[fv]er|\boats?\b|avoine|avena/i.test(s.text);
    const istStaerke = (s) => /weizenst[äa]rke|wheat starch/i.test(s.text);
    if (!freierHafer && moeglich.some(istHafer)) hinweise.push(haferHinweis);
    if (moeglich.some(istStaerke)) hinweise.push("Enthält Weizenstärke. Bei einer Weizenallergie ist das Produkt nicht geeignet.");
    // Ein verlesenes "glutenfrei" wie "glute" oder "glüten" ist kein Getreide
    const istVerlesen = (s) => /^gl[a-zäöü]t[a-zäöü]{1,2}$/i.test(s.text);
    for (const s of moeglich) if (istHafer(s) || istStaerke(s)) s.art = "frei"; else if (istVerlesen(s)) s.art = "";
    moeglich = moeglich.filter((s) => s.art === "moeglich");
  }
  if (moeglich.length) return fund(`Das kann auf Gluten hinweisen: ${kommaListe(moeglich)}.`);

  if (anfang < 0 && !keinWein && istWein(ganz)) return { ...antwort("wein", ...WEIN_GRUENDE), ohneListe: true };
  if (anfang < 0) return ohneListe("Auf dem Foto ist keine Zutatenliste zu erkennen.", ...findeNameGlutenfrei(ganz, gelesen.woerter), "Sie steht meist auf der Rückseite. Fotografiere sie ganz, ab dem Wort „Zutaten“.");
  if (!lesbar)
    return antwort("unklar", "Die Zutatenliste war schlecht zu lesen.", "Versuche es mit mehr Licht, geradem Blick und etwas Abstand.");
  // Nachfragen nur, wenn Wörter unsicher gelesen wurden, eine Zeile fehlt ("[…]") oder die Liste sehr kurz ist
  const unsichereWoerter = gelesen.woerter.some((w) => w.sicher < 75 && /[a-zäöüß]{4,}/i.test(w.text) && liste.includes(w.text));
  const unsicher = gelesen.unvollstaendig || abgeschnitten || unsichereWoerter || liste.includes("[…]") || sicherheit < 90
    || (bekannt < 3 && !(liste.trim().endsWith(".") && sicherheit >= 95 && bekannt >= langeWoerter.length - 1)); // "Zutaten: Mais, Salz." ist kurz, aber vollständig
  if (angabe) return antwort("packung", "In der gelesenen Liste steht kein Widerspruch dazu.",
    ...(unsicher && !bestaetigt ? ["Ein Teil der Liste war schwer zu lesen. Schau dort auf die Packung."] : []), ...hinweise);
  if (unsicher && !bestaetigt) return antwort("pruefen", "Auf dem Foto wurde kein Gluten gefunden. Ein Teil der Liste war aber schwer zu lesen.", ...hinweise);
  const herkunft = bestaetigt ? "Du hast den gelesenen Text mit der Packung verglichen." : "Der Text wurde automatisch gelesen.";
  if (freierHafer) return antwort("hafer", "Das „glutenfrei“ steht nur beim Hafer, nicht beim ganzen Produkt.", "Andere glutenhaltige Zutaten wurden nicht gefunden.", haferHinweis);
  return antwort("keine", "In der fotografierten Zutatenliste steht kein glutenhaltiges Getreide.", herkunft);
}

// Bewertet mehrere Lesedurchgänge desselben Fotos. Der vorsichtigste Fund zählt.
//   bestaetigt   der Nutzer hat den gelesenen Text mit der Packung verglichen
function bewerteFotos(durchgaenge, { warnung = null, bestaetigt = false, keinWein = false } = {}) {
  keinWein ||= durchgaenge.some((g) => KEIN_WEIN.test(glaette(g.text)));
  const angabe = durchgaenge.some((g) => findeAngabeGlutenfrei(g.text));
  const alle = durchgaenge.map((g) => ({ ...bewerteFoto(g, { warnung, bestaetigt, angabe, keinWein }), lesbar: leseSicherheit(g.woerter) }));
  alle.sort((a, b) => b.lesbar - a.lesbar);
  const suche = (pruefung) => alle.find(pruefung);
  const bestes = suche((e) => e.ergebnis !== "unklar") || alle[0];
  // Hinweise wie der auf Hafer sollen auch erscheinen, wenn nur ein Durchgang das Wort gelesen hat.
  if (bestes.ergebnis === "packung")
    bestes.gruende = [...new Set(alle.filter((e) => e.ergebnis === bestes.ergebnis).flatMap((e) => e.gruende))];
  return suche((e) => e.ergebnis === "gluten") || suche((e) => e.ergebnis === "normalhafer") || suche((e) => e.fund && e.ergebnis === "unklar" && !e.nurSpuren)
    || suche((e) => e.ergebnis === "spuren") || suche((e) => e.fund) || bestes;
}

// --- Mehrere Fotos derselben Zutatenliste ---

// Setzt zwei Lesungen zusammen, wenn das zweite Foto dort weitergeht, wo das erste aufhört.
// Mindestens drei Wörter hintereinander müssen auf beiden Fotos stehen, sonst könnte dazwischen etwas fehlen.
function setzeZusammen(oben, unten) {
  const roh = String(oben.text), start = findeListe(roh);
  if (start < 0) return null;
  const luecke = roh.indexOf("\n\n", start), bis = luecke < 0 ? roh.length : luecke;
  const zerlege = (text, ab = 0) => [...text.matchAll(/[a-zäöüß]{3,}/gi)].map((t) => ({ wort: t[0].toLowerCase(), ende: ab + t.index + t[0].length }));
  const a = zerlege(roh.slice(start, bis), start), b = zerlege(String(unten.text));
  // Die letzten Wörter des ersten Fotos sind oft angeschnitten, bis zu vier dürfen übrig bleiben
  for (let i = a.length - 1; i >= Math.max(2, a.length - 5); i--) for (let j = b.length - 1; j >= 2; j--) {
    if (![0, 1, 2].every((k) => a[i - k].wort === b[j - k].wort)) continue;
    const text = roh.slice(0, a[i].ende) + unten.text.slice(b[j].ende);
    return { text, woerter: [...oben.woerter, ...unten.woerter], liste: { unten: unten.liste?.unten, amRand: [...(oben.liste?.amRand ?? []), ...(unten.liste?.amRand ?? [])] } };
  }
  return null;
}

// Bewertet ein oder mehrere Fotos desselben Produkts. Ein Fund auf einem der Fotos zählt immer.
//   fotos   je Foto die Lesedurchgänge aus foto.js
function bewerteFotoReihe(fotos, optionen = {}) {
  if (fotos.length === 1) return bewerteFotos(fotos[0], optionen);
  optionen = { ...optionen, keinWein: fotos.flat().some((g) => KEIN_WEIN.test(glaette(g.text))) };
  let ganzes = fotos[0];
  for (const foto of fotos.slice(1)) {
    const paare = ganzes.flatMap((a) => foto.flatMap((b) => [setzeZusammen(a, b), setzeZusammen(b, a)])).filter(Boolean);
    ganzes = paare.length ? paare : foto;
  }
  const alle = [bewerteFotos(ganzes, optionen), ...[...fotos].reverse().map((f) => bewerteFotos(f, optionen))];
  const suche = (...arten) => alle.find((e) => arten.includes(e.ergebnis));
  return suche("gluten") || suche("normalhafer") || alle.find((e) => e.fund && e.ergebnis === "unklar" && !e.nurSpuren) || suche("spuren") || alle.find((e) => e.fund)
    || suche("keine", "packung", "hafer", "wein") || suche("pruefen") || alle[0];
}

// Lag es am Foto, dass kein klares Ergebnis herauskam? Dann sagt die App, was beim nächsten Foto besser geht.
function findeFotofehler(durchgaenge, { ergebnis, fund, ohneListe, abgeschnitten }) {
  if (!["unklar", "pruefen"].includes(ergebnis) || (fund && ergebnis === "unklar")) return null;
  const [erster] = durchgaenge, bester = erster.liste?.gefunden ? durchgaenge[durchgaenge.length - 1] : erster; // der zweite Blick zeigt die Liste genauer
  if (durchgaenge.ersatz) return null; // die Ersatz-Texterkennung misst das nicht
  const zuKlein = bester.liste?.schrift < 24;
  const unscharf = bester.liste?.schaerfe < 0.16 || (!erster.liste?.gefunden && erster.unlesbar >= 5);
  if (!glaette(erster.text)) return { titel: "Kein Text zu erkennen", rat: "Geh näher an die Zutatenliste heran und halte das Handy ruhig." };
  if (unscharf && zuKlein) return { titel: "Schrift zu klein", rat: "Geh näher heran, bis die Zutatenliste das Bild ausfüllt." };
  if (unscharf) return { titel: "Foto ist unscharf", rat: "Halte das Handy ruhig und tippe vor dem Auslösen auf die Zutatenliste. Zu nah wird es auch unscharf." };
  if (abgeschnitten === "seite") return { titel: "Liste abgeschnitten", rat: "Die Zutatenliste reicht bis an den Rand des Fotos. Fotografiere sie noch einmal in voller Breite." };
  if (abgeschnitten === "unten" && ergebnis === "pruefen") return { titel: "Liste abgeschnitten", rat: "Das Foto endet direkt unter der Liste, dort kann noch etwas stehen. Fotografiere den Rest und lass ein paar Zeilen doppelt mit drauf. Die App setzt beide Fotos zusammen." };
  // Ein Textblock voller Zutaten, aber ohne das Wort "Zutaten"
  const wieListe = (block) => (block.match(/,/g) || []).length >= 4 && zaehleBekannte(block) >= 5 && zaehleBekannte(block) >= 0.5 * (block.match(/[a-zäöüß]{4,}/gi) || []).length;
  if (ohneListe && erster.text.split(/\n\s*\n/).some((block) => wieListe(glaette(block))))
    return { titel: "Anfang der Liste fehlt", rat: "Fotografiere auch den Teil mit dem Wort „Zutaten“ und lass ein paar Zeilen doppelt mit drauf. Die App setzt beide Fotos zusammen." };
  return null;
}

const zaehleBekannte = (text) => (glaette(text).match(/[a-zäöüß]{4,}/gi) || []).filter((w) => BEKANNT.test(w)).length;

function leseSicherheit(woerter) {
  const lang = woerter.filter((w) => /[a-zäöüß]{4,}/i.test(w.text));
  return lang.length ? lang.reduce((s, w) => s + w.sicher, 0) / lang.length : 0;
}

if (typeof module !== "undefined") module.exports = { markiere, bewerteFoto, bewerteFotos, bewerteFotoReihe, findeFotofehler, findeAngabeGlutenfrei, glaette, klingtNachGetreide, leseSicherheit };
