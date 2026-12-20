/* =====================================================================
   Site do Frodo
   1. utilidades        2. Pix e QR Code      3. páginas (dados viram HTML)
   4. quem visita       5. quem edita         6. onde salva (GitHub ou Claude)
   Todo o conteúdo mora no JSON #dados. Este código só desenha e edita.
   ===================================================================== */
'use strict';
{
const NAVEGADOR = typeof document !== 'undefined';

/* ---------- 1. utilidades ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dataBR = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${+m[3]} ${MESES[m[2] - 1]} ${m[1]}` : ''; };
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const brl = c => (c < 0 ? '−' : '') + 'R$\u00a0' + (Math.abs(c || 0) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const brlCurto = c => brl(c).replace(/,00$/, '');
const centavos = t => {
  let s = String(t ?? '').replace(/[^\d.,]/g, '');
  s = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /\.\d{1,2}$/.test(s) ? s.replace(/\.(?=.*\.)/g, '') : s.replace(/\./g, '');
  const n = parseFloat(s); return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const emCampo = c => c ? (c / 100).toFixed(2).replace('.', ',') : '';
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slug = s => semAcento(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'arquivo';
const sorteio = () => Math.random().toString(36).slice(2, 8);
const copia = o => JSON.parse(JSON.stringify(o));
const pegar = (o, cam) => cam.split('.').reduce((x, k) => x?.[k], o);
const por = (o, cam, v) => { const p = cam.split('.'), u = p.pop(); p.reduce((x, k) => x[k], o)[u] = v; };
const recentes = l => l.map((x, i) => [x, i]).sort((a, b) => (b[0].d || '').localeCompare(a[0].d || '') || b[1] - a[1]).map(x => x[0]);

/* ---------- 2. Pix e QR Code ---------- */
const PIX_TIPOS = { aleatoria: 'Chave aleatória', email: 'E-mail', telefone: 'Celular', cpf: 'CPF', cnpj: 'CNPJ' };
const digitoCpf = (n, t) => { let s = 0; for (let i = 0; i < t; i++) s += n[i] * (t + 1 - i); s = s * 10 % 11; return s === 10 ? 0 : s; };
const cpfOk = n => /^\d{11}$/.test(n) && !/^(\d)\1+$/.test(n) && digitoCpf(n, 9) == n[9] && digitoCpf(n, 10) == n[10];
const cnpjOk = n => {                                             // vale também para o CNPJ com letras
  if (!/^[0-9A-Z]{12}\d\d$/.test(n) || /^(.)\1+$/.test(n)) return false;
  const dv = t => { let s = 0, p = 2; for (let i = t - 1; i >= 0; i--) { s += (n.charCodeAt(i) - 48) * p; p = p === 9 ? 2 : p + 1; } s %= 11; return s < 2 ? 0 : 11 - s; };
  return dv(12) == n[12] && dv(13) == n[13];
};
/* devolve a chave do jeito que o banco espera, ou '' se não for válida */
const chavePix = p => {
  const k = String(p?.chave || '').trim(), n = k.replace(/\D/g, '');
  if (p?.tipo === 'cpf') return cpfOk(n) ? n : '';
  if (p?.tipo === 'cnpj') { const c = k.toUpperCase().replace(/[^0-9A-Z]/g, ''); return cnpjOk(c) ? c : ''; }
  if (p?.tipo === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k) && k.length <= 77 ? k.toLowerCase() : '';
  if (p?.tipo === 'telefone') return /^\d{10,11}$/.test(n) ? '+55' + n : /^55\d{10,11}$/.test(n) ? '+' + n : '';
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(k) ? k.toLowerCase() : '';
};
const pixPronto = d => !!(chavePix(d.pix) && semAcento(d.pix.nome).trim() && semAcento(d.pix.cidade).trim());
const crc16 = s => {
  let c = 0xFFFF;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? c << 1 ^ 0x1021 : c << 1) & 0xFFFF; }
  return c.toString(16).toUpperCase().padStart(4, '0');
};
/* "copia e cola" no padrão BR Code do Banco Central */
const pixCodigo = (p, valor) => {
  const t = (id, v) => id + String(v.length).padStart(2, '0') + v;
  const limpo = (s, n) => semAcento(s).replace(/[^A-Za-z0-9 .-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
  const s = t('00', '01') + t('26', t('00', 'br.gov.bcb.pix') + t('01', chavePix(p))) + t('52', '0000') + t('53', '986')
    + (valor ? t('54', (valor / 100).toFixed(2)) : '') + t('58', 'BR') + t('59', limpo(p.nome, 25)) + t('60', limpo(p.cidade, 15))
    + t('62', t('05', '***')) + '6304';
  return s + crc16(s);
};

/* QR Code (modo byte, correção M), sem biblioteca: devolve o lado e o desenho em SVG */
const qr = texto => {
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const BLO = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
  const dados = [...new TextEncoder().encode(texto)];
  const modulos = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return r; };
  let v = 1, cap;
  for (; ; v++) { if (v > 20) throw Error('texto longo demais'); cap = (modulos(v) >> 3) - ECC[v] * BLO[v]; if (4 + (v < 10 ? 8 : 16) + dados.length * 8 <= cap * 8) break; }
  const bits = [], bota = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >>> i & 1); };
  bota(4, 4); bota(dados.length, v < 10 ? 8 : 16); dados.forEach(b => bota(b, 8));
  bota(0, Math.min(4, cap * 8 - bits.length)); bota(0, (8 - bits.length % 8) % 8);
  const cod = []; for (let i = 0; i < bits.length; i += 8) cod.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0xEC; cod.length < cap; p ^= 0xEC ^ 0x11) cod.push(p);
  /* Reed-Solomon */
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11D; z ^= (y >>> i & 1) * x; } return z; };
  const grau = ECC[v], div = Array(grau).fill(0); div[grau - 1] = 1;
  for (let i = 0, r = 1; i < grau; i++) { for (let j = 0; j < grau; j++) { div[j] = mul(div[j], r); if (j + 1 < grau) div[j] ^= div[j + 1]; } r = mul(r, 2); }
  const total = modulos(v) >> 3, nb = BLO[v], curtos = nb - total % nb, tam = Math.floor(total / nb), blocos = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const b = cod.slice(k, k + tam - grau + (i < curtos ? 0 : 1)); k += b.length;
    const r = Array(grau).fill(0);
    for (const x of b) { const f = x ^ r.shift(); r.push(0); div.forEach((c, j) => r[j] ^= mul(c, f)); }
    if (i < curtos) b.push(null); blocos.push(b.concat(r));
  }
  const fim = []; for (let i = 0; i < blocos[0].length; i++) blocos.forEach(b => { if (b[i] !== null) fim.push(b[i]); });
  /* matriz */
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(0)), fixo = Array.from({ length: n }, () => Array(n).fill(0));
  const f = (x, y, c) => { m[y][x] = +c; fixo[y][x] = 1; };
  for (let i = 0; i < n; i++) { f(6, i, i % 2 === 0); f(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < n && y >= 0 && y < n) f(x, y, d !== 2 && d !== 4);
  }
  if (v > 1) {
    const na = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6];
    for (let p = n - 7; pos.length < na; p -= passo) pos.splice(1, 0, p);
    pos.forEach((x, i) => pos.forEach((y, j) => {
      if (i === 0 && j === 0 || i === 0 && j === na - 1 || i === na - 1 && j === 0) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) f(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const formato = mask => {
    const d = 0 << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537;
    const b = (d << 10 | r) ^ 0x5412, bit = i => b >>> i & 1;
    for (let i = 0; i <= 5; i++) f(8, i, bit(i)); f(8, 7, bit(6)); f(8, 8, bit(7)); f(7, 8, bit(8)); for (let i = 9; i < 15; i++) f(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) f(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) f(8, n - 15 + i, bit(i)); f(8, n - 8, 1);
  };
  formato(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1F25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3); f(a, c, b >>> i & 1); f(c, a, b >>> i & 1); } }
  let k = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) { if (dir === 6) dir = 5; for (let w = 0; w < n; w++) for (let j = 0; j < 2; j++) {
    const x = dir - j, y = (dir + 1 & 2) === 0 ? n - 1 - w : w; if (!fixo[y][x] && k < fim.length * 8) { m[y][x] = fim[k >>> 3] >>> 7 - (k & 7) & 1; k++; }
  } }
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const aplica = i => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && M[i](x, y) === 0) m[y][x] ^= 1; };
  const pena = () => {
    let p = 0, pretos = 0;
    for (let eixo = 0; eixo < 2; eixo++) for (let a = 0; a < n; a++) {
      let s = ''; for (let b = 0; b < n; b++) s += eixo ? m[b][a] : m[a][b];
      for (const r of s.match(/0{5,}|1{5,}/g) || []) p += r.length - 2;
      for (const z of ['10111010000', '00001011101']) for (let i = s.indexOf(z); i >= 0; i = s.indexOf(z, i + 1)) p += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { pretos += m[y][x]; if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) p += 3; }
    return p + Math.floor(Math.abs(pretos * 20 - n * n * 10) / (n * n)) * 10;
  };
  let melhor = 0, menor = Infinity;
  for (let i = 0; i < 8; i++) { aplica(i); formato(i); const p = pena(); if (p < menor) { menor = p; melhor = i; } aplica(i); }
  aplica(melhor); formato(melhor);
  let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) { let w = 1; while (m[y][x + w]) w++; d += `M${x + 2} ${y + 2}h${w}v1h-${w}z`; x += w; }
  return `<svg viewBox="0 0 ${n + 4} ${n + 4}" role="img" aria-label="QR Code do Pix" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 4}v${n + 4}H0z"/><path fill="#111" d="${d}"/></svg>`;
};

/* ---------- 3. páginas ---------- */
let D, ED = false, VALOR = 0, TODAS = false, MARCADA = -1, MONTANDO = false;
const pendentes = new Map();                                       // arquivos escolhidos e ainda não publicados
const urlDe = s => { s = String(s || ''); return pendentes.has(s) && !MONTANDO ? pendentes.get(s).url : /^\s*(javascript|vbscript|data:text)/i.test(s) ? '' : s; };

const PALETAS = {
  curativo: { nome: 'Curativo', cor: '#0B74B5', escura: '#3B3128', alerta: '#EBA540' },
  focinho: { nome: 'Focinho', cor: '#A85A14', escura: '#2B2A2E', alerta: '#6FC3F2' },
  colcha: { nome: 'Colcha florida', cor: '#B92C5E', escura: '#3A4A22', alerta: '#F2C14B' },
  manta: { nome: 'Manta', cor: '#6A4B2F', escura: '#26313A', alerta: '#4FB7EE' },
  noite: { nome: 'Olhos à noite', cor: '#3B4FA3', escura: '#1C2233', alerta: '#F0B24A' }
};
const FONTES = {
  story: { nome: 'Story', t: 'Gloock', c: 'Figtree', q: 'Gloock&family=Figtree:wght@400;500;600;700', r: 'Georgia,serif' },
  redonda: { nome: 'Redondinha', t: 'Fredoka', c: 'Nunito', q: 'Fredoka:wght@600&family=Nunito:wght@400;500;600;700', r: 'system-ui,sans-serif', p: 600 },
  cartaz: { nome: 'Cartaz', t: 'Archivo Black', c: 'Archivo', q: 'Archivo+Black&family=Archivo:wght@400;500;600;700', r: 'system-ui,sans-serif' },
  caderno: { nome: 'Caderno', t: 'Patrick Hand', c: 'Figtree', q: 'Patrick+Hand&family=Figtree:wght@400;500;600;700', r: 'cursive' }
};
const hexOk = h => /^#[0-9a-f]{6}$/i.test(h || '');
const claridade = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
const sobre = h => 1.05 / (claridade(h) + .05) >= 3.6 ? '#fff' : '#1E1916';
const cores = d => { const p = PALETAS[d.tema.paleta] || PALETAS.curativo; return { cor: hexOk(d.tema.cor) ? d.tema.cor : p.cor, escura: hexOk(d.tema.escura) ? d.tema.escura : p.escura, alerta: p.alerta }; };
const fonte = d => FONTES[d.tema.fonte] || FONTES.story;
const cssTema = d => { const c = cores(d), f = fonte(d);
  return `:root{--cor:${c.cor};--sobre-cor:${sobre(c.cor)};--escura:${c.escura};--sobre-escura:${sobre(c.escura)};--alerta:${c.alerta};--titulo:"${f.t}",${f.r};--corpo:"${f.c}",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}`
    + (f.p ? `h1,h2,.marca,.totais dd{font-weight:${f.p}!important}` : ''); };
const urlFonte = d => `https://fonts.googleapis.com/css2?family=${fonte(d).q}&display=swap`;

const IC = {
  gato: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4.5 3.5 12 9.6h8l7.5-6.1v15.2C27.500 25 22.400 29.500 16 29.500S4.500 25 4.500 18.700z" fill="currentColor"/><path d="m3 18.600 26-6.200v6.400L3 25z" fill="var(--cor)" stroke="var(--fundo)" stroke-width="1.300"/></svg>',
  esq: '<svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>', dir: '<svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', lapis: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>',
  lixo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.500 7V4.500h5V7M6.500 7l.9 12.500h9.200L17.500 7M10.300 10.800v5.200M13.700 10.800v5.200"/></svg>'
};
const ROTULO = { nota: 'Nota fiscal', comprovante: 'Comprovante', exame: 'Exame', receita: 'Receita', outro: 'Documento' };
const CATEGORIA = { quimio: 'Quimioterapia', exame: 'Exame', consulta: 'Consulta', remedio: 'Remédio', outro: 'Outro gasto' };
const ESTADO = { falta: 'ainda precisa de ajuda', garantida: 'garantida', feita: 'feita' };
const TIPOS = { doar: 'Doação', texto: 'Texto com foto', contas: 'Prestação de contas', diario: 'Diário', album: 'Fotos', perguntas: 'Perguntas', final: 'Compartilhar' };

