/* =====================================================================
   Lê nota fiscal, cupom, recibo e comprovante de Pix no próprio aparelho.
   PDF com texto é lido direto. Foto e PDF escaneado passam pelo Tesseract,
   que fica na pasta lib. Nada é enviado para lugar nenhum.
   Devolve o que achou (valor, data, tipo, o que foi pago, quem emitiu) e
   onde estão os dados pessoais, para o site já sugerir as tarjas.
   ===================================================================== */
const BASE = new URL('lib/', import.meta.url).href;
const limpo = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* ---------- 1. da foto para o texto ---------- */
let leitor, conta = 0; const espera = new Map();
const abrirLeitor = () => leitor ||= (() => {
  const w = new Worker(BASE + 'leitor.js');
  w.onmessage = ({ data }) => { const p = espera.get(data.id); espera.delete(data.id); data.erro ? p?.[1](Error(data.erro)) : p?.[0](data.tsv); };
  w.onerror = () => { for (const p of espera.values()) p[1](Error('o leitor não abriu')); espera.clear(); w.terminate(); leitor = null; };
  return w;
})();
let vez = 0;
const palavrasDoTsv = tsv => (vez++,  tsv.split('\n').map(r => r.split('\t')).filter(c => c[0] === '5' && c[11]?.trim()).map(c => ({ t: c[11].trim(), x0: +c[6], y0: +c[7], x1: +c[6] + +c[8], y1: +c[7] + +c[9], c: +c[10], k: vez + '.' + c.slice(1, 5).join('.') })));
const reconhecer = (imagem, modo) => new Promise((ok, nao) => { const id = ++conta; espera.set(id, [t => ok(palavrasDoTsv(t)), nao]); abrirLeitor().postMessage({ id, imagem, modo }); });

const novaTela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const soltar = (...l) => { for (const c of l) if (c) c.width = c.height = 0; };          // devolve a memória já: celular tem pouca
const reduzir = (t, max) => { const k = Math.min(1, max / Math.max(t.width, t.height)), c = novaTela(t.width * k, t.height * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, c.width, c.height); return c; };
/* gira de 90 em 90 graus, no sentido do relógio */
export const girar = (t, q) => { if (!q) return t; const r = q % 2, c = novaTela(r ? t.height : t.width, r ? t.width : t.height), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(q * Math.PI / 2); x.drawImage(t, -t.width / 2, -t.height / 2); x.setTransform(1, 0, 0, 1, 0, 0); return c; };

/* tira sombra e cor: divide a foto pela luz do papel em volta de cada ponto. Devolve um PGM, que o leitor abre direto.
   Com clara = [x0, x1] faz o contrário: entre essas duas margens, só fica a letra clara em fundo escuro, como na faixa colorida do comprovante do banco */
const clarear = (tela, clara) => {
  const L = tela.width, A = tela.height, l = Math.max(8, Math.round(L / 28)), a = Math.max(8, Math.round(A / 28)), p = tela.getContext('2d').getImageData(0, 0, L, A).data;
  const topo = new TextEncoder().encode(`P5\n${L} ${A}\n255\n`), arq = new Uint8ClampedArray(topo.length + L * A), g = arq.subarray(topo.length); arq.set(topo); for (let i = 0, j = 0; i < p.length; i += 4, j++) g[j] = p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11;
  const luz = new Float32Array(l * a), meio = new Float32Array(l * a), h = new Uint16Array(256);      // luz do papel: 85% mais claro de cada quadradinho
  for (let y = 0; y < a; y++) for (let x = 0; x < l; x++) { h.fill(0); let n = 0; const y0 = Math.floor(y * A / a), y1 = Math.floor((y + 1) * A / a), x0 = Math.floor(x * L / l), x1 = Math.floor((x + 1) * L / l);
    for (let v = y0; v < y1; v += 2) for (let u = x0; u < x1; u += 2) { h[g[v * L + u]]++; n++; } const corte = f => { let s = 0, k = 255; while (k > 0 && (s += h[k]) < n * f) k--; return k; }; luz[y * l + x] = Math.max(corte(clara ? .75 : .15), 24); meio[y * l + x] = corte(.5); }
  let escuro; if (clara) { const o = luz.slice(), viz = (m, x, y, dx, dy) => { const r = []; for (let v = Math.max(0, y - dy); v <= Math.min(a - 1, y + dy); v++) for (let u = Math.max(0, x - dx); u <= Math.min(l - 1, x + dx); u++) r.push(m[v * l + u]); return r.sort((p, q) => p - q); }, papel = Float32Array.from(meio).sort()[Math.floor(l * a * .9)];
    escuro = Uint8Array.from(meio, (_, i) => { const r = viz(meio, i % l, i / l | 0, 4, 2); return r[r.length >> 1] < papel * .62 ? 1 : 0; }); for (let i = 0; i < l * a; i++) luz[i] = viz(o, i % l, i / l | 0, 2, 1)[0]; }   // o miolo de um número grande é todo claro: usa a cor do vizinho
  for (let y = 0, j = 0; y < A; y++) { const fy = Math.min(a - 1.001, Math.max(0, (y + .5) * a / A - .5)), yi = fy | 0, ty = fy - yi; for (let x = 0; x < L; x++, j++) { const fx = Math.min(l - 1.001, Math.max(0, (x + .5) * l / L - .5)), xi = fx | 0, tx = fx - xi, k = yi * l + xi;
    const v = g[j] / ((luz[k] * (1 - tx) + luz[k + 1] * tx) * (1 - ty) + (luz[k + l] * (1 - tx) + luz[k + l + 1] * tx) * ty); g[j] = !clara ? v * 262 : x < clara[0] || x > clara[1] || !escuro[Math.min(a - 1, y * a / A | 0) * l + Math.min(l - 1, x * l / L | 0)] ? 255 : 255 - Math.max(0, v - 1.15) * 300; } }
  return new Uint8Array(arq.buffer);
};

