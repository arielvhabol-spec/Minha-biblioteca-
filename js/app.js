import * as L from './logica.js';
import * as DB from './db.js';
import * as B from './busca.js';

// ==================== utilidades ====================
const $ = (s, r = document) => r.querySelector(s);
const tela = $('#tela'), folha = $('#folha'), pergunta = $('#pergunta'), areaAvisos = $('#avisos');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = {
  livro: 'M12 6c-2.5-1.8-5.5-2-9-1.8v14c3.500-.2 6.500 0 9 1.800 2.500-1.800 5.500-2 9-1.800v-14C17.500 4 14.500 4.200 12 6zM12 6v14', mais: 'M12 5v14M5 12h14',
  estante: 'M4 4h4v16H4zM8 4h4v16H8zM13.500 5.200l3.800-1 4 15.300-3.800 1z', ajustes: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5',
  volta: 'M15 5l-7 7 7 7', ok: 'M5 12.500l4.500 4.500L19 7.500', estrela: 'M12 3.200l2.700 5.600 6.100.8-4.500 4.200 1.100 6.100L12 17l-5.400 2.900 1.100-6.100-4.500-4.200 6.100-.8z',
  relogio: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4l2.500 2M9.500 2.500h5', lapis: 'M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z', fechar: 'M6 6l12 12M18 6L6 18', busca: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.500 4.500', filtro: 'M4 6h16M7 12h10M10 18h4',
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${D[n]}"/></svg>`;
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const pgs = (n) => plural(n, 'página', 'páginas');
const TIPOS = { ficcao: 'Ficção', 'nao-ficcao': 'Não ficção' };
const hoje = () => L.hojeISO();
const relogio = (s) => { s = Math.floor(s); const h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return `${h ? `${h}:` : ''}${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };

let livros = [], timer = null, cfg = {}, rota = [], diaNaTela = hoje();
const achar = (id) => livros.find((l) => l.id === id);
const rit = (l) => L.ritmo(l, livros);

function aviso(texto, acao, fn, ms = 4200) {
  const d = document.createElement('div');
  d.className = 'aviso'; d.innerHTML = `<span>${esc(texto)}</span>`;
  if (acao) { const b = document.createElement('button'); b.textContent = acao; b.onclick = () => { d.remove(); fn(); }; d.append(b); }
  const area = areaAvisos; while (area.children.length > 1) area.firstChild.remove();
  area.append(d); if (ms) setTimeout(() => d.remove(), ms);
  // Avisos precisam aparecer por cima das folhas abertas.
  const topo = pergunta.open ? pergunta : folha.open ? folha : document.body; if (area.parentNode !== topo) topo.append(area);
}
function perguntar(titulo, texto, botoes) {
  return new Promise((ok) => {
    if (pergunta.contains(areaAvisos)) document.body.append(areaAvisos);
    pergunta.innerHTML = `<div class="pilha"><h2>${esc(titulo)}</h2><p>${esc(texto)}</p>${botoes.map(([r, , c = ''], i) => `<button class="btn cheio ${c}" data-i="${i}">${esc(r)}</button>`).join('')}<button class="btn cheio" data-i="-1">Cancelar</button></div>`;
    let v = null;
    pergunta.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) { v = botoes[b.dataset.i]?.[1] ?? null; pergunta.close(); } };
    pergunta.onclose = () => { document.body.append(areaAvisos); ok(v); };
    pergunta.showModal();
  });
}
function abrirFolha(titulo, html, aoMontar) {
  document.body.append(areaAvisos);
  folha.innerHTML = `<div class="linha entre" style="margin-bottom:18px"><h2>${esc(titulo)}</h2><button class="icone" data-acao="fechar-folha" aria-label="Fechar">${ic('fechar')}</button></div>${html}`;
  if (!folha.open) folha.showModal();
  folha.scrollTop = 0; aoMontar?.(folha);
}
const fecharFolha = () => folha.open && folha.close();
folha.addEventListener('close', () => document.body.append(areaAvisos));
folha.addEventListener('click', (e) => { if (e.target === folha && !$('form', folha)) fecharFolha(); });
function erroEm(form, texto) {
  $('.erro', form)?.remove();
  const p = document.createElement('p'); p.className = 'erro'; p.setAttribute('role', 'alert'); p.textContent = texto;
  form.querySelector('[type=submit]').before(p); p.scrollIntoView({ block: 'center' });
}

async function salvar(l) {
  l.atualizado = Date.now();
  if (!achar(l.id)) livros.push(l);
  try { await DB.gravarLivro(l); return true; } catch (e) { console.error(e); aviso('Não consegui salvar. Verifique se há espaço livre no aparelho.', '', null, 9000); return false; }
}
async function salvarCfg(k, v) { cfg[k] = v; await DB.gravarMeta('cfg', cfg); }
async function salvarTimer(t) { timer = t; await DB.gravarMeta('timer', t); desenharTimer(); }

// ==================== pedaços de tela ====================
function capa(l, classe = '') {
  const src = l.capa || l.miniatura || l.capaUrl;
  const cor = ['#0f5c4b', '#7b3b2e', '#30507c', '#6a4a82', '#7a5a12', '#24606b'][[...(l.titulo || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
  return `<span class="capa sem ${classe}" style="--c:${cor}"><span aria-hidden="true">${esc(l.titulo || 'Sem capa')}</span>${src ? `<img src="${esc(src)}" alt="Capa de ${esc(l.titulo)}" loading="lazy" decoding="async">` : ''}</span>`;
}
// Se a imagem falhar (ex.: offline), aparece a capa com o título.
document.addEventListener('error', (e) => { if (e.target.matches?.('.capa img')) e.target.remove(); }, true);

function barra(l) {
  const p = L.progresso(l), pc = Math.floor(p * 100);
  const texto = l.paginas ? `Página ${l.pagina} de ${l.paginas}` : l.pagina ? `Página ${l.pagina}` : 'Total de páginas não informado';
  return `<div><div class="linha entre pequeno num"><span>${texto}</span><strong>${pc}%</strong></div>
    <div class="progresso" style="--p:${p}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}" aria-label="Progresso"><i></i><b></b></div></div>`;
}
const notaTag = (l) => { const n = L.notaGeral(l); return n == null ? '' : `<span class="nota">${ic('estrela')}${L.fmtNota(n)}</span>`; };
function botaoCheck(l) {
  const c = L.cronograma(l, hoje(), rit(l)), f = !!l.checks[hoje()], ok = c && !c.falta;
  const t = f ? 'Leitura de hoje feita' : ok ? `Hoje: ler até a página ${c.alvo}` : 'Marcar que li hoje';
  const s = f ? (l.paginas || l.pagina ? `Você está na página ${l.pagina}` : 'Muito bem!') : ok ? `${pgs(Math.max(0, c.alvo - l.pagina))}${c.minutos ? `, cerca de ${Math.max(1, Math.round((c.alvo - l.pagina) / rit(l).ppm))} min` : ''}` : l.plano ? 'Complete o cronograma para ver a meta' : 'Sem cronograma por enquanto';
  return `<button class="check" data-acao="check" data-id="${l.id}" aria-pressed="${f}"><span class="bola">${ic('ok')}</span><span class="cresce"><strong>${t}</strong><span class="pequeno num">${s}</span></span></button>`;
}
const topoVoltar = (extra = '', para = '') => `<div class="linha entre" style="margin-bottom:18px"><button class="icone" data-acao="voltar" data-para="${para}" aria-label="Voltar">${ic('volta')}</button><div class="linha">${extra}</div></div>`;

// ==================== telas ====================
const instalado = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function telaLeitura() {
  const lendo = livros.filter((l) => l.status === 'lendo').sort((a, b) => b.atualizado - a.atualizado);
  const fila = livros.filter((l) => l.status === 'fila').sort((a, b) => a.criado - b.criado);
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const celular = /iPhone|iPad|Android/i.test(navigator.userAgent);
  const diasBackup = cfg.ultimoBackup ? L.difDias(L.hojeISO(new Date(cfg.ultimoBackup)), hoje()) : null;
  const lembrar = livros.length >= 1 && (diasBackup == null ? livros.some((l) => Date.now() - l.criado > 3 * 864e5) : diasBackup >= 14 && livros.some((l) => l.atualizado > cfg.ultimoBackup));
  return `<header class="titulo"><div><p class="fraco">${esc(data[0].toUpperCase() + data.slice(1))}</p><h1>Leitura</h1></div></header>
  <div class="pilha">
  ${celular && !instalado() ? `<div class="cartao"><h3>Adicione à tela inicial antes de começar</h3><p class="pequeno">No Chrome, toque em Compartilhar e em “Adicionar à Tela de Início”. Depois use sempre pelo ícone: os livros cadastrados aqui no navegador não aparecem lá.</p></div>` : ''}
  ${lembrar ? `<div class="cartao linha"><p class="cresce pequeno"><strong>Hora de um backup.</strong> ${diasBackup == null ? 'Você ainda não fez nenhum.' : `O último foi há ${diasBackup} dias.`}</p><button class="btn" data-ir="ajustes">Fazer</button></div>` : ''}
  ${lendo.map((l) => `<article class="cartao lendo"><button class="corpo" data-ir="livro/${l.id}">${capa(l)}<span class="cresce pilha" style="gap:6px;align-content:center"><h3 class="recorta">${esc(l.titulo)}</h3><span class="fraco pequeno">${esc(l.autor)}</span>${barra(l)}</span></button>${acabou(l) ? `<button class="btn principal cheio" data-acao="terminar" data-id="${l.id}">Enviar para a biblioteca</button>` : botaoCheck(l)}</article>`).join('')
    || `<div class="cartao vazio">${capa({ titulo: 'Seu próximo livro' }, '')}<h2>Nenhuma leitura em andamento</h2><p>Escolha um livro e monte um cronograma que caiba no seu dia.</p><button class="btn principal" data-ir="adicionar">${ic('mais')}Adicionar livro</button></div>`}
  </div>
  ${fila.length ? `<section><h2>Quero ler</h2><ul class="lista cartao" style="padding-block:4px">${fila.map((l) => `<li><button class="item" data-ir="livro/${l.id}">${capa(l, 'mini')}<span class="cresce"><h3>${esc(l.titulo)}</h3><span class="fraco pequeno">${esc(l.autor)}</span></span></button></li>`).join('')}</ul></section>` : ''}`;
}
const acabou = (l) => l.status === 'lendo' && (l.paginas ? l.pagina >= l.paginas : l.capitulos.length > 0 && l.capitulos.every((c) => c.ok));

// ---------- livro em leitura / na fila ----------
function telaLivro(id) {
  const l = achar(id);
  if (!l) return `${topoVoltar()}<div class="vazio"><h2>Livro não encontrado</h2></div>`;
  const editar = `<button class="icone" data-ir="editar/${id}" aria-label="Editar livro">${ic('lapis')}</button>`;
  const cab = `<div class="ficha">${capa(l, 'grande')}<div class="cresce pilha" style="gap:8px"><h1>${esc(l.titulo)}</h1><p>${esc(l.autor)}</p><p class="fraco pequeno">${esc([l.editora, l.ano].filter(Boolean).join(', '))}</p>${l.status === 'lido' ? notaTag(l) : ''}</div></div>`;
  if (l.status === 'lido') return topoVoltar(editar, 'biblioteca') + cab + fichaLido(l);
  if (l.status === 'fila') return `${topoVoltar(editar, 'leitura')}${cab}<section class="pilha"><button class="btn principal cheio" data-acao="comecar" data-id="${id}">Começar a ler</button></section>${infoLivro(l)}${excluir(l)}`;
  return topoVoltar(editar, 'leitura') + cab + `<section class="pilha">${barra(l)}
    ${acabou(l) ? `<div class="cartao pilha"><h2>Você chegou ao fim!</h2><button class="btn principal cheio" data-acao="terminar" data-id="${id}">Enviar para a biblioteca</button></div>` : botaoCheck(l)}
    <button class="btn cheio" data-acao="pagina" data-id="${id}">${ic('livro')}Registrar página atual</button></section>
    ${blocoTimer(l)}${blocoPlano(l)}${blocoSemana(l)}${blocoCapitulos(l)}${infoLivro(l)}
    <section class="pilha">${acabou(l) ? '' : `<button class="btn cheio" data-acao="terminar" data-id="${id}">Terminei este livro</button>`}</section>${excluir(l)}`;
}
const excluir = (l) => `<section><button class="btn perigo cheio" data-acao="excluir" data-id="${l.id}">Excluir livro</button></section>`;
function infoLivro(l) {
  const d = [['Tipo', TIPOS[l.tipo]], [l.generoSugerido ? 'Gênero (sugerido)' : 'Gênero', l.genero], ['Páginas', l.paginas || ''], ['ISBN', l.isbn]].filter(([, v]) => v);
  return `<section class="pilha">${l.sinopse ? `<h2>Sinopse</h2><p class="sinopse curta" id="sinopse">${esc(l.sinopse)}</p>${l.sinopse.length > 280 ? '<button class="link" data-acao="sinopse">Ler sinopse completa</button>' : ''}` : ''}
    ${d.length ? `<dl class="dados cartao">${d.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</section>`;
}
function blocoTimer(l) {
  const r = rit(l), meu = timer?.livro === l.id;
  const txt = r ? `${(r.ppm * 30).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} páginas em 30 min` : '';
  const orig = r ? { manual: 'Ritmo informado por você', medido: 'Ritmo medido no cronômetro', outros: 'Ritmo estimado pelos seus outros livros' }[r.origem] : 'Use o cronômetro ou informe à mão';
  return `<section><h2>Cronômetro e ritmo</h2><div class="cartao pilha">
    ${meu ? `<div class="relogio" data-relogio>${relogio(segTimer())}</div><p class="fraco pequeno" style="text-align:center">${timer.inicio ? 'Lendo' : 'Em pausa'} desde a página ${timer.pagina}</p>
      <div class="dois"><button class="btn" data-acao="timer-pausa">${timer.inicio ? 'Pausar' : 'Continuar'}</button><button class="btn principal" data-acao="timer-fim">Terminar</button></div>`
    : `<button class="btn principal cheio" data-acao="timer-inicio" data-id="${l.id}">${ic('relogio')}Iniciar cronômetro</button>`}
    <div class="linha entre"><p class="cresce"><strong class="num">${r ? txt : 'Ritmo ainda não medido'}</strong><br><span class="fraco pequeno">${orig}</span></p><button class="btn" data-acao="ritmo" data-id="${l.id}">Ajustar</button></div></div></section>`;
}
function blocoPlano(l) {
  const c = L.cronograma(l, hoje(), rit(l)), b = (t, cl = '') => `<button class="btn cheio ${cl}" data-acao="plano" data-id="${l.id}">${t}</button>`;
  let h;
  if (!l.plano) h = `<p>Defina uma data para terminar ou quantos minutos quer ler por dia.</p>${b('Criar cronograma', 'principal')}`;
  else if (c.falta === 'paginas') h = `<p>Para calcular, preciso do número de páginas do livro.</p><button class="btn principal cheio" data-ir="editar/${l.id}">Informar páginas</button>`;
  else if (c.falta === 'ritmo') h = `<p>Sua meta é de ${l.plano.minutos} min por dia. Falta saber seu ritmo: use o cronômetro acima ou informe à mão.</p><button class="btn principal cheio" data-acao="ritmo" data-id="${l.id}">Informar ritmo</button>${b('Mudar cronograma')}`;
  else {
    const dif = c.diferenca, sit = c.vencido ? ['ruim', 'O prazo passou'] : dif < 0 ? ['ruim', `${pgs(-dif)} de atraso`] : dif > 0 ? ['boa', `${pgs(dif)} de vantagem`] : ['boa', 'No ritmo'];
    const mudou = l.plano.modo === 'data' && !c.vencido && c.meta !== c.metaOriginal;
    h = `<div><span class="etiqueta ${sit[0]}">${sit[1]}</span></div>
      ${c.vencido ? '<p>Escolha uma nova data para redistribuir as páginas que faltam.</p>' : ''}
      <dl class="dados"><div><dt>Meta de hoje</dt><dd class="num">${pgs(c.meta)}${c.minutos ? ` (${c.minutos} min)` : ''}</dd></div><div><dt>${l.plano.modo === 'data' ? 'Data final' : 'Previsão de término'}</dt><dd>${L.dataBR(l.plano.modo === 'data' ? l.plano.fim : c.previsao)}</dd></div></dl>
      ${mudou ? `<p class="pequeno fraco">Recalculado: a meta começou em ${pgs(c.metaOriginal)} por dia.</p>` : ''}
      ${!c.vencido && c.lista.length ? `<ul class="lista num">${c.lista.slice(0, 5).map(itemDia).join('')}</ul>${c.lista.length > 5 ? `<button class="link" data-acao="ver-dias" data-id="${l.id}">Ver todos os ${c.lista.length} dias</button>` : ''}` : ''}${b(c.vencido ? 'Escolher nova data' : 'Mudar cronograma', c.vencido ? 'principal' : '')}`;
  }
  return `<section><h2>Cronograma</h2><div class="cartao pilha">${h}</div></section>`;
}
const itemDia = (d) => `<li class="linha entre" style="min-height:46px"><span>${L.dataBR(d.data, { weekday: 'short', day: '2-digit', month: 'short' })}</span><span>pág. ${d.de} a ${d.ate}</span></li>`;
function blocoSemana(l) {
  const h = hoje();
  return `<section><h2>Últimos 7 dias</h2><div class="cartao semana">${[6, 5, 4, 3, 2, 1, 0].map((n) => { const d = L.somaDias(h, -n), s = !!l.checks[d]; return `<div>${L.dataBR(d, { weekday: 'short' }).replace('.', '')}<i class="${s ? 'sim' : ''}" role="img" aria-label="${s ? 'Leu' : 'Não marcado'}">${ic('ok')}</i></div>`; }).join('')}</div></section>`;
}
const notaCapitulos = (l) => { const t = L.soTrechos(l) ? 'Não encontrei a lista de capítulos deste livro, então dividi as páginas em trechos. Eles se marcam sozinhos conforme você avança.' : l.capitulosDe && l.capitulos?.length ? `Capítulos da edição ${l.capitulosDe}. Podem ter pequenas diferenças da sua.` : ''; return t ? `<p class="fraco pequeno" style="padding:4px 0 8px">${esc(t)}</p>` : ''; };
function blocoCapitulos(l) {
  const n = l.capitulos.filter((c) => c.ok).length;
  return `<section><div class="linha entre"><h2>${L.soTrechos(l) ? 'Trechos' : 'Capítulos'}</h2>${l.capitulos.length ? `<span class="fraco num">${n} de ${l.capitulos.length}</span>` : ''}</div><div class="cartao" style="margin-top:12px">
    ${notaCapitulos(l)}${l.capitulos.length ? `<ul class="lista">${l.capitulos.map((c, i) => `<li><button class="item" data-acao="capitulo" data-id="${l.id}" data-n="${i}" aria-pressed="${c.ok}"><span class="quadro">${ic('ok')}</span><span class="cresce">${esc(c.t)}</span></button></li>`).join('')}</ul>` : '<p class="fraco">A lista de capítulos deste livro ainda está vazia.</p>'}
    <button class="btn cheio" style="margin-top:12px" data-acao="editar-capitulos" data-id="${l.id}">${l.capitulos.length ? 'Editar capítulos' : 'Adicionar capítulos'}</button></div></section>`;
}

// ---------- ficha da biblioteca ----------
function fichaLido(l) {
  const n = L.notaGeral(l), q = Object.keys(l.notas).length;
  return `<section class="cartao linha" style="gap:18px" id="nota-geral">${resumoNota(n, q)}</section>
  <section><h2>Suas notas</h2><div class="cartao">${L.CRITERIOS.map(([k, nome]) => `<div class="criterio"><span class="cresce" id="c-${k}">${nome}</span>${estrelas(l, k)}</div>`).join('')}<p class="fraco pequeno">Toque de novo na mesma estrela para limpar.</p></div></section>
  <section><h2>Recomendaria?</h2><div class="segmento" data-rec="${l.id}">${[['sim', 'Sim', true], ['nao', 'Não', false]].map(([v, t, b]) => `<button data-acao="recomenda" data-id="${l.id}" data-v="${v}" aria-pressed="${l.recomenda === b}">${t}</button>`).join('')}</div></section>
  <section><h2><label for="coment" style="all:unset">Comentários</label></h2><textarea id="coment" rows="5" data-comentario="${l.id}" placeholder="O que ficou deste livro?">${esc(l.comentarios)}</textarea></section>
  ${infoLivro(l)}
  ${l.inicio || l.termino ? `<section><dl class="dados cartao">${l.inicio ? `<div><dt>Início</dt><dd>${L.dataBR(l.inicio)}</dd></div>` : ''}${l.termino ? `<div><dt>Término</dt><dd>${L.dataBR(l.termino)}</dd></div>` : ''}</dl></section>` : ''}
  <section class="pilha"><button class="btn cheio" data-acao="reler" data-id="${l.id}">Voltar para a leitura</button></section>${excluir(l)}`;
}
const resumoNota = (n, q) => `<span class="grande-nota num">${L.fmtNota(n)}</span><span class="cresce"><strong>Nota geral</strong><br><span class="fraco pequeno">${q ? `Média de ${plural(q, 'critério preenchido', 'critérios preenchidos')}` : 'Dê estrelas abaixo para calcular'}</span></span>`;
const estrelas = (l, k) => `<span class="estrelas" role="group" aria-labelledby="c-${k}">${[1, 2, 3, 4, 5].map((v) => `<button data-acao="estrela" data-id="${l.id}" data-k="${k}" data-v="${v}" class="${v <= (l.notas[k] || 0) ? 'sim' : ''}" aria-pressed="${v === l.notas[k]}" aria-label="${plural(v, 'estrela', 'estrelas')}">${ic('estrela')}</button>`).join('')}</span>`;

// ---------- biblioteca ----------
const filtros = { q: '', tipo: '', genero: '', nota: '', rec: '', ordem: 'recentes' };
function telaBiblioteca() {
  const lidos = livros.filter((l) => l.status === 'lido');
  if (!lidos.length) return `<header class="titulo"><h1>Biblioteca</h1></header><div class="cartao vazio"><h2>Sua estante começa aqui</h2><p>Quando terminar uma leitura, ela vem para cá. Você também pode adicionar livros que já leu.</p><button class="btn principal" data-ir="adicionar">${ic('mais')}Adicionar livro</button></div>`;
  return `<header class="titulo"><h1>Biblioteca</h1><span class="fraco num">${plural(lidos.length, 'livro', 'livros')}</span></header>
    <div class="linha" style="margin-bottom:22px"><input class="cresce" type="search" id="q" value="${esc(filtros.q)}" placeholder="Título ou autor" aria-label="Buscar por título ou autor" autocomplete="off" enterkeyhint="search"><button class="btn" data-acao="filtros" id="btn-filtros">${rotuloFiltros()}</button></div>
    <div id="grade">${grade()}</div>`;
}
const nFiltros = () => ['tipo', 'genero', 'nota', 'rec'].filter((k) => filtros[k]).length;
const rotuloFiltros = () => `${ic('filtro')}Filtros${nFiltros() ? ` (${nFiltros()})` : ''}`;
function grade() {
  const r = L.filtrar(livros.filter((l) => l.status === 'lido'), filtros);
  return r.length ? `<div class="estante">${r.map((l) => `<button data-ir="livro/${l.id}">${capa(l)}<strong class="recorta">${esc(l.titulo)}</strong>${notaTag(l) || '<span class="fraco pequeno">Sem nota</span>'}</button>`).join('')}</div>`
    : '<div class="vazio"><h2>Nenhum livro encontrado</h2><p>Mude a busca ou limpe os filtros.</p><button class="btn" data-acao="limpar-filtros">Limpar busca e filtros</button></div>';
}
function folhaFiltros() {
  const g = [...new Map(livros.filter((l) => l.status === 'lido' && l.genero).map((l) => [L.semAcento(l.genero), l.genero])).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const sel = (k, t, ops) => `<div><label for="f-${k}">${t}</label><select id="f-${k}" data-filtro="${k}">${ops.map(([v, r]) => `<option value="${esc(v)}" ${filtros[k] === v ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`;
  abrirFolha('Filtros', `<div class="pilha">${sel('tipo', 'Tipo', [['', 'Todos'], ...Object.entries(TIPOS)])}${sel('genero', 'Gênero', [['', 'Todos'], ...g.map((x) => [x, x])])}
    ${sel('nota', 'Nota geral', [['', 'Todas'], ['5', '5 estrelas'], ['4', '4 ou mais'], ['3', '3 ou mais'], ['2', '2 ou mais'], ['1', '1 ou mais'], ['sem', 'Sem nota']])}${sel('rec', 'Recomendação', [['', 'Todas'], ['sim', 'Recomendo'], ['nao', 'Não recomendo']])}
    ${sel('ordem', 'Ordenar por', [['recentes', 'Leituras mais recentes'], ['titulo', 'Título'], ['autor', 'Autor'], ['nota', 'Maior nota']])}
    <button class="btn principal cheio" data-acao="fechar-folha">Ver livros</button><button class="btn cheio" data-acao="limpar-filtros">Limpar busca e filtros</button></div>`);
}
function redesenharGrade() { if ($('#grade')) { $('#grade').innerHTML = grade(); $('#btn-filtros').innerHTML = rotuloFiltros(); } }

// ---------- adicionar ----------
const busca = { titulo: '', autor: '', edicoes: null, obras: [], mostrar: 20, erro: '', aviso: '', carregando: false, vez: 0 };
function telaAdicionar() {
  return `<header class="titulo"><h1>Adicionar livro</h1></header>
    <form class="pilha" data-form="buscar"><div><label for="b-t">Título</label><input id="b-t" name="titulo" value="${esc(busca.titulo)}" autocomplete="off" enterkeyhint="search"></div>
    <div><label for="b-a">Autor</label><input id="b-a" name="autor" value="${esc(busca.autor)}" autocomplete="off" autocapitalize="words" enterkeyhint="search"></div>
    <button class="btn principal cheio" type="submit">${ic('busca')}Buscar edições</button></form>
    <button class="btn cheio" style="margin-top:12px" data-acao="manual">${ic('lapis')}Cadastrar à mão</button><div id="resultados" aria-live="polite">${resultados()}</div>`;
}
function resultados() {
  const b = busca, e = b.edicoes || [];
  const partes = [b.erro && `<p class="erro">${esc(b.erro)}</p>`, b.incompleta && !b.carregando && !b.erro && '<p class="erro">O Open Library falhou em parte da busca, então pode faltar algum livro. Toque em Buscar edições para tentar de novo.</p>', b.aviso && `<p class="fraco pequeno">${esc(b.aviso)}</p>`];
  if (e.length) partes.push(`<h2>Escolha a edição</h2><ul class="lista">${e.slice(0, b.mostrar).map((x, i) => `<li><button class="edicao" data-acao="escolher" data-n="${i}">${capa(x)}<span class="cresce"><h3>${esc(x.titulo)}</h3><span class="pequeno">${esc(x.autor)}</span><br><span class="fraco pequeno num">${esc([x.editora || 'Editora não informada', x.ano || 'ano não informado', x.paginas ? pgs(x.paginas) : 'páginas não informadas', IDIOMAS[x.idioma]].filter(Boolean).join(', '))}</span></span></button></li>`).join('')}</ul>`);
  if (b.carregando) partes.push('<p class="vazio">Buscando edições…</p>');
  else {
    if (e.length > b.mostrar) partes.push('<button class="btn cheio" data-acao="mais-edicoes">Mostrar mais edições</button>');
    if (b.obras.length) partes.push('<button class="btn cheio" data-acao="mais-obras">Procurar mais resultados</button>');
    if (b.edicoes && !e.length && !b.erro && !b.incompleta) partes.push('<div class="vazio"><h2>Nenhuma edição encontrada</h2><p>Confira a grafia ou tente o título original, se for tradução. Edições brasileiras às vezes só existem no Google Books, que você liga em Ajustes.</p><button class="btn" data-acao="manual">Cadastrar à mão</button></div>');
  }
  const h = partes.filter(Boolean).join('');
  return h ? `<section class="pilha">${h}</section>` : '';
}
const IDIOMAS = { por: 'português', eng: 'inglês', en: 'inglês', spa: 'espanhol', es: 'espanhol', fre: 'francês', fr: 'francês', ita: 'italiano', it: 'italiano', ger: 'alemão', de: 'alemão' };
const pintarBusca = () => { if ($('#resultados')) $('#resultados').innerHTML = resultados(); };
const semRede = 'Você está sem internet. A busca volta quando houver conexão; enquanto isso, cadastre à mão.';

async function buscar(titulo, autor) {
  const vez = ++busca.vez;
  Object.assign(busca, { titulo, autor, edicoes: null, obras: [], mostrar: 20, erro: '', aviso: '', carregando: false, incompleta: false });
  if (!titulo && !autor) busca.erro = 'Escreva o título ou o autor.';
  else if (!navigator.onLine) busca.erro = semRede;
  if (busca.erro) return pintarBusca();
  busca.carregando = true; pintarBusca();
  const juntar = (l) => { if (vez !== busca.vez) return; busca.edicoes = B.ordenarEdicoes([...(busca.edicoes || []), ...l], titulo); pintarBusca(); };
  const ol = (async () => { const o = await B.obrasOL(titulo, autor); if (vez !== busca.vez) return; busca.obras = o.obras; busca.incompleta = o.incompleta; do await carregarObras(3, juntar); while (vez === busca.vez && !busca.edicoes?.length && busca.obras.length > 0); })();
  const gb = B.volumesGoogle(titulo, autor, cfg.chaveGoogle).then(juntar);
  const [a, g] = await Promise.allSettled([ol, gb]);
  if (vez !== busca.vez) return;
  busca.carregando = false; busca.edicoes ||= [];
  if (a.status === 'rejected' && g.status === 'rejected') busca.erro = navigator.onLine ? 'Os serviços de busca não responderam. Tente de novo em alguns minutos ou cadastre à mão.' : semRede;
  else if (a.status === 'rejected') busca.aviso = 'O Open Library não respondeu agora. Mostrando só o Google Books.';
  else if (g.status === 'rejected') busca.aviso = cfg.chaveGoogle ? 'O Google Books não aceitou a busca. Confira a chave em Ajustes.' : 'O Google Books está indisponível sem chave. Mostrando o Open Library. Você pode incluir uma chave gratuita em Ajustes.';
  pintarBusca();
}
async function carregarObras(n, juntar) {
  const r = await Promise.allSettled(busca.obras.splice(0, n).map(async (o) => { const e = await B.edicoesOL(o); if (B.combina(o, e, busca.titulo, busca.autor)) juntar(e); }));
  if (r.some((x) => x.status === 'rejected')) busca.incompleta = true;
  if (r.length && r.every((x) => x.status === 'rejected')) throw r[0].reason;
}

// ---------- formulário ----------
let rascunho = null; // edição escolhida, antes de salvar
let capaForm = {};
function telaForm(l, novo) {
  capaForm = { capa: l.capa || '', capaUrl: l.capaUrl || '' };
  const c = (n, t, a = '') => `<div><label for="i-${n}">${t}</label><input id="i-${n}" name="${n}" value="${esc(l[n] || '')}" autocomplete="off" ${a}></div>`;
  return `${topoVoltar('', novo ? 'adicionar' : `livro/${l.id}`)}<h1 style="margin-bottom:20px">${novo ? 'Novo livro' : 'Editar livro'}</h1>
  <form class="pilha" data-form="livro" data-id="${novo ? '' : l.id}" novalidate>
    ${novo && l.fonte ? `<p class="fraco pequeno">Dados de ${esc(l.fonte)}. O que a fonte não informou ficou em branco; confira e complete.</p>` : ''}
    <div class="linha" style="gap:18px"><span id="previa">${capa({ ...l, miniatura: '' }, 'grande')}</span><div class="cresce pilha"><div><input type="file" id="foto" accept="image/*"><label class="btn cheio" for="foto">${l.capa || l.capaUrl ? 'Trocar capa' : 'Escolher capa'}</label></div><button type="button" class="btn cheio" data-acao="tirar-capa">Remover capa</button></div></div>
    ${c('titulo', 'Título')}${c('autor', 'Autor', 'autocapitalize="words"')}
    <div class="dois">${c('editora', 'Editora')}${c('ano', 'Ano', 'inputmode="numeric" maxlength="4"')}</div>
    <div class="dois">${c('paginas', 'Páginas', 'inputmode="numeric"')}${c('isbn', 'ISBN', 'inputmode="text"')}</div>
    <div><label for="i-tipo">Tipo</label><select id="i-tipo" name="tipo">${[['', 'Não informado'], ...Object.entries(TIPOS)].map(([v, t]) => `<option value="${v}" ${l.tipo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${c('genero', 'Gênero', 'list="generos" placeholder="Escreva ou escolha"')}<datalist id="generos">${B.LISTA_GENEROS.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>${l.generoSugerido ? '<p class="fraco pequeno">Gênero sugerido pela sinopse. Mude se não concordar.</p>' : ''}
    <div><label for="i-sinopse">Sinopse</label><textarea id="i-sinopse" name="sinopse" rows="6">${esc(l.sinopse)}</textarea></div>
    <div><label for="i-cap">Capítulos (um por linha)</label><textarea id="i-cap" name="capitulos" rows="5">${esc((l.capitulos || []).map((x) => x.t).join('\n'))}</textarea>
${notaCapitulos({ capitulos: [], ...l })}</div>
    ${novo ? `<div><span class="rotulo">Onde colocar?</span><div class="segmento" id="destino">${[['lendo', 'Vou ler agora'], ['fila', 'Quero ler'], ['lido', 'Já li']].map(([v, t], i) => `<button type="button" data-acao="destino" data-v="${v}" aria-pressed="${!i}">${t}</button>`).join('')}</div></div>` : ''}
    <button class="btn principal cheio" type="submit">${novo ? 'Salvar livro' : 'Salvar alterações'}</button></form>`;
}
async function enviarLivro(f) {
  const d = Object.fromEntries(new FormData(f)), id = f.dataset.id, l0 = id ? achar(id) : null;
  if (!d.titulo.trim()) return erroEm(f, 'O título é obrigatório.');
  if (d.paginas.trim() && !/^[1-9]\d{0,5}$/.test(d.paginas.trim())) return erroEm(f, 'Em Páginas, use só números, por exemplo 256.');
  const pags = Number(d.paginas) || 0;
  if (l0?.status === 'lendo' && pags && l0.pagina > pags) return erroEm(f, `Você já está na página ${l0.pagina}. O total não pode ser menor que isso.`);
  if (!id && livros.some((l) => L.semAcento(l.titulo) === L.semAcento(d.titulo) && L.semAcento(l.autor) === L.semAcento(d.autor))
    && !(await perguntar('Livro repetido', 'Já existe um livro com este título e autor.', [['Adicionar mesmo assim', true, 'principal']]))) return;
  const status = id ? l0.status : $('#destino [aria-pressed=true]').dataset.v;
  const l = L.normalizar({ ...(l0 || {}), ...(id ? {} : { status, fonte: rascunho?.fonte, idioma: rascunho?.idioma, capitulosDe: rascunho?.capitulosDe, generoSugerido: rascunho?.generoSugerido, autoFeito: !!rascunho?.fonte && !rascunho.falhou, inicio: status === 'lendo' ? hoje() : '', termino: '' }),
    ...d, paginas: pags, ...(l0?.status === 'lido' ? { pagina: pags } : {}), ...capaForm, capitulos: L.capitulosDoTexto(d.capitulos, l0?.capitulos) });
  if (status === 'lido' && !id) l.pagina = l.paginas;
  const antes = l0 || rascunho || {};
  if (l.genero !== (antes.genero || '')) l.generoSugerido = false;
  if (l0 && l0.paginas !== l.paginas && L.soTrechos(l)) l.capitulos = L.trechos(l.paginas);
  L.marcarTrechos(l);
  if (l0) Object.assign(l0, l);
  const alvo = l0 || l;
  if (!(await salvar(alvo))) return;
  rascunho = null; aviso(id ? 'Alterações salvas.' : 'Livro adicionado.');
  ir(`livro/${alvo.id}`, true);
  if (!id && status === 'lendo') folhaPlano(alvo);
  guardarCapa(alvo); completarSozinho(alvo);
}
/** Preenche só o que está em branco (gênero, tipo, sinopse, capítulos). Uma vez por livro; o que a pessoa apagar depois não volta. */
const completando = new Set();
async function completarSozinho(l) {
  if (completando.has(l.id)) return;
  const querCap = () => l.status !== 'lido' && !l.capitulos.length && !l.autoCapitulos;
  if (l.autoFeito && !(querCap() && l.paginas)) return;
  completando.add(l.id);
  try {
    let r = null;
    if (!l.autoFeito && (!l.genero || !l.tipo || !l.sinopse || querCap()) && navigator.onLine) r = await B.completar(l, cfg.chaveGoogle).catch(() => null);
    if (achar(l.id) !== l) return;
    let mudou = false;
    const por = (k, v) => { if (!l[k] && v) { l[k] = v; mudou = true; return true; } return false; };
    if (!l.autoFeito) {
      if (r) por('sinopse', r.sinopse);
      const g = B.definirGenero(l.titulo, l.sinopse, r?.assuntos || []);
      const servem = !l.tipo || !g.tipo || l.tipo === g.tipo;
      if (servem && por('genero', g.genero)) l.generoSugerido = g.generoSugerido;
      if (l.genero === g.genero) por('tipo', g.tipo);
      if (r && !r.falhou) { l.autoFeito = true; mudou = true; } // com falha ou offline, tenta de novo na próxima abertura
    }
    if (querCap() && (l.autoFeito || r?.capitulos)) {
      if (r?.capitulos) { l.capitulos = r.capitulos; l.capitulosDe = r.capitulosDe; } else l.capitulos = L.trechos(l.paginas);
      if (l.capitulos.length) { l.autoCapitulos = true; L.marcarTrechos(l); mudou = true; }
    }
    if (!mudou) return;
    await salvar(l);
    if (rota[0] === 'livro' && rota[1] === l.id && document.activeElement?.id !== 'coment') desenhar();
  } finally { completando.delete(l.id); }
}
async function completarTodos() { for (const l of [...livros]) await completarSozinho(l); }
/** Copia a capa da internet para o banco; se o site não permitir, guarda no cache de imagens. */
async function guardarCapa(l) {
  if (!l.capaUrl || l.capa || !navigator.onLine) return;
  const url = l.capaUrl, d = await B.baixarCapa(url);
  if (l.capaUrl !== url || l.capa || !achar(l.id)) return;
  if (d) { l.capa = d; await DB.gravarLivro(l).catch(console.error); return; }
  try { const c = await caches.open('minha-biblioteca-capas'); if (!(await c.match(url))) await c.put(url, await fetch(url, { mode: 'no-cors' })); } catch { /* tenta de novo na próxima abertura */ }
}

// ---------- ajustes ----------
let versaoApp = '';
let arquivoBackup = null;
function prepararBackup() { // pronto antes do toque: o iPhone exige compartilhar no instante do toque
  arquivoBackup = new File([L.criarBackup(livros)], `minha-biblioteca-${hoje()}.json`, { type: 'application/json' });
}
function telaAjustes() {
  prepararBackup();
  const t = cfg.tema || 'auto';
  return `<header class="titulo"><h1>Ajustes</h1></header>
  <section style="margin-top:0"><h2>Backup</h2><div class="cartao pilha"><p>Seus livros ficam só neste aparelho. Apagar o ícone da tela inicial apaga também os dados, então guarde um backup no app Arquivos ou no iCloud Drive.</p>
    <p class="fraco pequeno">${cfg.ultimoBackup ? `Último backup: ${new Date(cfg.ultimoBackup).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}.` : 'Nenhum backup feito ainda.'} ${plural(livros.length, 'livro', 'livros')} no aparelho.</p>
    <button class="btn principal cheio" data-acao="backup" ${livros.length ? '' : 'disabled'}>Salvar backup</button>
    <div><input type="file" id="restaurar"><label class="btn cheio" for="restaurar">Restaurar um backup</label></div>
    ${cfg.podeDesfazer ? '<button class="btn cheio" data-acao="desfazer-restauracao">Desfazer a última restauração</button>' : ''}</div></section>
  <section><h2>Aparência</h2><div class="segmento">${[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, r]) => `<button data-acao="tema" data-v="${v}" aria-pressed="${t === v}">${r}</button>`).join('')}</div></section>
  <section><h2>Google Books (opcional)</h2><form class="cartao pilha" data-form="chave"><p>A busca já funciona com o Open Library. Para incluir também o Google Books, cole aqui uma chave gratuita do Google. Ela fica só neste aparelho e não entra no backup.</p>
    <div><label for="chave">Chave da API</label><input id="chave" name="chave" value="${esc(cfg.chaveGoogle || '')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></div><button class="btn cheio" type="submit">Salvar chave</button></form></section>
  <section><h2>Sobre</h2><div class="cartao pilha"><p>Minha Biblioteca <span id="versao">${esc(versaoApp)}</span></p><button class="btn cheio" data-acao="procurar-atualizacao">Procurar atualização</button></div></section>`;
}
async function fazerBackup() {
  if (!arquivoBackup) prepararBackup();
  const f = arquivoBackup, feito = async () => { await salvarCfg('ultimoBackup', Date.now()); aviso('Backup pronto. Confira se o arquivo está onde você escolheu.'); desenhar(); };
  if (navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return feito(); } catch (e) { if (e.name === 'AbortError') return aviso('Backup cancelado.'); console.warn(e); }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  feito();
}
async function restaurar(arq) {
  let b;
  try { b = L.lerBackup(await arq.text()); } catch (e) { return aviso(e.message, '', null, 8000); }
  const q = b.criadoEm && !Number.isNaN(Date.parse(b.criadoEm)) ? ` de ${new Date(b.criadoEm).toLocaleDateString('pt-BR')}` : '';
  const modo = !livros.length ? await perguntar('Restaurar backup', `O arquivo${q} tem ${plural(b.livros.length, 'livro', 'livros')}.`, [['Restaurar', 'trocar', 'principal']])
    : await perguntar('Restaurar backup', `O arquivo${q} tem ${plural(b.livros.length, 'livro', 'livros')}. Este aparelho tem ${livros.length}.`, [['Juntar com os atuais', 'juntar', 'principal'], ['Substituir os atuais', 'trocar', 'perigo']]);
  if (!modo) return;
  await trocarLivros(modo === 'juntar' ? L.mesclar(livros, b.livros) : b.livros, true, 'Backup restaurado.');
}
async function trocarLivros(novos, podeDesfazer, msg) {
  try { await DB.substituirTudo(novos, L.criarBackup(livros)); } catch (e) { console.error(e); return aviso('Não consegui restaurar. Seus dados continuam como estavam.', '', null, 9000); }
  livros = novos;
  if (timer && achar(timer.livro)?.status !== 'lendo') await salvarTimer(null);
  await salvarCfg('podeDesfazer', podeDesfazer); aviso(msg); desenhar(); recuperarCapas();
}

// ==================== folhas (formulários curtos) ====================
function folhaPagina(l) {
  abrirFolha('Página atual', `<form class="pilha" data-form="pagina" data-id="${l.id}" novalidate><div><label for="p">${l.paginas ? `Em que página você está? (de ${l.paginas})` : 'Em que página você está?'}</label><input id="p" name="pagina" inputmode="numeric" value="${l.pagina || ''}" autocomplete="off"></div><button class="btn principal cheio" type="submit">Salvar página</button></form>`, (f) => { $('#p', f).focus(); $('#p', f).select(); });
}
function folhaPlano(l) {
  const p = l.plano || { modo: 'data' }, m = p.modo;
  abrirFolha('Cronograma', `<form class="pilha" data-form="plano" data-id="${l.id}" data-modo="${m}" novalidate>
    <div class="segmento">${[['data', 'Por data final'], ['minutos', 'Por minutos']].map(([v, t]) => `<button type="button" data-acao="modo-plano" data-v="${v}" aria-pressed="${v === m}">${t}</button>`).join('')}</div>
    ${l.paginas ? '' : '<div><label for="pp">Total de páginas do livro</label><input id="pp" name="paginas" inputmode="numeric" autocomplete="off"></div>'}
    <div data-bloco="data" ${m === 'data' ? '' : 'hidden'}><label for="fim">Quero terminar até</label><input id="fim" name="fim" type="date" min="${hoje()}" value="${p.fim && p.fim >= hoje() ? p.fim : L.somaDias(hoje(), 20)}"></div>
    <div data-bloco="minutos" ${m === 'minutos' ? '' : 'hidden'}><label for="min">Minutos de leitura por dia</label><input id="min" name="minutos" inputmode="numeric" value="${p.minutos || 30}" autocomplete="off"></div>
    <p class="fraco pequeno" id="previsao" aria-live="polite"></p><button class="btn principal cheio" type="submit">Salvar cronograma</button>${l.plano ? `<button type="button" class="btn cheio perigo" data-acao="tirar-plano" data-id="${l.id}">Remover cronograma</button>` : '<button type="button" class="btn cheio" data-acao="fechar-folha">Agora não</button>'}</form>`, preverPlano);
}
function planoDoForm(f) {
  const l = achar(f.dataset.id), d = Object.fromEntries(new FormData(f)), n = structuredClone(l), h = hoje();
  if (d.paginas !== undefined) { if (!/^[1-9]\d{0,5}$/.test(d.paginas.trim())) return { erro: 'Informe o total de páginas, só com números.' }; n.paginas = Number(d.paginas); if (n.pagina > n.paginas) return { erro: `Você já está na página ${n.pagina}.` }; }
  // Se a meta de hoje já foi cumprida, o novo plano conta a partir do começo do dia.
  const base = { criado: h, pagina: n.checks[h] ? L.paginaInicioDia({ ...n, plano: null }, h) : n.pagina };
  if (f.dataset.modo === 'data') { if (!L.dataValida(d.fim) || d.fim < h) return { erro: 'Escolha uma data de hoje em diante.' }; n.plano = { modo: 'data', fim: d.fim, ...base }; }
  else { const m = Number(String(d.minutos).replace(',', '.')); if (!(m >= 1 && m <= 1440)) return { erro: 'Informe os minutos por dia, de 1 a 1440.' }; n.plano = { modo: 'minutos', minutos: m, ...base }; }
  return { l, n };
}
function preverPlano() {
  const f = $('[data-form=plano]'); if (!f) return;
  const { erro, n } = planoDoForm(f), c = n && L.cronograma(n, hoje(), rit(n));
  $('#previsao').textContent = erro || !c ? '' : c.falta === 'ritmo' ? 'Depois de salvar, use o cronômetro ou informe seu ritmo para eu calcular as páginas.' : `${pgs(c.meta)} por dia${c.minutos ? `, cerca de ${c.minutos} min` : ''}. Término em ${L.dataBR(c.previsao)}.`;
}
function folhaRitmo(l) {
  const m = l.ritmoManual || { minutos: 30, paginas: '' }, med = l.sessoes.filter((s) => s.paginas > 0);
  abrirFolha('Seu ritmo', `<form class="pilha" data-form="ritmo" data-id="${l.id}" novalidate><p>${med.length ? `O cronômetro já mediu ${plural(med.length, 'leitura', 'leituras')} deste livro. Se você informar à mão, vale o que você informar.` : 'Quantas páginas você costuma ler?'}</p>
    <div class="dois"><div><label for="r-p">Páginas</label><input id="r-p" name="paginas" inputmode="decimal" value="${m.paginas}" autocomplete="off"></div><div><label for="r-m">Em quantos minutos</label><input id="r-m" name="minutos" inputmode="decimal" value="${m.minutos}" autocomplete="off"></div></div>
    <button class="btn principal cheio" type="submit">Salvar ritmo</button>${l.ritmoManual ? `<button type="button" class="btn cheio" data-acao="ritmo-auto" data-id="${l.id}">Usar o ritmo do cronômetro</button>` : ''}</form>`);
}
function folhaTimer() {
  const l = achar(timer.livro), min = Math.max(1, Math.round(segTimer() / 60));
  abrirFolha('Fim da leitura', `<form class="pilha" data-form="timer" novalidate><p>Você começou na página ${timer.pagina} de <strong>${esc(l.titulo)}</strong>.</p>
    <div class="dois"><div><label for="t-p">Parei na página</label><input id="t-p" name="pagina" inputmode="numeric" autocomplete="off"></div><div><label for="t-m">Minutos lidos</label><input id="t-m" name="minutos" inputmode="decimal" value="${min}" data-original="${min}" autocomplete="off"></div></div>
    <p class="fraco pequeno">Esqueceu o cronômetro ligado? Corrija os minutos.</p><button class="btn principal cheio" type="submit">Salvar leitura</button><button type="button" class="btn cheio perigo" data-acao="timer-descartar">Descartar cronômetro</button></form>`);
}
function folhaCapitulos(l) {
  abrirFolha('Capítulos', `<form class="pilha" data-form="capitulos" data-id="${l.id}" novalidate><div><label for="caps">Um capítulo por linha</label><textarea id="caps" name="t" rows="9">${esc(l.capitulos.map((c) => c.t).join('\n'))}</textarea></div>
    <div class="linha"><input class="cresce" id="qtd" inputmode="numeric" placeholder="Quantidade" aria-label="Quantidade de capítulos" autocomplete="off"><button type="button" class="btn" data-acao="numerar">Criar numerados</button></div><button class="btn principal cheio" type="submit">Salvar capítulos</button></form>`);
}

// ==================== cronômetro ====================
const segTimer = () => (timer ? timer.acumulado + (timer.inicio ? Math.max(0, Date.now() - timer.inicio) / 1000 : 0) : 0);
function desenharTimer() {
  const b = $('#barra-timer'), l = timer && achar(timer.livro), ver = !!l && !(rota[0] === 'livro' && rota[1] === l.id);
  b.hidden = !ver; document.body.classList.toggle('tem-timer', ver); tela.classList.toggle('com-timer', ver);
  if (ver) b.innerHTML = `<button data-ir="livro/${l.id}">${ic('relogio')}<span class="cresce recorta" style="-webkit-line-clamp:1">${esc(l.titulo)}</span><strong class="num" data-relogio>${relogio(segTimer())}</strong></button>`;
}
setInterval(() => { if (timer?.inicio) document.querySelectorAll('[data-relogio]').forEach((e) => { e.textContent = relogio(segTimer()); }); }, 1000);

// ==================== ações ====================
async function depoisDaPagina(l) {
  await salvar(l); desenhar();
  if (l.paginas && l.pagina >= l.paginas) terminar(l);
}
async function terminar(l) {
  if (timer?.livro === l.id) { aviso('Primeiro termine ou descarte o cronômetro deste livro.'); return; }
  if (!(await perguntar('Terminou o livro?', `“${l.titulo}” vai para a sua biblioteca, onde você pode dar notas e comentar.`, [['Enviar para a biblioteca', true, 'principal']]))) return;
  l.status = 'lido'; l.termino = hoje(); if (l.paginas) { l.pagina = l.paginas; l.registros[hoje()] = l.pagina; }
  l.checks[hoje()] ||= { auto: true };
  await salvar(l); ir(`livro/${l.id}`, true); aviso('Livro na biblioteca. O que você achou dele?');
}
function comecar(l, zerar) {
  l.status = 'lendo'; l.inicio = zerar || !l.inicio ? hoje() : l.inicio; l.termino = '';
  if (zerar) { l.pagina = 0; l.registros = {}; l.checks = {}; l.plano = null; l.capitulos.forEach((c) => { c.ok = false; }); }
  l.paginaInicial = l.pagina;
}
const acoes = {
  'fechar-folha': fecharFolha,
  voltar: (d) => { if (history.state?.interno) history.back(); else ir(d.para || 'leitura', true); },
  async check(d) {
    const l = achar(d.id), h = hoje(), era = l.checks[h];
    const c = L.cronograma(l, h, rit(l));
    if (era?.auto && c && !c.falta && l.pagina >= c.alvo) { aviso('A meta de hoje já foi alcançada. Para corrigir, mude a página.'); return folhaPagina(l); }
    L.alternarCheck(l, h, rit(l)); await depoisDaPagina(l);
  },
  pagina: (d) => folhaPagina(achar(d.id)), plano: (d) => folhaPlano(achar(d.id)), ritmo: (d) => folhaRitmo(achar(d.id)), 'editar-capitulos': (d) => folhaCapitulos(achar(d.id)),
  'modo-plano'(d, b) { const f = b.closest('form'); f.dataset.modo = d.v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); f.querySelectorAll('[data-bloco]').forEach((x) => { x.hidden = x.dataset.bloco !== d.v; }); preverPlano(); },
  async 'tirar-plano'(d) { const l = achar(d.id); l.plano = null; await salvar(l); fecharFolha(); desenhar(); },
  async 'ritmo-auto'(d) { const l = achar(d.id); l.ritmoManual = null; await salvar(l); fecharFolha(); desenhar(); },
  'ver-dias'(d) { const l = achar(d.id); abrirFolha('Próximos dias', `<ul class="lista num">${L.cronograma(l, hoje(), rit(l)).lista.map(itemDia).join('')}</ul>`); },
  numerar() { const n = Number($('#qtd').value); if (!(n >= 1 && n <= 300)) return aviso('Informe uma quantidade de 1 a 300.'); const t = $('#caps'); t.value = [t.value.trim(), ...Array.from({ length: n }, (_, i) => `Capítulo ${i + 1}`)].filter(Boolean).join('\n'); },
  async capitulo(d) { const l = achar(d.id), c = l.capitulos[d.n]; c.ok = !c.ok; await salvar(l); desenhar(); },
  sinopse(d, b) { $('#sinopse').classList.remove('curta'); b.remove(); },
  terminar: (d) => terminar(achar(d.id)),
  async comecar(d) { const l = achar(d.id); comecar(l); await salvar(l); desenhar(); folhaPlano(l); },
  async reler(d) {
    const l = achar(d.id), r = await perguntar('Voltar para a leitura', 'Suas notas e comentários continuam guardados.', [['Reler desde o começo', 'zero', 'principal'], ['Só corrigir: ainda não terminei', 'corrigir']]);
    if (!r) return;
    comecar(l, r === 'zero'); await salvar(l); desenhar(); scrollTo(0, 0);
    if (r === 'corrigir') folhaPagina(l);
  },
  async excluir(d) {
    const l = achar(d.id);
    if (!(await perguntar('Excluir livro?', `“${l.titulo}”, com progresso, notas e comentários, será apagado deste aparelho.`, [['Excluir', true, 'perigo']]))) return;
    try { await DB.apagarLivro(l.id); } catch { return aviso('Não consegui excluir. Tente de novo.'); }
    livros = livros.filter((x) => x !== l); if (timer?.livro === l.id) await salvarTimer(null);
    if (l.capaUrl && window.caches) caches.open('minha-biblioteca-capas').then((c) => c.delete(l.capaUrl)).catch(() => {});
    aviso('Livro excluído.', 'Desfazer', async () => { await salvar(l); desenhar(); }, 7000);
    ir(l.status === 'lido' ? 'biblioteca' : 'leitura', true);
  },
  async estrela(d, b) {
    const l = achar(d.id), v = Number(d.v);
    if (l.notas[d.k] === v) delete l.notas[d.k]; else l.notas[d.k] = v;
    const g = b.parentNode, p = document.createElement('div'); p.innerHTML = estrelas(l, d.k); g.replaceWith(p.firstChild);
    document.querySelector(`[data-k=${d.k}][data-v="${v}"]`).focus({ preventScroll: true });
    $('#nota-geral').innerHTML = resumoNota(L.notaGeral(l), Object.keys(l.notas).length); await salvar(l);
  },
  async recomenda(d, b) { const l = achar(d.id), v = d.v === 'sim'; l.recomenda = l.recomenda === v ? null : v; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', l.recomenda === (x.dataset.v === 'sim'))); await salvar(l); },
  async 'timer-inicio'(d) {
    if (timer) return aviso(`O cronômetro já está em uso em “${achar(timer.livro)?.titulo}”.`);
    await salvarTimer({ livro: d.id, pagina: achar(d.id).pagina, acumulado: 0, inicio: Date.now() }); desenhar();
  },
  async 'timer-pausa'() { await salvarTimer(timer.inicio ? { ...timer, acumulado: segTimer(), inicio: null } : { ...timer, inicio: Date.now() }); desenhar(); },
  async 'timer-fim'() { if (timer.inicio) await salvarTimer({ ...timer, acumulado: segTimer(), inicio: null }); desenhar(); folhaTimer(); },
  async 'timer-descartar'() { if (await perguntar('Descartar cronômetro?', 'O tempo desta leitura não será salvo.', [['Descartar', true, 'perigo']])) { await salvarTimer(null); fecharFolha(); desenhar(); } },
  filtros: folhaFiltros,
  'limpar-filtros'() { Object.assign(filtros, { q: '', tipo: '', genero: '', nota: '', rec: '' }); fecharFolha(); if ($('#q')) $('#q').value = ''; redesenharGrade(); },
  manual() { rascunho = { titulo: busca.titulo, autor: busca.autor, sinopse: '', capitulos: [], tipo: '' }; ir('novo'); },
  'mais-edicoes'() { busca.mostrar += 20; pintarBusca(); },
  async 'mais-obras'() {
    const vez = busca.vez; busca.carregando = true; busca.aviso = ''; pintarBusca();
    try { await carregarObras(3, (l) => { if (vez === busca.vez) busca.edicoes.push(...B.ordenarEdicoes(l, busca.titulo).filter((x) => !busca.edicoes.some((y) => y.chave === x.chave))); }); busca.mostrar = Math.max(busca.mostrar, busca.edicoes.length); } catch { busca.aviso = 'Não consegui carregar mais resultados agora.'; }
    if (vez === busca.vez) { busca.carregando = false; pintarBusca(); }
  },
  async escolher(d, b) {
    const ed = busca.edicoes[d.n]; if (!ed || b.disabled) return;
    document.querySelectorAll('.edicao').forEach((x) => { x.disabled = true; }); $('h3', b).textContent = 'Buscando sinopse e capítulos…';
    const vez = busca.vez, r = await B.detalhar(ed, { chaveGoogle: cfg.chaveGoogle, irmas: busca.edicoes.filter((x) => x.olEdicao) }).catch(() => ({ ...ed, capitulos: [], sinopse: ed.sinopse || '', tipo: '', falhou: true }));
    if (vez !== busca.vez || rota[0] !== 'adicionar') return pintarBusca();
    rascunho = r; ir('novo');
  },
  destino(d, b) { b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
  'tirar-capa'() { capaForm = { capa: '', capaUrl: '' }; $('#previa').innerHTML = capa({ titulo: $('#i-titulo').value }, 'grande'); },
  backup: fazerBackup,
  async 'desfazer-restauracao'() {
    if (!(await perguntar('Desfazer restauração?', 'Os livros voltam a ser os que estavam aqui antes de restaurar. O que você mudou depois será perdido.', [['Desfazer', true, 'principal']]))) return;
    try { await trocarLivros(L.lerBackup(await DB.lerMeta('antesDaRestauracao')).livros, false, 'Restauração desfeita.'); } catch (e) { aviso(e.message); }
  },
  async tema(d) { cfg.tema = d.v; aplicarTema(); desenhar(); await salvarCfg('tema', d.v); },
  async 'procurar-atualizacao'() {
    if (!navigator.onLine) return aviso('Conecte-se à internet para procurar atualizações.');
    const r = await navigator.serviceWorker?.getRegistration(); if (!r) return aviso('Atualização automática indisponível neste navegador.');
    try { await r.update(); if (r.installing || r.waiting) aviso('Nova versão encontrada. Preparando…'); else aviso('Você já tem a versão mais recente.'); } catch { aviso('Não consegui procurar agora. Tente mais tarde.'); }
  },
};
const numero = (s) => (/^\d+$/.test(String(s).trim()) ? Number(s) : NaN);
const decimal = (s) => Number(String(s).trim().replace(',', '.'));
const formularios = {
  buscar(f, d) { document.activeElement?.blur(); return buscar(d.titulo.trim(), d.autor.trim()); },
  livro: enviarLivro,
  async pagina(f, d) {
    const l = achar(f.dataset.id), p = numero(d.pagina);
    if (Number.isNaN(p)) return erroEm(f, 'Digite o número da página.');
    if (l.paginas && p > l.paginas) return erroEm(f, `Este livro tem ${l.paginas} páginas. Se o total estiver errado, corrija em Editar.`);
    L.registrarPagina(l, p, hoje(), rit(l)); fecharFolha(); await depoisDaPagina(l);
  },
  async plano(f) { const { erro, l, n } = planoDoForm(f); if (erro) return erroEm(f, erro); Object.assign(l, n); await salvar(l); fecharFolha(); desenhar(); completarSozinho(l); },
  async ritmo(f, d) {
    const l = achar(f.dataset.id), p = decimal(d.paginas), m = decimal(d.minutos);
    if (!(p > 0 && m > 0)) return erroEm(f, 'Preencha as páginas e os minutos com números maiores que zero.');
    l.ritmoManual = { paginas: p, minutos: m }; await salvar(l); fecharFolha(); desenhar();
  },
  async timer(f, d) {
    const l = achar(timer.livro), p = numero(d.pagina), m = decimal(d.minutos), campo = $('#t-m', f);
    if (Number.isNaN(p)) return erroEm(f, 'Digite a página em que você parou.');
    if (p < timer.pagina) return erroEm(f, `Você começou na página ${timer.pagina}. A página final não pode ser menor.`);
    if (l.paginas && p > l.paginas) return erroEm(f, `Este livro tem ${l.paginas} páginas.`);
    if (!(m > 0 && m <= 1440)) return erroEm(f, 'Confira os minutos lidos.');
    // Sem correção manual, usa os segundos exatos.
    const seg = d.minutos === campo.dataset.original ? Math.max(1, segTimer()) : m * 60;
    l.sessoes.push({ data: hoje(), seg, paginas: p - timer.pagina });
    L.registrarPagina(l, p, hoje(), rit(l)); await salvarTimer(null); fecharFolha(); aviso('Leitura registrada.'); await depoisDaPagina(l);
  },
  async capitulos(f, d) { const l = achar(f.dataset.id); l.capitulos = L.capitulosDoTexto(d.t, l.capitulos); l.autoCapitulos = true; l.capitulosDe = ''; await salvar(l); fecharFolha(); desenhar(); },
  async chave(f, d) { await salvarCfg('chaveGoogle', d.chave.trim()); aviso(d.chave.trim() ? 'Chave salva. O Google Books entra na próxima busca.' : 'Chave removida.'); },
};

// ==================== eventos ====================
let formSujo = false;
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-acao],[data-ir]'); if (!b || b.disabled) return;
  if (formSujo && (b.dataset.ir !== undefined || b.dataset.acao === 'voltar')
    && !(await perguntar('Sair sem salvar?', 'O que você preencheu neste formulário será perdido.', [['Sair sem salvar', true, 'perigo']]))) return;
  if (b.dataset.ir !== undefined) return ir(b.dataset.ir);
  Promise.resolve(acoes[b.dataset.acao]?.(b.dataset, b)).catch((x) => { console.error(x); aviso('Algo deu errado. Tente de novo.'); });
});
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target; if (f.dataset.ocupado) return;
  f.dataset.ocupado = 1;
  try { await formularios[f.dataset.form]?.(f, Object.fromEntries(new FormData(f))); } catch (x) { console.error(x); aviso('Algo deu errado. Tente de novo.'); } finally { delete f.dataset.ocupado; }
});
let espera, pendente = null;
const gravarPendente = () => { clearTimeout(espera); if (pendente) { const l = pendente; pendente = null; if (achar(l.id)) return salvar(l); } };
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.closest('[data-form=livro]')) formSujo = true;
  if (t.id === 'q') { filtros.q = t.value; $('#grade').innerHTML = grade(); }
  if (t.dataset.filtro) { filtros[t.dataset.filtro] = t.value; redesenharGrade(); }
  if (t.dataset.comentario) { pendente = achar(t.dataset.comentario); pendente.comentarios = t.value; clearTimeout(espera); espera = setTimeout(gravarPendente, 400); }
  if (t.closest('[data-form=plano]')) preverPlano();
  if (t.closest('[data-form=buscar]')) busca[t.name] = t.value;
});
document.addEventListener('change', async (e) => {
  const t = e.target, a = t.files?.[0];
  if (t.id === 'foto' && a) { try { capaForm = { capa: await B.reduzirImagem(a), capaUrl: '' }; $('#previa').innerHTML = capa({ titulo: '', capa: capaForm.capa }, 'grande'); } catch (x) { aviso(x.message); } t.value = ''; }
  if (t.id === 'restaurar' && a) { try { await restaurar(a); } finally { t.value = ''; } }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return gravarPendente();
  if (diaNaTela !== hoje() && !folha.open && ['leitura', 'livro'].includes(rota[0])) desenhar(); // virou o dia com o app aberto
  navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
});
addEventListener('pagehide', gravarPendente);

