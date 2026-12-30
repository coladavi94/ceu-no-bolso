// Gerado por scripts/montar.mjs. Guarda tudo na primeira abertura; depois disso a página abre sem internet.
const CACHE = 'ceu-no-bolso-e4f405524f';
const ARQUIVOS = [
  "./",
  "LICENCAS.txt",
  "dados/ceuprofundo.js",
  "dados/constelacoes.js",
  "dados/estrelas.js",
  "dados/meteoros.js",
  "dados/vialactea.js",
  "estilo.css",
  "icones/icone-180.png",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "index.html",
  "js/app.js",
  "js/astros.js",
  "js/catalogo.js",
  "js/cidades.js",
  "js/desenho.js",
  "js/orbitas.js",
  "js/orientacao.js",
  "js/wmm.js",
  "manifest.webmanifest",
  "vendor/astronomy.js",
  "vendor/sgp4.js"
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('ceu-no-bolso-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