/* apaga os fios da tabela, que atrapalham a leitura: traços bem mais compridos que qualquer letra */
const semFios = (im, T) => {
  let i = 0, n = 0; while (n < 3) if (im[i++] === 10) n++; const [L, A] = new TextDecoder().decode(im.subarray(3, i)).split(/\s/).map(Number), g = im.subarray(i), fio = new Uint8Array(L * A), H = Math.round(T * 5), V = Math.round(T * 4.5);
  for (let y = 0; y < A; y++) for (let x = 0, k = y * L; x < L;) { if (g[k + x] > 150) { x++; continue; } let f = x; while (f < L && g[k + f] <= 150) f++; if (f - x > H) fio.fill(1, k + x, k + f); x = f; }
  for (let x = 0; x < L; x++) for (let y = 0; y < A;) { if (g[y * L + x] > 150) { y++; continue; } let f = y; while (f < A && g[f * L + x] <= 150) f++; if (f - y > V) for (let q = y; q < f; q++) fio[q * L + x] = 2; y = f; }
  for (let k = L * 2; k < L * (A - 2); k++) if (fio[k] === 1) for (const d of [-2 * L, -L, 0, L, 2 * L]) { if (g[k + d] < 255 && (d === 0 || Math.abs(d) === L || g[k + d] > 60)) g[k + d] = 255; } else if (fio[k] === 2) for (const d of [-2, -1, 0, 1, 2]) if (Math.abs(d) < 2 || g[k + d] > 60) g[k + d] = 255;
  return im;
};
/* acha QR code (os três quadrados dos cantos) e código de barras (riscos em pé, iguais de uma altura para a outra), e apaga da imagem para não atrapalhar a leitura */
const acharCodigos = im => {
  let i = 0, n = 0; while (n < 3) if (im[i++] === 10) n++; const [L, A] = new TextDecoder().decode(im.subarray(3, i)).split(/\s/).map(Number), g = im.subarray(i), r = [], apagar = [];
  const bate = w => { const m = (w[0] + w[1] + w[2] + w[3] + w[4]) / 7; return m >= 1.6 && [1, 1, 3, 1, 1].every((q, j) => Math.abs(w[j] - q * m) < (q === 3 ? 1.1 : .62) * m) ? m : 0; };
  for (const limiar of [140, 195]) {                                                     // tinta firme e tinta desbotada
    const esc = (x, y) => x >= 0 && y >= 0 && x < L && y < A && g[y * L + x] < limiar, olhos = [], trios = [];
    const coluna = (x, y, lim) => { const w = [0, 0, 0, 0, 0], anda = (s, k) => { for (const j of s > 0 ? [2, 3, 4] : [2, 1, 0]) { const ate = k + lim; while (k < ate && esc(x, y + s * k) === (j % 2 === 0)) { k++; w[j]++; } } return k; }, a = anda(-1, 0), b = anda(1, 1); return [bate(w), (b - w[4] - w[3] - a + w[0] + w[1]) / 2]; };   // parte do meio do quadrado e mede as cinco faixas na vertical
    for (let y = 0; y < A; y += 2) { const w = []; let cor = false, ini = 0; for (let x = 0; x <= L; x++) { const e = x < L && g[y * L + x] < limiar; if (e === cor && x < L) continue; w.push(x - ini); if (w.length > 5) w.shift(); ini = x;
      if (cor && w.length === 5) { const m = bate(w); if (m) { const cx = Math.round(x - w[4] - w[3] - w[2] / 2), [mv, dy] = coluna(cx, y, m * 5); if (mv && Math.max(m, mv) < Math.min(m, mv) * 1.7) { const cy = y + dy, o = olhos.find(o => Math.hypot(o.x - cx, o.y - cy) < m * 3); if (o) { o.n++; o.x += (cx - o.x) / o.n; o.y += (cy - o.y) / o.n; o.m += (m - o.m) / o.n; } else olhos.push({ x: cx, y: cy, m, n: 1 }); } } } cor = e; } }
    const bons = olhos.filter(o => o.n > 1).slice(0, 40);
    for (const c of bons) for (const a of bons) for (const b of bons) { if (a === c || b === c || a === b) continue; const ux = a.x - c.x, uy = a.y - c.y, vx = b.x - c.x, vy = b.y - c.y, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy), m = (a.m + b.m + c.m) / 3;
      if (ux * vy - uy * vx <= 0 || Math.max(a.m, b.m, c.m) > Math.min(a.m, b.m, c.m) * 1.8 || Math.max(u, v) > Math.min(u, v) * 1.3 || Math.abs(ux * vx + uy * vy) > u * v * .3 || u < m * 11 || u > m * 180) continue;
      const canto = (s, t) => [c.x + ux * s + vx * t, c.y + uy * s + vy * t], quadro = z => { const f = m * z / u, h = m * z / v; return [canto(-f, -h), canto(1 + f, -h), canto(1 + f, 1 + h), canto(-f, 1 + h)]; }, ms = [a.m, b.m, c.m];
      trios.push([Math.abs(u - v) / Math.max(u, v) + Math.abs(ux * vx + uy * vy) / (u * v) + (Math.max(...ms) - Math.min(...ms)) / m - Math.min(a.n, b.n, c.n) * .02, quadro(5), quadro(3.7)]); }
    for (const [, q, justo] of trios.sort((a, b) => a[0] - b[0])) { const x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2; if (!r.some(o => x > Math.min(o[0][0], o[3][0]) && x < Math.max(o[1][0], o[2][0]) && y > Math.min(o[0][1], o[1][1]) && y < Math.max(o[2][1], o[3][1]))) { r.push(q); apagar.push(justo); } }
    if (r.length) break;
  }
  const J = 320, passo = 8, marcas = [], blocos = [];
  for (let y = 4; y < A - 20; y += passo) { let ini = -1; for (let x0 = 0; x0 + J < L; x0 += 40) { let d = 0, tr = 0; for (let x = x0 + 1; x < x0 + J; x++) { const k = y * L + x, e = g[k] < 140; if (e !== (g[k - 1] < 140)) tr++; if (e !== (g[k + 5 * L] < 140)) d++; if (e !== (g[k + 10 * L] < 140)) d++; } const sim = tr > 34 && d < J * 2 * .13; if (sim && ini < 0) ini = x0; if (ini >= 0 && (!sim || x0 + 40 + J >= L)) { marcas.push([ini, y, sim ? x0 + J : x0 - 40 + J]); ini = -1; } } }
  for (const [x0, y, x1] of marcas) { const b = blocos.find(b => y - b[3] <= passo * 2 && x0 < b[2] && x1 > b[0]); if (b) { b[0] = Math.min(b[0], x0); b[2] = Math.max(b[2], x1); b[3] = y; } else blocos.push([x0, y, x1, y]); }
  for (const b of blocos) { let [x0, y0, x1, y1] = b; if (y1 - y0 < 40 || r.some(q => q[0][0] < x1 && q[2][0] > x0 && q[0][1] < y1 && q[2][1] > y0)) continue; const meio = (y0 + y1 >> 1) * L, cheio = x => { let n = 0; for (let k = x; k < x + 40; k++) if ((g[meio + k] < 140) !== (g[meio + k + 1] < 140)) n++; return n > 3; }; while (x0 < x1 - J && !cheio(x0)) x0 += 8; while (x1 > x0 + J && !cheio(x1 - 40)) x1 -= 8; const q = [[x0 - 6, y0 - 10], [x1 + 6, y0 - 10], [x1 + 6, y1 + 18], [x0 - 6, y1 + 18]]; q.barras = true; r.push(q); apagar.push(q); }
  for (const q of apagar) for (let y = Math.max(0, Math.min(...q.map(p => p[1])) | 0); y < Math.min(A, Math.max(...q.map(p => p[1]))); y++) { const xs = q.flatMap(([x0, y0], k) => { const [x1, y1] = q[(k + 1) % 4]; return (y0 <= y) !== (y1 <= y) ? [x0 + (x1 - x0) * (y - y0) / (y1 - y0)] : []; }); if (xs.length > 1) g.fill(255, y * L + Math.max(0, Math.min(...xs) | 0), y * L + Math.min(L, Math.max(...xs) | 0)); }
  return r;
};
/* o mesmo PGM com metade do tamanho */
const metade = im => {
  let i = 0, n = 0; while (n < 3) if (im[i++] === 10) n++; const [L, A] = new TextDecoder().decode(im.subarray(3, i)).split(/\s/).map(Number), l = L >> 1, a = A >> 1, topo = new TextEncoder().encode(`P5\n${l} ${a}\n255\n`), r = new Uint8Array(topo.length + l * a); r.set(topo);
  for (let y = 0, j = topo.length; y < a; y++) for (let x = 0, k = i + y * 2 * L; x < l; x++, k += 2) r[j++] = (im[k] + im[k + 1] + im[k + L] + im[k + L + 1]) >> 2; return r;
};
/* a leitura saiu boa? vai de 0 a 100 */
const nota = ps => { const p = ps.filter(x => /[a-z0-9]{2}/i.test(x.t)); return p.length < 6 ? 0 : p.reduce((s, x) => s + x.c, 0) / p.length * Math.min(1, p.length / 14); };
const deitada = ps => { const r = ps.filter(p => p.t.length > 3).map(p => (p.y1 - p.y0) / (p.x1 - p.x0)).sort((a, b) => a - b); return r.length > 4 && r[r.length >> 1] > 1.3; };
/* descobre para que lado a folha está. Com a folha deitada o leitor também entende: aí basta ver se as linhas sobem ou descem */
const achar = async tela => {
  let r; const ordem = [[0, 3], [1, 3], [2, 3], [3, 3], [0, 11], [1, 11]];
  for (const [q, modo] of ordem) {
    const g = girar(tela, q), w = g.width, h = g.height; let p = await reconhecer(clarear(g), modo), s = 0; const n = nota(p); if (g !== tela) soltar(g);
    if (deitada(p)) { let d = 0; for (let i = 1; i < p.length; i++) if (p[i].k === p[i - 1].k) d += Math.sign(p[i].y0 - p[i - 1].y0); s = d > 0 ? 3 : 1; p = p.map(o => s === 1 ? { ...o, x0: h - o.y1, x1: h - o.y0, y0: o.x0, y1: o.x1 } : { ...o, x0: o.y0, x1: o.y1, y0: w - o.x1, y1: w - o.x0 }); }
    if (!r) { if (n > 12 && !s) ordem.splice(1, 2, [2, 3], [1, 3]); } if (!r || n > r.n + 8) r = { n, p, giro: (q + s) % 4 }; if (r.n > 62) break;   // leu um monte de bobagem na horizontal: a folha deve estar de ponta-cabeça
  }
  return r;
};

