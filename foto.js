// Liest Text von einem Foto. Alles läuft auf dem Gerät, das Foto wird nirgends hochgeladen.
// Hauptweg: textleser.js (PP-OCRv6). Startet er auf einem Gerät nicht, springt die ältere Texterkennung ein
// (Tesseract, Ordner lib/texterkennung). Beide werden erst bei Bedarf geladen.
let leserProzess = null;

function starteLeser() {
  leserProzess ??= new Promise((fertig, fehler) => {
    const prozess = new Worker("textleser.js?v=18", { type: "module" });
    const aus = (grund) => { prozess.terminate(); leserProzess = null; fehler(new Error(grund)); };
    prozess.onerror = (e) => aus(e.message || "Texterkennung nicht gestartet");
    prozess.onmessage = ({ data }) => data.bereit ? fertig(prozess) : aus(data.fehler);
  });
  leserProzess.catch(() => {});
  return leserProzess;
}

function beendeLeser() {
  leserProzess?.then((prozess) => prozess.terminate(), () => {});
  leserProzess = null;
}

const bildpunkte = (flaeche) => ({
  daten: flaeche.getContext("2d").getImageData(0, 0, flaeche.width, flaeche.height).data, breite: flaeche.width, hoehe: flaeche.height,
});

// Schickt einen Ausschnitt des Fotos an die Texterkennung. Sie braucht zwei Größen: klein zum Finden der Zeilen, groß zum Lesen.
function leseAusschnitt(prozess, bild, { links, oben, rechts, unten }, melde) {
  const x = links * bild.width, y = oben * bild.height, b = (rechts - links) * bild.width, h = (unten - oben) * bild.height;
  const male = (laengste, hoechstens, raster) => {
    const faktor = Math.min(hoechstens, laengste / Math.max(b, h)), flaeche = document.createElement("canvas");
    flaeche.width = Math.max(32, Math.round((b * faktor) / raster) * raster);
    flaeche.height = Math.max(32, Math.round((h * faktor) / raster) * raster);
    const stift = flaeche.getContext("2d", { willReadFrequently: true });
    stift.imageSmoothingQuality = "high";
    stift.drawImage(bild, x, y, b, h, 0, 0, flaeche.width, flaeche.height);
    const punkte = bildpunkte(flaeche);
    flaeche.width = 0; // Speicher freigeben, das iPhone hat für Bilder nur wenig
    return punkte;
  };
  const auftrag = { gross: male(2400, 1, 1), klein: male(1280, 2, 32) };
  const verkleinert = auftrag.gross.breite / b;
  return mitZeitgrenze(new Promise((fertig, fehler) => {
    prozess.onerror = (e) => fehler(new Error(e.message || "Texterkennung abgebrochen"));
    prozess.onmessage = ({ data }) => data.fortschritt ? melde(data.fortschritt) : data.ergebnis ? fertig(data.ergebnis) : fehler(new Error(data.fehler));
    prozess.postMessage(auftrag, [auftrag.gross.daten.buffer, auftrag.klein.daten.buffer]);
  }), 60).then((ergebnis) => {
    if (ergebnis.liste) ergebnis.liste.schrift /= verkleinert; // Schriftgröße auf dem Originalfoto
    return ergebnis;
  });
}

