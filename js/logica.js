// Regras do app (sem tela e sem banco), fáceis de testar.
export const CRITERIOS = [
  ['historia', 'História / conteúdo'], ['personagens', 'Personagens'], ['escrita', 'Escrita'],
  ['ritmo', 'Ritmo'], ['comeco', 'Começo'], ['final', 'Final'], ['impacto', 'Impacto emocional'],
  ['originalidade', 'Originalidade'], ['edicao', 'Capa e edição'], ['reler', 'Vontade de reler'],
];

// ---------- datas (sempre no fuso do aparelho, formato AAAA-MM-DD) ----------
const p2 = (n) => String(n).padStart(2, '0');
export const hojeISO = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const utc = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d); };
export const difDias = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const somaDias = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
export function dataValida(s) {
  return typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(utc(s)) && somaDias(s, 0) === s;
}
export const dataBR = (iso, op = { day: '2-digit', month: 'short', year: 'numeric' }) =>
  dataValida(iso) ? new Date(utc(iso)).toLocaleDateString('pt-BR', { ...op, timeZone: 'UTC' }) : '';

// ---------- texto ----------
export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// ---------- formato do livro ----------
const txt = (v, max = 20000) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
const int = (v, max = 100000) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const novoId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `l${Date.now()}${Math.random().toString(36).slice(2)}`);

