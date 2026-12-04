import http from 'node:http';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
http.createServer(async (req, res) => {
  const route = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const target = path.resolve(root, '.' + (route === '/' ? '/index.html' : route));
  if (!target.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    let data = await readFile(target);
    const ext = path.extname(target);
    if (ext === '.html') data = data.toString().replace(/<script[^>]*src="https:\/\/static\.cloudflareinsights\.com[^>]*><\/script>/g, '');
    res.writeHead(200, {'Content-Type': ({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.xml':'application/xml'})[ext] || 'text/plain'}).end(data);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(4187, '127.0.0.1', () => console.log('Local preview: http://127.0.0.1:4187 (analytics disabled)'));
