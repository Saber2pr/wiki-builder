const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');

test('navigation contract has one stable shell identity and JSON-only page literals without duplicating content', t => {
  const title = '引号 " </script> ${untrusted()}';
  const root = buildSite(t, {
    'README.md': '首页。',
    'docs/Article.md': `---\ntitle: ${title}\n---\n内容 navigation-unique-body。`,
  }, { basename: '/zh' });
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal((home.match(/id="wiki-reading-progress"/g) || []).length, 1);
  assert.ok(home.indexOf('id="wiki-reading-progress"') < home.indexOf('id="root-pre"'));
  const article = fs.readFileSync(path.join(root, 'posts', getPathMd5Id('/blog/docs/Article.md'), 'index.html'), 'utf8');
  const marker = html => html.match(/<meta name="wiki-navigation" content="([^"]+)">/)[1];
  assert.match(marker(home), /^1:[a-f0-9]+$/);
  assert.equal(marker(home), marker(article));
  const data = article.match(/<script id="wiki-page-bootstrap">([^]*?)<\/script>/)[1];
  assert.equal(JSON.parse(data.match(/^\s*window\.__title = (.+)$/m)[1]), title);
  assert.equal((data.match(/^\s*window\.__blog = /gm) || []).length, 1);
  assert.equal((data.match(/^\s*window\.__wiki = /gm) || []).length, 1);
  assert.doesNotMatch(data, /<\/script>/i);
  const other = buildSite(t, { 'README.md': '首页。' }, { basename: '/other' });
  assert.notEqual(marker(home), marker(fs.readFileSync(path.join(other, 'index.html'), 'utf8')));
});