const comLinks = v => esc(v).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\/(www\.)?/, '')}</a>`);
/* texto que dá para editar tocando nele; fora da edição, some quando está vazio */
const tx = (cam, v, tag, o = {}) => !ED && !v ? '' :
  `<${tag}${o.c ? ` class="${o.c}"` : ''}${ED ? ` data-e="${cam}" data-p="${esc(o.p || 'Escreva aqui')}"${o.multi ? '' : ' data-linha'} role="textbox" aria-label="${esc(o.p || 'Texto')}"` : ''}>${!ED && o.multi ? comLinks(v) : esc(v)}</${tag}>`;
const img = (cam, f, o = {}) => !f?.src ? (ED ? `<button class="acao-edicao" data-foto="${cam}">Adicionar foto</button>` : '') :
  `<img src="${esc(urlDe(f.src))}" alt="${esc(f.alt)}"${f.w ? ` width="${+f.w}" height="${+f.h}"` : ''} style="object-position:${+f.x || 0}% ${+f.y || 0}%"${o.ja ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${ED && !o.solto ? ` data-foto="${cam}" tabindex="0" role="button" title="Trocar foto"` : ''}>`;

const soma = l => l.reduce((s, x) => s + (+x.v || 0), 0);
const resumo = d => { const e = soma(d.doacoes), s = soma(d.gastos); return { e, s, c: e - s }; };
const contagem = d => d.voltas.lista.reduce((c, x) => (c[x.s] = (c[x.s] || 0) + 1, c), {});
const plural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

const voltaInfo = (d, i) => {
  const L = d.voltas.lista, c = contagem(d);
  if (i < 0) {
    const partes = [c.feita && plural(c.feita, 'sessão feita', 'sessões feitas'), c.garantida && plural(c.garantida, 'sessão garantida', 'sessões garantidas')].filter(Boolean).join(' e ');
    return `<strong>${partes || 'Nenhuma sessão garantida ainda'}.</strong> ${c.falta ? `${c.falta === 1 ? 'Falta' : 'Faltam'} ${c.falta}. Toque em uma volta para ver os detalhes.` : 'O tratamento está todo garantido.'}`;
  }
  const x = L[i];
  return `<strong>Sessão ${i + 1}: ${ESTADO[x.s]}${x.d ? `${x.s === 'feita' ? ' em' : ', marcada para'} ${dataBR(x.d)}` : ''}.</strong> ${comLinks(x.n)}${x.s === 'falta' && d.voltas.custo ? ` Custa ${brl(d.voltas.custo)}.` : ''}`;
};

const SECOES = {
  doar(s, cam, d) {
    const ok = pixPronto(d), r = resumo(d), alvo = d.voltas.custo * d.voltas.lista.length, p = alvo ? Math.min(100, Math.round(r.e / alvo * 100)) : 0;
    const zap = zapDe(d), ig = insta(d.contato.instagram), avisa = zap ? `<a href="https://wa.me/${zap}?text=${encodeURIComponent(`Oi! Doei para o ${d.nome}. Pode colocar meu nome na lista: `)}" target="_blank" rel="noopener">Avise pelo WhatsApp</a>` : ig ? `<a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">Avise pelo Instagram</a>` : '';
    const opcoes = [...new Set([...(d.pix.valores || []), ...(d.voltas.custo ? [d.voltas.custo] : [])])].filter(Boolean).sort((a, b) => a - b);
    return `<div class="miolo"><div>${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${tx(cam + '.texto', s.texto, 'p', { c: 'txt', multi: 1 })}
${alvo && r.e ? `<div class="meta"><strong>${brlCurto(r.e)}</strong> de ${brlCurto(alvo)}, o custo das ${d.voltas.lista.length} sessões<div><i style="width:${p}%"></i></div></div>` : ''}
${ok ? `<fieldset class="valores"><legend>Quanto você quer mandar?</legend>${opcoes.map(v => `<button type="button" data-a="valor" data-v="${v}" aria-pressed="${v === VALOR}">${v === d.voltas.custo ? `1 sessão, ${brlCurto(v)}` : brlCurto(v)}</button>`).join('')}<label class="outro">Outro R$ <input id="outro-valor" inputmode="decimal" autocomplete="off" value="${VALOR && !opcoes.includes(VALOR) ? emCampo(VALOR) : ''}"></label></fieldset>
<button class="bt claro" data-a="copiar-pix">Copiar código Pix</button>
<p class="confere">Antes de confirmar, veja se o nome é <strong>${esc(d.pix.nome)}</strong>.${avisa ? ` Quer aparecer na lista de doações? ${avisa}. Sem aviso, entra como anônima.` : ''}</p>
<details><summary>Prefiro usar a chave Pix</summary><div class="chave"><code>${esc(d.pix.chave)}</code><button class="bt linha pequeno" data-a="copiar-chave">Copiar chave</button></div></details>` : ''}
${ED ? `<button class="acao-edicao" data-a="pix">${ok ? 'Mudar dados do Pix' : 'Cadastrar a chave Pix'}</button>` : ''}</div>
${ok ? `<div class="qr"><div id="qr">${qr(pixCodigo(d.pix, VALOR))}</div><p id="qr-valor">${VALOR ? `<strong>${brl(VALOR)}</strong>` : '<strong>Valor livre</strong>'}Aponte a câmera pelo app do banco</p></div>`
        : `<div class="qr sem"><p><strong>O Pix entra aqui</strong>A chave ainda não foi cadastrada. Volte daqui a pouco para doar.</p></div>`}</div>`;
  },
  texto(s, cam) {
    const f = s.foto?.src || ED;
    return `<div class="miolo ${f ? 'com-foto' : ''} ${s.lado === 'esquerda' ? 'esquerda' : 'direita'}">${f ? `<figure>${img(cam + '.foto', s.foto)}</figure>` : ''}<div>${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${tx(cam + '.texto', s.texto, 'p', { c: 'txt', p: 'Escreva o texto desta parte', multi: 1 })}</div></div>`;
  },
  contas(s, cam, d) {
    const r = resumo(d), g = recentes(d.gastos), o = recentes(d.doacoes), lim = TODAS ? o.length : 12, max = Math.max(r.e, r.s, 1);
    const toque = (a, x) => ED ? ` data-a="${a}" data-id="${esc(x.id)}"` : '', mexer = (a, x, t) => ED ? `<button class="acao-edicao leve"${toque(a, x)} aria-label="Editar ou excluir: ${esc(t)}, ${brl(x.v)}">Editar ou excluir</button>` : '';
    return `<div class="miolo">${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${tx(cam + '.texto', s.texto, 'p', { c: 'txt', multi: 1 })}
${g.length || o.length ? `<dl class="totais"><div><dt>Entrou</dt><dd>${brl(r.e)}</dd></div><div><dt>Saiu</dt><dd>${brl(r.s)}</dd></div><div class="caixa"><dt>${r.c < 0 ? 'Falta cobrir' : 'Em caixa'}</dt><dd>${brl(Math.abs(r.c))}</dd></div></dl>
${r.e ? `<div class="uso" role="img" aria-label="${Math.round(Math.min(r.s / max, 1) * 100)}% do que entrou já foi gasto"><i style="width:${Math.min(r.s / max, 1) * 100}%"></i></div><p class="uso-l"><span>Gasto</span><span>${r.c < 0 ? '' : 'Em caixa'}</span></p>` : ''}` : ''}
<div class="livro"><div><h3>Gastos</h3>${g.length ? `<ul>${g.map(x => `<li class="gasto"${toque('gasto', x)}><p class="q">${dataBR(x.d)}</p><p class="o">${esc(x.o)}</p><p class="v">${brl(x.v)}</p><p class="r">${esc(CATEGORIA[x.c] || '')}${x.a?.length ? '' : `${x.c ? ' ' : ''}<span class="pendente">Nota ainda não saiu</span>`}</p>${x.a?.length ? `<div class="anexos">${x.a.map((a, i) => anexo(a, `gasto:${x.id}:${i}`, x)).join('')}</div>` : ''}${mexer('gasto', x, x.o)}</li>`).join('')}</ul>` : `<p class="nada">Nenhum gasto lançado ainda. O primeiro aparece aqui assim que a nota sair.</p>`}</div>
<div><h3>Doações</h3>${o.length ? `<ul id="lista-doacoes">${o.slice(0, lim).map(x => `<li class="doacao"${toque('doacao', x)}><span>${esc(x.n) || 'Anônimo'}</span><span class="v">${brl(x.v)}</span><small>${dataBR(x.d)}${x.m ? `. ${esc(x.m)}` : ''}</small>${mexer('doacao', x, x.n || 'Anônimo')}</li>`).join('')}</ul>${o.length > lim ? `<button class="bt linha pequeno mais" data-a="todas">Ver todas as ${o.length}</button>` : ''}` : `<p class="nada">Nenhuma doação lançada ainda.</p>`}</div></div>
${ED ? `<button class="acao-edicao" data-a="novo-gasto">Lançar gasto com nota</button> <button class="acao-edicao" data-a="nova-doacao">Lançar doação</button>` : ''}</div>`;
  },
  diario(s, cam, d) {
    const l = recentes(d.diario), lim = TODAS ? l.length : 4;
    return `<div class="miolo">${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${s.texto || ED ? tx(cam + '.texto', s.texto, 'p', { c: 'txt', multi: 1, p: 'Texto de abertura (opcional)' }) : ''}
<div class="posts">${l.slice(0, lim).map(x => `<article class="post"><time datetime="${esc(x.d)}">${dataBR(x.d)}</time>${x.t ? `<h3>${esc(x.t)}</h3>` : ''}${x.x ? `<p class="txt">${comLinks(x.x)}</p>` : ''}${x.f?.length ? `<div class="fotos">${x.f.map((f, i) => `<button data-a="ver" data-ver="diario:${esc(x.id)}:${i}">${img('', f, { solto: 1 })}</button>`).join('')}</div>` : ''}${ED ? `<div><button class="acao-edicao" data-a="post" data-id="${esc(x.id)}">Editar ou excluir</button></div>` : ''}</article>`).join('')}</div>
${l.length > lim ? `<button class="bt linha pequeno mais" data-a="todas">Ver as anteriores</button>` : ''}${ED ? `<button class="acao-edicao" data-a="post">Escrever atualização</button>` : ''}</div>`;
  },
  album(s, cam) {
    return `<div class="miolo"><div>${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${s.texto || ED ? tx(cam + '.texto', s.texto, 'p', { c: 'txt', multi: 1, p: 'Texto de abertura (opcional)' }) : ''}</div>${s.fotos.length > 1 ? `<div class="setas"><button data-a="rolar" data-v="-1" aria-label="Fotos anteriores">${IC.esq}</button><button data-a="rolar" data-v="1" aria-label="Próximas fotos">${IC.dir}</button></div>` : ''}</div>
<ul class="trilho" tabindex="0" aria-label="${esc(s.titulo)}">${s.fotos.map((f, i) => `<li>${ED ? img(`${cam}.fotos.${i}`, f) : `<button class="f" data-a="ver" data-ver="album:${esc(s.id)}:${i}">${img('', f, { solto: 1 })}</button>`}${tx(`${cam}.fotos.${i}.l`, f.l, 'p', { p: 'Legenda' })}</li>`).join('')}</ul>
${ED ? `<div class="miolo" style="margin:0 auto"><button class="acao-edicao" data-a="mais-fotos" data-c="${cam}">Adicionar fotos</button></div>` : ''}`;
  },
  perguntas(s, cam) {
    return `<div class="miolo"><div>${tx(cam + '.titulo', s.titulo, 'h2', { p: 'Título' })}${s.texto || ED ? tx(cam + '.texto', s.texto, 'p', { c: 'txt', multi: 1, p: 'Texto de abertura (opcional)' }) : ''}</div>
<div>${s.itens.map((x, i) => ED ? `<div class="item"><div style="padding:16px 0 8px">${tx(`${cam}.itens.${i}.p`, x.p, 'h3', { p: 'Pergunta' })}</div>${tx(`${cam}.itens.${i}.r`, x.r, 'p', { c: 'txt', multi: 1, p: 'Sem resposta, esta pergunta não aparece no site' })}<p style="margin:-14px 0 16px"><button class="acao-edicao" data-a="tira-pergunta" data-c="${cam}" data-i="${i}">Remover pergunta</button></p></div>` : x.p && x.r ? `<details><summary>${esc(x.p)}</summary><p class="txt">${comLinks(x.r)}</p></details>` : '').join('')}${ED ? `<button class="acao-edicao" data-a="mais-pergunta" data-c="${cam}">Adicionar pergunta</button>` : ''}</div></div>`;
  },
  final(s, cam, d) {
    const l = enderecoDe(d), m = encodeURIComponent(`${s.mensagem} ${l}`.trim());
    return `${img(cam + '.foto', s.foto)}<div class="miolo"><h2><span class="tira crepe"${ED ? ` data-e="${cam}.titulo" data-p="Título" data-linha role="textbox"` : ''}>${esc(s.titulo)}</span></h2>
<div class="acoes"><a class="bt claro" href="https://wa.me/?text=${m}" target="_blank" rel="noopener">Enviar no WhatsApp</a><button class="bt" data-a="copiar-link">Copiar link</button></div>${ED ? `<button class="acao-edicao" data-a="mensagem" data-c="${cam}">Mudar a mensagem do WhatsApp</button>` : ''}</div>`;
  }
};
const anexo = (a, ref, x) => a.pdf ? `<a class="anexo" href="${esc(urlDe(a.src))}" target="_blank" rel="noopener"><span>PDF</span>${ROTULO[a.t] || 'Documento'}</a>`
  : `<button class="anexo" data-a="ver" data-ver="${esc(ref)}"><img src="${esc(urlDe(a.src))}" alt="${esc(`${ROTULO[a.t] || 'Documento'}: ${x.o}`)}" loading="lazy">${ROTULO[a.t] || 'Documento'}</button>`;

