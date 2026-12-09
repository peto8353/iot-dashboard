/**
 * build.js – príprava súborov na nasadenie do adresára dist/.
 *
 * Spustenie:  node scripts/build.js   alebo   make build
 *
 * Postup:
 *   1. vymaže starý dist/,
 *   2. skopíruje všetky súbory z data/,
 *   3. ku každému textovému súboru vytvorí aj komprimovanú verziu .gz
 *      (webový server na ESP8266 ju môže posielať namiesto originálu
 *      a ušetrí sa tak miesto v LittleFS aj prenos),
 *   4. vytvorí manifest.json so zoznamom súborov a ich veľkosťami.
 *
 * Obsah dist/ sa neskôr nahrá do LittleFS (PlatformIO: Upload Filesystem Image).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'data');
const DIST = path.join(ROOT, 'dist');
const COMPRESS = ['.html', '.css', '.js', '.json', '.svg'];

/** Rekurzívne zoznam všetkých súborov v adresári. */
function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

if (!fs.existsSync(path.join(SRC, 'index.html'))) {
  console.error('Chyba: data/index.html neexistuje.');
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });

const manifest = { builtAt: new Date().toISOString(), files: [] };
let total = 0;
let totalGz = 0;

for (const file of listFiles(SRC)) {
  const relative = path.relative(SRC, file).split(path.sep).join('/');
  const target = path.join(DIST, relative);
  const content = fs.readFileSync(file);

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);

  const entry = { path: relative, bytes: content.length };
  if (COMPRESS.includes(path.extname(file).toLowerCase())) {
    const gz = zlib.gzipSync(content, { level: 9 });
    fs.writeFileSync(target + '.gz', gz);
    entry.gzipBytes = gz.length;
    totalGz += gz.length;
  }
  total += content.length;
  manifest.files.push(entry);
  console.log(`  ${relative.padEnd(24)} ${String(entry.bytes).padStart(7)} B` +
    (entry.gzipBytes ? `  (gzip ${entry.gzipBytes} B)` : ''));
}

fs.writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log(`Build OK: ${manifest.files.length} súborov, ${total} B (gzip ${totalGz} B) -> dist/`);
