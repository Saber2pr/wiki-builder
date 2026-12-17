const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const buildSite = require('../test-support/build-site');
const { selectRecentArticles, renderRecentList } = require('../recent-articles');
const { createRss } = require('../rss');
const { getPathMd5Id } = require('../renderWikiMenu');

const listFrom = html => html.match(/<ul class="wiki-recent-list">[^]*?<\/ul>/)?.[0];
const hrefs = html => [...html.matchAll(/<a href="([^"]+)">/g)].map(match => match[1]);
const globals = html => {
  const context = { window: {} };
  vm.runInNewContext(html.match(/<script id="wiki-page-bootstrap">([^]*?)<\/script>/)[1], context);
  return context.window;
};

test('recent list shares RSS publication order, modification fallback and deterministic ties', () => {
  const items = [
    { path: '/posts/old/', title: 'Old publication', published: '2020-01-01', modified: '2026-01-01' },
    { path: '/life/new/', title: 'New publication', published: '2025-01-01' },
    { path: '/essays/fallback/', title: 'Modification fallback', published: 'invalid', modified: '2024-01-01' },
    ...Array.from({ length: 12 }, (_, index) => ({ path: `/posts/${String(index).padStart(2, '0')}/`, title: `Undated ${index}` })),
  ];
  const original = JSON.stringify(items);
  const recent = selectRecentArticles(items, 10);
  const feed = createRss({ base: 'https://example.com/zh', title: 'Blog', language: 'en', items });
  const rssPaths = [...feed.matchAll(/<guid isPermaLink="true">https:\/\/example.com\/zh([^<]+)<\/guid>/g)].map(match => match[1]);
  assert.deepEqual(recent.map(item => item.path), rssPaths.slice(0, 10));
  assert.deepEqual(recent.slice(0, 3).map(item => item.title), ['New publication', 'Modification fallback', 'Old publication']);
  assert.equal(JSON.stringify(items), original);
  assert.equal(renderRecentList([], '/zh', true), '');
});

test('homepage list is opt-in, appended once, matches RSS, and uses normal article links', t => {
  const home = '---\ntitle: 首页\n---\n首页介绍。\n\n这是正文末尾。\n';
  const files = { 'Home.md': home, 'AGENTS.md': 'Never include instructions' };
  for (let i = 0; i < 13; i++) {
    files[`目录/文章${String(i).padStart(2, '0')}.md`] = `---\nnav: ${i % 2 ? '生活' : 'posts'}\ntitle: 标题 ${i}\n---\n正文。\n`;
  }
  const inputs = { home: 'Home.md', basename: '/zh', cname: 'example.com' };
  for (const value of [undefined, 'false']) {
    const root = buildSite(t, files, { ...inputs, ...(value === undefined ? {} : { showRecentList: value }) });
    assert.equal(listFrom(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), undefined);
    assert.equal((fs.readFileSync(path.join(root, 'feed.xml'), 'utf8').match(/<item>/g) || []).length, 13);
  }
  const root = buildSite(t, files, { ...inputs, showRecentList: 'true' });
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const list = listFrom(html);
  assert.equal((list.match(/<li>/g) || []).length, 10);
  assert.equal((html.match(/<ul class="wiki-recent-list">/g) || []).length, 1);
  assert.ok(html.indexOf('这是正文末尾。</p>') < html.indexOf(list));
  assert.doesNotMatch(list, /from=rss|Home|AGENTS/);
  const rss = fs.readFileSync(path.join(root, 'feed.xml'), 'utf8');
  const firstPaths = [...rss.matchAll(/<guid isPermaLink="true">https:\/\/example.com([^<]+)<\/guid>/g)].slice(0, 10).map(match => match[1]);
  assert.deepEqual(hrefs(list), firstPaths);
  const payload = decodeURIComponent(globals(html).__blog);
  assert.equal(listFrom(payload), list);
  assert.match(payload, /<section class="wiki-recent" aria-label="最近文章">\n<h2>最近文章<\/h2>/);
  assert.match(html, /<meta name="description" content="首页介绍。 这是正文末尾。">/);
  const alias = fs.readFileSync(path.join(root, 'posts', getPathMd5Id('/blog/Home.md'), 'index.html'), 'utf8');
  assert.equal(listFrom(alias), list);
  const article = fs.readFileSync(path.join(root, 'posts', getPathMd5Id('/blog/目录/文章00.md'), 'index.html'), 'utf8');
  assert.equal(listFrom(article), undefined);
  assert.equal(listFrom(fs.readFileSync(path.join(root, '404.html'), 'utf8')), undefined);
  assert.equal(fs.readFileSync(path.join(root, 'Home.md'), 'utf8'), home);
});

test('recent list supports no-domain sites, escapes titles, and omits empty sections', t => {
  const title = '<img src=x onerror=alert(1)> & "quoted" [title]';
  const root = buildSite(t, {
    'README.md': 'English home.\n',
    'docs/article.md': `---\nnav: essays\ntitle: ${title}\n---\nArticle.\n`,
  }, { showRecentList: 'true', lang: 'en', basename: '/en' });
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const list = listFrom(html);
  assert.match(html, /Recent posts<\/h2>/);
  assert.match(list, /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;quoted&quot;/);
  assert.doesNotMatch(list, /<img|javascript:/);
  assert.deepEqual(hrefs(list), [`/en/essays/${getPathMd5Id('/blog/docs/article.md')}/`]);
  assert.equal(fs.existsSync(path.join(root, 'feed.xml')), false);
  const empty = buildSite(t, { 'README.md': 'Only homepage.\n' }, { showRecentList: 'true' });
  const emptyHtml = fs.readFileSync(path.join(empty, 'index.html'), 'utf8');
  assert.equal(listFrom(emptyHtml), undefined);
  assert.doesNotMatch(emptyHtml, /Recent posts<\/h2>/);
});
