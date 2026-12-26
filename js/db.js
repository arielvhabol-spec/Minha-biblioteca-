// Dados no aparelho (IndexedDB). REGRA: nunca apagar nem renomear stores existentes.
// Para mudar a estrutura, aumente VERSAO e acrescente um novo "if (antiga < N)".
const NOME = 'minha-biblioteca', VERSAO = 1;
let aberto;
function abrir() {
  aberto ||= new Promise((ok, erro) => {
    const r = indexedDB.open(NOME, VERSAO);
    r.onupgradeneeded = (e) => {
      const antiga = e.oldVersion;
      if (antiga < 1) {
        r.result.createObjectStore('livros', { keyPath: 'id' });
        r.result.createObjectStore('meta');
      }
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onversionchange = () => { db.close(); aberto = null; };
      db.onclose = () => { aberto = null; };
      ok(db);
    };
    r.onerror = () => { aberto = null; erro(r.error); };
  });
  return aberto;
}
async function tx(stores, modo, fn) {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const t = db.transaction(stores, modo);
    const r = fn(t);
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => erro(t.error || new Error('Falha ao gravar'));
  });
}
export const lerLivros = () => tx(['livros'], 'readonly', (t) => t.objectStore('livros').getAll());
export const gravarLivro = (l) => tx(['livros'], 'readwrite', (t) => t.objectStore('livros').put(l));
export const apagarLivro = (id) => tx(['livros'], 'readwrite', (t) => t.objectStore('livros').delete(id));
export const lerMeta = (k) => tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(k));
export const gravarMeta = (k, v) => tx(['meta'], 'readwrite', (t) => t.objectStore('meta').put(v, k));
/** Troca tudo em uma única operação: ou grava tudo, ou nada muda. Guarda a cópia anterior. */
export const substituirTudo = (livros, anterior) => tx(['livros', 'meta'], 'readwrite', (t) => {
  t.objectStore('meta').put(anterior, 'antesDaRestauracao');
  const s = t.objectStore('livros');
  s.clear();
  livros.forEach((l) => s.put(l));
});
