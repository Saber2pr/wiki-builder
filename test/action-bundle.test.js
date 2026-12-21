const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const buildSite = require('../test-support/build-site');

test('the shipped Action builds HTML, full RSS and footer with only dist and Node built-ins', t => {
  const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-action-bundle-'));
  t.after(() => fs.rmSync(isolated, { recursive: true, force: true }));
  const bundle = path.join(isolated, 'action');
  fs.cpSync(path.resolve(__dirname, '../dist'), bundle, { recursive: true });
  const keys = ['WIKI_BUILDER_ENTRY', 'WIKI_BUNDLE_ROOT', 'WIKI_REVIEW_SITE', 'WIKI_TEMPLATE_TAR', 'NODE_PATH'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  process.env.WIKI_BUILDER_ENTRY = path.join(bundle, 'index.js');
  process.env.WIKI_BUNDLE_ROOT = bundle;
  delete process.env.WIKI_REVIEW_SITE;
  delete process.env.WIKI_TEMPLATE_TAR;
  process.env.NODE_PATH = '';
  const marker = '正文末尾没有被截断';
  const root = buildSite(t, {
    'Home.md': '首页',
    'article.md': '## 正文\n\n' + '完整内容'.repeat(100) + '\n\n' + marker + '\n\n<script>unsafe()</script>',
    'second/article.md': '---\nnav: second\nnavTitle: Second\norder: 2\nrss: false\n---\n第二组',
    'unordered/article.md': '---\nnav: unordered\nnavTitle: Unordered\n---\n未排序分组',
    'links.json': JSON.stringify({ 订阅: [{ name: 'RSS', href: '/zh/feed.xml' }] }),
  }, {
    cname: 'example.com',
    basename: '/zh',
    home: 'Home.md',
    showRecentList: 'true',
    buttomlinksUri: 'https://example.com/zh/links.json',
    headHtml: '<meta name="head-slot" content="bundle">\n<link rel="preconnect" href="https://example.com">',
    giscusConfig: JSON.stringify({
      repo: 'Saber2pr/zh',
      repoId: 'R_kgDOLX-bCA',
      category: 'Announcements',
      categoryId: 'DIC_kwDOLX-bCM4DNWZb',
    }),
  });
  const feed = fs.readFileSync(path.join(root, 'feed.xml'), 'utf8');
  assert.ok(feed.includes(marker));
  assert.match(feed, /&lt;h2/);
  assert.doesNotMatch(feed, /unsafe\(\)/);
  assert.doesNotMatch(feed, /第二组/);
  assert.doesNotMatch(feed, /[?&]from=rss/);
  for (const item of feed.matchAll(/<item>[^]*?<\/item>/g)) {
    assert.equal(item[0].match(/<link>(.*?)<\/link>/)[1], item[0].match(/<guid isPermaLink="true">(.*?)<\/guid>/)[1]);
  }
  assert.equal(feed, fs.readFileSync(path.join(root, 'rss.xml'), 'utf8'));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<footer class="footer ssr-footer">/);
  const recent = html.match(/<ul class="wiki-recent-list">[^]*?<\/ul>/)?.[0];
  assert.ok(recent);
  assert.equal((recent.match(/<li>/g) || []).length, 3);
  assert.doesNotMatch(recent, /from=rss/);
  assert.match(html, /href="https:\/\/example.com\/zh\/feed.xml"/);
  assert.match(html, /<meta name="head-slot" content="bundle">/);
  assert.match(html, /<link rel="preconnect" href="https:\/\/example.com">/);
  assert.equal((html.match(/class="ssr-giscus"/g) || []).length, 0);
  const article = fs.readFileSync(
    path.join(root, 'posts', require('../renderWikiMenu').getPathMd5Id('/blog/article.md'), 'index.html'),
    'utf8',
  );
  assert.equal((article.match(/class="ssr-giscus"/g) || []).length, 1);
  assert.match(article, /window.__giscusConfig = \{/);
  assert.ok(html.indexOf('>Second</a>') < html.indexOf('>Unordered</a>'));
  const cached = buildSite(t, { 'README.md': 'Home', 'article.md': 'Article' }, {
    cname: 'example.com', basename: '/zh', cloudflarePurge: 'true',
    cloudflareZoneId: 'd'.repeat(32), cloudflareApiToken: 'test-cloudflare-secret', github_token: 'test-github-secret',
  }, { cloudflare: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cached, 'cloudflare-events.json'), 'utf8')), ['push', 'pages-success', 'origin', 'origin', 'purge', 'edge', 'edge']);
  const cachedHtml = fs.readFileSync(path.join(cached, 'index.html'), 'utf8');
  assert.match(cachedHtml, /name="wiki-deployment" content="example\/blog:c{40}:123:1"/);
  assert.doesNotMatch(cachedHtml, /test-cloudflare-secret|test-github-secret/);
});
