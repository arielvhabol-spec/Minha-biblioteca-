// Busca em Open Library e Google Books. Só devolve o que as fontes informam; o que falta fica vazio.
import { semAcento, trechos } from './logica.js';
import { sugerirGenero, tipoDoGenero } from './genero.js';
const OL = 'https://openlibrary.org', GB = 'https://www.googleapis.com/books/v1/volumes';

// O Open Library derruba conexões simultâneas: as consultas a ele vão uma de cada vez.
let fila = Promise.resolve();
const naFila = (fn) => { const r = fila.then(fn); fila = r.catch(() => {}); return r; };
/** Se a consulta falhar por instabilidade, espera um pouco e tenta de novo, até 3 vezes. */
async function json(url, ms = 20000) {
  for (let i = 0; ; i++) {
    try { return await (url.startsWith(OL) ? naFila(() => pedir(url, ms)) : pedir(url, ms)); } catch (e) {
      const passageiro = e.name !== 'AbortError' && (!e.status || e.status === 429 || e.status >= 500);
      if (i >= 2 || !passageiro || !url.startsWith(OL) || !navigator.onLine) throw e;
      await new Promise((ok) => setTimeout(ok, 900 * (i + 1) + Math.random() * 500));
    }
  }
}
async function pedir(url, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
    return await r.json();
  } finally { clearTimeout(t); }
}

