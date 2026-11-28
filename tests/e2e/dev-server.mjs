import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DIST_DIR = path.join(ROOT, 'site-src', 'dist');
const WEBSITE_DIR = path.join(ROOT, 'website');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
};

function safeResolve(baseDir, urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const joined = path.normalize(path.join(baseDir, clean));
  if (!joined.startsWith(baseDir)) return null;
  return joined;
}

function tryFile(filePath) {
  if (!filePath) return null;
  try {
    const stat = fs.statSync(filePath);
    if (stat.isFile()) return filePath;
    if (stat.isDirectory()) {
      const idx = path.join(filePath, 'index.html');
      if (fs.existsSync(idx) && fs.statSync(idx).isFile()) return idx;
    }
  } catch (_) {}
  return null;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  let target = null;
  if (urlPath === '/' || urlPath.startsWith('/assets/')) {
    target = tryFile(safeResolve(DIST_DIR, urlPath));
  }
  if (!target) {
    target = tryFile(safeResolve(WEBSITE_DIR, urlPath));
  }
  if (!target) {
    target = tryFile(safeResolve(DIST_DIR, urlPath));
  }
  if (!target && !path.extname(urlPath)) {
    target = tryFile(path.join(DIST_DIR, 'index.html'));
  }

  if (!target) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Local test server running at http://127.0.0.1:${PORT}`);
});
