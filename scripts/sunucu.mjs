// Bağımlılıksız geliştirme sunucusu: statik dosyalar + Vercel'dekiyle aynı /api/niyet işlevi.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/niyet.js';

const kok = fileURLToPath(new URL('..', import.meta.url));
try { process.loadEnvFile(join(kok, '.env')); } catch { /* .env isteğe bağlı */ }
const TUR = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const IZINLI = /^(index\.html|style\.css|ikon\.svg|src[\\/].+|fonts[\\/].+)$/;

createServer(async (req, res) => {
  try {
    const yol = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (yol === '/api/niyet') {
      let b = ''; for await (const p of req) { b += p; if (b.length > 100_000) { res.writeHead(413).end(); return; } }
      try { req.body = b ? JSON.parse(b) : undefined; } catch { req.body = undefined; }
      res.status = (s) => { res.statusCode = s; return res; };
      res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); return res; };
      await handler(req, res); return;
    }
    const d = normalize(yol === '/' ? 'index.html' : yol.slice(1));
    if (d.startsWith(`..${sep}`) || !IZINLI.test(d)) { res.writeHead(404).end('Bulunamadı'); return; }
    const icerik = await readFile(join(kok, d));
    res.writeHead(200, { 'content-type': `${TUR[extname(d)] ?? 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' }).end(icerik);
  } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
}).listen(process.env.PORT ?? 5173, '127.0.0.1', function () { console.log(`http://localhost:${this.address().port}`); });