/* pé da letra: desconta o que desce abaixo da linha (g, p, parêntese, vírgula) */
const pe = p => p.y1 - (p.y1 - p.y0) * (/[gjpqyçÇ()[\]{}|@Q]/.test(p.t) ? (/[A-Zbdfhklt\d()[\]|]/.test(p.t) ? .22 : .28) : /[,;]/.test(p.t) ? .14 : 0);
/* quanto as linhas descem da esquerda para a direita: a é no meio da folha, b é o quanto isso muda de cima para baixo */
const inclinacao = (ps, A) => {
  const g = new Map(); for (const p of ps) if (p.c > 45 && /\w{2}/.test(p.t)) g.set(p.k, [...(g.get(p.k) || []), p]);
  let l = []; for (const q of g.values()) { const n = q.length, xs = q.map(p => (p.x0 + p.x1) / 2), ys = q.map(pe), mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n, larg = Math.max(...q.map(p => p.x1)) - Math.min(...q.map(p => p.x0)), alt = q.reduce((s, p) => s + p.y1 - p.y0, 0) / n, sxx = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
    if (n > 1 && larg > alt * 6 && sxx) l.push({ y: my, w: larg / alt, k: xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / sxx }); }
  if (!l.length) return { a: 0, b: 0, yc: 0 };
  const o = [...l].sort((a, b) => a.k - b.k), metade = o.reduce((s, x) => s + x.w, 0) / 2; let ac = 0, a = 0; for (const x of o) if ((ac += x.w) >= metade) { a = x.k; break; }
  l = l.filter(x => Math.abs(x.k - a) < .09); const some = f => l.reduce((s, x) => s + x.w * f(x), 0); let b = 0, yc = some(x => x.y) / some(() => 1);
  for (let v = 0; v < 3 && l.length > 4; v++) { const w = some(() => 1); yc = some(x => x.y) / w; a = some(x => x.k) / w; b = some(x => (x.y - yc) * (x.k - a)) / (some(x => (x.y - yc) ** 2) + w * (A * .06) ** 2); const e = l.map(x => Math.abs(x.k - a - b * (x.y - yc))), lim = Math.max(.006, [...e].sort((p, q) => p - q)[e.length >> 1] * 3); l = l.filter((x, i) => e[i] <= lim); }
  return Math.abs(a) + Math.abs(b) * A / 2 < .003 ? { a: 0, b: 0, yc } : { a, b, yc };
};
/* endireita as linhas e amplia quando a letra é miúda. volta(u, v) devolve um ponto ao lugar dele na foto. k: quantos pontos da foto cabem em um ponto de ps */
const endireitar = (foto, ps, k) => {
  const bons = ps.filter(p => p.c > 55 && /\w{3}/.test(p.t)); if (bons.length < 4) return null;
  const L = foto.width / k, A = foto.height / k, { a, b, yc } = inclinacao(ps, A), alt = bons.map(p => p.y1 - p.y0).sort((x, y) => x - y)[Math.floor(bons.length * .4)], lim = 8e6; let e = Math.min(Math.max(1, 2.4 / k) * k, 33 / alt);
  /* se a foto inteira ampliada ficar grande demais, corta em volta da parte escrita */
  const todas = ps.filter(p => p.c > 30 && /\w{3}/.test(p.t) && p.y1 - p.y0 < alt * 3), menor = c => Math.min(...todas.map(p => p[c])), maior = c => Math.max(...todas.map(p => p[c])), z = [0, 0, L, A], area = r => (r[2] - r[0]) * (r[3] - r[1]) * e * e;
  const q = [menor('x0') - alt * 5, menor('y0') - alt * 5, maior('x1') + alt * 5, maior('y1') + alt * 8].map((v, i) => i < 2 ? Math.max(0, v) : Math.min(z[i], v)); if (area(q) > lim) e *= Math.sqrt(lim / area(q));
  let f = 1; while (f > 0 && area(q.map((v, i) => v + (z[i] - v) * f)) > lim) f -= .05; const [x0, y0, x1, y1] = q.map((v, i) => v + (z[i] - v) * Math.max(0, f));
  const xc = (x0 + x1) / 2, desce = (x, y) => (a + b * (y - yc)) * (x - xc), topo = Math.min(y0 - desce(x0, y0), y0 - desce(x1, y0)), base = Math.max(y1 - desce(x0, y1), y1 - desce(x1, y1));
  const c = novaTela((x1 - x0) * e, (base - topo) * e), x = c.getContext('2d'), t = Math.max(4, Math.round(6 * e)); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  for (let u = 0; u < c.width; u += t) { const X = x0 + (u + t / 2) / e, m = 1 - b * (X - xc), d = -(a - b * yc) * (X - xc); x.drawImage(foto, (x0 + u / e) * k, 0, (t + 1) / e * k, foto.height, u, (d - topo) * e, t + 1, A * m * e); }   // cada faixa em pé sobe ou desce um pouco
  return { tela: c, torta: Math.abs(a) + Math.abs(b) * A / 2, volta: (u, v) => { const X = x0 + u / e; return [X * k, (v / e + topo + (a - b * yc) * (X - xc)) / (1 - b * (X - xc)) * k]; } };
};
/* junta duas leituras da mesma imagem: onde as duas acharam algo, fica a mais segura */
const juntar = (a, b) => {
  let r = [...a]; const larg = p => p.x1 - p.x0, cobre = (o, p) => { const w = Math.min(o.x1, p.x1) - Math.max(o.x0, p.x0), h = Math.min(o.y1, p.y1) - Math.max(o.y0, p.y0); return w > 0 && h > 0 && w * h > .4 * Math.min(larg(o) * (o.y1 - o.y0), larg(p) * (p.y1 - p.y0)); };
  for (const p of b) { if (p.c < 30) continue; const v = r.filter(o => cobre(o, p)), m = Math.max(0, ...v.map(o => o.c)), w = v.reduce((s, o) => s + larg(o), 0); if (!v.length) r.push(p); else if (p.c > m + 30 || (p.c > m + 8 && (m < 45 || Math.abs(larg(p) - w) < (p.y1 - p.y0)))) { r = r.filter(o => !v.includes(o)); r.push(p); } }
  return r;
};
/* monta as linhas pela altura. Primeiro os pedaços bem alinhados, depois junta os que estão lado a lado */
const montarLinhas = ps => {
  const hs = ps.filter(p => p.c > 40 && /\w{3}/.test(p.t)).map(p => p.y1 - p.y0).sort((a, b) => a - b), tipica = hs[hs.length >> 1] || 20, A = Math.max(1, ...ps.map(p => p.y1)), { a, b, yc } = inclinacao(ps, A), xc = Math.max(0, ...ps.map(p => p.x1)) / 2, sinal = p => !/[\wÀ-ú]/.test(p.t); let ls = [];
  const q = ps.filter(p => { const h = p.y1 - p.y0, l = p.x1 - p.x0; return h < tipica * (/\w{3}/.test(p.t) ? 5 : 2.6) && l > h * .16 * p.t.length; }).map(p => { const d = (a + b * ((p.y0 + p.y1) / 2 - yc)) * ((p.x0 + p.x1) / 2 - xc); return { ...p, m: pe(p) - d, y: (p.y0 + p.y1) / 2 - d, h: p.y1 - p.y0 }; }).sort((a, b) => a.m - b.m);
  for (const p of q) { if (sinal(p)) continue; const l = ls.slice(-6).sort((a, b) => Math.abs(a.m - p.m) - Math.abs(b.m - p.m)).find(l => Math.abs(l.m - p.m) < Math.max(Math.min(l.h, p.h), tipica * .6) * .42); if (l) { l.ps.push(p); l.m += (p.m - l.m) / l.ps.length; if (p.h < l.h * 1.8) l.h = Math.max(l.h, p.h); } else ls.push({ ps: [p], m: p.m, h: p.h }); }
  for (const p of q) if (sinal(p)) { const l = ls.find(l => p.y < l.m + l.h * .2 && p.y > l.m - l.h * 1.1 && p.h < l.h * 1.4); if (l) l.ps.push(p); else if (/[*•]{2}/.test(p.t)) ls.push({ ps: [p], m: p.m, h: p.h }); }   // travessão, igual, barra e asterisco entram na linha que passa por eles
  for (const l of ls) { l.x0 = Math.min(...l.ps.map(p => p.x0)); l.x1 = Math.max(...l.ps.map(p => p.x1)); } ls.sort((a, b) => a.m - b.m);
  const livre = (a, b) => !a.ps.some(p => b.ps.some(o => p.x0 < o.x1 - 2 && o.x0 < p.x1 - 2)), perto = l => ls.filter(o => o !== l && Math.abs(o.m - l.m) < Math.min(o.h, l.h, tipica * 1.3) * .7 && livre(o, l)).sort((a, b) => Math.abs(a.m - l.m) - Math.abs(b.m - l.m))[0];
  for (let i = 0; i < ls.length; i++) { const l = ls[i], o = perto(l); if (!o || perto(o) !== l) continue; l.m = (l.m * l.ps.length + o.m * o.ps.length) / (l.ps.length + o.ps.length); l.ps.push(...o.ps); l.h = Math.max(l.h, o.h); ls.splice(ls.indexOf(o), 1); i = Math.max(-1, i - 2); }
  return ls.map(l => l.ps.sort((a, b) => a.x0 - b.x0));
};
/* PDF com texto: usa o que já está escrito nele */
const palavrasDoPdf = (conteudo, vista) => {
  const ps = [];
  for (const [n, i] of conteudo.items.entries()) { if (!i.str?.trim()) continue; const [a, b] = vista.convertToViewportPoint(i.transform[4], i.transform[5]), [c] = vista.convertToViewportPoint(i.transform[4] + i.width, i.transform[5]), alt = Math.hypot(i.transform[2], i.transform[3]) * vista.scale, tam = i.str.length || 1;
    for (const m of i.str.matchAll(/\S+/g)) ps.push({ t: m[0], x0: a + (c - a) * m.index / tam, x1: a + (c - a) * (m.index + m[0].length) / tam, y0: b - alt * .73, y1: b + alt * (/[gjpqyçÇ()[\]{}|@Q]/.test(m[0]) ? .2 : .02), c: 99, k: 'p' + n }); }
  return ps;
};

