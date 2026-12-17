// Local-only preview using real Markdown and the local wiki release archive.
// No git writes, external Action download, analytics, ads or publishing.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const buildSite = require('../test-support/build-site');

const source = path.resolve(process.argv[2] || '../zh');
const archive = path.resolve(process.env.WIKI_TEMPLATE_TAR || '../wiki/build/wiki-release.tar.gz');
const port = Number(process.env.PORT || 4173);
const previews = path.resolve(__dirname, '../.preview');
fs.mkdirSync(previews, { recursive: true });
const root = fs.mkdtempSync(path.join(previews, 'reading-'));
const files = {};
const collect = (dir, prefix = '') => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || ['node_modules', 'release', 'build'].includes(entry.name)) continue;
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) collect(path.join(dir, entry.name), relative);
    else if (entry.isFile()) files[relative] = fs.readFileSync(path.join(dir, entry.name));
  }
};
collect(source);
process.env.WIKI_REVIEW_SITE = root;
process.env.WIKI_TEMPLATE_TAR = archive;
buildSite({ after() {} }, files, {
  basename: '/zh', lang: 'zh-CN', cname: 'saber2pr.top', showRecentList: 'true',
  buttomlinksUri: 'https://saber2pr.top/zh/links.json',
  i18nConfig: '[{"name":"中文","key":"/zh"}]',
  gaId: '', gaAdId: '', gaAdsSlotHtml: '', giscusConfig: '',
});
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2', '.xml':'application/xml', '.md':'text/plain' };
http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (pathname === '/') { res.writeHead(302, { Location:'/zh/' }).end(); return; }
  let file = path.resolve(root, '.' + pathname.replace(/^\/zh(?=\/|$)/, ''));
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  let status = 200;
  if (!fs.existsSync(file)) { file = path.join(root, '404.html'); status = 404; }
  res.writeHead(status, { 'Content-Type':(mime[path.extname(file)] || 'application/octet-stream') + (/\.(html|css|js|json|md|xml)$/.test(file) ? '; charset=utf-8' : ''), 'Cache-Control':'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`Wiki preview: http://127.0.0.1:${port}/zh/`);
  console.log(`Generated site: ${root}`);
});
