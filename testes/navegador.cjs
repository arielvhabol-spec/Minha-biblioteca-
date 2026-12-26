// Testes no navegador: node testes/navegador.cjs   (precisa de Playwright; a busca é simulada, sem usar a internet)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict'), os = require('os');
const RAIZ = path.join(__dirname, '..'), PASTA = '/Minha-biblioteca-', FOTOS = process.env.FOTOS;
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function servidor(troca = {}) {
  return new Promise((ok) => { const s = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (!p.startsWith(PASTA + '/')) { r.writeHead(404); return r.end(); }
    p = p.slice(PASTA.length + 1) || 'index.html';
    try { let c = fs.readFileSync(path.join(RAIZ, p)); if (troca[p]) c = troca[p](String(c)); r.writeHead(200, { 'content-type': TIPO[path.extname(p)] || 'text/plain', 'cache-control': 'max-age=600' }); r.end(c); } catch { r.writeHead(404); r.end(); }
  }).listen(0, () => ok({ url: `http://localhost:${s.address().port}${PASTA}/`, fechar: () => { s.closeAllConnections(); s.close(); } })); });
}
const png = fs.readFileSync(path.join(RAIZ, 'icones/icone-192.png'));
async function simular(ctx, { ol = 200, gb = 429, tropeco = false, parcial = false } = {}) {
  const vistos = new Set();
  const j = (r, d, s = 200) => r.fulfill({ status: s, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(d) });
  await ctx.route(/openlibrary\.org/, (r) => {
    const u = r.request().url(); if (ol !== 200) return j(r, {}, ol);
    if (parcial && u.includes('q=')) return r.abort();
    if (tropeco && !vistos.has(u)) { vistos.add(u); return r.abort(); } // recusa a 1ª tentativa de cada endereço
    if (u.includes('covers.')) return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'image/png', body: png });
    if (u.includes('/search.json')) return j(r, { docs: u.includes('nadanada') ? [{ key: '/works/OL9W', title: 'Puritanos', edition_count: 1 }] : [{ key: '/works/OL1W', title: 'Dom Casmurro', author_name: ['Machado de Assis'], edition_count: 9 }] });
    if (u.includes('/editions.json')) return j(r, { entries: [
      { key: '/books/A', title: 'Dom Casmurro', publishers: ['Penguin'], publish_date: '2016', number_of_pages: 400, covers: [5], languages: [{ key: '/languages/por' }], isbn_13: ['9788582850350'] },
      { key: '/books/B', title: 'Dom Casmurro', publishers: ['Ática'], publish_date: 'May 1998', languages: [{ key: '/languages/por' }], table_of_contents: [{ label: 'I', title: 'Do título' }, { label: 'II', title: 'Do livro' }] },
      { key: '/books/C', title: '<img src=x onerror=window.xss=1>', languages: [{ key: '/languages/eng' }] }] });
    return j(r, { description: { value: 'Bentinho e Capitu.' }, subjects: ['Fiction', 'Historical fiction'] });
  });
  await ctx.route(/googleapis/, (r) => j(r, gb === 200 ? { items: [{ id: 'g1', volumeInfo: { title: 'Dom Casmurro Google', authors: ['Machado de Assis'], publisher: 'Globo', publishedDate: '2008-01-01', pageCount: 280, language: 'pt-BR', description: '<p>Texto <b>do</b> Google</p>', categories: ['Fiction / Classics'], imageLinks: { thumbnail: 'http://books.google.com/x.jpg?a=1&edge=curl' } } }] } : { error: {} }, gb));
  await ctx.route(/books\.google\.com/, (r) => r.fulfill({ contentType: 'image/png', body: png })); // sem CORS, como na vida real
}
let nav; const erros = [];
async function novo(s, op = {}, sim = {}) {
  const ctx = await nav.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true, ...op });
  if (sim) await simular(ctx, sim);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|CORS|net::/.test(m.text())) erros.push(m.text()); });
  await p.goto(s.url); await p.waitForSelector('h1'); return { ctx, p };
}
const T = (p, r, exact = true) => p.getByRole('button', { name: r, exact });
const aba = (p, n) => p.locator('#abas button', { hasText: n }).click();
const tem = (p, t) => p.getByText(t).first().waitFor();
const foto = async (p, n) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${n}.png` }); } };
const banco = (p) => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('minha-biblioteca'); r.onsuccess = () => { const q = r.result.transaction('livros').objectStore('livros').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; }));
async function manual(p, d, destino = 'Vou ler agora') {
  await aba(p, 'Adicionar'); await T(p, 'Cadastrar à mão').click();
  for (const [k0, v] of Object.entries(d)) { const k = k0 === 'capitulos' ? 'cap' : k0; k === 'tipo' ? await p.selectOption('#i-tipo', v) : await p.fill(`#i-${k}`, v); }
  await T(p, destino).click(); await T(p, 'Salvar livro').click(); await p.waitForURL(/#\/livro\//);
}
const semRolagemLateral = async (p, onde) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `rolagem lateral em ${onde}`);

