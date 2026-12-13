const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { renderThirdPartyBootstrap } = require('../deferred-third-parties');

function harness(gaId = 'G-test', adId = 'ca-test', complete = false) {
  const scripts = [], loads = [], idle = [], timers = [];
  const window = {
    addEventListener(event, callback) { assert.equal(event, 'load'); loads.push(callback); },
    requestIdleCallback(callback) { idle.push(callback); },
  };
  const document = {
    readyState: complete ? 'complete' : 'loading',
    createElement(tag) { assert.equal(tag, 'script'); return {}; },
    head: { appendChild(node) { scripts.push(node); } },
  };
  const html = renderThirdPartyBootstrap(gaId, adId);
  vm.runInNewContext(html.slice(html.indexOf('>') + 1, html.lastIndexOf('</script>')), {
    window, document, setTimeout(callback, delay) { timers.push({ callback, delay }); },
  });
  return { window, scripts, loads, idle, timers };
}

test('analytics and ads wait for load and idle while preserving queued events', async () => {
  const h = harness();
  assert.equal(h.scripts.length, 0);
  assert.equal(h.window.dataLayer[1][1], 'G-test');
  h.window.gtag('event', 'reading');
  const first = h.window.__loadWikiAds();
  assert.equal(h.window.__loadWikiAds(), first);
  assert.equal(h.scripts.length, 0);
  h.loads.forEach(callback => callback());
  assert.equal(h.scripts.length, 0);
  h.idle.forEach(callback => callback());
  assert.equal(h.scripts.length, 2);
  assert.equal(h.scripts[0].fetchPriority, 'low');
  assert.equal(h.window.dataLayer[2][1], 'reading');
  h.scripts.forEach(node => node.onload());
  await first;
  assert.equal(h.timers[0].delay, 3000);
  h.timers[0].callback();
  assert.equal(h.scripts.length, 2);
});

test('Auto Ads starts once after the delay even without an explicit slot', async () => {
  const h = harness('', 'ca-test', true);
  h.timers[0].callback();
  h.idle[0]();
  assert.equal(h.scripts.length, 1);
  assert.equal(h.scripts[0].crossOrigin, 'anonymous');
  h.scripts[0].onerror(new Error('blocked'));
  await assert.rejects(h.window.__loadWikiAds(), /blocked/);
  assert.equal(h.scripts.length, 1);
});

test('bootstrap safely serializes IDs and skips an unconfigured site', () => {
  assert.equal(renderThirdPartyBootstrap('', ''), '');
  const id = '</script><script>alert(1)</script>';
  const markup = renderThirdPartyBootstrap(id, '');
  assert.equal((markup.match(/<\/script>/g) || []).length, 1);
  const h = harness(id, '', true);
  h.idle[0]();
  assert.ok(h.scripts[0].src.endsWith(encodeURIComponent(id)));
});

test('generated pages defer external tags and reserve the explicit ad slot', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const buildSite = require('../test-support/build-site');
  const root = buildSite(t, { 'README.md': 'Plain article.\n' }, {
    gaId: 'G-test', gaAdId: 'ca-test', gaAdsSlotHtml: '<ins class="adsbygoogle"></ins>',
  });
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="wiki-third-party-bootstrap"/);
  assert.doesNotMatch(html, /<script[^>]+src="https:\/\/(?:www\.googletagmanager|pagead2\.googlesyndication)/);
  assert.match(html, /class="ssr-ads-placeholder"[^>]+min-height:280px/);
});