/* ---------- 2. do texto para os dados ---------- */
/* o leitor às vezes cola duas palavras e às vezes parte uma no meio: os espaços do rótulo são opcionais, e ele é procurado também no texto sem espaço nenhum */
const R = s => new RegExp(s.replace(/ /g, '\\s?')), tem = (r, t) => r.test(t) || r.test(t.replace(/\s+/g, ''));
const MES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
const VALOR = /(?<![\d.,/-])(\d{1,3}(?:[. ]\d{3})+|\d{1,6})\s?[,.]\s?(\d{2})(?![\d/%:h]|[.,]\d|\s?(?:[kmµu]?g|[cmk]?m|m?l|un|x|comprimidos?|horas?|dias?|%|°|º)(?![a-z\d]))/gi;
const CNPJ = /\d{2}[.\s]?\d{3}[.\s]?\d{3}\s?[/\s]\s?\d{4}\s?[-\s]\s?\d{2}/;
const texto = l => { let s = ''; const onde = []; for (const p of l) { if (s) s += ' '; onde.push([s.length, s.length + p.t.length, p]); s += p.t; } return { l, s, n: limpo(s).length === s.length ? limpo(s) : s.toLowerCase(), onde }; };
/* colunas: pedaços da linha separados por um espaço grande */
const colunas = l => { const hs = l.filter(p => /\w{2}/.test(p.t)).map(p => p.y1 - p.y0).sort((a, b) => a - b), alt = hs[hs.length >> 1] || Math.max(...l.map(p => p.y1 - p.y0)), r = [[l[0]]]; for (let i = 1; i < l.length; i++) { if (l[i].x0 - l[i - 1].x1 > alt * 1.3) r.push([]); r.at(-1).push(l[i]); } let n = 0; return r.map(q => { const c = { ...texto(q), ini: n }; n += c.s.length + 1; return c; }); };
const frase = l => ({ ...texto(l), cols: colunas(l) });
const trecho = (f, a, b) => f.onde.filter(([i, j]) => i < b && j > a).map(x => x[2]);
const caixa = (ps, f = .2) => { const x0 = Math.min(...ps.map(p => p.x0)), y0 = Math.min(...ps.map(p => p.y0)), x1 = Math.max(...ps.map(p => p.x1)), y1 = Math.max(...ps.map(p => p.y1)), m = (y1 - y0) * f; return [x0 - m, y0 - m, x1 + m, y1 + m]; };
const digitos = s => s.replace(/(?<=[\d.,$])[oO](?=[\d.,]|$)|(?<=\s|^)[oO](?=[.,]\d)/g, '0').replace(/(?<=\d)[lI|](?=[\d.,])/g, '1');
/* cabeçalho da lista de itens: o que está embaixo dele é preço de item, não o total */
const listaDeItens = f => !/total de itens/.test(f.n) && [/\bqtd|\bquant/, /unit/, /\bdescri|\bproduto\b/, /\bcod/, /\bitem\b/, /total\W*$/].filter(r => r.test(f.n)).length > 1;
/* rótulo logo acima, na mesma coluna: nas notas ele costuma ficar em cima do número */
const acima = (fs, i, c) => { const alt = c[3] - c[1], r = []; let topo = 1e9; for (let k = i - 1; k >= 0 && k >= i - 6; k--) for (const q of fs[k].cols) { const z = caixa(q.l, 0), d = c[1] - z[3]; if (d < -alt * .6 || d > alt * 2.3 || z[0] > c[2] + alt * .6 || z[2] < c[0] - alt * .6 || d > topo + alt * .8) continue; topo = Math.min(topo, d); r.push([d, z[0], listaDeItens(fs[k]) ? 'item' : q.n]); } return r.filter(x => x[0] <= topo + alt * .8).sort((a, b) => a[1] - b[1]).map(x => x[2]).join(' '); };