const vazia = (s, d) => s.tipo === 'diario' ? !d.diario.length : s.tipo === 'album' ? !s.fotos.length : s.tipo === 'perguntas' ? !s.itens.some(x => x.p && x.r) : s.tipo === 'texto' ? !s.titulo && !s.texto && !s.foto?.src : false;
const aparece = (s, d) => s.visivel && !vazia(s, d);
const ferramentas = (s, i, d) => `<div class="ferr"><span>${TIPOS[s.tipo]}${!s.visivel ? ' (escondida)' : vazia(s, d) ? ' (vazia, só você vê)' : ''}</span>${s.tipo === 'texto' ? `<button data-a="opcoes" data-i="${i}">Opções</button>` : ''}<button data-a="sobe" data-i="${i}" aria-label="Subir esta parte"${i ? '' : ' disabled'}>Subir</button><button data-a="desce" data-i="${i}" aria-label="Descer esta parte"${i < d.secoes.length - 1 ? '' : ' disabled'}>Descer</button><button data-a="esconde" data-i="${i}">${s.visivel ? 'Esconder' : 'Mostrar'}</button></div>`;

const pendencias = d => [
  !pixPronto(d) && ['pix', 'Chave Pix'],
  !d.contato.instagram && !d.contato.whatsapp && ['ajustes', 'Contato da família'],
  !d.voltas.custo && ['sessoes', 'Custo de cada sessão'],
  !d.gastos.length && ['novo-gasto', 'Primeira nota fiscal'],
  d.secoes.some(s => s.tipo === 'perguntas' && s.itens.some(x => x.p && !x.r)) && ['ir-duvidas', 'Resposta: e se sobrar dinheiro?']
].filter(Boolean);

const insta = u => String(u || '').trim().replace(/^.*instagram\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].replace(/[^\w.]/g, '');
const zapDe = d => { const z = String(d.contato.whatsapp || '').replace(/\D/g, ''); return z && (z.length <= 11 ? '55' : '') + z; };
const enderecoDe = d => d.site.link || (NAVEGADOR && /^https?:$/.test(location.protocol) && !self.claude ? location.origin + location.pathname.replace(/index\.html$/, '') : '');

const pagina = d => {
  const L = d.voltas.lista, vez = L.findIndex(x => x.s === 'falta'), ig = insta(d.contato.instagram), zap = zapDe(d);
  const faltam = ED ? pendencias(d) : [], contas = d.secoes.find(s => s.tipo === 'contas' && s.visivel);
  return `<div class="${d.tema.faixas ? '' : 'sem-tira'}"><header class="barra"><a class="marca" href="#topo">${IC.gato}${esc(d.nome)}</a><nav aria-label="Partes da página">${d.secoes.filter(s => s.menu && aparece(s, d) && s.tipo !== 'doar').map(s => `<a href="#${esc(s.id)}">${esc(s.menu)}</a>`).join('')}</nav><a class="bt pequeno" href="#doar">${esc(d.topo.botao)}</a></header>
<main>
${faltam.length ? `<section class="pendencias"><div class="miolo"><p><strong>Antes de divulgar, falta:</strong></p><ul>${faltam.map(([a, t]) => `<li><button data-a="${a}">${t}</button></li>`).join('')}</ul></div></section>` : ''}
<section class="topo" id="topo"><div class="topo-foto">${img('topo.foto', d.topo.foto, { ja: 1 })}</div><div class="topo-texto"><h1><span class="tira crepe"${ED ? ' data-e="topo.titulo" data-p="Título do site" data-linha role="textbox"' : ''}>${esc(d.topo.titulo)}</span></h1>${tx('topo.texto', d.topo.texto, 'p', { c: 'txt', multi: 1 })}<div class="acoes"><a class="bt" href="#doar">${esc(d.topo.botao)}</a>${contas ? `<a class="bt linha" href="#${esc(contas.id)}">${esc(d.topo.botao2)}</a>` : ''}</div></div></section>
<section class="voltas faixa-larga" id="sessoes"><div class="miolo"><div class="cabeca">${tx('voltas.titulo', d.voltas.titulo, 'h2', { p: 'Título' })}${tx('voltas.texto', d.voltas.texto, 'p', { c: 'txt', multi: 1, p: 'Texto (opcional)' })}</div>
<ol class="rolo" style="--n:${L.length};--meia:${Math.ceil(L.length / (L.length > 12 ? 2 : 1))}">${L.map((x, i) => `<li><button class="volta ${esc(x.s)}${i === vez ? ' vez' : ''}" style="--i:${i}" data-a="volta" data-i="${i}" aria-pressed="${i === MARCADA}" aria-label="Sessão ${i + 1}, ${ESTADO[x.s]}"><i${x.s === 'falta' ? '' : ' class="crepe"'}></i><b>${i + 1}${x.s === 'feita' ? '<small>feita</small>' : ''}</b></button></li>`).join('')}</ol>
<p class="volta-info" id="volta-info" aria-live="polite">${voltaInfo(d, MARCADA)}</p>${ED ? `<button class="acao-edicao" data-a="sessoes">Número e custo das sessões</button>` : ''}</div></section>
${d.secoes.map((s, i) => !ED && !aparece(s, d) ? '' : `<section id="${esc(s.id)}" class="${s.tipo} ${s.tipo === 'final' ? '' : 'faixa-larga'} ${s.fundo && s.fundo !== 'claro' ? esc(s.fundo) : ''} ${aparece(s, d) ? '' : 'oculta'}">${ED ? ferramentas(s, i, d) : ''}${SECOES[s.tipo](s, 'secoes.' + i, d)}</section>`).join('\n')}
${ED ? `<div class="junta"><button data-a="nova-parte">Adicionar uma parte nova</button></div>` : ''}</main>
<footer class="rodape"><div class="miolo"><p>${esc(d.site.rodape)}<br><small>Atualizado em ${dataBR(d.atualizado)}</small></p>${ig ? `<a href="https://instagram.com/${esc(ig)}" target="_blank" rel="noopener">Instagram @${esc(ig)}</a>` : ''}${zap ? `<a href="https://wa.me/${zap}" target="_blank" rel="noopener">WhatsApp da família</a>` : ''}${d.historico ? `<a href="${esc(d.historico)}" target="_blank" rel="noopener">Histórico de alterações</a>` : ''}<button data-a="entrar" id="entrar">Área da família</button></div></footer></div>`;
};

