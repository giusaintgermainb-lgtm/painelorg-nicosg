// Roda o painel no seu computador: DATABASE_URL, SENHA_PAINEL e CRON_SECRET precisam estar no ambiente.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const CSP = JSON.parse(await readFile('vercel.json')).headers[0].headers.find((h) => h.key.startsWith('Content')).value;
const porta = process.env.PORT || 3000;
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost:' + porta), a = /^\/api\/(\w+)$/.exec(u.pathname);
    if (a) {
      const partes = []; for await (const p of req) partes.push(p);
      const r = await (await import(`../api/${a[1]}.js`)).default.fetch(new Request(u, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(partes) }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(Buffer.from(await r.arrayBuffer()));
    }
    const f = u.pathname === '/' ? 'index.html' : normalize(u.pathname).replace(/^(\.\.[/\\])+/, '');
    const corpo = await readFile(join('public', f));
    res.writeHead(200, { 'content-type': TIPOS[extname(f)] || 'application/octet-stream', 'content-security-policy': CSP }); res.end(corpo);
  } catch { res.writeHead(404); res.end('não encontrado'); }
}).listen(porta, () => console.log('http://localhost:' + porta));
