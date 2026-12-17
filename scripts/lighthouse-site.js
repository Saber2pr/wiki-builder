// Controlled Lighthouse A/B server. Both variants disable external integrations.
// See docs/lighthouse-review.md for setup and what these scores do (and do not) measure.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const { parseArgs } = require('node:util');
const buildSite = require('../test-support/build-site');
const { values } = parseArgs({ options: Object.fromEntries(['source', 'template', 'entry', 'out', 'port'].map(key => [key, { type:'string' }])) });
for (const key of ['source', 'template', 'entry', 'out', 'port']) if (!values[key]) throw Error(`Missing --${key}`);
const root = path.resolve(values.out);
if (fs.existsSync(path.join(root, 'index.html'))) throw Error('Choose a fresh output directory');
const files = {};
const collect = (dir, prefix = '') => {
  for (const entry of fs.readdirSync(dir, { withFileTypes:true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'release', 'build'].includes(entry.name)) continue;
    const rel = path.join(prefix, entry.name);
    if (entry.isDirectory()) collect(path.join(dir, entry.name), rel);
    else if (entry.isFile()) files[rel] = fs.readFileSync(path.join(dir, entry.name));
  }
};
collect(path.resolve(values.source));
process.env.WIKI_REVIEW_SITE = root;
process.env.WIKI_TEMPLATE_TAR = path.resolve(values.template);
process.env.WIKI_BUILDER_ENTRY = path.resolve(values.entry);
buildSite({ after() {} }, files, {
  basename:'/zh', cname:'saber2pr.top', lang:'zh-CN', showRecentList:'true',
  buttomlinksUri:'https://saber2pr.top/zh/links.json',
  i18nConfig:'[{"name":"中文","key":"/zh"}]',
  gaId:'', gaAdId:'', giscusConfig:'',
  gaAdsSlotHtml:'<div style="height:280px" aria-hidden="true"></div>',
});
const stripExternal = dir => {
  for (const entry of fs.readdirSync(dir, { withFileTypes:true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) stripExternal(file);
    else if (entry.name.endsWith('.html')) fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
      .replace(/<script\b[^>]*src="\/click-mask\/[^"]+"[^>]*><\/script>/g, ''));
  }
};
stripExternal(root);
const cache = new Map();
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.json':'application/json', '.woff2':'font/woff2', '.svg':'image/svg+xml', '.md':'text/plain', '.xml':'application/xml' };
http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
  let file = path.resolve(root, '.' + pathname.replace(/^\/zh(?=\/|$)/, ''));
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  if (!cache.has(file)) cache.set(file, zlib.gzipSync(fs.readFileSync(file)));
  res.writeHead(200, { 'Content-Type':(mime[path.extname(file)] || 'application/octet-stream') + '; charset=utf-8',
    'Content-Encoding':'gzip', 'Vary':'Accept-Encoding', 'Cache-Control':'public, max-age=14400' });
  res.end(cache.get(file));
}).listen(Number(values.port), '127.0.0.1', () => console.log(`Lighthouse fixture: http://127.0.0.1:${values.port}/zh/`));