// ==================== navegação ====================
function ir(r, trocar = false) {
  const url = `#/${r}`;
  if (trocar) history.replaceState(history.state, '', url); else if (location.hash !== url) history.pushState({ interno: true }, '', url);
  navegar();
}
const posicoes = new Map(); let chaveAtual = '';
function navegar() {
  gravarPendente(); fecharFolha(); if (pergunta.open) pergunta.close();
  if (chaveAtual) posicoes.set(chaveAtual, scrollY);
  chaveAtual = location.hash || '#/leitura';
  desenhar();
  scrollTo(0, ['#/leitura', '#/biblioteca', '#/adicionar'].includes(chaveAtual) ? posicoes.get(chaveAtual) || 0 : 0);
}
addEventListener('popstate', navegar);
function desenhar() {
  formSujo = false;
  rota = (location.hash.replace(/^#\//, '') || 'leitura').split('/'); diaNaTela = hoje();
  const [r, id] = rota, l = id && achar(id);
  tela.innerHTML = r === 'biblioteca' ? telaBiblioteca() : r === 'adicionar' ? telaAdicionar() : r === 'ajustes' ? telaAjustes() : r === 'livro' ? telaLivro(id)
    : r === 'novo' ? telaForm(rascunho || { sinopse: '', capitulos: [], tipo: '' }, true) : r === 'editar' && l ? telaForm(l, false) : telaLeitura();
  const aba = { livro: l?.status === 'lido' ? 'biblioteca' : 'leitura', editar: l?.status === 'lido' ? 'biblioteca' : 'leitura', novo: 'adicionar' }[r] || r;
  $('#abas').innerHTML = [['leitura', 'livro', 'Leitura'], ['adicionar', 'mais', 'Adicionar'], ['biblioteca', 'estante', 'Biblioteca'], ['ajustes', 'ajustes', 'Ajustes']]
    .map(([k, i, t]) => `<button data-ir="${k}" ${aba === k ? 'aria-current="page"' : ''}>${ic(i)}${t}</button>`).join('');
  desenharTimer();
}
function aplicarTema() {
  const t = cfg.tema || 'auto'; document.documentElement.dataset.tema = t;
  try { localStorage.setItem('minha-biblioteca-tema', t); } catch { /* sem prejuízo */ }
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.content = (t === 'auto' ? i === 1 : t === 'escuro') ? '#0d1513' : '#eef1ee'; });
}

