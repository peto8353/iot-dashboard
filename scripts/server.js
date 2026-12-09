/**
 * server.js – jednoduchý lokálny webový server pre adresár data/.
 *
 * Spustenie:  node scripts/server.js [port]   alebo   make run
 * Potom otvorte v prehliadači http://localhost:8000
 *
 * Používa iba vstavané moduly Node.js (http, fs, path).
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', 'data');
const PORT = Number(process.argv[2] || process.env.PORT || 8000);

/** Typy obsahu podľa prípony súboru. */
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  // Cesta z URL bez parametrov; "/" znamená index.html
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.resolve(ROOT, relative);

  // Ochrana: nedovoliť prístup mimo adresára data/ (napr. /../Makefile)
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Zakázané');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Súbor sa nenašiel');
      console.log(`404 ${req.method} ${urlPath}`);
      return;
    }
    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(content);
    console.log(`200 ${req.method} ${urlPath}`);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} je obsadený. Skúste: make run PORT=8080`);
  } else {
    console.error(err.message);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`Server beží na http://localhost:${PORT}`);
  console.log('Zastavenie: Ctrl+C');
});
