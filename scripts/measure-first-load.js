// node scripts/measure-first-load.js SITE_ROOT [BASENAME] [HTML_RELATIVE_PATH ...]
// Estimates HTML + template release JS/CSS bytes; excludes images, third parties and lazy requests.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const [rootArg, basename = '/zh', ...pages] = process.argv.slice(2);
if (!rootArg) throw Error('Provide the generated site root');
const root = path.resolve(rootArg);
const measure = (name, data) => ({ name, raw: data.length, gzip: zlib.gzipSync(data).length });
const results = (pages.length ? pages : ['index.html']).map(page => {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const names = new Set();
  for (const [, value] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const prefix = `${basename.replace(/\/$/, '')}/release/`;
    if (!value.startsWith(prefix)) continue;
    const name = value.slice(prefix.length).split(/[?#]/)[0];
    if (/^[\w.~\-]+\.(?:js|css)$/.test(name)) names.add(name);
  }
  const files = [measure(page, Buffer.from(html)), ...[...names].map(name => measure(name, fs.readFileSync(path.join(root, 'release', name))))];
  return { page, files, raw: files.reduce((n, file) => n + file.raw, 0), gzip: files.reduce((n, file) => n + file.gzip, 0) };
});
console.log(JSON.stringify(results, null, 2));
