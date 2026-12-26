// Rodar: node --test testes/logica.test.mjs
import test from 'node:test'; import a from 'node:assert/strict';
import * as L from '../js/logica.js'; import * as B from '../js/busca.js';
const H = '2026-03-01';
const livro = (x = {}) => L.normalizar({ titulo: 'T', status: 'lendo', paginas: 300, ...x });
const porData = (x = {}) => livro({ plano: { modo: 'data', fim: '2026-03-10', criado: H, pagina: 0 }, ...x });

test('datas', () => {
  a.equal(L.difDias('2026-02-27', '2026-03-01'), 2); a.equal(L.somaDias('2026-12-31', 1), '2027-01-01');
  a.equal(L.dataValida('2026-02-30'), false); a.equal(L.hojeISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});
test('cronograma por data', () => {
  const c = L.cronograma(porData(), H);
  a.equal(c.meta, 30); a.equal(c.dias, 10); a.equal(c.lista.length, 9); a.equal(c.previsao, '2026-03-10');
  a.equal(c.lista.at(-1).ate, 300); a.equal(c.lista[0].de, 31);
});
test('atraso e adiantamento recalculam', () => {
  const l = porData(); L.registrarPagina(l, 10, H);
  let c = L.cronograma(l, '2026-03-03'); a.equal(c.diferenca, -50); a.equal(c.meta, 37); a.equal(c.previsao, '2026-03-10');
  L.registrarPagina(l, 120, '2026-03-03');
  c = L.cronograma(l, '2026-03-04'); a.equal(c.diferenca, 30); a.equal(c.meta, 26);
});
test('meta de hoje não muda enquanto lê e marca o dia sozinha', () => {
  const l = porData(); L.registrarPagina(l, 12, H);
  a.equal(L.cronograma(l, H).alvo, 30); a.ok(!l.checks[H]);
  L.registrarPagina(l, 30, H); a.ok(l.checks[H]);
  L.registrarPagina(l, 5, H); a.ok(!l.checks[H]);
});
test('check diário avança e desfaz', () => {
  const l = porData(); a.equal(L.alternarCheck(l, H), true); a.equal(l.pagina, 30);
  L.alternarCheck(l, H); a.equal(l.pagina, 0); a.ok(!l.checks[H]);
});
test('prazo vencido e último dia', () => {
  const c = L.cronograma(porData({ registros: { [H]: 100 }, pagina: 100 }), '2026-03-12'); a.ok(c.vencido); a.equal(c.meta, 200);
  a.equal(L.cronograma(porData({ registros: { [H]: 250 }, pagina: 250 }), '2026-03-10').alvo, 300);
});
test('minutos por dia: precisa de ritmo; manual e medido', () => {
  const l = livro({ plano: { modo: 'minutos', minutos: 30, criado: H, pagina: 0 } });
  a.equal(L.cronograma(l, H, L.ritmo(l)).falta, 'ritmo');
  l.sessoes.push({ data: H, seg: 600, paginas: 10 });
  let r = L.ritmo(l); a.equal(r.origem, 'medido'); a.equal(r.ppm, 1);
  const c = L.cronograma(l, H, r); a.equal(c.meta, 30); a.equal(c.previsao, '2026-03-10');
  l.ritmoManual = { minutos: 30, paginas: 15 }; r = L.ritmo(l); a.equal(L.cronograma(l, H, r).meta, 15);
  a.equal(L.ritmo(livro(), [livro({ sessoes: [{ data: H, seg: 60, paginas: 2 }] })]).origem, 'outros');
});
test('soma do cronograma é exata em várias combinações', () => {
  for (const pag of [1, 7, 199, 1001]) for (const d of [0, 1, 6, 45]) {
    const c = L.cronograma(porData({ paginas: pag, plano: { modo: 'data', fim: L.somaDias(H, d), criado: H, pagina: 0 } }), H);
    let p = c.alvo; for (const i of c.lista) { a.equal(i.de, p + 1); p = i.ate; }
    a.equal(p, pag); a.ok(c.previsao <= L.somaDias(H, d));
  }
});
test('refazer plano no mesmo dia começa da página atual', () => {
  const l = livro({ pagina: 100, registros: { [H]: 100 }, plano: { modo: 'data', fim: '2026-03-10', criado: H, pagina: 100 } });
  a.equal(L.cronograma(l, H).meta, 20);
});
test('nota: média só do que foi preenchido', () => {
  a.equal(L.notaGeral(livro()), null); a.equal(L.notaGeral(livro({ notas: { historia: 5, final: 4, escrita: 0 } })), 4.5);
  a.equal(L.fmtNota(13 / 3), '4,3'); a.equal(L.CRITERIOS.length, 10);
});
test('filtros', () => {
  const x = [livro({ titulo: 'Memórias', autor: 'Machado', tipo: 'ficcao', genero: 'Romance', notas: { final: 5 }, recomenda: true }),
    livro({ titulo: 'Sapiens', autor: 'Harari', tipo: 'nao-ficcao', genero: 'História', notas: { final: 2 }, recomenda: false }), livro({ titulo: 'Zero' })];
  const n = (f) => L.filtrar(x, f).map((l) => l.titulo).sort().join();
  a.equal(n({ q: 'memorias' }), 'Memórias'); a.equal(n({ q: 'harari' }), 'Sapiens'); a.equal(n({ tipo: 'nao-ficcao' }), 'Sapiens');
  a.equal(n({ genero: 'historia' }), 'Sapiens'); a.equal(n({ nota: '4' }), 'Memórias'); a.equal(n({ nota: 'sem' }), 'Zero');
  a.equal(n({ rec: 'sim' }), 'Memórias'); a.equal(n({ rec: 'nao' }), 'Sapiens'); a.equal(n({}), 'Memórias,Sapiens,Zero');
});
test('backup: ida e volta, recusa de arquivos ruins, mesclagem', () => {
  const l = porData({ notas: { final: 3 }, comentarios: 'ótimo "livro"\n<b>', capa: 'data:image/jpeg;base64,AAAA' });
  L.alternarCheck(l, H);
  a.deepEqual(L.lerBackup(L.criarBackup([l])).livros[0], l);
  a.throws(() => L.lerBackup('{"a"')); a.throws(() => L.lerBackup('{"livros":[]}'));
  a.throws(() => L.lerBackup(JSON.stringify({ formato: L.FORMATO, versao: 1, livros: [{ x: 1 }] })));
  const novo = { ...l, comentarios: 'n', atualizado: l.atualizado + 1 };
  a.equal(L.mesclar([l], [novo])[0].comentarios, 'n'); a.equal(L.mesclar([novo], [l])[0].comentarios, 'n');
});
test('dados perigosos são limpos', () => {
  const l = L.normalizar({ id: '"><x', titulo: 'a', capa: 'data:image/svg+xml,<svg onload=1>', capaUrl: 'javascript:1', paginas: 'x', capitulos: [null, { t: 'a' }] });
  a.match(l.id, /^[\w-]+$/); a.equal(l.capa + l.capaUrl, ''); a.equal(l.paginas, 0); a.equal(l.capitulos.length, 1);
});
test('capítulos preservam marcados', () => {
  a.deepEqual(L.capitulosDoTexto(' Novo\n\nUm\nDois', [{ t: 'Um', ok: true }, { t: 'Dois', ok: false }]).map((c) => c.ok), [false, true, false]);
});
test('busca descarta resultados sem relação', () => {
  const c = (t, a, ed, q, qa) => B.combina({ title: t, author_name: a }, ed, q, qa);
  a.equal(c('Puritanos', undefined, [{ titulo: 'Puritanos' }], 'A mente do assassino', 'Richard Taylor'), false);
  a.equal(c('Mind of a Murderer', ['Richard Taylor'], [], 'A mente do assassino', 'Richard Taylor'), true);
  a.equal(c('Atomic Habits', ['James Clear'], [{ titulo: 'Hábitos Atômicos: um método' }], 'habitos atomicos', ''), true);
  a.equal(c('Dom Casmurro', ['Machado de Assis'], [], '', 'machado de assis'), true); a.equal(c('Mateus', undefined, [], '', 'taylor'), false);
});
test('livro certo vem antes de obras famosas sem relação', () => {
  const n = (t, a, e) => B.pontuarObra({ title: t, author_name: [a], edition_count: e }, 'Mind of a murderer', 'Richard Taylor');
  a.ok(n('Mind of a Murderer', 'Richard Taylor', 1) > n('Hamlet', 'William Shakespeare', 2500));
});
test('gênero pela sinopse e pelas categorias', () => {
  const g = (t, s, c = []) => B.definirGenero(t, s, c);
  a.deepEqual(g('A mente do assassino', 'O psiquiatra forense Richard Taylor trabalhou em mais de cem casos reais de assassinato.'), { genero: 'Crime real', tipo: 'nao-ficcao', generoSugerido: true });
  a.equal(g('X', 'O detetive Poirot investiga um assassinato e todos são suspeitos.').genero, 'Mistério e policial');
  a.equal(g('X', 'Um bruxo parte em busca do dragão que ameaça o reino.').genero, 'Fantasia');
  a.deepEqual(g('X', ''), { genero: '', tipo: '', generoSugerido: false });
  a.equal(g('X', '', ['Fiction', 'Fantasy']).generoSugerido, false);
  a.equal(g('X', 'O historiador fala de psicologia e filosofia para todos.', ['Fiction']).tipo, 'ficcao');
});
test('sumário recusa sinopse no lugar de capítulos', () => {
  a.equal(B.sumario({ table_of_contents: [{ title: 'x'.repeat(300) }, { title: 'b' }] }).length, 0);
  a.equal(B.sumario({ table_of_contents: [{ label: 'I', title: 'A' }, 'B'] }).length, 2); a.equal(B.sumario({}).length, 0);
});
test('trechos cobrem o livro e se marcam sozinhos', () => {
  for (const p of [1, 10, 199, 368, 1500]) { const t = L.trechos(p); a.match(t[0].t, /pág\. 1 a/); a.ok(t.at(-1).t.endsWith(`a ${p})`)); }
  a.deepEqual(L.trechos(0), []);
  const l = porData({ capitulos: [...L.trechos(300), { t: 'Epílogo' }] }); L.registrarPagina(l, 60, H);
  a.equal(l.capitulos.filter((c) => c.ok).length, 2); a.equal(l.capitulos.at(-1).ok, false); a.equal(L.soTrechos(l), false);
});
test('classificação não inventa', () => {
  a.deepEqual(B.classificar([]), { tipo: '', votos: {}, genero: '' }); a.equal(B.classificar(['Fiction', 'Fantasy']).genero, 'Fantasia');
  a.equal(B.classificar(['Nonfiction']).tipo, 'nao-ficcao'); a.equal(B.classificar(['Rio de Janeiro']).tipo, '');
  a.equal(B.limparTexto('<p>Oi&nbsp;<b>eu</b></p>'), 'Oi eu');
});