/* documento inteiro: usado na montagem e a cada publicação */
const M = (n, fim) => '<' + '!--' + (fim ? '/' : '') + n + '--' + '>';
const jsonSeguro = d => JSON.stringify(d, null, 1).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const cabeca = d => {
  const l = enderecoDe(d), f = d.topo.foto?.src || '', capa = d.site.capa || f, abs = /^https?:/.test(capa) ? capa : l && capa && !capa.startsWith('/_blob') && !/^https:\/\/claude\./.test(l) ? new URL(capa, l).href : '';
  const ico = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path d='M4.5 3.5 12 9.6h8l7.5-6.1v15.2c0 6.300-5.100 10.800-11.500 10.800S4.500 25 4.500 18.700z' fill='#2b2521'/><path d='m3 18.600 26-6.200v6.400L3 25z' fill='${cores(d).cor}' stroke='#fff'/></svg>`;
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.site.titulo)}</title>
<meta name="claude:search" content="Página de campanha para ajudar um gato em tratamento de câncer: mostra as sessões de químio como voltas de um curativo azul, recebe doações por Pix com QR Code e publica gastos com nota fiscal, fotos e diário. Quem cuida da campanha edita textos, fotos e contas na própria página. Parecida com uma vaquinha online ou site de arrecadação.">
<meta name="description" content="${esc(d.site.descricao)}">
<meta name="theme-color" content="${cores(d).cor}">
<meta property="og:type" content="website"><meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(d.site.titulo)}">
<meta property="og:description" content="${esc(d.site.descricao)}">${l ? `\n<meta property="og:url" content="${esc(l)}">` : ''}${abs ? `\n<meta property="og:image" content="${esc(abs)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(ico)}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" id="fonte" href="${esc(urlFonte(d))}">
<style id="tema">${cssTema(d)}</style>`;
};
const troca = (html, n, dentro) => { const a = html.indexOf(M(n)), b = html.indexOf(M(n, 1)); if (a < 0 || b < a) throw Error('A página do repositório mudou de formato. Recarregue e tente de novo.'); return html.slice(0, a) + M(n) + '\n' + dentro + '\n' + html.slice(b); };
const lerDados = html => { const t = html.slice(html.indexOf(M('dados')), html.indexOf(M('dados', 1))); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); };
/* encaixa o conteúdo em um HTML que já existe, sem mexer no código dele */
const encaixar = (html, d) => {
  const antes = [ED, VALOR, TODAS, MARCADA]; [ED, VALOR, TODAS, MARCADA] = [false, 0, false, -1]; MONTANDO = true;
  try { html = troca(troca(troca(html, 'cabeca', cabeca(d)), 'pagina', `<div id="site">${pagina(d)}</div>`), 'dados', '<scr' + `ipt type="application/json" id="dados">${jsonSeguro(d)}</scr` + 'ipt>'); }
  finally { [ED, VALOR, TODAS, MARCADA] = antes; MONTANDO = false; }
  return html;
};
const POLITICA = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self' blob: https://api.github.com; worker-src 'self'; base-uri 'none'; form-action 'none'";
const molde = (css, js, separado) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>${separado ? `\n<meta http-equiv="Content-Security-Policy" content="${POLITICA}">` : ''}
${M('cabeca')}${M('cabeca', 1)}
${separado ? `<link rel="stylesheet" href="site.css?v=${separado}">` : `<style id="css">${css}</style>`}
</head>
<body class="chegando">
${M('pagina')}${M('pagina', 1)}
<div id="editor"></div>
${M('dados')}${M('dados', 1)}
<scr` + `ipt id="app"${separado ? ` src="site.js?v=${separado}"` : ''}>${separado ? '' : js}</scr` + `ipt>
</body>
</html>
`;

if (!NAVEGADOR) module.exports = { encaixar, molde, lerDados, pagina, qr, pixCodigo, chavePix, centavos, brl, dataBR, cssTema, lerDoacoes: t => lerDoacoes(t) };

/* ---------- 4. quem visita ---------- */
const $ = id => document.getElementById(id);
const CSS_FONTE = NAVEGADOR ? $('css')?.textContent : '', APP_FONTE = NAVEGADOR ? $('app').textContent : '';
let BASE, SUJO = false, LOJA = null, ultimaPilha = '', quandoSalvou = '';
const DESFAZER = [];

const pintar = () => {
  const y = scrollY, t = document.querySelector('.trilho')?.scrollLeft;
  $('site').innerHTML = pagina(D); document.body.classList.toggle('editando', ED);
  if (t) document.querySelector('.trilho').scrollLeft = t;
  if (ED) for (const e of $('site').querySelectorAll('[data-e]')) { e.contentEditable = 'plaintext-only'; if (e.contentEditable !== 'plaintext-only') e.contentEditable = 'true'; }
  if (self.claude && !LOJA) $('entrar').hidden = true;
  scrollTo({ top: y, behavior: 'instant' });
};
const pintarPix = () => {
  if (!$('qr')) return;
  $('qr').innerHTML = qr(pixCodigo(D.pix, VALOR));
  $('qr-valor').innerHTML = `<strong>${VALOR ? brl(VALOR) : 'Valor livre'}</strong>Aponte a câmera pelo app do banco`;
  document.querySelectorAll('.valores button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === VALOR));
};
let tempoRecado;
const naFrente = () => [...document.querySelectorAll('dialog[open]')].pop() || $('editor');
const recado = (t, fica) => {
  let r = $('recado'); if (!r) { r = document.createElement('p'); r.id = 'recado'; r.setAttribute('role', 'status'); }
  naFrente().append(r); r.textContent = t; clearTimeout(tempoRecado); if (!fica) tempoRecado = setTimeout(() => { r.textContent = ''; }, 4500);
};
const copiar = async (t, dito) => {
  try { await navigator.clipboard.writeText(t); recado(dito); return; } catch { /* navegador antigo ou dentro do Instagram */ }
  const c = document.createElement('textarea'); c.value = t; c.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(c); c.select(); c.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* sem permissão */ } c.remove();
  if (ok) recado(dito); else perguntar(`<p>Não consegui copiar sozinho. Segure o texto abaixo e copie:</p><p style="overflow-wrap:anywhere;user-select:all;margin-top:12px"><code>${esc(t)}</code></p>`, 'Fechar');
};
const janela = (id, cls = '') => {
  let j = $(id); if (!j) { j = document.createElement('dialog'); j.id = id; j.className = cls; j.addEventListener('close', () => { const r = $('recado'); if (r && j.contains(r)) naFrente().append(r); }); }   // o recado não some junto com a janela que fechou
  if (!j.open) $('editor').append(j); return j;                     // a última que abre é a que está na frente
};
const perguntar = (html, sim, nao, perigo) => new Promise(ok => {
  const j = janela('pergunta'); j.innerHTML = `<div>${html}</div><div class="botoes">${nao ? `<button class="bt linha pequeno" value="">${esc(nao)}</button>` : ''}<button class="bt pequeno ${perigo ? 'perigo' : ''}" value="1">${esc(sim)}</button></div>`;
  let r = false; j.onclick = e => { const b = e.target.closest('button'); if (b) { r = !!b.value; j.close(); } }; j.onclose = () => ok(r); j.showModal();
});

let VISTA = [], VI = 0;
const fotosDe = ref => { const [t, id, i] = ref.split(':');
  const l = t === 'album' ? D.secoes.find(s => s.id === id).fotos.map(f => ({ src: f.src, alt: f.alt, l: f.l || f.alt }))
    : t === 'diario' ? D.diario.find(x => x.id === id).f.map(f => ({ src: f.src, alt: f.alt, l: f.alt }))
      : (g => g.a.map(a => ({ ...a, alt: `${ROTULO[a.t] || 'Documento'}: ${g.o}`, l: `${ROTULO[a.t] || 'Documento'}, ${g.o}` })))(D.gastos.find(x => x.id === id));
  const alvo = l[+i], so = l.filter(x => !x.pdf); return [so, so.indexOf(alvo)]; };
const ver = ref => { [VISTA, VI] = fotosDe(ref); const j = janela('visor');
  const mostra = () => { const f = VISTA[VI]; j.innerHTML = `<div class="q"><div class="alto"><p>${esc(f.l)}</p><button class="ic" data-v="x" aria-label="Fechar">${IC.x}</button></div><div class="meio"><img src="${esc(urlDe(f.src))}" alt="${esc(f.alt)}"></div><div class="baixo">${VISTA.length > 1 ? `<button class="ic" data-v="-1" aria-label="Anterior">${IC.esq}</button><button class="ic" data-v="1" aria-label="Próxima">${IC.dir}</button>` : ''}</div></div>`; };
  const anda = n => { VI = (VI + n + VISTA.length) % VISTA.length; mostra(); };
  j.onclick = e => { if (e.target.tagName === 'IMG') return e.target.parentElement.classList.toggle('zoom'); const b = e.target.closest('button'); if (b ? b.dataset.v === 'x' : e.target.classList.contains('meio')) j.close(); else if (b) anda(+b.dataset.v); };
  j.onkeydown = e => { if (VISTA.length > 1 && e.key === 'ArrowRight') anda(1); if (VISTA.length > 1 && e.key === 'ArrowLeft') anda(-1); };
  mostra(); if (!j.open) j.showModal(); };

const ACOES = {
  valor(b) { VALOR = +b.dataset.v === VALOR ? 0 : +b.dataset.v; $('outro-valor').value = ''; pintarPix(); },
  'copiar-pix': () => copiar(pixCodigo(D.pix, VALOR), 'Código copiado. Agora cole em Pix Copia e Cola, no app do banco.'),
  'copiar-chave': () => copiar(chavePix(D.pix), 'Chave Pix copiada.'),
  'copiar-link': () => { const l = enderecoDe(D); if (l) copiar(l, 'Link copiado.'); else recado('O endereço do site ainda não foi preenchido em Ajustes.'); },
  volta(b) { const i = +b.dataset.i; if (ED) return folhaSessao(i); MARCADA = MARCADA === i ? -1 : i; document.querySelectorAll('.volta').forEach((v, k) => v.setAttribute('aria-pressed', k === MARCADA)); $('volta-info').innerHTML = voltaInfo(D, MARCADA); },
  ver: b => ver(b.dataset.ver),
  todas() { TODAS = true; pintar(); },
  rolar(b) { const t = b.closest('section').querySelector('.trilho'); t.scrollBy({ left: b.dataset.v * t.clientWidth * .7, behavior: 'smooth' }); },
  entrar: () => entrar()
};

/* ---------- 5. quem edita ---------- */
const guardarPasso = antes => { if (DESFAZER.at(-1) !== antes) DESFAZER.push(antes); if (DESFAZER.length > 60) DESFAZER.shift(); };
const mudou = () => { SUJO = true; barraEdicao(); salvarRascunho(); };
const mudar = f => { guardarPasso(JSON.stringify(D)); f(D); mudou(); pintar(); aplicarTema(); };
/* as faixas encostam uma na outra sem cortar o rabinho do "j": a altura depende da letra que carregou */
const ajustarFaixas = () => { const f = fonte(D), x = document.createElement('canvas').getContext('2d'); x.font = `${f.p || 400} 100px "${f.t}",${f.r}`; const m = x.measureText('x'), a = (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 100; if (a > .8 && a < 2.2) document.documentElement.style.setProperty('--pauta', (a + .17).toFixed(3)); };
const carregarFaixas = () => document.fonts?.load(`${fonte(D).p || 400} 40px "${fonte(D).t}"`).catch(() => 0).then(ajustarFaixas);
const aplicarTema = () => { $('tema').textContent = cssTema(D); const u = urlFonte(D); if ($('fonte').getAttribute('href') !== u) { $('fonte').onload = carregarFaixas; $('fonte').href = u; } };

const barraEdicao = () => {
  let p = document.querySelector('.painel, .abre-edicao'); p?.remove();
  if (!LOJA) return;
  if (!ED) { $('editor').insertAdjacentHTML('beforeend', `<button class="abre-edicao" data-a="editar">${IC.lapis}Editar site</button>`); return; }
  const s = p?.querySelector('.linha')?.scrollLeft;
  $('editor').insertAdjacentHTML('beforeend', `<div class="painel" role="toolbar" aria-label="Edição do site"><div class="linha"><button data-a="contas">Contas</button><button data-a="pix">Pix</button><button data-a="sessoes">Sessões</button><button data-a="diario">Diário</button><button data-a="aparencia">Aparência</button><button data-a="partes">Partes</button><button data-a="ajustes">Ajustes</button></div>
<div class="fim"><p${SUJO || quandoSalvou ? '' : ' class="largo"'}>${SUJO ? 'Ainda não publicado' : quandoSalvou || 'Toque no que quiser mudar'}</p><button data-a="desfazer"${DESFAZER.length ? '' : ' disabled'}>Desfazer</button><button data-a="sair">Ver site</button><button class="pub" data-a="publicar"${SUJO ? '' : ' disabled'}>Publicar</button></div></div>`);
  if (s) document.querySelector('.painel .linha').scrollLeft = s;
};

/* rascunho no próprio aparelho: se a aba fechar, nada se perde */
const banco = () => new Promise((ok, nao) => { const r = indexedDB.open('site-frodo', 1); r.onupgradeneeded = () => r.result.createObjectStore('r'); r.onsuccess = () => ok(r.result); r.onerror = () => nao(r.error); });
const noBanco = async (modo, f) => { try { const b = await banco(); return await new Promise((ok, nao) => { const t = b.transaction('r', modo), q = f(t.objectStore('r')); t.oncomplete = () => ok(q.result); t.onerror = () => nao(t.error); }); } catch { return null; } };
let tempoRascunho;
const salvarRascunho = () => { clearTimeout(tempoRascunho); tempoRascunho = setTimeout(() => SUJO && noBanco('readwrite', s => s.put({ rev: BASE.rev, quando: Date.now(), dados: D, arquivos: [...pendentes].filter(([, p]) => !p.foi).map(([c, p]) => [c, p.blob]) }, 'rascunho')), 500); };
const limparRascunho = () => { clearTimeout(tempoRascunho); return noBanco('readwrite', s => s.delete('rascunho')); };
const igual = (a, b) => { const l = x => JSON.stringify({ ...x, rev: 0, atualizado: 0, historico: 0, site: { ...x.site, link: 0 } }); return l(a) === l(b); };
const oferecerRascunho = async () => {
  const r = await noBanco('readonly', s => s.get('rascunho')); if (!r?.dados || SUJO) return;
  if (igual(r.dados, D)) return limparRascunho();
  const h = new Date(r.quando), velho = r.rev !== BASE.rev;
  if (await perguntar(`<p><strong>Você tem alterações não publicadas</strong> de ${h.getDate()}/${h.getMonth() + 1}, ${String(h.getHours()).padStart(2, '0')}:${String(h.getMinutes()).padStart(2, '0')}.${velho ? ' O site já foi publicado de novo depois disso, então confira antes de publicar.' : ''}</p>`, 'Continuar editando', 'Descartar')) {
    r.arquivos.forEach(([c, b]) => pendentes.set(c, { blob: b, url: URL.createObjectURL(b) }));
    D = { ...r.dados, rev: BASE.rev }; SUJO = true; ED = true; pintar(); aplicarTema(); barraEdicao();
  } else limparRascunho();
};

/* painel lateral com formulário */
const folha = (titulo, corpo, o = {}) => {
  const j = janela('folha'); j.className = 'folha' + (o.baixa ? ' baixa' : '');
  j.innerHTML = `<form novalidate><header><h2>${esc(titulo)}</h2><button type="button" class="ic" data-f="fechar" aria-label="Fechar">${IC.x}</button></header><div class="corpo">${corpo}</div>${o.salvar || o.apagar || o.excluir ? `<footer>${o.apagar || o.excluir ? `<button type="button" class="bt pequeno perigo" data-f="apagar">Excluir</button>` : ''}${o.salvar ? `<button class="bt pequeno">${esc(o.ok || 'Salvar')}</button>` : ''}</footer>` : ''}</form>`;
  const fm = j.querySelector('form');
  fm.onsubmit = async e => { e.preventDefault(); if (!o.salvar) return; const r = await o.salvar(Object.fromEntries(new FormData(fm)), fm); if (r !== false) j.close(); };
  fm.onclick = async e => { const b = e.target.closest('[data-f]'); if (!b) return; if (b.dataset.f === 'fechar') j.close(); else if (b.dataset.f === 'apagar') { if (o.excluir) { if (await o.excluir()) j.close(); } else if (await perguntar(`<p>Excluir? Dá para voltar atrás em Desfazer.</p>`, 'Excluir', 'Cancelar', 1)) { o.apagar(); j.close(); } } else o[b.dataset.f]?.(b, fm, e); };
  fm.oninput = e => o.aoMudar?.(Object.fromEntries(new FormData(fm)), fm, e);
  if (!j.open) j.showModal(); j.querySelector('.corpo').scrollTop = 0; o.pronto?.(fm);
  return fm;
};
const erro = (fm, t) => { let e = fm.querySelector('.erro'); if (!e) { e = document.createElement('p'); e.className = 'erro'; e.setAttribute('role', 'alert'); fm.querySelector('.corpo').append(e); } e.textContent = t; e.scrollIntoView({ block: 'nearest' }); return false; };
const campo = (rot, nome, v, o = {}) => `<label>${rot}<input name="${nome}" id="f-${nome}" value="${esc(v)}" type="${o.tipo || 'text'}"${o.modo ? ` inputmode="${o.modo}"` : ''}${o.ex ? ` placeholder="${esc(o.ex)}"` : ''} autocomplete="${o.auto || 'off'}">${o.dica ? `<span class="dica">${o.dica}</span>` : ''}</label>`;
const escolha = (rot, nome, ops, v) => `<label>${rot}<select name="${nome}" id="f-${nome}">${Object.entries(ops).map(([k, t]) => `<option value="${esc(k)}"${String(v) === k ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const segmento = (rot, nome, ops, v) => `<fieldset><legend>${rot}</legend><div class="segmento">${Object.entries(ops).map(([k, t]) => `<label><input type="radio" name="${nome}" value="${esc(k)}"${v === k ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;

/* arquivos: diminui a foto, tira a localização e os dados da câmera, e deixa cobrir o que for pessoal */
const escolher = (aceita, varios) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = aceita; i.multiple = !!varios; i.onchange = () => ok([...i.files]); i.oncancel = () => ok([]); i.click(); });
const paraTela = async (b, max) => {
  let im; try { im = await createImageBitmap(b, { imageOrientation: 'from-image' }); } catch { throw Error('Não consegui abrir essa imagem. Salve como JPG ou PNG e tente de novo.'); }
  const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c;
};
const emJpg = (c, q) => new Promise(ok => c.toBlob(ok, 'image/jpeg', q));
const novaFoto = async (b, nome) => { const c = await paraTela(b, 1600); recado('Preparando a foto…', 1); const src = await LOJA.guardar(await emJpg(c, .82), `fotos/${slug(nome || 'foto')}-${sorteio()}.jpg`); recado('Foto pronta.'); return { src, w: c.width, h: c.height, x: 50, y: 50, alt: '' }; };
const paginasPdf = async b => {                                    // cada página do PDF vira imagem, para poder cobrir dados
  const base = self.claude ? 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/' : new URL('lib/', document.baseURI).href, p = await import(base + 'pdf.min.mjs'); p.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const doc = await p.getDocument({ data: await b.arrayBuffer(), isEvalSupported: false }).promise, telas = [];
  for (let i = 1; i <= Math.min(doc.numPages, 10); i++) { const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1 }), e = pg.getViewport({ scale: Math.min(3, 1700 / v.width) }), c = document.createElement('canvas'); c.width = e.width; c.height = e.height; await pg.render({ canvasContext: c.getContext('2d'), canvas: c, viewport: e }).promise; telas.push({ tela: c, pdf: { conteudo: await pg.getTextContent(), vista: e } }); }
  return telas;
};
const encolher = (t, max) => { const k = max / Math.max(t.width, t.height); if (k >= 1) return t; const c = document.createElement('canvas'); c.width = Math.round(t.width * k); c.height = Math.round(t.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, c.width, c.height); return c; };
/* leitor de notas (nota.js): fica junto do site no GitHub e roda no aparelho. Se não der certo, a pessoa preenche à mão */
let NOTA; const abrirNota = () => NOTA ||= import(new URL('nota.js', document.baseURI).href).catch(e => { NOTA = null; throw e; });
const lerNota = async f => {
  let novo = true; try { novo = !await caches.has('leitor-de-notas-1'); } catch { /* sem armazenamento */ } recado(novo ? 'Baixando o leitor de notas. É só na primeira vez…' : 'Lendo a nota…', 1);
  try { const n = await abrirNota(); return await Promise.race([n.lerNota(f.tela, f.pdf), new Promise((_, nao) => setTimeout(nao, 120000))]); } catch { return null; } finally { recado(''); }
};
const tarjar = (tela, qual, lida) => new Promise(ok => {
  const j = janela('tarja'), L = tela.width, A = tela.height, dedos = new Map(); let base = tela, tar = (lida?.tarjas || []).map(q => Object.assign(q.map(([x, y]) => [x * L, y * A]), { auto: 1 })), passos = [], agora = null, r = null, z = 1, tx = 0, ty = 0, pinca = null;
  const pede = 'CPF, endereço, telefone, código de barras e QR code';
  j.innerHTML = `<div class="q"><div class="alto"><h2>Cubra os dados pessoais${qual ? `, ${qual}` : ''}</h2><p>${!lida ? `Arraste o dedo por cima de ${pede}.` : tar.length ? `Já cobri o que reconheci. <strong>Confira se sobrou</strong> ${pede}: arraste o dedo para cobrir, toque em uma tarja para tirar.` : `Não reconheci nenhum, mas <strong>confira</strong>: ${pede}. Arraste o dedo para cobrir.`} Com dois dedos você aproxima. Depois de publicado, o arquivo fica público.</p></div><div class="meio"><canvas></canvas></div><div class="baixo"><button data-v="volta">Desfazer</button><button data-v="gira">Girar</button><button data-v="nao">Cancelar</button><button class="ok" data-v="ok">Usar arquivo</button></div></div>`;
  const c = j.querySelector('canvas'), x = c.getContext('2d'), meio = j.querySelector('.meio'), quatro = ([a, b, d, e]) => [[a, b], [d, b], [d, e], [a, e]];
  const desenha = fim => { c.width = base.width; c.height = base.height; x.drawImage(base, 0, 0); for (const q of agora ? [...tar, quatro(agora)] : tar) { x.beginPath(); q.forEach(p => x.lineTo(...p)); x.closePath(); x.fillStyle = '#111'; x.fill(); if (q.auto && !fim) { x.strokeStyle = '#F2B24C'; x.lineWidth = Math.max(2, c.width / 420); x.stroke(); } } };
  const encaixa = () => { c.style.maxHeight = meio.clientHeight + 'px'; mostra(); };
  const mostra = () => { const l = c.offsetWidth, a = c.offsetHeight; tx = Math.min(0, Math.max(l - l * z, tx)); ty = Math.min(0, Math.max(a - a * z, ty)); c.style.transform = z > 1 ? `translate(${tx}px,${ty}px) scale(${z})` : ''; };
  const pega = (x, y) => { const b = c.getBoundingClientRect(); return { ox: b.left - tx, oy: b.top - ty, px: (x - b.left) / z, py: (y - b.top) / z }; }, leva = (p, nz, x, y) => { z = Math.min(8, Math.max(1, nz)); tx = x - p.ox - p.px * z; ty = y - p.oy - p.py * z; mostra(); };
  const dois = () => { const [a, b] = [...dedos.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const onde = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * c.width / b.width, (e.clientY - b.top) * c.height / b.height]; };
  const dentro = ([x, y], q) => { let d = false; for (let i = 0, k = 3; i < 4; k = i++) if ((q[i][1] > y) !== (q[k][1] > y) && x < (q[k][0] - q[i][0]) * (y - q[i][1]) / (q[k][1] - q[i][1]) + q[i][0]) d = !d; return d; };
  const muda = f => { passos.push([...tar]); f(); desenha(); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 2) { agora = null; desenha(); const [d, x, y] = dois(); pinca = { d, z, p: pega(x, y) }; } else if (dedos.size === 1 && !pinca) { const p = onde(e); agora = [...p, ...p]; } };
  c.onpointermove = e => { if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, [e.clientX, e.clientY]); if (pinca) { if (dedos.size === 2) { const [d, x, y] = dois(); leva(pinca.p, pinca.z * d / pinca.d, x, y); } return; } if (agora) { [agora[2], agora[3]] = onde(e); desenha(); } };
  c.onpointerup = c.onpointercancel = e => { dedos.delete(e.pointerId); if (pinca) { if (!dedos.size) pinca = null; return; } const q = agora; agora = null; if (!q || e.type === 'pointercancel') return desenha(); const k = c.width / (c.offsetWidth * z);
    if (Math.abs(q[2] - q[0]) > 7 * k && Math.abs(q[3] - q[1]) > 3 * k) return muda(() => tar.push(quatro(q))); const i = tar.findLastIndex(t => dentro([q[0], q[1]], t)); if (i >= 0) muda(() => tar.splice(i, 1)); else desenha(); };
  c.onwheel = e => { e.preventDefault(); leva(pega(e.clientX, e.clientY), z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); };
  j.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v === 'volta' && passos.length) { tar = passos.pop(); desenha(); } if (v === 'nao') j.close();
    if (v === 'gira') { const g = document.createElement('canvas'), h = base.height; g.width = h; g.height = base.width; const y = g.getContext('2d'); y.translate(h, 0); y.rotate(Math.PI / 2); y.drawImage(base, 0, 0); base = g; tar = tar.map(q => Object.assign(q.map(([a, b]) => [h - b, a]), { auto: q.auto })); passos = []; z = 1; desenha(); encaixa(); }
    if (v === 'ok') { desenha(1); r = c; j.close(); } };
  j.onclose = async () => { removeEventListener('resize', encaixa); ok(r && { blob: await emJpg(r, .86), w: r.width, h: r.height }); };
  desenha(); j.showModal(); encaixa(); addEventListener('resize', encaixa);
});
/* recebe fotos e PDFs, lê, passa pela tarja e devolve os anexos prontos. usar(leitura) recebe o que foi lido em cada página */
const receber = async (lista, nome, usar) => {
  const anexos = [];
  for (const b of lista) {
    const pdf = b.type === 'application/pdf' || /\.pdf$/i.test(b.name); let folhas;
    if (pdf) { recado('Abrindo o PDF…', 1); try { folhas = await paginasPdf(b); recado(''); } catch { recado('');
      if (await perguntar('<p>Não consegui abrir este PDF para cobrir os dados pessoais. Se ele mostra CPF ou endereço, cancele e envie uma foto ou captura de tela.</p>', 'Enviar assim mesmo', 'Cancelar')) anexos.push({ src: await LOJA.guardar(b, `comprovantes/${slug(nome())}-${sorteio()}.pdf`), t: 'nota', pdf: 1 });
      continue; } } else folhas = [{ tela: await paraTela(b, usar ? 3000 : 2000) }];
    for (const [i, f] of folhas.entries()) {
      const l = usar ? await lerNota(f) : null; let t = encolher(f.tela, 2000); if (l?.giro) t = (await abrirNota()).girar(t, l.giro);
      const r = await tarjar(t, folhas.length > 1 ? `página ${i + 1} de ${folhas.length}` : '', l); f.tela.width = 0; if (!r) continue;
      if (usar) usar(l); recado('Guardando o arquivo…', 1); anexos.push({ src: await LOJA.guardar(r.blob, `comprovantes/${slug(nome())}-${sorteio()}.jpg`), t: l?.t || '' }); recado('');
    }
  }
  return anexos;
};
const tentar = async f => { try { return await f(); } catch (e) { recado(''); recado(e?.message || 'Não deu certo. Tente de novo.'); } };