// Gêneros reconhecidos nas categorias das fontes (tradução direta; sem correspondência = vazio).
const GENEROS = [
  [/true crime|crimes reais|criminal psychology|forensic psychiatr|murderers/, 'Crime real'],
  [/science fiction|ficcao cientifica/, 'Ficção científica'], [/fantasy|fantasia/, 'Fantasia'],
  [/historical fiction|fiction,? historical|romance historico/, 'Romance histórico'],
  [/detective|mystery|crime fiction|misterio|policial/, 'Mistério e policial'],
  [/thriller|suspense/, 'Suspense'], [/horror|terror/, 'Terror'],
  [/love stories|romance fiction|fiction,? romance|romantic/, 'Romance'],
  [/graphic novel|comic|quadrinhos|manga\b/, 'Quadrinhos'], [/poetry|poesia/, 'Poesia'],
  [/drama\b|theater|teatro/, 'Teatro'], [/short stories|contos/, 'Contos'],
  [/biograph|memoir|biografia/, 'Biografia e memórias'], [/self-help|autoajuda|self-actualization/, 'Autoajuda'],
  [/business|economics|negocios|economia/, 'Negócios e economia'], [/psycholog|psicologia/, 'Psicologia'],
  [/philosoph|filosofia/, 'Filosofia'], [/juvenile|children|infantil/, 'Infantil e juvenil'],
  [/young adult|juvenil/, 'Infantil e juvenil'], [/religio|spiritual/, 'Religião e espiritualidade'],
  [/politic/, 'Política'], [/cooking|culinaria/, 'Culinária'], [/travel|viagem/, 'Viagem'],
  [/\bhistory\b(?!.*criticism)|^historia$/, 'História'], [/\bscience\b|^ciencia/, 'Ciência'],
];
// Em ficção, estes assuntos são temas da história, não o gênero do livro.
const SO_NAO_FICCAO = new Set(['Crime real', 'Biografia e memórias', 'Autoajuda', 'Negócios e economia', 'Psicologia', 'Filosofia', 'Religião e espiritualidade', 'Política', 'Culinária', 'Viagem', 'História', 'Ciência']);
export const LISTA_GENEROS = [...new Set([...GENEROS.map((g) => g[1]), 'Crônicas', 'Clássico', 'Arte', 'Direito', 'Educação', 'Saúde'])].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export function classificar(assuntos = []) {
  const s = assuntos.map(semAcento);
  const nao = s.some((x) => /non-?fiction|nao[- ]ficcao/.test(x));
  const fic = s.some((x) => !/non-?fiction|nao[- ]ficcao|criticism|history and/.test(x) && /\bfiction\b|^ficcao\b|\bnovela?\b/.test(x));
  const tipo = fic && !nao ? 'ficcao' : nao && !fic ? 'nao-ficcao' : '';
  const possiveis = GENEROS.filter(([, g]) => tipo !== 'ficcao' || !SO_NAO_FICCAO.has(g));
  const votos = {};
  for (const x of new Set(s)) for (const g of new Set(possiveis.filter(([re]) => re.test(x)).map((p) => p[1]))) votos[g] = (votos[g] || 0) + 1;
  return { tipo, votos, genero: (possiveis.find(([re]) => s.some((x) => re.test(x))) || [])[1] || '' };
}
/** Junta categorias e sinopse. generoSugerido = o gênero foi deduzido, não informado pela fonte. */
export function definirGenero(titulo, sinopse, assuntos) {
  const c = classificar(assuntos);
  const genero = sugerirGenero(titulo, sinopse, c.tipo, c.votos) || c.genero;
  return { genero, tipo: c.tipo || tipoDoGenero(genero), generoSugerido: !!genero && !c.votos[genero] };
}
const parecido = (a, b) => { const n = (x) => semAcento(x).split(/[:(]/)[0].trim(); return n(a) !== '' && n(a) === n(b); };
const mesmoAutor = (a, b) => { const x = palavras(a), y = palavras(b); return !x.length || !y.length || x.some((p) => p.length > 2 && y.includes(p)); };
const mesmoLivro = (a, b) => (a.obra && a.obra === b.obra) || (parecido(a.titulo, b.titulo) && mesmoAutor(a.autor, b.autor));
const emPortugues = (e) => !e.idioma || e.idioma === 'por';
/** Lista de capítulos de outra edição do mesmo livro, no mesmo idioma. */
function capitulosDeOutra(ed, outras) {
  const o = outras.find((x) => x.olEdicao && sumario(x.olEdicao).length > 1 && mesmoLivro(ed, x) && (ed.idioma ? x.idioma === ed.idioma : emPortugues(x)));
  return o ? { capitulos: sumario(o.olEdicao), capitulosDe: [o.editora, o.ano].filter(Boolean).join(', ') || 'sem editora informada' } : null;
}
/** Para livros cadastrados à mão ou antigos: procura o que falta. Só aceita resultados com o mesmo título e autor. */
export async function completar(l, chaveGoogle) {
  const ed = { titulo: l.titulo, autor: l.autor, idioma: l.idioma }, r = { sinopse: '', assuntos: [], falhou: false };
  const [g, o] = await Promise.allSettled([
    chaveGoogle ? volumesGoogle(l.titulo, l.autor, chaveGoogle) : [],
    (async () => {
      const b = await obrasOL(l.titulo, l.autor), achadas = [];
      if (b.incompleta) r.falhou = true;
      for (const obra of b.obras.slice(0, 2)) {
        const es = (await edicoesOL(obra)).filter((e) => mesmoLivro(ed, e));
        if (es.length || (parecido(obra.title, l.titulo) && mesmoAutor((obra.author_name || []).join(' '), l.autor))) achadas.push([obra, es]);
      }
      return achadas;
    })(),
  ]);
  if (g.status === 'rejected' || o.status === 'rejected') r.falhou = true;
  const vols = (g.value || []).filter((v) => mesmoLivro(ed, v)).sort((a, b) => emPortugues(b) - emPortugues(a));
  r.sinopse = vols.find((v) => v.sinopse && emPortugues(v))?.sinopse || '';
  r.assuntos.push(...vols.flatMap((v) => v.assuntos));
  let reserva = vols.find((v) => v.sinopse)?.sinopse || '';
  for (const [obra, es] of o.value || []) {
    const w = await json(`${OL}${obra.key}.json`, 10000).catch(() => { r.falhou = true; return null; });
    if (w) { reserva ||= limparTexto(valor(w.description)); r.assuntos.push(...(w.subjects || [])); }
    if (!r.capitulos) Object.assign(r, capitulosDeOutra(ed, es));
  }
  r.sinopse ||= reserva;
  return r;
}

const valor = (d) => (typeof d === 'string' ? d : d?.value || '');
export function limparTexto(s) {
  let t = String(s || '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
  const e = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
  t = t.replace(/&(#39|\w+);/g, (m, k) => e[k] ?? m);
  return t.replace(/\r/g, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/\n\s*-{3,}[\s\S]*$/, '').replace(/\n{3,}/g, '\n\n').trim();
}
const anoDe = (s) => (String(s || '').match(/\b(1[4-9]|20)\d\d\b/) || [''])[0];

// ---------- Open Library ----------
function edicaoOL(e, obra) {
  const capa = (e.covers || []).find((c) => c > 0);
  return {
    fonte: 'Open Library', chave: e.key, obra: obra.key, olEdicao: e,
    titulo: [e.title, e.subtitle].filter(Boolean).join(': '), autor: (obra.author_name || []).filter((n, i, v) => v.findIndex((x) => semAcento(x) === semAcento(n)) === i).slice(0, 3).join(', '),
    editora: (e.publishers || []).join(', '), ano: anoDe(e.publish_date), paginas: e.number_of_pages || 0,
    idioma: ((e.languages || [])[0]?.key || '').split('/').pop(), isbn: (e.isbn_13 || e.isbn_10 || [])[0] || '',
    capaUrl: capa ? `https://covers.openlibrary.org/b/id/${capa}-L.jpg` : '',
    miniatura: capa ? `https://covers.openlibrary.org/b/id/${capa}-M.jpg` : '',
  };
}
export function pontuarObra(o, titulo, autor) {
  const t = semAcento(titulo), ot = semAcento(o.title), a = semAcento(autor);
  let p = Math.log2(1 + (o.edition_count || 1));
  if (t && ot === t) p += 10; else if (t && ot.includes(t)) p += 6;
  if (a && (o.author_name || []).some((n) => a.split(/\s+/).every((x) => semAcento(n).includes(x)))) p += 10;
  if (/^(resumo|resumen|summary|analise|analysis|study guide)\b/.test(ot)) p -= 3;
  return p;
}
const VAZIAS = new Set('a o as os um uma de do da dos das e em no na the of an and el la los las del le les'.split(' '));
const palavras = (s) => semAcento(s).split(/[^\p{L}\p{N}]+/u).filter((x) => x && !VAZIAS.has(x));
/** A busca ampla do Open Library procura até no texto dos livros; aqui fica só o que combina com título ou autor. */
export function combina(obra, edicoes, titulo, autor) {
  const t = palavras(titulo), a = palavras(autor);
  const contem = (texto, ps) => { const x = palavras(texto); return ps.length > 0 && ps.every((p) => x.includes(p)); };
  const porAutor = (obra.author_name || []).some((n) => contem(n, a));
  if (!t.length) return a.length ? porAutor : true;
  return porAutor || [obra, ...edicoes].some((e) => contem(e.title || e.titulo, t));
}
export async function obrasOL(titulo, autor) {
  const f = 'fields=key,title,author_name,edition_count&limit=10';
  const p = new URLSearchParams();
  if (titulo) p.set('title', titulo);
  if (autor) p.set('author', autor);
  const r = await Promise.allSettled([
    json(`${OL}/search.json?${p}&${f}`),
    json(`${OL}/search.json?${new URLSearchParams({ q: `${titulo} ${autor}`.trim() })}&${f}`),
  ]);
  if (r.every((x) => x.status === 'rejected')) throw r[0].reason;
  const incompleta = r.some((x) => x.status === 'rejected');
  const m = new Map(r.flatMap((x) => x.value?.docs || []).map((d) => [d.key, d]));
  return { incompleta, obras: [...m.values()].sort((a, b) => pontuarObra(b, titulo, autor) - pontuarObra(a, titulo, autor)) };
}
export async function edicoesOL(obra) {
  const d = await json(`${OL}${obra.key}/editions.json?limit=200`);
  return (d.entries || []).map((e) => edicaoOL(e, obra));
}

// ---------- Google Books ----------
export async function volumesGoogle(titulo, autor, chave, isbn = '') {
  const q = isbn ? `isbn:${isbn}` : [titulo && `intitle:"${titulo.replace(/"/g, '')}"`, autor && `inauthor:"${autor.replace(/"/g, '')}"`].filter(Boolean).join(' ');
  const p = new URLSearchParams({ q, maxResults: '30', printType: 'books' });
  if (chave) p.set('key', chave);
  const d = await json(`${GB}?${p}`);
  return (d.items || []).map(({ id, volumeInfo: v = {} }) => {
    const img = (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:').replace(/&edge=curl/, '');
    return {
      fonte: 'Google Books', chave: id, titulo: [v.title, v.subtitle].filter(Boolean).join(': '), autor: (v.authors || []).join(', '),
      editora: v.publisher || '', ano: anoDe(v.publishedDate), paginas: v.pageCount || 0,
      idioma: v.language === 'pt' || v.language === 'pt-BR' ? 'por' : v.language || '',
      isbn: ((v.industryIdentifiers || []).find((i) => i.type === 'ISBN_13') || (v.industryIdentifiers || [])[0] || {}).identifier || '',
      capaUrl: img, miniatura: img, sinopse: limparTexto(v.description), assuntos: v.categories || [],
    };
  });
}

export function ordenarEdicoes(lista, titulo) {
  const t = semAcento(titulo);
  const n = (e) => (e.idioma === 'por' ? 5 : 0) + (t && semAcento(e.titulo).includes(t) ? 3 : 0)
    + (e.capaUrl ? 2 : 0) + (e.paginas ? 1.5 : 0) + (e.editora ? 0.5 : 0) + (Number(e.ano) || 1900) / 1000;
  const vistos = new Set();
  return lista.filter((e) => {
    const k = e.fonte + e.chave;
    return e.titulo && !vistos.has(k) && vistos.add(k);
  }).sort((a, b) => n(b) - n(a));
}

/** Completa a edição escolhida com sinopse, gênero e capítulos, quando alguma fonte tiver. */
export async function detalhar(ed, { chaveGoogle, irmas = [] } = {}) {
  const r = { ...ed, sinopse: ed.sinopse || '', capitulos: [], capitulosDe: '' };
  let e = ed.olEdicao, obra = ed.obra, assuntos = [...(ed.assuntos || [])];
  if (!e && ed.isbn) { e = await json(`${OL}/isbn/${encodeURIComponent(ed.isbn)}.json`, 8000).catch(() => null); obra = e?.works?.[0]?.key; }
  if (e) {
    r.sinopse ||= limparTexto(valor(e.description));
    r.paginas ||= e.number_of_pages || 0;
    r.capitulos = sumario(e);
    assuntos.push(...(e.subjects || []), ...(e.genres || []));
  }
  if (obra) {
    const w = await json(`${OL}${obra}.json`, 10000).catch(() => null);
    if (w) { r.sinopse ||= limparTexto(valor(w.description)); assuntos.push(...(w.subjects || [])); }
  }
  if (ed.fonte !== 'Google Books' && ed.isbn && chaveGoogle && (!r.sinopse || !r.paginas || !r.capaUrl || !assuntos.length)) {
    const g = (await volumesGoogle('', '', chaveGoogle, ed.isbn).catch(() => []))[0];
    if (g) { r.sinopse ||= g.sinopse; r.paginas ||= g.paginas; r.capaUrl ||= g.capaUrl; r.editora ||= g.editora; assuntos.push(...g.assuntos); }
  }
  if (!r.capitulos.length) Object.assign(r, capitulosDeOutra(ed, irmas));
  const iguais = irmas.filter((x) => mesmoLivro(ed, x));
  r.sinopse ||= iguais.find((x) => x.sinopse && emPortugues(x))?.sinopse || '';
  assuntos.push(...iguais.flatMap((x) => x.assuntos || []));
  if (!r.capitulos.length) r.capitulos = trechos(r.paginas);
  Object.assign(r, definirGenero(r.titulo, r.sinopse, assuntos));
  delete r.olEdicao; delete r.assuntos;
  return r;
}
export function sumario(e) {
  const itens = (e?.table_of_contents || []).map((i) => (typeof i === 'string' ? i : [i.label, i.title || i.value].filter(Boolean).join(' – ')).trim())
    .filter(Boolean);
  // Há cadastros com a sinopse no lugar do sumário: não são capítulos.
  return itens.length < 2 || itens.some((t) => t.length > 150) ? [] : itens.map((t) => ({ t, ok: false }));
}

// ---------- capas ----------
/** Reduz a imagem e devolve em texto (data:), para caber no banco e no backup. */
export async function reduzirImagem(blob, max = 640) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((ok, err) => { img.onload = ok; img.onerror = () => err(new Error('Não consegui abrir esta imagem.')); img.src = url; });
    if (img.naturalWidth < 10) throw new Error('Imagem vazia');
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight * 0.66));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.84);
  } finally { URL.revokeObjectURL(url); }
}
export async function baixarCapa(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) return '';
    return await reduzirImagem(await r.blob());
  } catch { return ''; } finally { clearTimeout(t); }
}