/** Garante que qualquer livro (antigo, de backup ou novo) tenha um formato seguro. Nunca apaga campos desconhecidos. */
export function normalizar(b) {
  const l = { ...obj(b) };
  l.id = typeof l.id === 'string' && /^[\w-]{1,80}$/.test(l.id) ? l.id : novoId();
  l.status = ['fila', 'lendo', 'lido'].includes(l.status) ? l.status : 'fila';
  for (const c of ['titulo', 'autor', 'editora', 'ano', 'isbn', 'genero', 'idioma', 'fonte']) l[c] = txt(l[c], 500).trim();
  l.sinopse = txt(l.sinopse); l.comentarios = txt(l.comentarios, 100000);
  l.tipo = ['ficcao', 'nao-ficcao'].includes(l.tipo) ? l.tipo : '';
  l.paginas = int(l.paginas);
  l.pagina = l.paginas ? Math.min(int(l.pagina), l.paginas) : int(l.pagina);
  l.paginaInicial = int(l.paginaInicial);
  l.capa = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(l.capa) ? l.capa : '';
  l.capaUrl = /^https:\/\/[^\s"'<>\\]+$/.test(l.capaUrl) ? l.capaUrl : '';
  l.capitulos = (Array.isArray(l.capitulos) ? l.capitulos : [])
    .map((c) => ({ t: txt(obj(c).t, 500).trim(), ok: !!obj(c).ok })).filter((c) => c.t);
  const pl = obj(l.plano);
  l.plano = null;
  const base = { criado: dataValida(pl.criado) ? pl.criado : hojeISO(), pagina: int(pl.pagina) };
  if (pl.modo === 'data' && dataValida(pl.fim)) l.plano = { modo: 'data', fim: pl.fim, ...base };
  if (pl.modo === 'minutos' && Number(pl.minutos) > 0) l.plano = { modo: 'minutos', minutos: Math.min(1440, Number(pl.minutos)), ...base };
  const rm = obj(l.ritmoManual);
  l.ritmoManual = Number(rm.minutos) > 0 && Number(rm.paginas) > 0 ? { minutos: Number(rm.minutos), paginas: Number(rm.paginas) } : null;
  l.sessoes = (Array.isArray(l.sessoes) ? l.sessoes : []).map(obj)
    .filter((s) => dataValida(s.data) && Number(s.seg) > 0 && Number(s.paginas) >= 0)
    .map((s) => ({ data: s.data, seg: Number(s.seg), paginas: Number(s.paginas) }));
  l.registros = Object.fromEntries(Object.entries(obj(l.registros)).filter(([d, p]) => dataValida(d) && Number(p) >= 0).map(([d, p]) => [d, Number(p)]));
  l.checks = Object.fromEntries(Object.entries(obj(l.checks)).filter(([d, c]) => dataValida(d) && c)
    .map(([d, c]) => [d, Number.isFinite(c.antes) && Number.isFinite(c.depois) ? { antes: c.antes, depois: c.depois } : { auto: true }]));
  l.notas = Object.fromEntries(CRITERIOS.map(([k]) => [k, Number(obj(l.notas)[k])]).filter(([, n]) => Number.isInteger(n) && n >= 1 && n <= 5));
  l.recomenda = typeof l.recomenda === 'boolean' ? l.recomenda : null;
  l.inicio = dataValida(l.inicio) ? l.inicio : ''; l.termino = dataValida(l.termino) ? l.termino : '';
  l.criado = Number(l.criado) || Date.now(); l.atualizado = Number(l.atualizado) || l.criado;
  return l;
}

// ---------- notas ----------
export function notaGeral(l) {
  const v = Object.values(l.notas || {}).filter((n) => n >= 1 && n <= 5);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export const fmtNota = (n) => (n == null ? '–' : n.toFixed(1).replace('.', ','));

// ---------- progresso ----------
export function progresso(l) {
  if (l.paginas) return Math.min(1, l.pagina / l.paginas);
  return l.capitulos.length ? l.capitulos.filter((c) => c.ok).length / l.capitulos.length : 0;
}

// ---------- ritmo (páginas por minuto) ----------
function medido(sessoes) {
  const s = sessoes.filter((x) => x.paginas > 0).slice(-10);
  const seg = s.reduce((a, x) => a + x.seg, 0);
  return seg ? s.reduce((a, x) => a + x.paginas, 0) / (seg / 60) : null;
}
/** Ordem: informado à mão > cronômetro neste livro > cronômetro nos outros livros. */
export function ritmo(l, todos = []) {
  if (l.ritmoManual) return { ppm: l.ritmoManual.paginas / l.ritmoManual.minutos, origem: 'manual' };
  const m = medido(l.sessoes);
  if (m) return { ppm: m, origem: 'medido' };
  const o = medido(todos.filter((x) => x.id !== l.id).flatMap((x) => x.sessoes).sort((a, b) => (a.data < b.data ? -1 : 1)));
  return o ? { ppm: o, origem: 'outros' } : null;
}

// ---------- cronograma ----------
/** Página em que o leitor estava ao começar o dia: a meta de hoje não muda enquanto ele lê. */
export function paginaInicioDia(l, hoje) {
  const d = Object.keys(l.registros).filter((x) => x < hoje).sort().pop();
  const p = d ? l.registros[d] : l.paginaInicial;
  return l.plano?.criado === hoje ? Math.max(p, l.plano.pagina) : p;
}

export function cronograma(l, hoje, rit = null) {
  const pl = l.plano;
  if (!pl) return null;
  if (!l.paginas) return { falta: 'paginas' };
  const base = Math.min(paginaInicioDia(l, hoje), l.paginas);
  const resto = l.paginas - base;
  const feito = !!l.checks[hoje];
  let meta, dias, vencido = false, metaOriginal, esperado;
  const passados = Math.max(0, difDias(pl.criado, hoje));
  if (pl.modo === 'data') {
    vencido = pl.fim < hoje;
    dias = Math.max(1, difDias(hoje, pl.fim) + 1);
    meta = Math.ceil(resto / dias);
    const total = Math.max(1, difDias(pl.criado, pl.fim) + 1);
    metaOriginal = Math.ceil((l.paginas - pl.pagina) / total);
    esperado = Math.min(l.paginas, pl.pagina + metaOriginal * passados);
  } else {
    if (!rit) return { falta: 'ritmo' };
    meta = Math.max(1, Math.round(pl.minutos * rit.ppm));
    dias = Math.max(1, Math.ceil(resto / meta));
    metaOriginal = meta;
    esperado = Math.min(l.paginas, pl.pagina + meta * passados);
  }
  const alvo = Math.min(l.paginas, base + meta);
  let cur = feito ? l.pagina : Math.max(l.pagina, alvo);
  const lista = [];
  for (let i = 1; cur < l.paginas && i <= 3660; i++) {
    const m = pl.modo === 'data' ? Math.ceil((l.paginas - cur) / Math.max(1, dias - i)) : meta;
    const ate = Math.min(l.paginas, cur + m);
    lista.push({ data: somaDias(hoje, i), de: cur + 1, ate });
    cur = ate;
  }
  return {
    base, alvo, meta: alvo - base, dias, vencido, feito, metaOriginal, lista,
    diferenca: base - esperado, // negativo = atrasado; positivo = adiantado
    previsao: lista.length ? lista[lista.length - 1].data : hoje,
    minutos: rit ? Math.max(1, Math.round((alvo - base) / rit.ppm)) : null,
  };
}

export function registrarPagina(l, pagina, hoje, rit = null) {
  const antes = l.pagina;
  l.pagina = Math.max(0, l.paginas ? Math.min(pagina, l.paginas) : pagina);
  l.registros[hoje] = l.pagina;
  marcarTrechos(l);
  const c = cronograma(l, hoje, rit);
  const atingiu = c && !c.falta ? l.pagina >= c.alvo && l.pagina > c.base : l.pagina > antes;
  if (atingiu) l.checks[hoje] ||= { auto: true };
  else if (l.pagina < antes) delete l.checks[hoje];
  return l;
}

/** Marca/desmarca o dia. Marcar avança até a meta; desmarcar devolve a página anterior. */
export function alternarCheck(l, hoje, rit = null) {
  const c = l.checks[hoje];
  if (c) {
    delete l.checks[hoje];
    if (Number.isFinite(c.antes) && l.pagina === c.depois) { l.pagina = c.antes; l.registros[hoje] = c.antes; marcarTrechos(l); }
    return false;
  }
  const cr = cronograma(l, hoje, rit);
  const antes = l.pagina;
  if (cr && !cr.falta) { l.pagina = Math.max(l.pagina, cr.alvo); }
  l.registros[hoje] = l.pagina;
  marcarTrechos(l);
  l.checks[hoje] = { antes, depois: l.pagina };
  return true;
}

// ---------- capítulos ----------
/** Texto (um por linha) -> capítulos, preservando os que já estavam marcados. */
export function capitulosDoTexto(texto, antigos = []) {
  const livres = antigos.map((c) => ({ ...c }));
  return String(texto).split('\n').map((t) => t.trim()).filter(Boolean).map((t) => {
    const i = livres.findIndex((c) => c.t === t);
    return { t, ok: i >= 0 ? livres.splice(i, 1)[0].ok : false };
  });
}

/** Sem lista de capítulos conhecida, divide o livro em trechos de páginas (não são os capítulos reais). */
export function trechos(paginas) {
  if (!(paginas > 0)) return [];
  const n = Math.min(paginas, Math.max(1, Math.min(40, Math.round(paginas / 25))));
  return Array.from({ length: n }, (_, i) => ({ t: `Trecho ${i + 1} (pág. ${Math.floor((i * paginas) / n) + 1} a ${Math.floor(((i + 1) * paginas) / n)})`, ok: false }));
}
const fimDoTrecho = (t) => Number((/^Trecho \d+ \(pág\. \d+ a (\d+)\)$/.exec(t) || [])[1]) || 0;
export const soTrechos = (l) => l.capitulos.length > 0 && l.capitulos.every((c) => fimDoTrecho(c.t));
/** Trechos se marcam sozinhos conforme a página; capítulos de verdade nunca são alterados. */
export function marcarTrechos(l) {
  for (const c of l.capitulos) { const f = fimDoTrecho(c.t); if (f) c.ok = l.pagina >= f; }
  return l;
}

// ---------- biblioteca ----------
export function filtrar(livros, f = {}) {
  const q = semAcento(f.q);
  const r = livros.filter((l) => {
    const n = notaGeral(l);
    if (q && !q.split(/\s+/).every((p) => semAcento(`${l.titulo} ${l.autor}`).includes(p))) return false;
    if (f.tipo && l.tipo !== f.tipo) return false;
    if (f.genero && semAcento(l.genero) !== semAcento(f.genero)) return false;
    if (f.nota === 'sem' ? n != null : f.nota && (n == null || n < Number(f.nota))) return false;
    if (f.rec === 'sim' && l.recomenda !== true) return false;
    if (f.rec === 'nao' && l.recomenda !== false) return false;
    return true;
  });
  const cmp = {
    titulo: (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'),
    autor: (a, b) => a.autor.localeCompare(b.autor, 'pt-BR'),
    nota: (a, b) => (notaGeral(b) ?? 0) - (notaGeral(a) ?? 0),
    recentes: (a, b) => (b.termino || '').localeCompare(a.termino || '') || b.criado - a.criado,
  };
  return r.sort(cmp[f.ordem] || cmp.recentes);
}

// ---------- backup ----------
export const FORMATO = 'minha-biblioteca-backup';
export const criarBackup = (livros) => JSON.stringify({ formato: FORMATO, versao: 1, criadoEm: new Date().toISOString(), livros });
export function lerBackup(texto) {
  let d;
  try { d = JSON.parse(String(texto).replace(/^\uFEFF/, '')); } catch { throw new Error('Este arquivo não é um backup válido (ou está incompleto).'); }
  if (d?.formato !== FORMATO || !Array.isArray(d.livros)) throw new Error('Este arquivo não é um backup do Minha Biblioteca.');
  if (d.versao > 1) throw new Error('Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.');
  const livros = d.livros.map(normalizar);
  if (livros.some((l) => !l.titulo)) throw new Error('O backup está danificado: há livros sem título. Nada foi alterado.');
  return { criadoEm: d.criadoEm, livros: [...new Map(livros.map((l) => [l.id, l])).values()] };
}
/** Junta backup e aparelho: no conflito, fica a versão alterada por último. */
export function mesclar(atuais, novos) {
  const m = new Map(atuais.map((l) => [l.id, l]));
  for (const n of novos) { const a = m.get(n.id); if (!a || n.atualizado > a.atualizado) m.set(n.id, n); }
  return [...m.values()];
}