/* contas */
const excluir = async (lista, id, depois) => {
  const x = D[lista].find(g => g.id === id), gasto = lista === 'gastos', n = x.a?.length, feita = gasto && x.s && D.voltas.lista[x.s - 1]?.s === 'feita', fica = LOJA.tipo === 'github' && BASE[lista].some(g => g.id === id);
  if (!await perguntar(`<p>Excluir ${gasto ? 'o gasto' : 'a doação'} de <strong>${brl(x.v)}</strong> (${esc(gasto ? x.o : x.n || 'Anônimo')}, ${dataBR(x.d)})?</p><p class="dica">${n ? `${n > 1 ? `Os ${n} arquivos dele saem` : 'O arquivo dele sai'} do site junto${fica ? `, mas ${n > 1 ? 'continuam' : 'continua'} no histórico do GitHub` : ''}. ` : ''}${feita ? `A sessão ${x.s} continua marcada como feita. Para mudar, toque no número dela na página. ` : ''}Dá para voltar atrás em Desfazer.</p>`, 'Excluir', 'Cancelar', 1)) return false;
  mudar(d => { d[lista] = d[lista].filter(g => g.id !== id); }); depois?.(); recado(`${gasto ? 'Gasto excluído' : 'Doação excluída'}. Falta publicar.`); return true;
};
const folhaContas = () => {
  const r = resumo(D), item = (x, a, t) => `<div><button type="button" class="nome" data-f="${a}" data-id="${esc(x.id)}">${esc(t)}<small>${dataBR(x.d)}${a === 'gasto' ? (x.a?.length ? `, ${plural(x.a.length, 'arquivo', 'arquivos')}` : ', sem nota') : ''}</small></button><strong>${brl(x.v)}</strong><button type="button" class="lixo" data-f="tira" data-l="${a === 'gasto' ? 'gastos' : 'doacoes'}" data-id="${esc(x.id)}" aria-label="Excluir: ${esc(t)}, ${brl(x.v)}">${IC.lixo}</button></div>`;
  folha('Contas', `<p>Entrou <strong>${brl(r.e)}</strong>, saiu <strong>${brl(r.s)}</strong>, em caixa <strong>${brl(r.c)}</strong>.</p>
<div class="botoes"><button type="button" class="bt pequeno" data-f="novoGasto">Lançar gasto</button><button type="button" class="bt linha pequeno" data-f="novaDoacao">Lançar doação</button><button type="button" class="bt linha pequeno" data-f="colar">Colar várias doações</button></div>${D.gastos.length || D.doacoes.length ? '<p class="dica">Lançou errado? Toque no nome para corrigir ou na lixeira para excluir.</p>' : ''}
<h3>Gastos</h3><div class="lista">${recentes(D.gastos).map(x => item(x, 'gasto', x.o)).join('') || '<p class="dica">Nenhum ainda.</p>'}</div>
<h3>Doações</h3><div class="lista">${recentes(D.doacoes).map(x => item(x, 'doacao', x.n || 'Anônimo')).join('') || '<p class="dica">Nenhuma ainda.</p>'}</div>`,
    { novoGasto: () => folhaGasto(), novaDoacao: () => folhaDoacao(), colar: folhaColar, gasto: b => folhaGasto(b.dataset.id), doacao: b => folhaDoacao(b.dataset.id),
      tira: b => { const y = $('folha').querySelector('.corpo').scrollTop; excluir(b.dataset.l, b.dataset.id, () => { folhaContas(); $('folha').querySelector('.corpo').scrollTop = y; }); } });
};
const folhaGasto = id => {
  const x = D.gastos.find(g => g.id === id) || { d: hoje(), o: '', c: 'quimio', v: 0, a: [], s: '' }; let a = copia(x.a || []);
  const arqs = () => a.map((f, i) => `<div>${f.pdf ? '<span class="pdf">PDF</span>' : `<img src="${esc(urlDe(f.src))}" alt="">`}<div><select aria-label="Tipo do arquivo" data-i="${i}" class="tipo-arq">${Object.entries(ROTULO).map(([k, t]) => `<option value="${k}"${f.t === k ? ' selected' : ''}>${t}</option>`).join('')}</select><div class="botoes">${f.pdf ? '' : `<button type="button" data-f="cobrir" data-i="${i}">Cobrir dados</button>`}<button type="button" data-f="tirar" data-i="${i}">Remover</button></div></div></div>`).join('');
  const redesenha = fm => { fm.querySelector('.arqs').innerHTML = arqs(); };
  const N = D.voltas.lista.length, proxima = D.voltas.lista.findIndex(v => v.s !== 'feita') + 1, le = !self.claude, mexidos = new Set(), lidos = {}, avisos = new Set();
  /* o que o leitor achou entra só nos campos em que ninguém mexeu, sempre com um lembrete de conferir */
  const marca = (fm, n, texto, duvida) => { const l = fm[n].closest('label'); l.querySelector('.lido')?.remove(); l.insertAdjacentHTML('beforeend', `<span class="lido${duvida ? ' duvida' : ''}">${texto}</span>`); };
  const usar = (fm, r) => {
    const livre = n => id ? !fm[n].value.trim() : !mexidos.has(n) && !(n in lidos), poe = (n, v, texto, duvida) => { fm[n].value = v; lidos[n] = !duvida; marca(fm, n, texto, duvida); }, gasto = !/^(receita|exame)$/.test(r?.t || '');
    if (!r) avisos.add('Não consegui ler o arquivo. Ele foi anexado, e você preenche à mão.');
    else {
      if (gasto && r.v) { if (livre('v') || (lidos.v === false && r.vCerto && !mexidos.has('v'))) poe('v', emCampo(r.v), r.vCerto ? 'Lido da nota. Confira.' : 'Li com dúvida. Confira na nota.', !r.vCerto); else if (centavos(fm.v.value) !== r.v) avisos.add(`${r.t ? (r.t === 'nota' ? 'A nota' : 'O comprovante') : 'O arquivo'} mostra ${brl(r.v)}, e o valor lançado está ${fm.v.value ? brl(centavos(fm.v.value)) : 'em branco'}. Confira.`); }
      else if (gasto && livre('v')) marca(fm, 'v', 'Não achei o valor. Preencha.', 1);
      if (r.d && (livre('d') || (lidos.d === false && r.dCerto && !mexidos.has('d')))) poe('d', r.d, r.dCerto ? 'Lida da nota. Confira.' : 'Li com dúvida. Confira na nota.', !r.dCerto); else if (gasto && !r.d && livre('d')) marca(fm, 'd', 'Não achei a data. Confira.', 1);
      if (!id && r.c && livre('c')) poe('c', r.c, 'Escolhido pelo que está escrito na nota.');
      const q = fm.c.value === 'quimio' && r.c === 'quimio'; if (!id && q && proxima && livre('s')) poe('s', String(proxima), 'Sugestão: é a próxima da fila. Mude se for outra.');
      const o = q && fm.s.value ? (r.o || 'Quimioterapia').replace(/^Quimioterapia/, `${fm.s.value}ª sessão de químio`) : r.o || (r.quem && (r.t === 'comprovante' ? `Pagamento a ${r.quem}` : `Compra em ${r.quem}`)); if (o && livre('o')) poe('o', o, 'Sugestão. Escreva do jeito que quiser.');
    }
    const cx = fm.querySelector('.leitura'); cx.hidden = false; cx.innerHTML = `${r && !id ? '<p><strong>Preenchi com o que li.</strong> Confira cada campo antes de salvar.</p>' : ''}${[...avisos].map(t => `<p class="aviso">${esc(t)}</p>`).join('')}`; fm.querySelector('.corpo').scrollTop = 0;
  };
  folha(id ? 'Editar gasto' : 'Lançar gasto', `<div class="leitura"${le && !id ? '' : ' hidden'}><button type="button" class="bt" data-f="anexar">Preencher pela nota</button><p class="dica">Escolha a foto ou o PDF da nota e do comprovante. O site lê o valor, a data e o tipo aqui no aparelho, e você confere.</p></div>
${campo('O que foi pago', 'o', x.o, { ex: 'Ex.: 2ª sessão de químio' })}
<div class="dois">${campo('Valor (R$)', 'v', emCampo(x.v), { modo: 'decimal', ex: '0,00' })}${campo('Data', 'd', x.d, { tipo: 'date' })}</div>
${escolha('Tipo', 'c', CATEGORIA, x.c)}
${escolha('É o pagamento de qual sessão?', 's', { '': 'Nenhuma', ...Object.fromEntries(D.voltas.lista.map((v, i) => [String(i + 1), `Sessão ${i + 1} de ${N} (${ESTADO[v.s]})`])) }, x.s || '')}
<label class="marca-op"><input type="checkbox" name="feita" id="f-feita"${x.s && D.voltas.lista[x.s - 1]?.s === 'feita' ? ' checked' : ''}>Marcar essa sessão como feita</label>
<div><p style="font-weight:600;margin-bottom:8px">Nota fiscal e comprovante</p><div class="arqs">${arqs()}</div><button type="button" class="bt linha pequeno" data-f="anexar" style="margin-top:12px">Adicionar foto ou PDF</button></div>`, {
    async anexar(b, fm) { const l = await escolher('image/*,application/pdf', 1); if (!l.length) return; await tentar(async () => { const novos = await receber(l, () => `${fm.d.value} ${fm.o.value || 'gasto'}`, le && (r => usar(fm, r))); for (const n of novos) { n.t ||= a.length ? 'comprovante' : 'nota'; a.push(n); } redesenha(fm); }); },
    tirar(b, fm) { a.splice(+b.dataset.i, 1); redesenha(fm); },
    async cobrir(b, fm) { const f = a[+b.dataset.i]; await tentar(async () => { const r = await tarjar(await paraTela(await (await fetch(urlDe(f.src))).blob(), 2000)); if (r) { f.src = await LOJA.guardar(r.blob, `comprovantes/${slug(`${fm.d.value} ${fm.o.value || 'gasto'}`)}-${sorteio()}.jpg`); redesenha(fm); } }); },
    aoMudar(v, fm, e) { if (e.target.classList.contains('tipo-arq')) a[+e.target.dataset.i].t = e.target.value; else { mexidos.add(e.target.name); e.target.closest('label')?.querySelector('.lido')?.remove(); } },
    async salvar(v, fm) {
      if (!v.o.trim()) return erro(fm, 'Escreva o que foi pago.'); if (!centavos(v.v)) return erro(fm, 'Coloque o valor pago.');
      const igual = !id && D.gastos.find(g => g.v === centavos(v.v) && g.d === (v.d || hoje())); if (igual && !await perguntar(`<p>Já existe um gasto de <strong>${brl(igual.v)}</strong> nesse mesmo dia: ${esc(igual.o)}. Lançar mesmo assim?</p>`, 'Lançar', 'Voltar')) return false;
      mudar(d => { const n = { id: id || sorteio(), d: v.d || hoje(), o: v.o.trim(), c: v.c, v: centavos(v.v), s: v.s, a }, i = d.gastos.findIndex(g => g.id === id); if (i < 0) d.gastos.push(n); else d.gastos[i] = n;
        if (v.s && v.feita) { const s = d.voltas.lista[v.s - 1]; s.s = 'feita'; s.d = n.d; } }); recado('Gasto lançado. Falta publicar.');
    }, excluir: id && (() => excluir('gastos', id))
  });
};
const folhaDoacao = id => {
  const x = D.doacoes.find(g => g.id === id) || { d: hoje(), n: '', v: 0, m: '' };
  folha(id ? 'Editar doação' : 'Lançar doação', `${campo('Valor (R$)', 'v', emCampo(x.v), { modo: 'decimal', ex: '0,00' })}${campo('Data', 'd', x.d, { tipo: 'date' })}${campo('Quem doou', 'n', x.n, { ex: 'Anônimo', dica: 'Use só o primeiro nome, e só se a pessoa topar aparecer. Em branco, entra como Anônimo.' })}${campo('Recado de quem doou (opcional)', 'm', x.m)}`, {
    salvar(v, fm) { if (!centavos(v.v)) return erro(fm, 'Coloque o valor da doação.'); mudar(d => { const n = { id: id || sorteio(), d: v.d || hoje(), n: v.n.trim(), v: centavos(v.v), m: v.m.trim() }, i = d.doacoes.findIndex(g => g.id === id); if (i < 0) d.doacoes.push(n); else d.doacoes[i] = n; }); recado('Doação lançada. Falta publicar.'); },
    excluir: id && (() => excluir('doacoes', id))
  });
};
/* uma doação por linha, em qualquer ordem: "20/12 Maria 50,00" */
const lerDoacoes = t => String(t).split('\n').map(l => {
  let r = l.trim(); if (!r) return null; let d = hoje();
  r = r.replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, (_, a, b, c) => { const h = hoje(), ano = c ? (c.length === 2 ? '20' + c : c) : h.slice(0, 4), q = `${b.padStart(2, '0')}-${a.padStart(2, '0')}`; const longe = !c && new Date(ano, b - 1, a) - new Date() > 6e9; d = `${longe ? ano - 1 : ano}-${q}`; return ' '; });
  const v = [...r.matchAll(/(?:R\$\s*)?(\d[\d.]*(?:,\d{1,2})?|\d+\.\d{1,2})(?![\d/])/g)].pop(); if (!v || !centavos(v[1])) return null;
  return { d, v: centavos(v[1]), n: (r.slice(0, v.index) + ' ' + r.slice(v.index + v[0].length)).replace(/[;|\t]+|\s[-–]\s/g, ' ').replace(/\s+/g, ' ').trim().replace(/^an[oô]nim[oa]$/i, ''), m: '' };
}).filter(Boolean);
const folhaColar = () => folha('Colar várias doações', `<label>Uma doação por linha<textarea name="t" id="f-t" placeholder="20/12 Maria 50,00&#10;20/12 João 25&#10;21/12 100,00"></textarea><span class="dica">Data, nome e valor, em qualquer ordem. Sem nome, entra como Anônimo. Sem data, vale hoje.</span></label><div class="lista previa"></div>`, {
  ok: 'Lançar todas', aoMudar(v, fm) { const l = lerDoacoes(v.t); fm.querySelector('.previa').innerHTML = l.length ? `<p><strong>${plural(l.length, 'doação', 'doações')}, ${brl(soma(l))}</strong></p>` + l.map(x => `<div><span style="flex:1">${esc(x.n) || 'Anônimo'}, ${dataBR(x.d)}</span><strong>${brl(x.v)}</strong></div>`).join('') : ''; },
  salvar(v, fm) { const l = lerDoacoes(v.t); if (!l.length) return erro(fm, 'Não encontrei nenhum valor. Escreva uma doação por linha.'); mudar(d => d.doacoes.push(...l.map(x => ({ id: sorteio(), ...x })))); recado(`${plural(l.length, 'doação lançada', 'doações lançadas')}. Falta publicar.`); }
});

