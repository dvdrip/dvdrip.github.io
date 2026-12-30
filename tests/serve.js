// Serves the site on this computer only, at http://localhost:8147
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };

createServer(async (req, res) => {
  try {
    if (!['localhost:8147', '127.0.0.1:8147'].includes(req.headers.host)) throw new Error('unknown host');
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (/[\\/]\.|~/.test(path)) throw new Error('hidden file');
    const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside the site');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(8147, '127.0.0.1', () => console.log('http://localhost:8147'));
