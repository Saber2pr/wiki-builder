const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { loadBottomLinks, normalizeBottomLinks, renderBottomLinks } = require('../bottom-links');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');

test('footer uses local same-site links snapshot, safely renders categories and resolves URLs', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-bottom-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, 'links.json'), JSON.stringify({
    '订阅 <分类>': [{ name: 'RSS & 阅读', href: '/zh/feed.xml' }, { name: 'bad', href: 'javascript:alert(1)' }],
    broken: 'bad', empty: [],
  }));
  const data = await loadBottomLinks({ uri: 'https://example.com/zh/links.json?ts=2', base: 'https://example.com/zh/', cwd: root,
    fetcher: () => { throw new Error('should read local source'); } });
  assert.deepEqual(Object.keys(data), ['订阅 <分类>']);
  assert.equal(data['订阅 <分类>'][0].href, 'https://example.com/zh/feed.xml');
  const html = renderBottomLinks(data, '作者 & 示例', 2026);
  assert.match(html, /订阅 &lt;分类&gt;/);
  assert.match(html, /RSS &amp; 阅读/);
  assert.match(html, /Copyright © 2026 作者 &amp; 示例/);
  assert.doesNotMatch(html, /javascript:/);
});

test('remote footer fetch failure is nonfatal; malformed data and disallowed URIs stay empty', async () => {
  const options = { uri: 'https://cdn.example/links.json', base: 'https://example.com/zh/' };
  const data = await loadBottomLinks({ ...options, fetcher: async () => ({ ok: true, json: async () => ({ Tools: [{name:'Tool',href:'tool/'}] }) }) });
  assert.equal(data.Tools[0].href, 'https://example.com/zh/tool/');
  let warned = false;
  const failed = await loadBottomLinks({ ...options, fetcher: async () => ({ ok:false,status:503 }), warn: () => warned=true });
  assert.equal(Object.keys(failed).length, 0);
  assert.equal(warned, true);
  const malformed = await loadBottomLinks({ ...options, fetcher: async () => ({ ok:true,json:async () => [] }) });
  assert.equal(Object.keys(malformed).length, 0);
});

test('generated footer and React snapshot agree, and only RSS articles set the early reading class', t => {
  const root = buildSite(t, {
    'Home.md': '首页', 'article.md': '文章正文',
    'links.json': JSON.stringify({ '订阅': [{name:'RSS',href:'https://example.com/zh/feed.xml'}] }),
  }, { cname: 'example.com', basename:'/zh', home:'Home.md', buttomlinksUri:'https://example.com/zh/links.json?ts=1' });
  const id = getPathMd5Id('/blog/article.md');
  for (const name of ['index.html','404.html',`posts/${id}/index.html`]) {
    const html = fs.readFileSync(path.join(root,name),'utf8');
    assert.match(html, /<footer class="footer ssr-footer">[^]*?href="https:\/\/example.com\/zh\/feed.xml"/);
    assert.match(html, /window\.__bottomLinks = JSON\.parse\(/);
    const script = html.match(/<script id="wiki-page-bootstrap">([^]*?)<\/script>/)[1];
    for (const query of ['?from=rss','?from=other','?x=from%3Drss']) {
      const classes = new Set();
      const globals = { window:{}, URLSearchParams, location:{search:query}, document:{documentElement:{classList:{add:value=>classes.add(value)}}} };
      vm.runInNewContext(script,globals);
      assert.equal(classes.has('wiki-rss-reading'), name.startsWith('posts/') && query==='?from=rss');
      assert.equal(globals.window.__bottomLinks['订阅'][0].name, 'RSS');
    }
  }
});

test('relative footer links remain site-relative when no public hostname is configured', () => {
  const data = normalizeBottomLinks({ Links: [{name:'Feed',href:'feed.xml'},{name:'External',href:'https://cdn.example/item'}] }, 'https://wiki-builder.invalid/zh/');
  assert.equal(data.Links[0].href, '/zh/feed.xml');
  assert.equal(data.Links[1].href, 'https://cdn.example/item');
});