/* Pix */
const EXEMPLO = { aleatoria: '123e4567-e89b-12d3-a456-426614174000', email: 'nome@exemplo.com', telefone: '48 99999-9999', cpf: '000.000.000-00', cnpj: '00.000.000/0000-00' };
const folhaPix = () => {
  const p = D.pix, dados = v => ({ tipo: v.tipo, chave: v.chave, nome: v.nome, cidade: v.cidade });
  const aviso = v => !v.chave ? '' : !chavePix(dados(v)) ? `<p class="erro">Essa chave não parece ser do tipo ${esc(PIX_TIPOS[v.tipo])}. Confira os números.</p>` : !v.nome.trim() || !v.cidade.trim() ? '' : `<div class="qr" style="width:210px;padding:12px;border:1px solid var(--linha)">${qr(pixCodigo(dados(v), 100))}</div><p class="dica" style="text-align:center">Este código é de teste, com R$ 1,00. Leia no app do seu banco e veja se aparece o nome certo antes de divulgar.</p>`;
  folha('Dados do Pix', `${escolha('Tipo da chave', 'tipo', PIX_TIPOS, p.tipo)}
${campo('Chave Pix', 'chave', p.chave, { ex: EXEMPLO[p.tipo], dica: 'A chave fica visível para todo mundo. A aleatória é a melhor, porque não mostra CPF nem telefone. Dá para criar uma no app do banco.' })}
${campo('Nome de quem recebe', 'nome', p.nome, { dica: 'Do jeito que aparece no banco. É por ele que a pessoa confere se está doando certo.' })}${campo('Cidade', 'cidade', p.cidade, { ex: 'Ex.: Florianópolis' })}
${campo('Valores sugeridos (R$)', 'valores', (p.valores || []).map(v => v / 100).join(', '), { ex: '20, 50, 100, 200' })}<div class="previa">${aviso({ ...p })}</div>`, {
    aoMudar(v, fm, e) { if (e.target.name === 'tipo') fm.chave.placeholder = EXEMPLO[v.tipo]; fm.querySelector('.previa').innerHTML = aviso(v); },
    salvar(v, fm) { if (v.chave.trim() && !chavePix(dados(v))) return false; if (v.chave.trim() && (!v.nome.trim() || !v.cidade.trim())) return erro(fm, 'Preencha também o nome e a cidade de quem recebe.');
      mudar(d => { d.pix = { ...dados(v), chave: v.chave.trim(), nome: v.nome.trim(), cidade: v.cidade.trim(), valores: v.valores.split(/[,;]\s*|\s+/).map(centavos).filter(Boolean).slice(0, 8) }; }); }
  });
};

/* sessões */
const folhaSessao = i => { const x = D.voltas.lista[i];
  folha(`Sessão ${i + 1}`, `${segmento('Situação', 's', { falta: 'Falta', garantida: 'Garantida', feita: 'Feita' }, x.s)}${campo('Data', 'd', x.d, { tipo: 'date', dica: 'Se ainda não aconteceu, é a data marcada.' })}${campo('Observação (opcional)', 'n', x.n, { ex: 'Ex.: garantida pela rifa' })}`,
    { salvar: v => mudar(d => { d.voltas.lista[i] = { s: v.s, d: v.d, n: v.n.trim() }; }) }); };
const folhaSessoes = () => folha('Sessões', `${campo('Quantas sessões o protocolo tem', 'q', D.voltas.lista.length, { tipo: 'number', modo: 'numeric' })}${campo('Custo de cada sessão (R$)', 'custo', emCampo(D.voltas.custo), { modo: 'decimal', ex: '0,00', dica: 'Com o custo preenchido, o site mostra a meta total e o botão "1 sessão". Em branco, nada disso aparece.' })}<p class="dica">Para mudar uma sessão só, toque no número dela na página.</p>`, {
  async salvar(v, fm) { const n = Math.round(+v.q); if (!(n >= 1 && n <= 60)) return erro(fm, 'Use um número de 1 a 60.');
    if (D.voltas.lista.slice(n).some(x => x.s !== 'falta') && !await perguntar('<p>Isso apaga sessões que já estão garantidas ou feitas. Continuar?</p>', 'Continuar', 'Cancelar')) return false;
    mudar(d => { d.voltas.custo = centavos(v.custo); d.voltas.lista = Array.from({ length: n }, (_, i) => d.voltas.lista[i] || { s: 'falta', d: '', n: '' }); }); } });

/* diário */
const folhaDiario = () => folha('Diário', `<p class="dica">Conte como foi a sessão, como ele está comendo, o que o exame mostrou. Quem doou adora acompanhar.</p><button type="button" class="bt pequeno" data-f="novo">Escrever atualização</button><div class="lista">${recentes(D.diario).map(x => `<div><button type="button" class="nome" data-f="abre" data-id="${esc(x.id)}">${esc(x.t || x.x.slice(0, 60) || 'Sem título')}<small>${dataBR(x.d)}</small></button></div>`).join('')}</div>`, { novo: () => folhaPost(), abre: b => folhaPost(b.dataset.id) });
const folhaPost = id => {
  const x = D.diario.find(p => p.id === id) || { d: hoje(), t: '', x: '', f: [] }; let f = copia(x.f || []);
  const fotos = () => f.map((p, i) => `<div><img src="${esc(urlDe(p.src))}" alt=""><div><input value="${esc(p.alt)}" data-i="${i}" class="leg" placeholder="O que aparece na foto" aria-label="Legenda da foto"><div class="botoes"><button type="button" data-f="tira" data-i="${i}">Remover</button></div></div></div>`).join('');
  folha(id ? 'Editar atualização' : 'Nova atualização', `${campo('Data', 'd', x.d, { tipo: 'date' })}${campo('Título', 't', x.t, { ex: 'Ex.: Segunda sessão feita' })}<label>Texto<textarea name="x" id="f-x">${esc(x.x)}</textarea></label><div><div class="arqs">${fotos()}</div><button type="button" class="bt linha pequeno" data-f="mais" style="margin-top:12px">Adicionar fotos</button></div>`, {
    async mais(b, fm) { const l = await escolher('image/*', 1); await tentar(async () => { for (const a of l) f.push(await novaFoto(a, 'diario ' + fm.d.value)); fm.querySelector('.arqs').innerHTML = fotos(); }); },
    tira(b, fm) { f.splice(+b.dataset.i, 1); fm.querySelector('.arqs').innerHTML = fotos(); },
    aoMudar(v, fm, e) { if (e.target.classList.contains('leg')) f[+e.target.dataset.i].alt = e.target.value; },
    salvar(v, fm) { if (!v.t.trim() && !v.x.trim() && !f.length) return erro(fm, 'Escreva alguma coisa ou coloque uma foto.'); mudar(d => { const n = { id: id || sorteio(), d: v.d || hoje(), t: v.t.trim(), x: v.x.trim(), f }, i = d.diario.findIndex(p => p.id === id); if (i < 0) d.diario.push(n); else d.diario[i] = n; }); recado('Atualização pronta. Falta publicar.'); },
    apagar: id && (() => mudar(d => { d.diario = d.diario.filter(p => p.id !== id); }))
  });
};