const PESO_VALOR = [[R('valor (total )?(liquido|cobrado|pago|aprovado|final)|total (da|desta) (nota|nfs)|valor (total )?d[ao] (nota|nfs|transferencia|transacao|compra|venda|pix|pagamento|recibo)|total a pagar|valor a pagar|total liquido|\\bvl?\\. ?liquido'), 62], [R('valor total|total geral|total r\\$|total da compra'), 54], [/^\W*total\b/, 44], [R('valor d[oe]s? servicos?|importancia|quantia'), 40], [R('(valor|total) bruto'), 30], [/valor|\bpix\b|credito|debito|dinheiro/, 22]];
const CONTRA_VALOR = /tribut|aprox|base ?de ?c|\bbc\b|\biss|icms|\bpis\b|cofins|inss|irrf|csll|deduc|retenc|aliquota|unit|desconto|troco|frete|seguro|taxa|juros|multa|saldo|limite|\bipi\b|produtos|sub-? ?total|bruto|\bitem\b|federa|estadua|municipa/;
const PESO_DATA = [[/emiss|emitid|realizad|pagamento|transac|pago ?em|data ?e ?hora|quando/, 30], [/data/, 10]], CONTRA_DATA = /vencim|validade|nascim|competencia|periodo|cancel|fabrica/;
const somaPesos = (t, l) => Math.max(0, ...l.filter(([r]) => tem(r, t)).map(x => x[1]));
const acharValor = (fs, alturas) => {
  const achados = new Map(), tipica = alturas[alturas.length >> 1] || 20;
  fs.forEach((f, i) => { const itens = /[a-z]{4}/.test(f.n) && !/total|valor|pag[oa]/.test(f.n) && (f.n.match(/\d[.,]\d{2}(?!\d)/g) || []).length > 1; for (const q of f.cols) for (const m of digitos(q.s).matchAll(VALOR)) {
    const v = +(m[1].replace(/\D/g, '') + m[2]); if (!v || v > 1e8) continue; const ps = trecho(q, m.index, m.index + m[0].length); if (!ps.length) continue;
    const c = caixa(ps, 0), antes = f.n.slice(Math.max(0, q.ini + m.index - 46), q.ini + m.index), cima = acima(fs, i, c), reais = /r\$\s*$/.test(antes);
    const a = somaPesos(antes, PESO_VALOR), b = somaPesos(cima, PESO_VALOR) * .9, perto = antes.replace(/.*\d[,.]\d{2}/, ''), alt = c[3] - c[1];
    let p = Math.max(a, b) + (reais ? 9 : 0) + Math.min(26, Math.max(0, alt / tipica - 1.15) * 30); if (tem(CONTRA_VALOR, perto) || (b >= a && tem(CONTRA_VALOR, cima) && !/liquido/.test(cima))) p -= 48; if (/\bx\s*$/.test(antes)) p -= 30; if (itens) p -= 40;
    const x = achados.get(v) || { v, p: -99, n: 0, c: 0 }; x.p = Math.max(x.p, p); x.n++; x.c = Math.max(x.c, Math.min(...ps.map(o => o.c))); achados.set(v, x); } });
  const l = [...achados.values()].map(x => ({ ...x, p: x.p + Math.min(18, (x.n - 1) * 7) })).filter(x => x.p > 4).sort((a, b) => b.p - a.p || b.v - a.v); if (!l.length) return null;
  return { v: l[0].v, certo: l[0].c > 55 && (l.length < 2 ? l[0].p >= 18 : l[0].p >= 38 && l[0].p - l[1].p >= 9) };
};
const acharData = (fs, hoje) => {
  const l = new Map(), lim = new Date(hoje); lim.setDate(lim.getDate() + 1); const velho = new Date(hoje); velho.setFullYear(velho.getFullYear() - 3);
  const bota = (a, m, d, p) => { a = +a; if (a < 100) a += 2000; const x = new Date(a, m - 1, +d); if (x.getMonth() !== m - 1 || x > lim || x < velho) return; const k = `${a}-${String(m).padStart(2, '0')}-${String(+d).padStart(2, '0')}`; l.set(k, Math.max(l.get(k) ?? -99, p) + (l.has(k) ? 4 : 0)); };
  fs.forEach((f, i) => { const s = digitos(f.s), ver = (m, a, me, d) => { const ps = trecho(f, m.index, m.index + m[0].length); if (!ps.length) return; const t = f.n.slice(Math.max(0, m.index - 44), m.index) + ' | ' + acima(fs, i, caixa(ps, 0)); bota(a, me, d, somaPesos(t, PESO_DATA) - (tem(CONTRA_DATA, t) ? 45 : 0) + (/^\s*[-,às]*\s*\d{1,2}[:h]\d{2}/i.test(s.slice(m.index + m[0].length)) ? 8 : 0) - (Math.min(...ps.map(o => o.c)) < 55 ? 12 : 0)); };
    for (const m of s.matchAll(/(?<!\d)(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(20\d{2}|\d{2})(?!\d)/g)) ver(m, m[3], +m[2], m[1]);
    for (const m of s.matchAll(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/g)) ver(m, m[1], +m[2], m[3]);
    for (const m of f.n.matchAll(/(?<!\d)(\d{1,2})\s*(?:de\s+|\/|-)?\s*(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:de\s+|\/|-)?\s*(20\d{2})/g)) ver(m, m[3], MES[m[2]], m[1]);
    for (const m of f.n.matchAll(/\be\d{8}(20\d{2})([01]\d)([0-3]\d)([0-2]\d)[0-5]/g)) { const x = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4] - 3)); bota(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), 12); } });   // o código do Pix usa a hora de Londres
  const o = [...l].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])); return o.length ? { d: o[0][0], certo: o[0][1] >= 10 || (o.length === 1 && o[0][1] >= 0) } : null;
};