// Liest erst das ganze Foto. War die Zutatenliste nicht ganz sicher zu lesen, wird sie herangezoomt und noch einmal gelesen.
async function leseMitNeuemLeser(datei, melde) {
  melde({ text: "Texterkennung wird geladen …", anteil: 0.03 });
  const prozess = await mitZeitgrenze(starteLeser(), 90);
  const bild = await createImageBitmap(datei);
  // Der Balken teilt sich auf: ganzes Foto bis 75 %, der genaue Blick auf die Liste den Rest
  const schritt = (text, von, bis) => ({ zeile, zeilen, anteil }) => melde({ text, zeile, zeilen, anteil: von + (bis - von) * anteil });
  melde({ text: "Textzeilen werden gesucht …", anteil: 0.08 });
  try {
    const ganzes = await leseAusschnitt(prozess, bild, { links: 0, oben: 0, rechts: 1, unten: 1 }, schritt("Text wird gelesen …", 0.15, 0.75));
    const bereich = ganzes.liste;
    if (!bereich || bereich.klar) return [ganzes];
    const anteil = Math.max((bereich.rechts - bereich.links) * bild.width, (bereich.unten - bereich.oben) * bild.height) / Math.max(bild.width, bild.height);
    if (anteil > 0.8) return [ganzes]; // schon groß genug, Zoomen bringt nichts
    melde({ text: "Zutatenliste wird genauer gelesen …", anteil: 0.78 });
    const nah = await leseAusschnitt(prozess, bild, bereich, schritt("Zutatenliste wird genauer gelesen …", 0.8, 1)).catch(() => null);
    return nah?.text ? [ganzes, { ...nah, nah: true }] : [ganzes];
  } finally {
    bild.close();
  }
}

// Gibt eine Liste von { text, woerter } zurück, sicher ist die Lesesicherheit von 0 bis 100.
//   melde   bekommt den Fortschritt: { text, anteil (0 bis 1, ohne Angabe unbekannt), zeile, zeilen }
let brichAb = null; // bricht das laufende Lesen ab
function brichLesenAb() {
  beendeLeser();
  brichAb?.();
}
async function leseText(datei, melde = () => {}) {
  let abgebrochen = false;
  const abbruch = new Promise((_, fehler) => { brichAb = () => { abgebrochen = true; fehler(new Error("abgebrochen")); }; });
  try {
    return await Promise.race([leseMitNeuemLeser(datei, (stand) => { if (!abgebrochen) melde(stand); }), abbruch]);
  } catch (fehler) {
    if (abgebrochen) throw fehler;
    melde({ text: "Zweiter Versuch, das dauert etwas länger …" });
    console.warn("Ersatz-Texterkennung:", fehler.message);
    beendeLeser();
    const gelesen = await leseTextErsatz(datei);
    gelesen.ersatz = true;
    return gelesen;
  }
}

// --- Ersatz: Tesseract ---

let textleser = null;

function ladeTextleser() {
  textleser ??= (async () => {
    if (!globalThis.Tesseract) await new Promise((fertig, fehler) => {
      const skript = document.createElement("script");
      skript.src = "lib/texterkennung/tesseract.min.js";
      skript.onload = fertig;
      skript.onerror = () => fehler(new Error("Texterkennung nicht geladen"));
      document.head.append(skript);
    });
    const ordner = new URL("lib/texterkennung", document.baseURI).href;
    const leser = await Tesseract.createWorker("deu", 1, {
      workerPath: ordner + "/worker.min.js", corePath: ordner, langPath: ordner,
      workerBlobURL: false, cacheMethod: "none",
    });
    await leser.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "0" });
    return leser;
  })();
  textleser.catch(() => { textleser = null; }); // beim nächsten Mal neu versuchen
  return textleser;
}

// Verkleinert ein Foto und dreht es bei Bedarf um 90, 180 oder 270 Grad.
async function fotoZuFlaeche(datei, laengste, drehung = 0) {
  const bild = await createImageBitmap(datei);
  const faktor = Math.min(1, laengste / Math.max(bild.width, bild.height));
  const b = Math.round(bild.width * faktor), h = Math.round(bild.height * faktor);
  const quer = drehung % 180 !== 0;
  const flaeche = document.createElement("canvas");
  flaeche.width = quer ? h : b;
  flaeche.height = quer ? b : h;
  const stift = flaeche.getContext("2d", { willReadFrequently: true });
  stift.translate(flaeche.width / 2, flaeche.height / 2);
  stift.rotate((drehung * Math.PI) / 180);
  stift.drawImage(bild, -b / 2, -h / 2, b, h);
  bild.close();
  return flaeche;
}