/* aparência, partes, ajustes */
const folhaAparencia = () => { const antes = JSON.stringify(D), c = cores(D); let guardou = false;
  const le = v => ({ paleta: v.paleta, cor: v.livre ? v.cor : '', escura: v.livre ? v.escura : '', fonte: v.fonte, faixas: !!v.faixas });
  folha('Aparência', `${segmento('Cores', 'paleta', Object.fromEntries(Object.entries(PALETAS).map(([k, p]) => [k, `<b class="bolas"><i style="background:${p.cor}"></i><i style="background:${p.escura}"></i><i style="background:${p.alerta}"></i></b>${p.nome}`])), D.tema.paleta)}
<label class="marca-op"><input type="checkbox" name="livre" id="f-livre"${D.tema.cor ? ' checked' : ''}>Escolher minhas próprias cores</label><div class="dois"><label>Cor principal<input type="color" name="cor" id="f-cor" value="${c.cor}"></label><label>Cor de apoio<input type="color" name="escura" id="f-escura" value="${c.escura}"></label></div>
${segmento('Letra', 'fonte', Object.fromEntries(Object.entries(FONTES).map(([k, f]) => [k, f.nome])), D.tema.fonte)}<label class="marca-op"><input type="checkbox" name="faixas" id="f-faixas"${D.tema.faixas ? ' checked' : ''}>Títulos em faixas de curativo</label>`, { baixa: 1,
    aoMudar(v, fm, e) { if (e.target.type === 'color') { fm.livre.checked = true; v.livre = 1; } if (e.target.name === 'paleta') { fm.livre.checked = false; v.livre = 0; fm.cor.value = PALETAS[v.paleta].cor; fm.escura.value = PALETAS[v.paleta].escura; } D.tema = le(v); aplicarTema(); pintar(); },
    salvar(v) { guardou = true; D = JSON.parse(antes); mudar(d => { d.tema = le(v); }); } });
  $('folha').onclose = () => { $('folha').onclose = null; if (!guardou) { D = JSON.parse(antes); aplicarTema(); pintar(); } };
};
const mover = (i, n) => mudar(d => { const [s] = d.secoes.splice(i, 1); d.secoes.splice(i + n, 0, s); });
const folhaPartes = () => folha('Partes da página', `<div class="lista">${D.secoes.map((s, i) => `<div><span class="nome">${esc(s.titulo || TIPOS[s.tipo])}<small>${TIPOS[s.tipo]}${s.visivel ? '' : ', escondida'}</small></span><button type="button" data-f="sobe" data-i="${i}" aria-label="Subir"${i ? '' : ' disabled'}>↑</button><button type="button" data-f="desce" data-i="${i}" aria-label="Descer"${i < D.secoes.length - 1 ? '' : ' disabled'}>↓</button><button type="button" data-f="olho" data-i="${i}">${s.visivel ? 'Esconder' : 'Mostrar'}</button></div>`).join('')}</div><button type="button" class="bt pequeno" data-f="nova">Adicionar parte</button>`, {
  sobe(b) { mover(+b.dataset.i, -1); folhaPartes(); }, desce(b) { mover(+b.dataset.i, 1); folhaPartes(); }, olho(b) { mudar(d => { const s = d.secoes[+b.dataset.i]; s.visivel = !s.visivel; }); folhaPartes(); }, nova: () => folhaNova() });
const folhaNova = () => folha('Adicionar parte', `${segmento('O que vai ter nela', 'tipo', { texto: 'Texto com foto', album: 'Fotos', perguntas: 'Perguntas' }, 'texto')}${campo('Título', 'titulo', '')}`, { ok: 'Adicionar', salvar(v, fm) {
  if (!v.titulo.trim()) return erro(fm, 'Dê um título.'); const id = `${slug(v.titulo)}-${sorteio().slice(0, 3)}`, s = { id, tipo: v.tipo, visivel: true, menu: '', titulo: v.titulo.trim(), texto: '' };
  if (v.tipo === 'texto') Object.assign(s, { fundo: 'claro', lado: 'direita', foto: { src: '' } }); if (v.tipo === 'album') s.fotos = []; if (v.tipo === 'perguntas') s.itens = [{ p: '', r: '' }];
  mudar(d => { const u = d.secoes.findIndex(x => x.tipo === 'final'); d.secoes.splice(u < 0 ? d.secoes.length : u, 0, s); }); setTimeout(() => $(id)?.scrollIntoView(), 60); } });
const folhaOpcoes = i => { const s = D.secoes[i]; folha('Opções desta parte', `${segmento('Fundo', 'fundo', { claro: 'Claro', cor: 'Cor principal', escuro: 'Cor de apoio' }, s.fundo || 'claro')}${segmento('Lado da foto', 'lado', { direita: 'Direita', esquerda: 'Esquerda' }, s.lado || 'direita')}${campo('Nome no menu do topo', 'menu', s.menu, { dica: 'Em branco, não aparece no menu.' })}`, {
  salvar: v => mudar(d => Object.assign(d.secoes[i], { fundo: v.fundo, lado: v.lado, menu: v.menu.trim() })), apagar: () => mudar(d => d.secoes.splice(i, 1)) }); };