const arrumar = s => { const t = s.replace(CNPJ, '').replace(/^\S*:\s*\d*\s*/, '').replace(/^[\W\d_]+|[\s:|;,_-]+$/g, '').replace(/\s+/g, ' ').trim(); return (t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s./-])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase()) : t).replace(/\b(D[aeo]s?|E|Em)\b/g, x => x.toLowerCase()).replace(/\b(Ltda|Me|Epp|Eireli)\b\.?/gi, x => ({ ltda: 'Ltda', me: 'ME', epp: 'EPP', eireli: 'Eireli' }[limpo(x).replace('.', '')])).slice(0, 60); };
const EMPRESA = /\b(ltda|eireli|s\.?\/?a\.?$|epp|clinica|hospital|diagnostic|laborator|farmacia|drogaria|distribuidora|pet ?shop|centro)\b|veterinari|\bvet\b/;
const acharEmitente = fs => {
  const bom = s => { const n = limpo(s); return (n.match(/[a-z]{3,}/g) || []).length > 1 && /^[^a-z]*[A-ZÀ-Ú]/.test(s) && n.split(/\s+/).length < 9 && !/e-?mail|@|\.com|www|prefeitura|secretaria|documento|nota fiscal|comprovante|instituicao|\bbanco\b|\bcpf|endereco|inscric|protocolo|natureza|\bvenda\b|nome empresarial|razao social|\brua\b|\bav\b|avenida|rodovia|municipio|via cliente|prestador|emitente|tomador|servicos$/.test(n); };
  const fim = fs.findIndex(f => /tomador|destinatario|quem pagou|\borigem\b|consumidor -|pagador/.test(f.n)), sec = fs.findIndex(f => /quem recebeu|\bdestino\b|favorecido|recebedor|prestador|emitente da/.test(f.n));
  if (sec >= 0) for (let i = sec; i < Math.min(fs.length, sec + 9) && (i <= sec || fim < sec || i < fim); i++) { const m = /(nome\s*[|\/]?\s*(razao social|nome empresarial|empresarial)?|razao social|nome fantasia|favorecido|recebedor)\s*:?\s*/.exec(fs[i].n); if (!m) continue;
    const r = fs[i].s.slice(m.index + m[0].length); if (bom(r)) return arrumar(r); const x = trecho(fs[i], m.index, m.index + 4)[0], b = fs.slice(i + 1, i + 4).flatMap(f => f.cols).find(q => q.l[0].x0 > x.x0 - 40 && q.l[0].x0 < x.x0 + 160 && bom(q.s)); if (b) return arrumar(b.s); }
  const cab = fs.slice(0, fim > 0 ? fim : Math.ceil(fs.length * .5)).flatMap(f => f.cols), e = cab.find(q => EMPRESA.test(q.n) && bom(q.s)); if (e) return arrumar(e.s);
  const k = fs.findIndex(f => CNPJ.test(f.s)); for (let i = k; i >= 0 && i > k - 3; i--) { const q = fs[i].cols.find(q => bom(q.s.replace(/cnpj.*/i, ''))); if (q) return arrumar(q.s.replace(/cnpj.*/i, '')); }
  const d = fs.find(f => /^\s*dra?\.? [a-z]/.test(f.n)); return d ? arrumar(d.s) : '';
};

const CONSULTA = /(?<![/.\w])consultas?\b(?!\s*(pela|pelo|via|em |no |na |por|publica|autent|a chave|da nf|de nf|nfc|qr|www|http|:))|atendimento clinico/;
const ASSUNTO = [['quimio', /quimio|antineoplas|vincristin|doxorrubicin|lomustin|carboplatin|asparaginas/], ['exame', /hemograma|ultrass|ecocardio|raio.?x\b|radiograf|tomograf|citolog|biopsia|bioquimic|\bexames?\b|histopat|felv|\bpcr\b/], ['consulta', CONSULTA], ['remedio', /comprimido|\d+\s?mg\b|medicament|farmac|drogari|ondansetron|maropitant|prednis|ciclofosfamid|injetavel|\bcaps/], ['outro', /\bracao\b|internac|cirurg/]];
/* só palavras conhecidas entram na descrição: assim ela nunca leva nome nem endereço de ninguém */
const ITENS = [['quimioterapia', /quimio|antineoplas/], ['consulta', CONSULTA], ['ultrassom', /ultra-?\s?ss?on|ultrass/], ['ecocardiograma', /ecocardio/], ['eletrocardiograma', /eletrocardio/], ['raio-X', /raio.?x\b|radiograf/], ['tomografia', /tomograf/], ['hemograma', /hemograma/], ['exame bioquímico', /bioquimic|creatinina/], ['citologia', /citolog/], ['biópsia', /biops|histopat/], ['teste de FIV e FeLV', /\bfelv\b|\bfiv\b/], ['internação', /internac/], ['cirurgia', /cirurg/], ['anestesia', /anestes/], ['vincristina', /vincristin/], ['doxorrubicina', /doxorrubicin/], ['lomustina', /lomustin/], ['clorambucila', /clorambucil/], ['asparaginase', /asparaginas/], ['carboplatina', /carboplatin/], ['metotrexato', /metotrexat/], ['ciclofosfamida', /ciclofosfamid/], ['prednisolona', /prednisolon/], ['ondansetrona', /ondansetron/], ['maropitant', /maropitant|cerenia/], ['gabapentina', /gabapentin/], ['mirtazapina', /mirtazapin/], ['omeprazol', /omeprazol/], ['dipirona', /dipiron/], ['tramadol', /tramadol/], ['antibiótico', /amoxicilin|doxiciclin|cefalexin|enrofloxacin/], ['ração', /\bracao\b/], ['seringas', /seringa/]];
const descrever = t => { const l = ITENS.filter(x => x[1].test(t)).map(x => x[0]).slice(0, 4), s = l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l.at(-1) : l[0] || ''; return s && s[0].toUpperCase() + s.slice(1); };
const acharTipo = (fs, tudo) => {
  const alto = fs.slice(0, 7).map(f => f.n).join('\n');
  if (/comprovante|pix (enviado|realizado)|transferencia (enviada|realizada)|voce (transferiu|pagou)/.test(alto) || /\be\d{8}20\d{6}[0-2]\d[0-5]/.test(tudo)) return 'comprovante'; if (tem(/nota ?fiscal|\bnfs-?e\b|\bnfc-?e\b|\bdanf|cupom ?fiscal|chave ?de ?acesso|natureza ?da ?operacao|\bicms\b|\bissqn\b/, tudo)) return 'nota';
  return [['comprovante', /\bpix\b.*(enviado|realizad|recebid)|comprovante|transferencia|via (do )?cliente|transac[ao]+ (autorizada|aprovada)|id da transac|\brecibo\b|\brecebi(emos)?\b|\brecebemos\b/], ['receita', /receituario|uso oral|administrar/], ['exame', /valores? de referencia|\blaudo\b/]].find(x => x[1].test(tudo))?.[0] || '';
};

/* onde há dado pessoal: CPF sempre; telefone, e-mail, endereço e conta só na parte de quem pagou.
   Vale a área toda depois do rótulo, mesmo que o leitor não tenha entendido o que está lá */
