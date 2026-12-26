# Luna’s Glutenfrei Scanner

Kleine Web-App: Zutatenliste fotografieren oder Barcode scannen (Abfrage bei Open Food Facts), Ergebnis anzeigen.

| Datei | Aufgabe |
|---|---|
| `index.html` | Aufbau der Seite: Knöpfe, Felder, Texte |
| `style.css` | Aussehen: Farben, Abstände, Schrift |
| `regeln.js` | Entscheidet zwischen „laut Angaben glutenfrei“, „keine glutenhaltigen Zutaten gefunden“, „enthält Gluten“ und „unklar“ |
| `zutaten.js` | Markiert glutenhaltige Stoffe und bewertet Fotos von Zutatenlisten |
| `foto.js` | Bereitet Fotos vor und startet die Texterkennung auf dem Gerät |
| `textleser.js` | Texterkennung: findet Zeilen, liest sie und ordnet sie zu Blöcken |
| `app.js` | Ablauf: Kamera, Abfrage, Anzeige |
| `lib/` | Fertige Barcode-Erkennung (zxing-wasm 3.1.9, MIT-Lizenz) , Texterkennung (`lib/leser`: PP-OCRv6 mit ONNX Runtime) und Ersatz für ältere Geräte (`lib/texterkennung`: Tesseract.js 7.0.0) |

Die Seite braucht nur einen Webserver mit HTTPS. Ohne HTTPS gibt das iPhone die Kamera nicht frei.
Ein Doppelklick auf `index.html` reicht deshalb nicht.

Produktdaten: Open Food Facts, Lizenz ODbL.

Regeln testen (mit installiertem Node.js): `node --test test/*.test.js`
