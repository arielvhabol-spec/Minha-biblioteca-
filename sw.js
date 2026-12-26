// Faz o app abrir sem internet. Ao mudar qualquer arquivo do app, aumente a VERSAO.
// Este arquivo só mexe nos arquivos do app: os livros ficam no IndexedDB e nunca são tocados aqui.
const VERSAO = '1.1.0';
const APP = `minha-biblioteca-app-${VERSAO}`, CAPAS = 'minha-biblioteca-capas';
const ARQUIVOS = ['./', './index.html', './manifest.webmanifest', './css/estilo.css', './js/app.js', './js/tema.js', './js/logica.js', './js/db.js', './js/busca.js', './js/genero.js',
  './icones/icone-180.png', './icones/icone-192.png', './icones/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('minha-biblioteca-app-') && k !== APP).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'atualizar') self.skipWaiting();
  if (e.data === 'versao') e.ports[0]?.postMessage(VERSAO);
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) {
    e.respondWith(caches.open(APP).then(async (c) => (await c.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: true })) || fetch(r)));
  } else if (r.destination === 'image') {
    // Capas que o app guardou aqui por não poder copiá-las para o banco (Google Books).
    e.respondWith(caches.open(CAPAS).then(async (c) => (await c.match(u.href)) || fetch(r)));
  }
});
