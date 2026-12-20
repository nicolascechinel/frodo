/* Roda o Tesseract (reconhecimento de texto) fora da tela principal, para o celular não travar.
   A imagem é lida aqui mesmo, no aparelho. */
const BASE = location.href.replace(/[^/]*$/, '');
const temSimd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
importScripts(`${BASE}tesseract-core-${temSimd ? 'simd-' : ''}lstm.js`);
/* são uns 5 MB: baixa na primeira nota e depois usa a cópia guardada no aparelho */
const pegar = async nome => {
  const c = await caches.open('leitor-de-notas-1').catch(() => null), velho = await c?.match(BASE + nome).catch(() => null); if (velho) return velho.arrayBuffer();
  const r = await fetch(BASE + nome); if (!r.ok) throw Error('não consegui baixar o leitor'); c?.put(BASE + nome, r.clone()).catch(() => {}); return r.arrayBuffer();
};
const pronto = (async () => {
  const [wasm, modelo] = await Promise.all([pegar(`tesseract-core-${temSimd ? 'simd-' : ''}lstm.wasm`), pegar('por.traineddata')]);
  const m = await TesseractCore({ wasmBinary: new Uint8Array(wasm), locateFile: f => BASE + f, print: () => {}, printErr: () => {} });
  m.FS.writeFile('por.traineddata', new Uint8Array(modelo));
  const api = new m.TessBaseAPI();
  if (api.Init(null, 'por', 1)) throw Error('o leitor não abriu');
  return { m, api };
})();
pronto.catch(() => {});
let fila = Promise.resolve();
onmessage = ({ data: { id, imagem, modo } }) => {
  fila = fila.then(async () => {
    try {
      const { m, api } = await pronto;
      m.FS.writeFile('/input', new Uint8Array(imagem));
      api.SetPageSegMode(modo || 3);
      api.SetImageFile();
      const tsv = api.GetTSVText(0);
      api.Clear();
      postMessage({ id, tsv });
    } catch (e) { postMessage({ id, erro: String(e?.message || e) }); }
  });
};
