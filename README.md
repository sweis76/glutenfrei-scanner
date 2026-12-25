# Luna’s Glutenfrei Scanner

Kleine Web-App: Barcode scannen, Produkt bei Open Food Facts nachschlagen, Ergebnis anzeigen.

| Datei | Aufgabe |
|---|---|
| `index.html` | Aufbau der Seite: Knöpfe, Felder, Texte |
| `style.css` | Aussehen: Farben, Abstände, Schrift |
| `regeln.js` | Entscheidet zwischen „laut Angaben glutenfrei“, „keine glutenhaltigen Zutaten gefunden“, „enthält Gluten“ und „unklar“ |
| `app.js` | Ablauf: Kamera, Abfrage, Anzeige |
| `lib/` | Fertige Barcode-Erkennung (zxing-wasm 3.1.9, MIT-Lizenz) |

Die Seite braucht nur einen Webserver mit HTTPS. Ohne HTTPS gibt das iPhone die Kamera nicht frei.
Ein Doppelklick auf `index.html` reicht deshalb nicht.

Produktdaten: Open Food Facts, Lizenz ODbL.

Regeln testen (mit installiertem Node.js): `node --test test/regeln.test.js`
