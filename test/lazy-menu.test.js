const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const buildSite = require('../test-support/build-site');

test('native-capable templates defer the shared index without removing HTML navigation', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-menu-data-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'release'));
  fs.writeFileSync(path.join(dir, 'release/index.html'), '<html><head><meta name="wiki-menu-data" content="dom-v1"></head><body><div id="root"></div></body></html>');
  const tar = path.join(dir, 'template.tgz');
  execFileSync('tar', ['-czf', tar, '-C', dir, 'release']);
  const old = process.env.WIKI_TEMPLATE_TAR;
  process.env.WIKI_TEMPLATE_TAR = tar;
  const content = ['中文 Home 100% </script>', '$$x$$', '$&', '$`', "$'"].join('\n\n');
  let root;
  try {
    root = buildSite(t, { 'README.md': content, '分类/中文.md': 'Text', '随笔/其他.md': '---\nnav: essays\n---\nEssay' }, { basename: '/zh' });
  } finally {
    if (old === undefined) delete process.env.WIKI_TEMPLATE_TAR;
    else process.env.WIKI_TEMPLATE_TAR = old;
  }
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /window\.__wiki = /);
  assert.doesNotMatch(html, /(?:src|href)="[^"<>]*wiki-index/);
  const context = { window: {} };
  vm.runInNewContext(html.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], context);
  assert.match(context.window.__wikiIndexUri, /^\/zh\/release\/wiki-index\.[a-f0-9]{16}\.txt$/);
  assert.match(context.window.__wikiHome.title, /^README:/);
  assert.equal(context.window.__blogEncoding, 'text');
  assert.equal(context.window.__blog, content);
  const index = fs.readFileSync(path.join(root, context.window.__wikiIndexUri.slice(4)), 'utf8');
  assert.match(index, /中文:/);
  assert.match(index, /其他:.*:@essays/);
  assert.match(html, /data-wiki-path="\/blog\/分类"/);
  assert.match(html, /class="ssr-div-name">分类/);
  assert.doesNotMatch(html, /class="ssr-div-name">随笔/);
});
