const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const buildSite = require('../test-support/build-site');
const { deploymentMarker } = require('../cloudflare-cache');

test('real Action injects one public marker, then waits, purges and verifies without emitting secrets', t => {
  const root = buildSite(t, { 'README.md': 'Home', 'article.md': 'Article' }, {
    cname: 'example.com', basename: '/zh', cloudflarePurge: 'true',
    cloudflareZoneId: 'd'.repeat(32), cloudflareApiToken: 'test-cloudflare-secret', github_token: 'test-github-secret',
    headHtml: '<meta name="wiki-deployment" content="legacy"><meta name="verification" content="keep">',
  }, { cloudflare: true });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'cloudflare-events.json'), 'utf8')), ['push', 'pages-success', 'origin', 'origin', 'purge', 'edge', 'edge']);
  for (const file of ['index.html', '404.html', `posts/${require('../renderWikiMenu').getPathMd5Id('/blog/article.md')}/index.html`]) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(deploymentMarker(html), `example/blog:${'c'.repeat(40)}:123:1`);
    assert.match(html, /name="verification" content="keep"/);
    assert.doesNotMatch(html, /test-cloudflare-secret|test-github-secret|dddddddddddddddddddddddddddddddd/);
  }
  assert.match(fs.readFileSync(path.join(root, 'action-summary.txt'), 'utf8'), /Purge accepted and public build verified/);
});

test('default Action build does not add a deployment marker or cache verification work', t => {
  const root = buildSite(t, { 'README.md': 'Home' }, { cname: 'example.com' });
  assert.equal(deploymentMarker(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), null);
  assert.equal(fs.existsSync(path.join(root, 'cloudflare-events.json')), false);
});
