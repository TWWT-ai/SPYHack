const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Static replay only. For live calculations use the Python engine on port 8000.
const root = path.join(__dirname, 'nightshift', 'web');
const port = Number(process.env.PORT || 4173);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.csv': 'text/csv', '.md': 'text/markdown; charset=utf-8' };

http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const aliases = { '/': '/platform/index.html', '/app.js': '/command/app.js', '/styles.css': '/command/styles.css', '/command-adapter.js': '/command/command-adapter.js', '/operations': '/demo/index.html', '/research-centre': '/research/index.html', '/platform': '/platform/index.html', '/platform/': '/platform/index.html' };
  const target = aliases[pathname] || pathname.replace(/^\/research-assets\//, '/research/');
  let decoded;
  try { decoded = decodeURIComponent(target); } catch { res.writeHead(400); res.end('Bad path'); return; }
  const file = path.resolve(root, '.' + decoded);
  if (!file.startsWith(root + path.sep) || !Object.hasOwn(mime, path.extname(file))) {
    res.writeHead(404); res.end('Not found'); return;
  }
  fs.readFile(file, (error, content) => {
    if (error) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-store' });
    res.end(content);
  });
}).listen(port, '127.0.0.1', () => console.log(`NIGHTSHIFT saved computed replay at http://127.0.0.1:${port} (live engine: python -m nightshift.engine.cli serve)`));