const cenarios = {
  async 'busca, escolha e preenchimento'(s) {
    const { p } = await novo(s); await aba(p, 'Adicionar');
    await p.fill('#b-t', 'dom casmurro'); await p.fill('#b-a', 'machado'); await T(p, 'Buscar edições').click();
    await tem(p, /Penguin, 2016, 400 páginas, português/); await tem(p, /Ática, 1998, páginas não informadas/); await tem(p, /indisponível sem chave/);
    assert.equal(await p.evaluate(() => window.xss), undefined); await semRolagemLateral(p, 'busca'); await foto(p, 'busca');
    await p.locator('.edicao').first().click(); await p.waitForSelector('#i-titulo');
    const v = (i) => p.inputValue(i);
    assert.deepEqual([await v('#i-titulo'), await v('#i-autor'), await v('#i-paginas'), await v('#i-tipo'), await v('#i-genero'), await v('#i-sinopse'), await v('#i-cap')], ['Dom Casmurro', 'Machado de Assis', '400', 'ficcao', 'Romance histórico', 'Bentinho e Capitu.', 'I – Do título\nII – Do livro']); await tem(p, /Capítulos da edição Ática, 1998/); await foto(p, 'formulario');
    await T(p, 'Salvar livro').click(); await tem(p, 'Quero terminar até');
    await p.waitForFunction(() => /por dia/.test(document.querySelector('#previsao').textContent)); await foto(p, 'plano'); await T(p, 'Salvar cronograma').click();
    await tem(p, 'No ritmo'); await p.waitForTimeout(500);
    const [l] = await banco(p); assert.match(l.capa, /^data:image\/jpeg/); assert.equal(l.paginas, 400);
    await foto(p, 'livro');
    await aba(p, 'Adicionar'); await p.fill('#b-t', 'nadanada'); await p.fill('#b-a', ''); await T(p, 'Buscar edições').click(); await tem(p, 'Nenhuma edição encontrada');
    await p.fill('#b-t', ''); await T(p, 'Buscar edições').click(); await tem(p, 'Escreva o título ou o autor.');
  },
  async 'google com chave e falha das fontes'(s) {
    const { p, ctx } = await novo(s, {}, { ol: 500, gb: 200 }); await aba(p, 'Ajustes'); await p.fill('#chave', 'abc'); await T(p, 'Salvar chave').click(); await tem(p, /Chave salva/);
    await aba(p, 'Adicionar'); await p.fill('#b-t', 'dom'); const req = p.waitForRequest(/googleapis.*key=abc/); await T(p, 'Buscar edições').click(); await req;
    await tem(p, /Mostrando só o Google/); await p.locator('.edicao').first().click(); await p.waitForSelector('#i-titulo');
    assert.equal(await p.inputValue('#i-sinopse'), 'Texto do Google'); assert.equal(await p.inputValue('#i-tipo'), 'ficcao');
    await T(p, 'Já li').click(); await T(p, 'Salvar livro').click(); await tem(p, 'Suas notas');
    await p.waitForFunction(async () => (await (await caches.open('minha-biblioteca-capas')).keys()).length === 1);
    await p.reload(); await tem(p, 'Suas notas'); await p.waitForFunction(() => navigator.serviceWorker.controller); await ctx.setOffline(true); await ctx.unroute(/books\.google\.com/); await p.reload(); await tem(p, 'Suas notas');
    await p.waitForFunction(() => document.querySelector('.capa img')?.naturalWidth > 0); await ctx.setOffline(false);
    const b = await novo(s, {}, { ol: 500, gb: 500 }); await aba(b.p, 'Adicionar'); await b.p.fill('#b-t', 'dom'); await T(b.p, 'Buscar edições').click(); await tem(b.p, /não responderam/);
  },
  async 'busca insiste quando a fonte recusa'(s) {
    const { p } = await novo(s, {}, { tropeco: true }); await aba(p, 'Adicionar'); await p.fill('#b-t', 'dom casmurro'); await T(p, 'Buscar edições').click(); await tem(p, /Penguin, 2016/); assert.equal(await p.locator('#resultados .erro').count(), 0);
  },
  async 'busca avisa quando fica incompleta'(s) {
    const { p } = await novo(s, {}, { parcial: true }); await aba(p, 'Adicionar'); await p.fill('#b-t', 'nadanada'); await T(p, 'Buscar edições').click(); await tem(p, /pode faltar algum livro/); assert.equal(await p.getByText('Nenhuma edição encontrada').count(), 0);
  },
  async 'completa sozinho gênero e capítulos'(s) {
    const { p } = await novo(s);
    await manual(p, { titulo: 'Dom Casmurro', autor: 'Machado de Assis', paginas: '200' }); await T(p, 'Agora não').click(); await tem(p, 'II – Do livro'); await tem(p, 'Romance histórico'); await tem(p, 'Bentinho e Capitu.');
    await manual(p, { titulo: 'A mente do assassino', autor: 'Richard Taylor', paginas: '100', sinopse: 'O psiquiatra forense relata casos reais de assassinos.' }); await T(p, 'Agora não').click();
    await tem(p, 'Gênero (sugerido)'); await tem(p, 'Crime real'); await tem(p, 'Não ficção'); await tem(p, 'Trecho 1 (pág. 1 a 25)'); await tem(p, /dividi as páginas em trechos/); await foto(p, 'trechos');
    await T(p, 'Registrar página atual').click(); await p.fill('#p', '50'); await T(p, 'Salvar página').click(); await tem(p, '2 de 4');
    await p.getByLabel('Editar livro').click(); await p.fill('#i-genero', 'Psicologia'); await p.fill('#i-paginas', '200'); await T(p, 'Salvar alterações').click(); await tem(p, 'Psicologia'); await tem(p, '2 de 8'); assert.equal(await p.getByText('Gênero (sugerido)').count(), 0);
    await T(p, 'Editar capítulos').click(); await p.fill('#caps', ''); await T(p, 'Salvar capítulos').click(); await tem(p, /ainda está vazia/); await p.waitForTimeout(150); await p.reload(); await tem(p, /ainda está vazia/); await p.waitForTimeout(800); assert.equal(await p.getByText('Trecho 1').count(), 0);
    // livro de uma versão anterior do app, sem gênero nem capítulos
    await p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('minha-biblioteca'); r.onsuccess = () => { const t = r.result.transaction('livros', 'readwrite'); t.objectStore('livros').put({ id: 'velho', titulo: 'Antigo', autor: 'Z', status: 'lendo', paginas: 50, pagina: 25, comentarios: 'meu', criado: 1, atualizado: 1 }); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
    await p.evaluate(() => { location.hash = '#/livro/velho'; }); await p.reload(); await tem(p, '1 de 2'); assert.equal((await banco(p)).find((l) => l.id === 'velho').comentarios, 'meu');
  },
  async 'offline: abre, cadastra e guarda'(s) {
    const { p, ctx } = await novo(s); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller);
    await ctx.setOffline(true); await p.reload(); await p.waitForSelector('h1');
    await aba(p, 'Adicionar'); await p.fill('#b-t', 'x'); await T(p, 'Buscar edições').click(); await tem(p, /sem internet/);
    await manual(p, { titulo: 'Offline', autor: 'Eu', paginas: '100' }, 'Quero ler'); await p.reload(); await aba(p, 'Leitura'); await tem(p, 'Offline');
    await p.locator('.item').click(); await T(p, 'Começar a ler').click(); await tem(p, 'Quero terminar até');
  },
  async 'cronograma, check, atraso e capítulos'(s) {
    const { p, ctx } = await novo(s); await p.clock.install({ time: new Date('2026-03-01T10:00:00-03:00') }); await p.reload(); await p.waitForSelector('h1');
    await manual(p, { titulo: 'Livro Um', autor: 'Ana', paginas: '300', capitulos: 'Um\nDois' });
    await p.fill('#fim', '2026-02-01'); await T(p, 'Salvar cronograma').click(); await tem(p, 'Escolha uma data de hoje em diante.');
    await p.fill('#fim', '2026-03-10'); await tem(p, /30 páginas por dia\. Término em 10 de mar/); await T(p, 'Salvar cronograma').click();
    await tem(p, 'Hoje: ler até a página 30'); await p.locator('.check').click(); await tem(p, 'Leitura de hoje feita'); assert.equal((await banco(p))[0].pagina, 30);
    await p.locator('.check').click(); await tem(p, 'Hoje: ler até a página 30'); assert.equal((await banco(p))[0].pagina, 0);
    const pag = async (n) => { await T(p, 'Registrar página atual').click(); await p.fill('#p', n); await T(p, 'Salvar página').click(); };
    await pag('999'); await tem(p, /tem 300 páginas/); await p.fill('#p', 'abc'); await T(p, 'Salvar página').click(); await tem(p, 'Digite o número da página.'); await p.fill('#p', '10'); await T(p, 'Salvar página').click();
    await tem(p, 'Página 10 de 300');
    await p.clock.setFixedTime(new Date('2026-03-03T10:00:00-03:00')); await p.reload(); await tem(p, '50 páginas de atraso'); await tem(p, 'Recalculado: a meta começou em 30 páginas por dia.'); await tem(p, 'Hoje: ler até a página 47'); await foto(p, 'atraso');
    await pag('120'); await tem(p, 'Página 120 de 300'); await p.waitForTimeout(150); await p.clock.setFixedTime(new Date('2026-03-04T10:00:00-03:00')); await p.reload(); await tem(p, '30 páginas de vantagem'); await tem(p, 'Hoje: ler até a página 146');
    await p.locator('.item', { hasText: 'Um' }).click(); await tem(p, '1 de 2');
    await T(p, 'Editar capítulos').click(); await p.fill('#qtd', '3'); await T(p, 'Criar numerados').click(); await T(p, 'Salvar capítulos').click(); await tem(p, '1 de 5');
    await T(p, 'Ver todos os 6 dias').click(); await tem(p, 'Próximos dias'); await p.getByLabel('Fechar').click();
    await p.clock.setFixedTime(new Date('2026-03-12T10:00:00-03:00')); await p.reload(); await tem(p, 'O prazo passou');
    await manual(p, { titulo: 'Livro Dois', autor: 'Bia', paginas: '50' }); await T(p, 'Agora não').click(); await aba(p, 'Leitura');
    assert.equal(await p.locator('.lendo').count(), 2); await semRolagemLateral(p, 'leitura'); await foto(p, 'leitura'); await ctx.close();
  },
  async 'cronômetro e minutos por dia'(s) {
    const { p } = await novo(s); await p.clock.install({ time: new Date('2026-03-01T10:00:00-03:00') }); await p.reload(); await p.waitForSelector('h1');
    await manual(p, { titulo: 'Tempo', paginas: '200' }); await T(p, 'Por minutos').click(); await p.fill('#min', '30'); await T(p, 'Salvar cronograma').click(); await tem(p, /Falta saber seu ritmo/);
    await T(p, 'Iniciar cronômetro').click(); await p.clock.runFor(300000); await tem(p, '05:00'); await T(p, 'Pausar').click(); await p.clock.runFor(600000); await tem(p, '05:00');
    await p.reload(); await tem(p, '05:00'); await T(p, 'Continuar').click(); await p.clock.runFor(300000); await aba(p, 'Biblioteca'); await p.locator('#barra-timer button').click(); await tem(p, '10:00'); await foto(p, 'cronometro');
    await T(p, 'Terminar').click(); assert.equal(await p.inputValue('#t-m'), '10'); await T(p, 'Salvar leitura').click(); await tem(p, 'Digite a página em que você parou.'); await p.fill('#t-p', '10'); await T(p, 'Salvar leitura').click();
    await tem(p, /^(30|29,\d) páginas em 30 min/); await tem(p, 'Hoje: ler até a página 30'); await tem(p, '07 de mar. de 2026');
    await T(p, 'Ajustar').click(); await p.fill('#r-p', '20'); await T(p, 'Salvar ritmo').click(); await tem(p, 'Hoje: ler até a página 20'); await tem(p, 'Ritmo informado por você');
    await T(p, 'Ajustar').click(); await T(p, 'Usar o ritmo do cronômetro').click(); await tem(p, 'Ritmo medido no cronômetro');
    await T(p, 'Iniciar cronômetro').click(); await T(p, 'Terminar').click(); await T(p, 'Descartar cronômetro').click(); await T(p, 'Descartar').click(); await tem(p, 'Iniciar cronômetro');
  },
  async 'terminar, notas, filtros, edição, reler e excluir'(s) {
    const { p } = await novo(s); await manual(p, { titulo: 'Memórias', autor: 'Machado', paginas: '10', genero: 'Romance', tipo: 'ficcao', sinopse: 'S' }); await T(p, 'Agora não').click();
    await T(p, 'Registrar página atual').click(); await p.fill('#p', '10'); await T(p, 'Salvar página').click(); await p.locator('#pergunta').getByRole('button', { name: 'Enviar para a biblioteca' }).click();
    await tem(p, 'Suas notas'); assert.equal(await p.locator('.criterio').count(), 10);
    const e = (k, v) => p.click(`[data-k=${k}][data-v="${v}"]`); await e('historia', 5); await e('final', 4); await tem(p, '4,5'); await tem(p, 'Média de 2 critérios preenchidos');
    await e('final', 4); await tem(p, '5,0'); await e('final', 4); await T(p, 'Sim').click(); await p.fill('#coment', 'Gostei "muito" <b>'); await p.waitForTimeout(600); await p.reload();
    assert.equal(await p.inputValue('#coment'), 'Gostei "muito" <b>'); await tem(p, '4,5'); assert.equal(await T(p, 'Sim').getAttribute('aria-pressed'), 'true'); await semRolagemLateral(p, 'ficha'); await foto(p, 'ficha');
    await manual(p, { titulo: 'Sapiens', autor: 'Harari', genero: 'História', tipo: 'nao-ficcao' }, 'Já li'); await T(p, 'Não').click(); await e('escrita', 2);
    await aba(p, 'Biblioteca'); const n = () => p.locator('.estante button').count(); assert.equal(await n(), 2); await foto(p, 'biblioteca');
    await p.fill('#q', 'memorias'); assert.equal(await n(), 1); await p.fill('#q', 'HARARI'); assert.equal(await n(), 1); await p.fill('#q', 'zzz'); await tem(p, 'Nenhum livro encontrado'); await T(p, 'Limpar busca e filtros').click(); assert.equal(await n(), 2);
    await p.locator('#btn-filtros').click(); for (const [k, v] of [['tipo', 'ficcao'], ['genero', 'História'], ['nota', '4'], ['rec', 'nao']]) { await p.selectOption(`#f-${k}`, v); assert.equal(await n(), 1, k); await p.selectOption(`#f-${k}`, ''); } await T(p, 'Ver livros').click();
    await p.locator('.estante button', { hasText: 'Sapiens' }).click(); await p.getByLabel('Editar livro').click(); await p.fill('#i-titulo', 'Sapiens 2'); await aba(p, 'Leitura'); await tem(p, 'Sair sem salvar?'); await T(p, 'Cancelar').click();
    await p.setInputFiles('#foto', path.join(RAIZ, 'icones/icone-512.png')); await p.waitForSelector('#previa img'); await T(p, 'Salvar alterações').click(); await tem(p, 'Sapiens 2'); assert.match((await banco(p)).find((l) => l.titulo === 'Sapiens 2').capa, /^data:image/);
    await T(p, 'Voltar para a leitura').click(); await T(p, 'Reler desde o começo').click(); await tem(p, 'Registrar página atual'); await T(p, 'Terminei este livro').click(); await p.locator('#pergunta').getByRole('button', { name: 'Enviar para a biblioteca' }).click(); await tem(p, '2,0');
    await T(p, 'Excluir livro').click(); await T(p, 'Excluir').click(); await tem(p, 'Livro excluído.'); assert.equal((await banco(p)).length, 1); await T(p, 'Desfazer').click(); await p.waitForTimeout(200); assert.equal((await banco(p)).length, 2);
  },
  async 'backup e restauração'(s) {
    const { p } = await novo(s); await manual(p, { titulo: 'Guardado', autor: 'A', paginas: '10' }, 'Já li'); await p.setInputFiles('#foto', []).catch(() => {});
    await aba(p, 'Ajustes'); const d = p.waitForEvent('download'); await T(p, 'Salvar backup').click(); const arq = path.join(os.tmpdir(), `bk-${process.pid}.json`); await (await d).saveAs(arq); await tem(p, /Backup pronto/); await tem(p, /Último backup/); await foto(p, 'ajustes');
    // iPhone: menu Compartilhar
    await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async (x) => { window.enviado = { n: x.files[0].name, t: await x.files[0].text(), toque: navigator.userActivation.isActive }; }; }); await T(p, 'Salvar backup').click();
    await p.waitForFunction(() => window.enviado); const v = await p.evaluate(() => window.enviado); assert.match(v.n, /^minha-biblioteca-\d{4}-\d\d-\d\d\.json$/); assert.ok(v.toque); assert.equal(JSON.parse(v.t).livros.length, 1);
    const b = (await novo(s)).p; await aba(b, 'Ajustes'); const ruim = arq + '.txt'; fs.writeFileSync(ruim, '{"a":'); await b.setInputFiles('#restaurar', ruim); await tem(b, /não é um backup válido/);
    await b.setInputFiles('#restaurar', arq); await T(b, 'Restaurar').click(); await tem(b, 'Backup restaurado.'); await aba(b, 'Biblioteca'); await tem(b, 'Guardado');
    await manual(b, { titulo: 'Extra' }, 'Já li'); await aba(b, 'Ajustes'); await b.setInputFiles('#restaurar', arq); await T(b, 'Juntar com os atuais').click(); await b.waitForTimeout(700); assert.equal((await banco(b)).length, 2);
    await b.setInputFiles('#restaurar', arq); await T(b, 'Substituir os atuais').click(); await tem(b, /1 livro no aparelho/); assert.equal((await banco(b)).length, 1);
    await T(b, 'Desfazer a última restauração').click(); await T(b, 'Desfazer').click(); await tem(b, /2 livros no aparelho/); assert.equal((await banco(b)).length, 2); fs.unlinkSync(arq); fs.unlinkSync(ruim);
  },
  async 'atualização do app mantém os livros'() {
    let nova = false; const s = await servidor({ 'sw.js': (c) => (nova ? c.replace(/VERSAO = '[^']+'/, "VERSAO = '9.9.9'") : c), 'css/estilo.css': (c) => (nova ? c + '\n:root{--nova:1}' : c) });
    const { p, ctx } = await novo(s); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload(); await p.waitForSelector('h1'); await manual(p, { titulo: 'Fica', paginas: '5' }, 'Já li'); await aba(p, 'Ajustes');
    await T(p, 'Procurar atualização').click(); await tem(p, 'Você já tem a versão mais recente.');
    nova = true; await T(p, 'Procurar atualização').click(); await tem(p, /Nova versão do app pronta/); await Promise.all([p.waitForEvent('load'), T(p, 'Atualizar').click()]); await tem(p, /9\.9\.9/);
    assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--nova').trim()), '1'); await aba(p, 'Biblioteca'); await tem(p, 'Fica'); assert.equal((await p.evaluate(() => caches.keys())).filter((k) => k.includes('-app-')).length, 1); await ctx.close(); s.fechar();
  },
  async 'tema escuro e tamanhos de toque'(s) {
    const { p } = await novo(s, { colorScheme: 'dark' }); assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(13, 21, 19)'); await manual(p, { titulo: 'Noite na taverna e outras histórias com um título bem comprido', autor: 'Álvares de Azevedo', paginas: '120' }); await T(p, 'Salvar cronograma').click(); await tem(p, 'No ritmo'); await foto(p, 'escuro');
    for (const r of ['Leitura', 'Adicionar', 'Biblioteca', 'Ajustes']) { await aba(p, r); await semRolagemLateral(p, r); const peq = await p.evaluate(() => [...document.querySelectorAll('button,select,input:not([type=file])')].filter((x) => x.offsetParent && x.getBoundingClientRect().height < 44).map((x) => x.textContent)); assert.deepEqual(peq, []); }
    await T(p, 'Claro').click(); assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(238, 241, 238)'); await p.reload(); assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(238, 241, 238)');
  },
};
module.exports = { servidor, novo, aba, T, tem, foto, setNav: (n) => { nav = n; } };
if (require.main === module) (async () => {
  nav = await chromium.launch(); const s = await servidor(); let ruins = 0;
  const todos = Object.entries(cenarios).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
  await Promise.all([0, 1, 2, 3].map(async () => { for (let c; (c = todos.shift());) { try { await c[1](s); console.log('ok   ', c[0]); } catch (e) { ruins++; console.log('FALHA', c[0], '\n', e.stack.split('\n').slice(0, 14).join('\n')); } } }));
  if (erros.length) { ruins++; console.log('ERROS NA PÁGINA', [...new Set(erros)]); }
  await nav.close(); s.fechar(); console.log(ruins ? `${ruins} problema(s)` : 'Tudo certo'); process.exit(ruins ? 1 : 0);
})();
