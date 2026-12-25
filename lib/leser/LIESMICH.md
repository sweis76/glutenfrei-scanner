- `zeilen.onnx`, `zeichen.onnx`: PP-OCRv6 (small) von PaddleOCR, Apache-Lizenz 2.0, aus dem Paket rapidocr 3.10.1.
  Verändert mit `werkzeug/modelle-verkleinern.py`: Gewichte als 8-Bit-Zahlen, nur lateinische Zeichen. Dadurch 6 statt 31 MB.
- `ort.wasm.bundle.min.mjs`, `ort-wasm-simd-threaded.wasm`: ONNX Runtime Web 1.31.1, MIT-Lizenz (Copyright Microsoft Corporation).
