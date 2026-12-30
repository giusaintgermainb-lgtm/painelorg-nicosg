// Junta os pedidos de capas em lotes de 24 e guarda as imagens no aparelho.
const CAIXA = 'capas-1';
let fila = new Map(), relogio, abertos = 0;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || u.pathname !== '/api/capa' || !u.searchParams.get('c')) return;
  e.respondWith((async () => {
    const guardada = await (await caches.open(CAIXA)).match(e.request.url);
    return guardada || new Promise((ok) => {
      const c = u.searchParams.get('c');
      fila.set(c, [...(fila.get(c) || []), { ok, url: e.request.url }]);
      clearTimeout(relogio); relogio = setTimeout(enviar, 40);
    });
  })());
});
async function enviar() {
  if (abertos >= 2 || !fila.size) return;
  abertos += 1;
  const lote = [...fila].slice(0, 24); lote.forEach(([c]) => fila.delete(c));
  let r = {};
  try { const x = await fetch('/api/capas?c=' + lote.map(([c]) => encodeURIComponent(c)).join(',')); if (x.ok) r = await x.json(); } catch { /* sem capa por ora */ }
  const caixa = await caches.open(CAIXA);
  for (const [c, quem] of lote) {
    const b = r[c] && Uint8Array.from(atob(r[c]), (x) => x.charCodeAt(0));
    for (const q of quem) {
      const resp = b ? new Response(b, { headers: { 'content-type': 'image/webp' } }) : new Response('', { status: 404 });
      if (b) await caixa.put(q.url, resp.clone()).catch(() => {});
      q.ok(resp);
    }
  }
  abertos -= 1; enviar();
}
