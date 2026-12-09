# O leitor de código de barras (assets/leitor)

O que é: a leitura do código de barras pela câmera em Produto do código (C4, `app/comida/codigo.html`). O Safari do
iPhone e do iPad não tem o `BarcodeDetector` ligado (tecnico.md, seção 4, no `toada-sistema`), então o app usa uma
cópia do mesmo padrão em WebAssembly, servida daqui, do próprio site: nada vem de outro endereço na hora de ler, e a
imagem da câmera nunca sai do aparelho (DEC-184 do `toada-sistema`).

| Arquivo | De onde vem | Licença |
| --- | --- | --- |
| `barcode-detector.js` | `barcode-detector` 3.2.5 no npm, o `dist/iife/ponyfill.js` sem mudança | MIT (`LICENSE-barcode-detector.txt`) |
| `zxing_reader.wasm` | `zxing-wasm` 3.1.8 no npm, o `dist/reader/zxing_reader.wasm` sem mudança | MIT (`LICENSE-zxing-wasm.txt`); por dentro, o ZXing-C++, Apache-2.0 |

- O `barcode-detector.js` procuraria o `.wasm` no jsDelivr; o `comida.js` o aponta para a cópia daqui
  (`prepareZXingModule` com o `locateFile`). A versão do `.wasm` precisa ser a que o `barcode-detector.js` pede
  (`zxing-wasm@3.1.8` dentro dele).
- SHA-256 de conferência: `barcode-detector.js` `0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c`;
  `zxing_reader.wasm` `8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d`.
- Para trocar de versão: `npm pack barcode-detector@X zxing-wasm@Y`, copie os dois arquivos, confira a versão do
  `zxing-wasm` citada dentro do `barcode-detector.js`, troque as licenças e os SHA-256 e teste a leitura no iPhone.