// Gleicht Schatten und Glanz aus: Jeder Punkt wird mit der Helligkeit seiner Umgebung verglichen.
function gleicheLichtAus(flaeche) {
  const { width: b, height: h } = flaeche;
  const stift = flaeche.getContext("2d", { willReadFrequently: true });
  const klein = document.createElement("canvas");
  klein.width = Math.max(1, Math.round(b / 40));
  klein.height = Math.max(1, Math.round(h / 40));
  klein.getContext("2d").drawImage(flaeche, 0, 0, klein.width, klein.height);
  const umgebung = document.createElement("canvas");
  umgebung.width = b;
  umgebung.height = h;
  const stift2 = umgebung.getContext("2d", { willReadFrequently: true });
  stift2.drawImage(klein, 0, 0, b, h);
  const bild = stift.getImageData(0, 0, b, h), p = bild.data, u = stift2.getImageData(0, 0, b, h).data;
  for (let i = 0; i < p.length; i += 4) {
    const hell = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
    const mittel = u[i] * 0.3 + u[i + 1] * 0.59 + u[i + 2] * 0.11;
    p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, 128 + (hell - mittel) * 1.6));
  }
  stift.putImageData(bild, 0, 0);
  return flaeche;
}

async function erkenne(leser, flaeche, aufteilung) {
  await leser.setParameters({ tessedit_pageseg_mode: aufteilung });
  const { data } = await leser.recognize(flaeche, {}, { text: true, blocks: true });
  const woerter = (data.blocks || []).flatMap((block) => block.paragraphs)
    .flatMap((absatz) => absatz.lines).flatMap((zeile) => zeile.words)
    .map((wort) => ({ text: wort.text, sicher: wort.confidence }));
  return { text: data.text, woerter };
}

const mitZeitgrenze = (arbeit, sekunden) => Promise.race([
  arbeit, new Promise((_, fehler) => setTimeout(() => fehler(new Error("Zeit abgelaufen")), sekunden * 1000)),
]);

// Bricht eine Texterkennung ab, die zu lange dauert. Beim nächsten Foto startet sie neu.
async function beendeTextleser() {
  const alter = textleser;
  textleser = null;
  await (await alter?.catch(() => null))?.terminate();
}

// Liest das Foto zweimal auf verschiedene Weise. Das findet Wörter, die ein Durchgang übersieht.
async function leseTextErsatz(datei) {
  const leser = await mitZeitgrenze(ladeTextleser(), 60);
  let erster = null;
  try {
    let drehung = 0;
    erster = await mitZeitgrenze(fotoZuFlaeche(datei, 2400).then((f) => erkenne(leser, f, "3")), 25);
    if (zaehleBekannte(erster.text) < 3) {
      // Kaum lesbar: Vielleicht liegt die Schrift quer oder kopf. Mit kleinem Bild schnell ausprobieren.
      let meiste = 2;
      for (const versuch of [90, 270, 180]) {
        const probe = await mitZeitgrenze(fotoZuFlaeche(datei, 1600, versuch).then((f) => erkenne(leser, f, "3")), 10);
        const anzahl = zaehleBekannte(probe.text);
        if (anzahl > meiste) { meiste = anzahl; drehung = versuch; erster = probe; }
      }
      if (drehung) erster = await mitZeitgrenze(fotoZuFlaeche(datei, 2400, drehung).then((f) => erkenne(leser, f, "3")), 25);
    }
    // Zweiter Durchgang als ein Textblock und ohne Schatten. War bisher nichts lesbar, nur kurz versuchen.
    const lesbar = zaehleBekannte(erster.text) >= 3;
    const flaeche = gleicheLichtAus(await fotoZuFlaeche(datei, lesbar ? 2200 : 1800, drehung));
    return [erster, await mitZeitgrenze(erkenne(leser, flaeche, "6"), lesbar ? 20 : 5)];
  } catch (fehler) {
    await beendeTextleser();
    if (erster) return [erster];
    throw fehler;
  }
}