const folhaAjustes = () => folha('Ajustes', `${campo('Nome no topo', 'nome', D.nome)}${campo('Título do site', 'titulo', D.site.titulo, { dica: 'Aparece na aba e quando alguém manda o link.' })}<label>Descrição do link<textarea name="descricao" id="f-descricao">${esc(D.site.descricao)}</textarea></label>${campo('Texto do botão de doar', 'botao', D.topo.botao)}
${campo('Instagram', 'instagram', D.contato.instagram, { ex: '@usuario' })}${campo('WhatsApp', 'whatsapp', D.contato.whatsapp, { modo: 'tel', ex: '48 99999-9999', dica: 'Fica público. Preencha só se a família quiser receber mensagens.' })}${campo('Frase do rodapé', 'rodape', D.site.rodape)}${campo('Endereço do site', 'link', D.site.link, { modo: 'url', ex: 'https://', dica: LOJA?.tipo === 'github' ? 'Preenchido sozinho quando você publica.' : 'É o link que vai no botão Copiar link e na mensagem do WhatsApp.' })}
<h3>Cópia de segurança</h3><p class="dica">Baixa tudo em um arquivo: textos, contas, fotos e notas. Serve para guardar ou para levar o site para outro lugar.</p><div class="botoes"><button type="button" class="bt linha pequeno" data-f="baixar">Baixar cópia</button><button type="button" class="bt linha pequeno" data-f="trazer">Usar uma cópia</button></div>
${LOJA?.sair ? `<h3>Este aparelho</h3><div class="botoes"><button type="button" class="bt linha pequeno" data-f="esquecer">Sair e esquecer a chave</button></div>` : ''}`, {
  baixar: () => tentar(baixarCopia), trazer: () => tentar(trazerCopia), esquecer() { LOJA.sair(); LOJA = null; ED = false; $('folha').close(); pintar(); barraEdicao(); recado('Pronto, este aparelho não edita mais o site.'); },
  salvar: v => mudar(d => { d.nome = v.nome.trim() || d.nome; Object.assign(d.site, { titulo: v.titulo.trim(), descricao: v.descricao.trim(), rodape: v.rodape.trim(), link: /^https?:\/\//.test(v.link.trim()) ? v.link.trim() : '' }); d.topo.botao = v.botao.trim() || d.topo.botao; d.contato = { instagram: insta(v.instagram), whatsapp: v.whatsapp.trim() }; }) });

/* foto */
const folhaFoto = cam => { const f = pegar(D, cam) || { src: '' }, m = /^(secoes\.\d+\.fotos)\.(\d+)$/.exec(cam); let n = copia(f);
  const corpo = () => `${n.src ? `<fieldset><legend>Toque no ponto que não pode ser cortado</legend><div class="foco" data-f="foco"><img src="${esc(urlDe(n.src))}" alt=""><i style="left:${n.x}%;top:${n.y}%"></i></div></fieldset>` : ''}<button type="button" class="bt linha pequeno" data-f="troca">${n.src ? 'Trocar foto' : 'Escolher foto'}</button>${campo('Descrição da foto', 'alt', n.alt, { dica: 'Para quem usa leitor de tela. Diga o que aparece nela.' })}${m ? `<div class="botoes"><button type="button" class="bt linha pequeno" data-f="antes"${+m[2] ? '' : ' disabled'}>Mover para antes</button><button type="button" class="bt linha pequeno" data-f="depois"${+m[2] < pegar(D, m[1]).length - 1 ? '' : ' disabled'}>Mover para depois</button></div>` : ''}`;
  const anda = p => { mudar(d => { const l = pegar(d, m[1]), [x] = l.splice(+m[2], 1); l.splice(+m[2] + p, 0, x); }); $('folha').close(); };
  folha('Foto', corpo(), { foco(b, fm, e) { const r = b.getBoundingClientRect(); n.x = Math.round((e.clientX - r.left) / r.width * 100); n.y = Math.round((e.clientY - r.top) / r.height * 100); b.querySelector('i').style.cssText = `left:${n.x}%;top:${n.y}%`; },
    async troca(b, fm) { const [a] = await escolher('image/*'); if (a) await tentar(async () => { const l = n.l; n = { ...await novaFoto(a, a.name.replace(/\.\w+$/, '')), ...(l !== undefined && { l: '' }) }; fm.querySelector('.corpo').innerHTML = corpo(); }); },
    antes: () => anda(-1), depois: () => anda(1), salvar(v) { n.alt = v.alt.trim(); mudar(d => por(d, cam, n)); },
    apagar: f.src && (() => mudar(d => { if (m) pegar(d, m[1]).splice(+m[2], 1); else por(d, cam, { src: '' }); })) }); };

/* cópia de segurança */
const todosArquivos = d => { const l = new Set(), p = x => { if (x && typeof x === 'object') { if (typeof x.src === 'string' && x.src) l.add(x.src); Object.values(x).forEach(p); } }; p(d); return [...l]; };
const emTexto = b => new Promise((ok, nao) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => nao(r.error); r.readAsDataURL(b); });
const deTexto = t => { const [c, b] = t.split(','), s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: /^data:([^;]+)/.exec(c)[1] }); };
const baixarCopia = async () => {
  recado('Juntando os arquivos…', 1); const arquivos = {}; for (const s of todosArquivos(D)) { const r = await fetch(urlDe(s)); if (r.ok) arquivos[s] = await emTexto(await r.blob()); }
  const nome = `copia-site-frodo-${hoje()}.json`, b = new Blob([JSON.stringify({ tipo: 'copia-site-frodo', dados: D, arquivos })], { type: 'application/json' });
  const dl = self.claude ? await claude.use('downloads') : null; if (self.claude && !dl) throw Error('Não dá para baixar por aqui.');
  if (dl) await dl.save({ filename: nome, data: b }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click(); } recado('Cópia pronta.');
};
const trazerCopia = async () => {
  const [a] = await escolher('.json,application/json'); if (!a) return; let c; try { c = JSON.parse(await a.text()); } catch { c = {}; } if (c.tipo !== 'copia-site-frodo' || !c.dados?.secoes) throw Error('Esse arquivo não é uma cópia deste site.');
  if (!await perguntar('<p>Trocar todo o conteúdo do site por esta cópia? Nada vai ao ar antes de você publicar.</p>', 'Trocar', 'Cancelar')) return;
  recado('Trazendo os arquivos…', 1); const novo = {}; for (const [s, t] of Object.entries(c.arquivos || {})) { const b = deTexto(t), ext = /pdf/.test(b.type) ? 'pdf' : 'jpg'; novo[s] = await LOJA.guardar(b, /^(fotos|comprovantes)\/[\w.-]+$/.test(s) ? s : `${ext === 'pdf' ? 'comprovantes' : 'fotos'}/${sorteio()}.${ext}`); }
  const p = x => { if (x && typeof x === 'object') { if (novo[x.src]) x.src = novo[x.src]; Object.values(x).forEach(p); } }; p(c.dados);
  $('folha')?.close(); mudar(() => { D = { ...c.dados, rev: BASE.rev }; }); recado('Cópia carregada. Confira e publique.');
};

Object.assign(ACOES, {
  editar() { ED = true; pintar(); barraEdicao(); }, sair() { ED = false; pintar(); barraEdicao(); },
  desfazer() { const a = DESFAZER.pop(); if (!a) return; D = { ...JSON.parse(a), rev: D.rev }; SUJO = !igual(D, BASE); barraEdicao(); salvarRascunho(); pintar(); aplicarTema(); },
  publicar: () => publicar(), contas: folhaContas, 'novo-gasto': () => folhaGasto(), 'nova-doacao': () => folhaDoacao(), gasto: b => folhaGasto(b.dataset.id), doacao: b => folhaDoacao(b.dataset.id), pix: folhaPix, sessoes: folhaSessoes, diario: folhaDiario, post: b => folhaPost(b.dataset.id), aparencia: folhaAparencia, partes: folhaPartes, ajustes: folhaAjustes,
  'nova-parte': folhaNova, opcoes: b => folhaOpcoes(+b.dataset.i), sobe: b => mover(+b.dataset.i, -1), desce: b => mover(+b.dataset.i, 1), esconde: b => mudar(d => { const s = d.secoes[+b.dataset.i]; s.visivel = !s.visivel; }),
  'ir-duvidas': () => document.querySelector('.perguntas')?.scrollIntoView(),
  'mais-pergunta': b => mudar(d => pegar(d, b.dataset.c).itens.push({ p: '', r: '' })), 'tira-pergunta': b => mudar(d => pegar(d, b.dataset.c).itens.splice(+b.dataset.i, 1)),
  async 'mais-fotos'(b) { const l = await escolher('image/*', 1), c = b.dataset.c; await tentar(async () => { const n = []; for (const a of l) n.push({ ...await novaFoto(a, a.name.replace(/\.\w+$/, '')), l: '' }); if (n.length) mudar(d => pegar(d, c).fotos.push(...n)); }); },
  mensagem: b => folha('Mensagem do WhatsApp', `<label>Texto que vai junto com o link<textarea name="m" id="f-m">${esc(pegar(D, b.dataset.c).mensagem)}</textarea></label>`, { salvar: v => mudar(d => { pegar(d, b.dataset.c).mensagem = v.m.trim(); }) })
});

/* ---------- 6. onde salva ---------- */
const publicar = async () => {
  if (!SUJO || publicar.indo) return; publicar.indo = true; document.activeElement?.blur?.();
  const novo = { ...copia(D), rev: Date.now(), atualizado: hoje() }; recado('Publicando…', 1);
  try {
    const dito = await LOJA.publicar(novo); D = novo; BASE = copia(novo); SUJO = false; DESFAZER.length = 0; quandoSalvou = `Publicado às ${new Date().toTimeString().slice(0, 5)}`; await limparRascunho(); pintar(); barraEdicao(); recado(dito);
  } catch (e) {
    if (e?.code === 'conflict' || e?.conflito) { recado(''); if (e.conflito && await perguntar('<p><strong>Outra pessoa publicou enquanto você editava.</strong> Se publicar por cima, as mudanças dela somem.</p>', 'Publicar por cima', 'Cancelar', 1)) { publicar.indo = false; LOJA.forcar = true; return publicar(); } }
    else recado(e?.message && !e.code ? e.message : 'Não consegui publicar. Suas alterações continuam aqui, tente de novo em um minuto.');
  } finally { publicar.indo = false; }
};

/* GitHub: cada publicação vira um commit só, com a página e os arquivos novos */
const API = 'https://api.github.com', COFRE = 'site-frodo-acesso';
/* a chave vale só para esta aba; no aparelho ela fica apenas se a pessoa pedir. O normal é o gerenciador de senhas do celular guardar. */
const esquecerChave = () => { for (const c of ['localStorage', 'sessionStorage']) try { self[c].removeItem(COFRE); } catch { /* sem armazenamento */ } };
const guardarChave = (c, lembrar) => { esquecerChave(); try { self[lembrar ? 'localStorage' : 'sessionStorage'].setItem(COFRE, JSON.stringify(c)); } catch { /* sem armazenamento */ } };
const chaveGuardada = () => { for (const c of ['sessionStorage', 'localStorage']) try { const v = JSON.parse(self[c].getItem(COFRE)); if (v?.chave) return { ...v, lembrar: c === 'localStorage' }; } catch { /* sem armazenamento */ } return null; };
const repoDaqui = () => { const h = location.hostname, d = /^([\w-]+)\.github\.io$/i.exec(h)?.[1], p = location.pathname.split('/')[1]; return d ? `${d}/${p && !/\.html$/.test(p) ? p : h}` : ''; };
const lojaGitHub = ({ repo, chave, lembrar }) => {
  const api = async (cam, o = {}) => {
    let r; try { r = await fetch(`${API}/repos/${repo}${cam}`, { method: o.m || 'GET', cache: 'no-store', headers: { Accept: o.cru ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${chave}`, ...(o.b && { 'Content-Type': 'application/json' }) }, body: o.b && JSON.stringify(o.b) }); } catch { throw Error('Sem conexão com o GitHub. Veja a internet e tente de novo.'); }
    if (!r.ok) throw Object.assign(Error({ 401: 'A chave de acesso venceu ou não vale mais. Entre de novo com uma chave nova.', 403: 'Esta chave não pode alterar o repositório. Crie outra com Contents em Read and write.', 404: 'Não encontrei esse repositório com esta chave.' }[r.status] || `O GitHub respondeu com erro ${r.status}. Tente de novo.`), { status: r.status });
    return o.cru ? r.text() : r.json();
  };
  let ramo = 'main', pasta = '', privado = false;
  const revDe = h => +/"rev":\s*(\d+)/.exec(h)?.[1] || 0;
  return {
    tipo: 'github', forcar: false,
    async entrar(primeira) {
      const r = await api(''); ramo = r.default_branch; privado = !!r.private; if (primeira) await api('/git/blobs', { m: 'POST', b: { content: 'teste de acesso', encoding: 'utf-8' } });
      let html; try { html = await api(`/contents/index.html?ref=${ramo}`, { cru: 1 }); } catch (e) { if (e.status !== 404) throw e; html = await api(`/contents/docs/index.html?ref=${ramo}`, { cru: 1 }); pasta = 'docs/'; }
      /* o navegador pode estar mostrando uma cópia antiga: edita sempre a última versão */
      const novo = lerDados(html); if (novo.rev > BASE.rev && !SUJO) { D = novo; BASE = copia(novo); pintar(); aplicarTema(); }
      guardarChave({ repo, chave }, lembrar);
    },
    sair: esquecerChave,
    async guardar(blob, cam) { pendentes.set(cam, { blob, url: URL.createObjectURL(blob) }); salvarRascunho(); return cam; },
    async publicar(d) {
      const aqui = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname); if (aqui) d.site.link = location.origin + location.pathname.replace(/index\.html$/, ''); d.historico = privado ? '' : `https://github.com/${repo}/commits`; /* em repositório privado o link não abriria para quem visita */
      const atual = (await api(`/git/ref/heads/${ramo}`)).object.sha, html = await api(`/contents/${pasta}index.html?ref=${atual}`, { cru: 1 });
      if (revDe(html) !== BASE.rev && !this.forcar) throw Object.assign(Error('conflito'), { conflito: 1 });
      const usados = new Set(todosArquivos(d)), novos = [...pendentes].filter(([c, p]) => usados.has(c) && !p.foi), tree = [];
      for (const [i, [c, p]] of novos.entries()) { recado(`Enviando arquivo ${i + 1} de ${novos.length}…`, 1); tree.push({ path: pasta + c, mode: '100644', type: 'blob', sha: (await api('/git/blobs', { m: 'POST', b: { content: (await emTexto(p.blob)).split(',')[1], encoding: 'base64' } })).sha }); }
      tree.push({ path: pasta + 'index.html', mode: '100644', type: 'blob', content: encaixar(html, d) });
      const base = (await api(`/git/commits/${atual}`)).tree.sha, fora = todosArquivos(BASE).filter(s => !usados.has(s) && /^(fotos|comprovantes)\//.test(s)).map(s => pasta + s);
      if (fora.length) { const tem = new Set((await api(`/git/trees/${base}?recursive=1`)).tree.map(x => x.path)); fora.filter(c => tem.has(c)).forEach(c => tree.push({ path: c, mode: '100644', type: 'blob', sha: null })); }
      const t = await api('/git/trees', { m: 'POST', b: { base_tree: base, tree } });
      const c = await api('/git/commits', { m: 'POST', b: { message: mensagemCommit(BASE, d), tree: t.sha, parents: [atual] } });
      try { await api(`/git/refs/heads/${ramo}`, { m: 'PATCH', b: { sha: c.sha } }); } catch (e) { throw e.status === 422 ? Object.assign(Error('conflito'), { conflito: 1 }) : e; }
      novos.forEach(([, p]) => { p.foi = true; }); this.forcar = false; if (aqui) esperarNoAr(d.rev); return 'Publicado. Em um ou dois minutos aparece para todo mundo.';
    }
  };
};
const mensagemCommit = (a, d) => {
  const so = (x, y, n) => x[n].filter(i => !y[n].some(k => k.id === i.id)).length, fala = (n, um, mais) => n > 0 && plural(n, um, mais);
  return [fala(so(d, a, 'gastos'), 'gasto lançado', 'gastos lançados'), fala(so(a, d, 'gastos'), 'gasto excluído', 'gastos excluídos'), fala(so(d, a, 'doacoes'), 'doação lançada', 'doações lançadas'), fala(so(a, d, 'doacoes'), 'doação excluída', 'doações excluídas'), fala(so(d, a, 'diario'), 'atualização no diário', 'atualizações no diário')].filter(Boolean).join(', ') || 'Atualiza o site'; };
const esperarNoAr = async rev => { for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 6000)); try { if ((await (await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' })).text()).includes(`"rev": ${rev}`)) { quandoSalvou = 'Tudo no ar'; barraEdicao(); return recado('Já está no ar para todo mundo.'); } } catch { /* tenta de novo */ } } };

const lojaClaude = (artifact, assets) => ({
  tipo: 'claude',
  async guardar(blob, cam) { if (!assets) throw Error('Não dá para enviar arquivos por aqui.'); const r = await assets.upload(blob, { type: blob.type }); return '/_blob/' + r.id; },
  async publicar(d) { try { sessionStorage.setItem('frodo-volta', '1'); } catch { /* sem armazenamento */ } await artifact.publish(encaixar(molde(CSS_FONTE, APP_FONTE), d)); return 'Publicado.'; }
});

const entrar = () => {
  if (LOJA) return ACOES.editar(); if (self.claude) return;
  const pronto = `https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent('Site do Frodo')}&description=${encodeURIComponent('Editar o site da campanha')}&expires_in=366&contents=write`;
  folha('Área da família', `<p>Para editar, entre com a chave de acesso do site.</p>${campo('Repositório no GitHub', 'repo', repoDaqui(), { ex: 'usuario/repositorio', auto: 'username' })}${campo('Chave de acesso', 'chave', '', { tipo: 'password', auto: 'current-password', dica: 'Quando o celular perguntar se quer salvar a senha, aceite. Nas próximas vezes ele preenche sozinho, protegido pela sua digital ou pelo rosto.' })}<label class="marca-op"><input type="checkbox" name="lembrar" id="f-lembrar">Continuar conectado neste aparelho</label><p class="dica">Marque só se o aparelho for seu e tiver bloqueio de tela.</p>
<p class="dica"><strong>Não tem a chave?</strong> O dono do repositório <a href="${pronto}" target="_blank" rel="noopener">cria uma aqui</a>. Em Repository access, marque Only select repositories e escolha só o repositório do site. Quem tiver a chave consegue mudar o site, inclusive o Pix, então mande só para quem é de confiança.</p>`, {
    ok: 'Entrar', async salvar(v, fm) { const repo = v.repo.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''); if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return erro(fm, 'Escreva o repositório como usuario/repositorio.'); if (!v.chave.trim()) return erro(fm, 'Cole a chave de acesso.');
      const l = lojaGitHub({ repo, chave: v.chave.trim(), lembrar: v.lembrar }); recado('Entrando…', 1); try { await l.entrar(1); } catch (e) { recado(''); return erro(fm, e.message); } recado(''); if (self.PasswordCredential) navigator.credentials.store(new PasswordCredential({ id: repo, password: v.chave.trim(), name: document.title })).catch(() => { /* a pessoa não quis salvar */ }); LOJA = l; ACOES.editar(); scrollTo(0, 0); oferecerRascunho(); } });
};

/* ---------- começo ---------- */
const comecar = async volta => {
  D = JSON.parse($('dados').textContent); BASE = copia(D); VALOR = +volta?.valor || 0;
  if (VALOR || (!D.site.link && enderecoDe(D)) || !$('site').firstElementChild) pintar(); else if (self.claude) $('entrar').hidden = true;
  carregarFaixas(); setTimeout(() => document.body.classList.remove('chegando'), 2200);
  document.addEventListener('click', e => { const f = ED && e.target.closest('[data-foto]'); if (f) { e.preventDefault(); return folhaFoto(f.dataset.foto); } const b = e.target.closest('[data-a]'), elo = e.target.closest('a'); if (b && !(elo && b.contains(elo) && b !== elo)) { if (b.closest('a')) e.preventDefault(); ACOES[b.dataset.a]?.(b); } });
  const s = $('site');
  s.addEventListener('focusin', e => { if (e.target.dataset.e) ultimaPilha = JSON.stringify(D); });
  s.addEventListener('input', e => {
    if (e.target.id === 'outro-valor') { VALOR = centavos(e.target.value); return pintarPix(); }
    const c = e.target.dataset.e; if (!c) return; if (ultimaPilha) { guardarPasso(ultimaPilha); ultimaPilha = ''; SUJO = true; barraEdicao(); }
    const t = e.target.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, ''); if (!t.trim()) e.target.textContent = ''; por(D, c, 'linha' in e.target.dataset ? t.replace(/\s*\n\s*/g, ' ') : t.trim() ? t : ''); salvarRascunho();
  });
  s.addEventListener('keydown', e => { if (e.key === 'Enter' && 'linha' in e.target.dataset) { e.preventDefault(); e.target.blur(); } if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.foto && e.target.tagName === 'IMG') { e.preventDefault(); folhaFoto(e.target.dataset.foto); }
    if (e.target.classList.contains('trilho') && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); e.target.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * e.target.clientWidth * .7, behavior: 'smooth' }); } });
  s.addEventListener('paste', e => { if (!e.target.closest?.('[data-e]')) return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  addEventListener('beforeunload', e => { if (SUJO && !self.claude) e.preventDefault(); });
  addEventListener('claude:export', e => e.detail?.setRows?.('#lista-doacoes', recentes(D.doacoes).map(x => ({ Quem: x.n || 'Anônimo', Valor: brl(x.v), Data: dataBR(x.d), Recado: x.m || '' }))));
  addEventListener('hashchange', () => { if (location.hash === '#editar') entrar(); });
  if (self.claude?.use) {
    const usar = n => claude.use(n).catch(() => null), [u, a, g] = await Promise.all(['user', 'artifact', 'assets'].map(usar));
    if (a && await u?.canEdit()) { LOJA = lojaClaude(a, g); $('entrar').hidden = false; let v; try { v = sessionStorage.getItem('frodo-volta'); sessionStorage.removeItem('frodo-volta'); } catch { /* sem armazenamento */ }
      if (volta?.rascunho && !igual(volta.rascunho, D)) { D = { ...volta.rascunho, rev: BASE.rev }; SUJO = true; } if (v || volta?.ed) { ED = true; pintar(); aplicarTema(); } barraEdicao(); if (v && !SUJO) recado('Publicado.'); if (!SUJO) oferecerRascunho(); }
  } else {
    const c = chaveGuardada();
    if (c) { const l = lojaGitHub(c); try { await l.entrar(); LOJA = l; barraEdicao(); oferecerRascunho(); } catch (e) { if (e.status === 401) { l.sair(); recado(e.message); } } }
    if (location.hash === '#editar') entrar();
  }
};
if (NAVEGADOR) {
  const q = self.claude?.hot; q?.snapshot?.(() => ({ valor: VALOR, ed: ED, rascunho: SUJO ? D : null }));
  if (q?.ready) q.ready(comecar); else comecar(q?.data ?? {});
}
}
