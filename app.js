// Ablauf der App: Kamera -> Barcode -> Abfrage bei Open Food Facts -> Anzeige.
// Die Entscheidung über das Ergebnis steht in regeln.js.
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
  el("video").hidden = el("stopp").hidden = true;
  el("start").hidden = false;
}

async function starteKamera() {
  const meiner = ++durchgang;
  stoppeKamera();
  el("ergebnis").hidden = true;
  el("scanner").hidden = false;
  if (!navigator.mediaDevices?.getUserMedia) return melde("Dieser Browser gibt die Kamera nicht frei. Bitte tippe die Nummer ein.");
  el("start").hidden = true;
  melde("Kamera startet …");
  try {
    const strom = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (meiner !== durchgang) return strom.getTracks().forEach((spur) => spur.stop());
    kamera = strom;
    el("video").srcObject = strom;
    el("video").hidden = el("stopp").hidden = false;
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

// Fotos sind groß. Der Browser öffnet sie, wir verkleinern sie und lesen dann den Barcode.
async function fotoZuBild(datei) {
  const bild = await createImageBitmap(datei);
  const faktor = Math.min(1, 2000 / Math.max(bild.width, bild.height));
  const flaeche = document.createElement("canvas");
  flaeche.width = Math.round(bild.width * faktor);
  flaeche.height = Math.round(bild.height * faktor);
  const stift = flaeche.getContext("2d");
  stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
  bild.close();
  return stift.getImageData(0, 0, flaeche.width, flaeche.height);
}

async function pruefe(nummer) {
  const meiner = ++durchgang;
  stoppeKamera();
  el("ergebnis").hidden = true;
  el("scanner").hidden = false;
  melde(`Suche ${nummer} …`);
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
  if (meiner === durchgang) zeige(ausgang, nummer);
}

const TEXTE = {
  glutenfrei: ["✓", "Laut Angaben glutenfrei", "Vergleiche trotzdem mit der Packung."],
  gluten: ["✕", "Enthält Gluten", "Laut den eingetragenen Angaben."],
  keine: ["i", "Keine glutenhaltigen Zutaten gefunden", "Nicht als glutenfrei bestätigt. Spuren sind möglich, bitte Packung prüfen."],
  frage: ["?", "Ist es dieses Produkt?", "Vergleiche Name und Marke mit der Packung."],
  unklar: ["?", "Unklar", "Bitte Packung prüfen."],
  fehler: ["!", "Keine Antwort", "Es gibt noch kein Ergebnis."],
};

function zeige({ ergebnis, gruende, produkt }, nummer) {
  const [zeichen, titel, rat] = TEXTE[ergebnis];
  melde("");
  el("scanner").hidden = true;
  el("ergebnis").className = ergebnis;
  el("zeichen").textContent = zeichen;
  el("titel").textContent = titel;
  // Bei "unklar" steht der wichtigste Grund gleich oben.
  el("rat").textContent = ergebnis === "unklar" ? `${gruende[0]} ${rat}` : rat;
  if (ergebnis === "unklar") gruende = gruende.slice(1);
  el("rueckfrage").hidden = ergebnis !== "frage";
  el("nochmal").hidden = ergebnis === "frage";
  el("ja").onclick = () => zeige({ ...bewerte(produkt, nummer, true), produkt }, nummer);
  el("nein").onclick = () => zeige({ ergebnis: "unklar", gruende: ["Die Datenbank kennt unter dieser Nummer nur ein anderes Produkt."] }, nummer);
  // textContent zeigt fremde Daten immer als reinen Text an, nie als Programmcode.
  const marke = Array.isArray(produkt?.brands) ? produkt.brands.join(", ") : produkt?.brands;
  const name = [produkt?.product_name_de || produkt?.product_name, marke, produkt?.quantity].filter(Boolean).join(", ");
  el("produkt").textContent = name || `Barcode ${nummer}`;
  el("gruende").replaceChildren(...gruende.map((grund) => {
    const punkt = document.createElement("li");
    punkt.textContent = grund;
    return punkt;
  }));
  const zeit = Number(produkt?.last_modified_t);
  el("stand").textContent = zeit ? `Barcode ${nummer}. Eintrag zuletzt geändert am ${new Date(zeit * 1000).toLocaleDateString("de-DE")}.` : "";
  el("quelle").href = `https://world.openfoodfacts.org/product/${nummer}`;
  el("quelle").hidden = !produkt;
  el("ergebnis").hidden = false;
  el("ergebnis").focus();
  scrollTo(0, 0);
}

el("start").addEventListener("click", starteKamera);
el("nochmal").addEventListener("click", starteKamera);
el("stopp").addEventListener("click", () => { durchgang++; stoppeKamera(); melde(""); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && kamera) { durchgang++; stoppeKamera(); melde("Kamera wurde ausgeschaltet."); }
});
function eingabeFehler(text) {
  durchgang++;
  stoppeKamera();
  el("ergebnis").hidden = true;
  el("scanner").hidden = false;
  melde(text);
  scrollTo(0, 0);
}
el("formular").addEventListener("submit", (ereignis) => {
  ereignis.preventDefault();
  const nummer = pruefeBarcode(el("nummer").value);
  if (!nummer) return eingabeFehler("Diese Nummer stimmt nicht. Bitte prüfe die Ziffern. Es müssen 8, 12 oder 13 sein.");
  el("nummer").blur();
  el("nummer").value = "";
  pruefe(nummer);
});
el("foto").addEventListener("change", async () => {
  const datei = el("foto").files[0];
  el("foto").value = "";
  if (!datei) return;
  eingabeFehler("Foto wird gelesen …");
  const meiner = durchgang;
  const nummer = await fotoZuBild(datei).then(leseBarcode).catch(() => null);
  if (meiner !== durchgang) return;
  if (nummer) pruefe(nummer);
  else melde("Auf dem Foto war kein Barcode zu erkennen. Versuche es näher und schärfer oder tippe die Nummer ein.");
});
