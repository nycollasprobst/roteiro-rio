// Roteiro Rio — service worker: app abre sem internet e guarda os mapas já vistos.
const VERSION = 'rr-v25';
const APP = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const TILE_HOSTS = ['tiles.openfreemap.org', 'server.arcgisonline.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'upload.wikimedia.org'];
const MAX_TILES = 6000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'rr-tiles').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

let puts = 0;
async function trim() {
  const c = await caches.open('rr-tiles'); const keys = await c.keys();
  if (keys.length > MAX_TILES) for (const k of keys.slice(0, keys.length - MAX_TILES)) await c.delete(k);
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // mapas e fontes: do cache primeiro, rede como reserva
  if (TILE_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open('rr-tiles').then(async c => {
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); if (++puts % 200 === 0) trim(); }
        return r;
      } catch (err) { return hit || Response.error(); }
    }));
    return;
  }

  // arquivos do app: rede primeiro (atualizações chegam na hora), cache quando estiver sem internet
  if (url.origin === location.origin) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const key = req.mode === 'navigate' ? 'index.html' : req;
      try { const r = await fetch(req, { cache: 'no-cache' }); if (r.ok) c.put(key, r.clone()); return r; }
      catch (err) { return (await c.match(key, { ignoreSearch: req.mode === 'navigate' })) || (await c.match('index.html')); }
    }));
  }
  // busca, rotas e geocodificação: sempre pela rede
});
