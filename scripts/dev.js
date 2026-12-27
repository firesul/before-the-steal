// Local server: static files from public/ plus the same handler Vercel runs.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { POST } from '../api/chat.js';
import { provider } from '../src/ai.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
// Same security headers as the live site, so problems show up here first.
const { headers } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const SECURITY = Object.fromEntries(headers[0].headers.map(({ key, value }) => [key, value]));
const port = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  try {
    if (url.pathname === '/api/chat') {
      if (req.method !== 'POST') return res.writeHead(405).end();
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await POST(new Request(url, { method: 'POST', headers: { 'sec-fetch-site': req.headers['sec-fetch-site'] ?? 'none' }, body: Buffer.concat(chunks) }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      return res.end(await response.text());
    }
    const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    const body = await readFile(file);
    res.writeHead(200, { ...SECURITY, 'Content-Type': `${TYPES[path.extname(file)] ?? 'application/octet-stream'}; charset=utf-8` });
    res.end(body);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return res.writeHead(404).end('Not found');
    console.error(error);
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Before the Steal: http://localhost:${port}`);
  console.log(provider() ? `AI: ${provider()}` : 'No AI key in .env.local: using offline rules.');
});
