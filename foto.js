// Liest Text von einem Foto. Alles läuft auf dem Gerät, das Foto wird nirgends hochgeladen.
// Die Texterkennung (Tesseract) liegt im Ordner lib/texterkennung und wird erst bei Bedarf geladen.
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

// Liest das Foto zweimal auf verschiedene Weise. Das findet Wörter, die ein Durchgang übersieht.
// Gibt eine Liste von { text, woerter } zurück, sicher ist die Lesesicherheit von 0 bis 100.
async function leseText(datei) {
  const leser = await ladeTextleser();
  for (const drehung of [0, 90, 270, 180]) {
    const flaeche = await fotoZuFlaeche(datei, 2400, drehung);
    const erster = await erkenne(leser, flaeche, "3");       // Seite automatisch aufteilen
    const zweiter = await erkenne(leser, gleicheLichtAus(flaeche), "6"); // als ein Textblock, ohne Schatten
    const beide = [erster, zweiter];
    // Liegt die Schrift quer, ist kaum etwas lesbar. Dann das Foto drehen und neu versuchen.
    if (drehung === 180 || beide.some((g) => zaehleBekannte(g.text) >= 3)) return beide;
  }
}