// ==================== início ====================
async function recuperarCapas() { for (const l of livros.filter((x) => x.capaUrl && !x.capa)) await guardarCapa(l); }
async function servico() {
  if (!('serviceWorker' in navigator)) return;
  const tinha = !!navigator.serviceWorker.controller; let recarregar = false;
  const lerVersao = () => { const c = new MessageChannel(); c.port1.onmessage = (e) => { versaoApp = `versão ${e.data}`; if ($('#versao')) $('#versao').textContent = versaoApp; }; navigator.serviceWorker.controller?.postMessage('versao', [c.port2]); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (recarregar) location.reload(); else lerVersao(); });
  const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  const oferecer = (w) => aviso('Nova versão do app pronta. Seus livros continuam aqui.', 'Atualizar', async () => { await gravarPendente(); recarregar = true; w.postMessage('atualizar'); }, 0);
  if (reg.waiting && tinha) oferecer(reg.waiting);
  reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) oferecer(w); }); });
  lerVersao();
}
try {
  const [ls, c, t] = await Promise.all([DB.lerLivros(), DB.lerMeta('cfg'), DB.lerMeta('timer')]);
  livros = ls.map(L.normalizar); cfg = c || {}; try { cfg.tema = localStorage.getItem('minha-biblioteca-tema') || cfg.tema; } catch { /* usa o do banco */ } timer = t && achar(t.livro) ? t : null;
  aplicarTema(); if (rota[0] !== 'livro' && !location.hash) history.replaceState(null, '', '#/leitura');
  navegar(); recuperarCapas().then(completarTodos);
  navigator.storage?.persist?.().catch(() => {});
} catch (e) {
  console.error(e);
  tela.innerHTML = '<div class="vazio"><h2>Não consegui abrir seus dados</h2><p>Feche o app e abra de novo. Se você usa o modo de navegação anônima, saia dele. Não apague o ícone: isso apagaria seus livros.</p></div>';
}
servico().catch(console.warn);
