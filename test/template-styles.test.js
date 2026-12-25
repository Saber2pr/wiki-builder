const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareTemplateStyles } = require('../template-styles');
const { execFileSync } = require('node:child_process');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');

test('template styles omit empty downloads and preload real CSS without changing cascade', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-styles-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'empty.css'), ' \n');
  fs.writeFileSync(path.join(dir, 'main.123.css'), 'body{color:red}');
  const link = name => `<link href="/__$basename$__/release/${name}" rel="stylesheet">`;
  const real = link('main.123.css');
  const custom = real.replace('rel=', 'media="print" rel=');
  const remote = '<link href="https://example.com/main.css" rel="stylesheet">';
  const source = `<head><style>body{color:blue}</style>${link('empty.css')}${real}${custom}${remote}${link('missing.css')}</head>`;
  const result = prepareTemplateStyles(source, dir);
  assert.equal(result.html, source.replace(link('empty.css'), ''));
  assert.equal(result.preloads, '<link rel="preload" as="style" href="/__$basename$__/release/main.123.css">');
});

test('generated nested pages discover CSS before inline content and retain the original stylesheet', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-template-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'release'));
  fs.writeFileSync(path.join(dir, 'release', 'main.css'), 'body{color:red}');
  fs.writeFileSync(path.join(dir, 'release', 'empty.css'), '');
  fs.writeFileSync(path.join(dir, 'release', 'index.html'), '<html><head><link rel="stylesheet" href="/__$basename$__/release/main.css"><link rel="stylesheet" href="/__$basename$__/release/empty.css"></head><body><div id="root"></div></body></html>');
  const archive = path.join(dir, 'template.tar.gz');
  execFileSync('tar', ['-czf', archive, '-C', dir, 'release']);
  const previous = process.env.WIKI_TEMPLATE_TAR;
  process.env.WIKI_TEMPLATE_TAR = archive;
  let root;
  try { root = buildSite(t, { 'README.md': 'Home', 'article.md': 'Article' }, { basename: '/zh' }); }
  finally {
    if (previous === undefined) delete process.env.WIKI_TEMPLATE_TAR;
    else process.env.WIKI_TEMPLATE_TAR = previous;
  }
  for (const file of [path.join(root, 'index.html'), path.join(root, '404.html'), path.join(root, 'posts', getPathMd5Id('/blog/article.md'), 'index.html')]) {
    const html = fs.readFileSync(file, 'utf8');
    assert.ok(html.indexOf('rel="preload"') < html.indexOf('<style>'));
    assert.match(html, /<link rel="stylesheet" href="\/zh\/release\/main.css">/);
    assert.doesNotMatch(html, /empty\.css|__\$basename\$__/);
  }
});

test('native shells reuse their critical theme while legacy and custom theme links stay intact', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-shared-theme-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'wiki-theme.abc123.css'), 'html{color:red}');
  const link = '<link href="/__$basename$__/release/wiki-theme.abc123.css" rel="stylesheet">';
  assert.equal(prepareTemplateStyles(link, dir).html, link);
  const marker = '<meta name="wiki-menu-data" content="dom-v1">';
  const result = prepareTemplateStyles(marker + link, dir);
  assert.equal(result.html, marker);
  assert.equal(result.preloads, '');
  const custom = link.replace('rel=', 'media="print" rel=');
  assert.equal(prepareTemplateStyles(marker + custom, dir).html, marker + custom);
});