const ROTULOS = /\b(chave(?:\s*(?:d[eo]\s*)?pix)?(?!\s*(?:d[aeo]s?\b|nf|\S*acess|\S*segur))|cnp\S?\s*\S?\s*cpf(?:\s*\S?\s*nif)?|cpf(?:\s*\S?\s*(?:cnp[^\s:]?|nif))*(?:\s*do consumidor| n[º°o.]{1,2}(?=\s))?|endereco|logradouro|bairro(?:\s*[/|]?\s*distrito)?|cep|e-?\s?mail|(?:tele)?fone(?:\s*[/|]?\s*fax)?|celular|tel|agencia|ag|conta(?: corrente| de origem)?|c\/c|cc)\b\s*[:.;]*\s*|\b(nome|razao|municipio|cidade|uf|estado|pais|inscric\w*|insc|im|ie|data|hora|valor|banco|instituic\w*|chave|tipo|serie)\b/g;
const rotulo = t => new RegExp(ROTULOS.source).test(t);
const PLAUSIVEL = [[/^chave/, /(\d\D*){6}|@|\S{4,}\.(com|net|org|gov|br|edu)\b|[*•]{2}|[0-9a-f]{6,}-/i], [/cpf/, /(\d\D*){5}|[*•]{2}/], [/^(tel|fone|cel)/, /(\d\D*){8}/], [/^cep/, /(\d\D*){5}/], [/^(ag|conta|c\/?c)/, /(\d\D*){3}/], [/mail/, /\S{6}/], [/./, /[a-z]{3}/i]];
const DONO = /tomador|destinatario|consumidor(?! eletr)|quem pagou|\borigem\b|\bpagador\b|\bcliente\s*:|\btutor[a]?\s*:|proprietari/, OUTRO = /prestador|emitente|quem recebeu|pago para|\bdestino\b|favorecido|recebedor|beneficiario|discriminac|descricao d|dados d[oa]s? (produto|servico)|servico prestado|calculo do imposto|intermediario|tributac/;
/* onze números seguidos, sem ponto nem rótulo: é CPF se os dois últimos fecham a conta */
const fechaCpf = s => { const d = s.replace(/\D/g, ''); return d.length === 11 && !/^(\d)\1+$/.test(d) && [9, 10].every(n => [...d.slice(0, n)].reduce((a, c, i) => a + c * (n + 1 - i), 0) * 10 % 11 % 10 === +d[n]); };
const acharPessoais = fs => {
  const r = [], firmes = fs.flatMap(f => f.l.filter(p => p.c > 50 && /\w{2}/.test(p.t))), direita = Math.max(0, ...firmes.map(p => p.x1)), T = firmes.map(p => p.y1 - p.y0).sort((a, b) => a - b)[firmes.length >> 1] || 20;
  let dono = false, temCpf = false, falta = 0; const bota = ps => { if (ps.length) r.push(caixa(ps)); }, vazio = t => !/[\wÀ-ú*•]{2}/.test(t);
  const limite = (f, x) => Math.min(direita + T * .4, ...f.cols.map(q => q.l[0].x0 - T * .4).filter(v => v > x));      // até onde a célula vai para a direita
  fs.forEach((f, i) => {
    const so = /^(?:\W|\w{1,2}\s)*(de|para)\W*$/.exec(f.n); if (DONO.test(f.n) || so?.[1] === 'de') dono = true; if (OUTRO.test(f.n) || so?.[1] === 'para') dono = false;
    const s = digitos(f.s), cabecalho = !/\d/.test(f.n) && f.cols.filter(q => /\b(nome|razao|data|hora|emissao|municipio|uf|inscric\w*|fone|telefone|cep|bairro|endereco|cpf|cnpj|e-?mail)\b/.test(q.n)).length > 1;
    for (const m of s.matchAll(/(?<![\d./])(\d{3}[.\s]?\d{3}[.\s]?\d{3}\s?[-.\s]?\s?\d{2})(?![\d/])/g)) if (/[.-]/.test(m[1]) || /cpf/.test(f.n) || fechaCpf(m[1])) { bota(trecho(f, m.index, m.index + m[0].length)); temCpf = dono = true; }
    for (const m of s.matchAll(/[*•xX]{2,3}\s?[.,]?\s?\d{3}\s?[.,]\s?\d{3}(?:\s?[-–.]?\s?[*•xX"'“”]{1,3})?|\S{0,4}[.,]?\d{3}[.,]\d{3}\s?[-–]\s?[*•"“”][*•xX"'“”]*/g)) { bota(trecho(f, m.index, m.index + m[0].length)); temCpf = dono = true; }
    for (const [j, c] of f.cols.entries()) {
      const ms = [...c.n.matchAll(ROTULOS)].filter((m, u, l) => !dono || !m[1] || !l[u - 1]?.[1] || /cpf/.test(m[1] + l[u - 1][1]) || vazio(c.n.slice(l[u - 1].index + l[u - 1][0].length, m.index)));   // rótulos pessoais em seguida viram uma tarja só
      for (const [u, m] of ms.entries()) {
        const cpf = /cpf/.test(m[1] || ''), pix = /^chave/.test(m[1] || ''); if (!m[1] || !(dono || cpf || pix)) continue;   // a chave Pix pode ser CPF, telefone ou e-mail: cobre a de quem paga e a de quem recebe
        const ini = m.index + m[0].length, fim = ms[u + 1]?.index ?? c.n.length, certo = PLAUSIVEL.find(x => x[0].test(m[1]))[1], rot = trecho(c, m.index, m.index + m[1].length), z = caixa(rot, 0), alt = z[3] - z[1], firme = cpf || (m[1].length > 2 && Math.min(...rot.map(p => p.c)) > 60);
        let alvo = trecho(c, ini, fim), valor = digitos(c.s.slice(ini, fim)), linha = f;
        if (vazio(valor)) {                                                              // rótulo sozinho: o valor está ao lado, embaixo ou no começo da outra linha
          const depois = fs.slice(i + 1, i + 4), ultimo = u === ms.length - 1, lado = ultimo && f.cols[j + 1], baixo = ultimo && depois.flatMap(q => q.cols).find(q => { const b = caixa(q.l, 0); return b[1] - z[3] > -alt * .5 && b[1] - z[3] < alt * 1.7 && b[0] < z[2] + alt && b[2] > z[0] - alt * .5; }), quebra = ultimo && !lado && c.n.length > 24 && depois[0]?.cols[0];
          const l = [lado, baixo, quebra].filter(q => q && !rotulo(q.n)), q = l.find(q => certo.test(digitos(q.s))) || (cpf && l[0]) || null; alvo = q ? q.l : []; valor = q ? digitos(q.s) : ''; if (q) linha = fs.find(f => f.cols.includes(q));
        }
        if (cpf && (CNPJ.test(valor) || /\/\s?\d{3}/.test(valor) || (valor.match(/\d/g) || []).length > 12 || /nao|informad|identif/.test(limpo(valor)))) continue; if (cpf) temCpf = dono = true;
        if (pix && CNPJ.test(valor)) continue;                                            // chave de empresa é dado público
        if (pix && /^[0-9a-f\s-]{6,40}$/i.test(valor) && /-/.test(valor)) { const n = fs.indexOf(linha), b = alvo.length && caixa(alvo, 0), q = b && fs[n + 1]?.cols.find(q => /^[0-9a-f\s-]{3,32}$/i.test(q.s.trim()) && /\d/.test(q.s) && !/\d{2}[/:]\d{2}/.test(q.s) && caixa(q.l, 0)[2] > b[0] && caixa(q.l, 0)[0] < b[2]); if (q && valor.replace(/\s/g, '').length < 36) bota(q.l); }   // chave aleatória quebrada em duas linhas
        if (certo.test(valor)) { if (cpf) { const corte = /[,;]|\s[a-zà-ú]{2,}/i.exec(valor); if (corte && corte.index > 8 && linha === f && alvo[0] !== f.cols[j + 1]?.l[0]) alvo = trecho(c, ini, ini + corte.index); } bota(alvo); continue; }
        if (!firme || (alvo.length && !/\d|[*•]/.test(valor) && Math.min(...alvo.map(p => p.c)) > 70)) continue; falta++;                                                   // não deu para ler: cobre o lugar onde o dado deve estar
        if (alvo.length) { const [x0, y0, , y1] = caixa(alvo, .15); r.push([x0, y0, Math.max(limite(linha, x0 + T), caixa(alvo, .2)[2]), y1]); } else if (cabecalho) r.push([z[0] - T * .2, z[3] + T * .1, limite(f, z[2]), z[3] + T * 2]); else if (cpf || m[0].includes(':')) r.push([z[2] + T * .4, z[1] - T * .15, limite(f, z[2]), z[3] + T * .15]);
      }
      if (!dono) continue; const q = digitos(c.s);
      for (const m of q.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+|(?<!https?:\S*)(?<![\w/.])[^\s,;:/]{4,}\.(?:com|net|org|gov)(?:\.br)?\b|\(?\d{2}\)?\s?9?\s?\d{4}\s?-\s?\d{4}(?!\d)|\d{5}-\d{3}(?!\d)/g)) bota(trecho(c, m.index, m.index + m[0].length));
      const e = /(?:\brua\b|\br\.\s|avenida|\bav\b|alameda|rodovia|travessa|servidao|estrada|\bpraca\b).{5,}/.exec(c.n); if (e) { const fim = /\s(?:municipio|cidade|e-?mail|telefone|fone|uf)\b/.exec(e[0]); bota(trecho(c, e.index, e.index + (fim ? fim.index : e[0].length))); }
    }
  });
  if (temCpf) { const k = fs.findIndex(f => tem(/chave ?de ?acess/, f.n)); fs.forEach((f, i) => { for (const c of f.cols) { const g = c.s.match(/\b\d{4}\b/g)?.length || 0, d = (c.s.match(/\d/g) || []).length / c.s.replace(/\s/g, '').length; if (d > .8 && (g > 4 || (k >= 0 && i >= k && i <= k + 5 && g > 1 && g * 5 >= c.s.length - 4))) bota(c.l); else for (const m of c.s.matchAll(/\d{40,50}/g)) bota(trecho(c, m.index, m.index + m[0].length)); } }); }   // com CPF na nota, a chave de acesso também leva até ele
  const limpas = r.filter((c, i) => c[2] > c[0] && !r.some((o, j) => j !== i && c[0] >= o[0] - 4 && c[1] >= o[1] - 4 && c[2] <= o[2] + 4 && c[3] <= o[3] + 4 && (j < i || (o[2] - o[0]) * (o[3] - o[1]) > (c[2] - c[0]) * (c[3] - c[1])))); return { caixas: limpas, falta, temCpf };
};
export const interpretar = (ps, hoje = new Date()) => {
  const firmes = ps.filter(p => p.c > 4), fs = montarLinhas(firmes).map(frase), alturas = firmes.map(p => p.y1 - p.y0).sort((a, b) => a - b), tudo = fs.map(f => f.n).join('\n');
  const v = acharValor(fs, alturas), d = acharData(fs, hoje);
  return { v: v?.v || 0, vCerto: !!v?.certo, d: d?.d || '', dCerto: !!d?.certo, t: acharTipo(fs, tudo), c: ASSUNTO.find(x => x[1].test(tudo))?.[0] || '', o: descrever(tudo), quem: acharEmitente(fs), ...acharPessoais(montarLinhas(ps).map(frase)), texto: fs.map(f => f.s).join('\n') };
};

/* ---------- 3. porta de entrada ---------- */
/* recebe a tela com a imagem (quanto mais pontos, melhor) e, se veio de PDF, o texto dele.
   giro: quantos quartos de volta faltam para a folha ficar em pé. tarjas: quatro cantos de cada dado pessoal, de 0 a 1, já na folha em pé */
export const lerNota = async (tela, pdf) => {
  const naFolha = (q, ps) => { const b = ps.filter(p => p.c > 70 && /\w{3}/.test(p.t)), x = (q[0][0] + q[2][0]) / 2, y = (q[0][1] + q[2][1]) / 2; return !q.barras || (x > Math.min(...b.map(p => p.x0)) && x < Math.max(...b.map(p => p.x1)) && y > Math.min(...b.map(p => p.y0)) - 120 && y < Math.max(...b.map(p => p.y1)) + 120); };      // textura da mesa às vezes parece código de barras
  const fechar = ({ caixas, falta, temCpf, ...r }, giro, volta, w, h, codigos = []) => ({ ...r, giro, tarjas: [...caixas.map(([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]]), ...(temCpf ? codigos : [])].map(q => q.map(([x, y]) => { const [u, v] = volta(x, y); return [u / w, v / h]; })) });   // com CPF na nota, o QR code e o código de barras também levam até ele
  if (pdf) { const l = palavrasDoPdf(pdf.conteudo, pdf.vista); if (l.length > 12) return { nitidez: 100, ...fechar(interpretar(l), 0, (x, y) => [x, y], tela.width, tela.height, acharCodigos(clarear(tela))) }; }
  const p1 = reduzir(tela, 1600), { n, p: rascunho, giro } = await achar(p1), foto = girar(tela, giro), w = foto.width, h = foto.height, k = Math.max(w, h) / Math.max(p1.width, p1.height); soltar(p1);
  let reta = endireitar(foto, rascunho, k), volta = reta?.volta || ((x, y) => [x * k, y * k]), p = rascunho, x, codigos; if (foto !== tela) soltar(foto);
  if (reta) {
    let im = clarear(reta.tela), fonte = reta.tela; codigos = acharCodigos(im); p = await reconhecer(im); const torta = inclinacao(p, reta.tela.height);
    if (Math.abs(torta.a) + Math.abs(torta.b) * reta.tela.height / 2 > .016) { const v1 = volta, r2 = endireitar(reta.tela, p, 1); if (r2) { const im2 = clarear(r2.tela), c2 = acharCodigos(im2), q = await reconhecer(im2); if (nota(q) >= nota(p) - 4) { p = q; im = im2; codigos = c2; fonte = r2.tela; volta = (a, b) => v1(...r2.volta(a, b)); } else soltar(r2.tela); } }   // ainda ficou torta: endireita mais uma vez
    x = interpretar(p); const reforcar = q => { p = juntar(p, q); const y = interpretar(p); const fica = (v, c) => y[c] || !x[c] ? { [v]: y[v] || x[v], [c]: y[c] && (!x[c] || x[v] === y[v]) } : { [v]: x[v], [c]: true }; x = { ...y, ...fica('v', 'vCerto'), ...fica('d', 'dCerto') }; };   // se as duas leituras discordam, fica em dúvida
    if (!x.vCerto || !x.d || x.falta) reforcar(await reconhecer(semFios(im.slice(), 33), 11));                  // faltou algo: lê de novo procurando palavra solta
    const dobrar = l => l.map(o => ({ ...o, x0: o.x0 * 2, y0: o.y0 * 2, x1: o.x1 * 2, y1: o.y1 * 2 }));
    if (!x.vCerto || !x.d) { const b = p.filter(o => o.c > 70 && /\w{3}/.test(o.t)), c = clarear(fonte, [Math.min(...b.map(o => o.x0)) - 60, Math.max(...b.map(o => o.x1)) + 60]); reforcar(juntar(await reconhecer(c, 11), dobrar(await reconhecer(metade(c), 11))).filter(o => o.c > 50)); }   // letra branca em faixa colorida
    if (!x.vCerto || !x.d) reforcar(dobrar(await reconhecer(metade(im), 11)));                                                                 // tamanho menor, por causa dos números grandes
    soltar(reta.tela, fonte);
  } else x = interpretar(p);
  return { nitidez: Math.round(Math.max(n, nota(p))), ...fechar(x, giro, volta, w, h, codigos?.filter(q => naFolha(q, p))) };
};
export const aquecer = () => { abrirLeitor(); };
