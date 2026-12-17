// Opt-in integration check: WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-reading-browser.js
// Requires agent-browser. No real ads, analytics, image downloads or publishing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');

(async () => {
  assert.ok(process.env.WIKI_TEMPLATE_TAR, 'Set WIKI_TEMPLATE_TAR to the newly built wiki archive');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-fullwin-menu-'));
  const session = `wiki-fullwin-menu-${process.pid}`;
  process.env.WIKI_REVIEW_SITE = root;
  let server;
  const browser = async (...args) => {
    const { stdout } = await exec('agent-browser', ['--session', session, '--json', ...args]);
    const result = JSON.parse(stdout);
    assert.equal(result.success, true, stdout);
    return result.data.result;
  };
  try {
    buildSite({ after() {} }, {
      'README.md': '首页正文。\n',
      '目录/文章.md': '## 文章标题\n\n' + '用于阅读模式的长正文。\n\n'.repeat(80),
      '目录/子目录/第二篇.md': '子目录正文。\n',
      '随笔/介绍.md': '---\nnav: essays\nnavTitle: 我的随笔\n---\n随笔。\n',
    }, { lang: 'zh', title: 'Fullscreen menu integration' });
    // Static RSS follows the same distraction-free desktop layout.
    const articlePath = '/posts/' + getPathMd5Id('/blog/目录/文章.md') + '/';
    const original = fs.readFileSync(path.join(root, articlePath, 'index.html'), 'utf8');
    fs.writeFileSync(path.join(root, 'static.html'), original.replace(/<script\b[^>]*src="[^"]+"[^>]*><\/script>/g, ''));
    server = http.createServer((req, res) => {
      let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
      fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const waitFor = async expression => browser('eval', `(async()=>{const end=Date.now()+10000;while(!(${expression})){if(Date.now()>end)throw Error('Timed out');await new Promise(r=>setTimeout(r,40));}return true})()`);
    const click = selector => browser('click', selector);
    const mode = () => browser('eval', `({full:document.documentElement.classList.contains('wiki-fullwin'), collapsed:document.querySelector('.Blog').classList.contains('Blog-Wiki-AsideCollapsed'), pressed:document.querySelector('.FullWinBtn').getAttribute('aria-pressed')})`);
    const visible = selector => browser('eval', `(()=>{const e=document.querySelector(${JSON.stringify(selector)});const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth})()`);
    await browser('set', 'viewport', '1440', '1000');
    await browser('open', base + articlePath);
    await waitFor('!document.getElementById("root-pre")');
    await click('button.FullWinBtn');
    assert.deepEqual(await mode(), { full: true, collapsed: true, pressed: 'true' });
    assert.equal(await browser('eval', '!!document.querySelector(".Blog-Aside-Btn")'), false);
    assert.equal(await browser('eval', 'getComputedStyle(document.querySelector(".Blog-Aside-Content")).display'), 'none');
    assert.equal(await browser('eval', 'Math.round(document.querySelector(".Blog-Main").getBoundingClientRect().width)'), 1440);
    // Exiting restores the normal expanded state from before entering fullscreen.
    await click('button.FullWinBtn');
    assert.deepEqual(await mode(), { full: false, collapsed: false, pressed: 'false' });
    await browser('open', base + articlePath + '?from=rss');
    await waitFor('document.documentElement.classList.contains("wiki-fullwin")');
    assert.equal(await browser('eval', '!!document.querySelector(".Blog-Aside-Btn")'), false);
    assert.equal((await mode()).collapsed, true);
    // Resizing closes the desktop directory; mobile keeps its floating opener.
    await browser('set', 'viewport', '390', '844');
    await waitFor('getComputedStyle(document.querySelector(".Blog-Aside")).display === "none"');
    assert.equal(await visible('.AniBtn'), true);
    await click('.AniBtn');
    assert.equal(await visible('.Blog-Aside-Content'), true);
    assert.equal(await browser('eval', 'Math.round(document.querySelector(".Blog-Aside").getBoundingClientRect().width)'), 390);
    await click('.AniBtn');
    await waitFor('getComputedStyle(document.querySelector(".Blog-Aside")).display === "none"');
    await click('button.FullWinBtn');
    assert.equal(await visible('.AniBtn'), true);
    await click('.AniBtn');
    assert.equal(await visible('.Blog-Aside-Content'), true);
    assert.equal(await browser('eval', 'Math.round(document.querySelector(".Blog-Aside").getBoundingClientRect().width)'), 390);
    // Desktop static RSS has no handle; mobile retains its native directory opener.
    await browser('set', 'viewport', '1440', '1000');
    await browser('open', base + '/static.html?from=rss');
    assert.equal(await visible('.ssr-directory-toggle'), false);
    assert.equal(await browser('eval', 'getComputedStyle(document.querySelector(".ssr-wiki-menu > nav")).display'), 'none');
    assert.equal(await browser('eval', 'Math.round(document.querySelector(".ssr-wiki-content").getBoundingClientRect().width)'), 1440);
    await browser('set', 'viewport', '390', '844');
    await browser('open', base + '/static.html?from=rss');
    assert.equal(await visible('.ssr-directory-toggle'), true);
    await click('.ssr-directory-toggle');
    assert.equal(await visible('.ssr-wiki-menu > nav'), true);
    assert.equal(await browser('eval', 'getComputedStyle(document.querySelector(".ssr-wiki-menu > nav")).paddingTop'), '16px');
    // The normal mobile panel starts below the header without a second header gap.
    await browser('open', base + articlePath);
    await waitFor('!document.getElementById("root-pre")');
    const sampleMotion = () => browser('eval', `new Promise(resolve => {
      const button=document.querySelector('.AniBtn');
      const path=button.querySelector('path');
      const values=[];const start=performance.now();
      function sample(){values.push(getComputedStyle(path).transform);if(performance.now()-start<300)requestAnimationFrame(sample);else resolve([...new Set(values)])}
      button.click();requestAnimationFrame(sample);
    })`);
    const opening = await sampleMotion();
    assert.ok(opening.length > 2, 'Opening must animate through intermediate transforms');
    assert.equal(await browser('eval', 'document.querySelector(".AniBtn").getAttribute("aria-expanded")'), 'true');
    const panel = await browser('eval', `(() => {
      const aside=document.querySelector('.Blog-Aside');
      const content=document.querySelector('.Blog-Aside-Content');
      return {padding:getComputedStyle(aside).paddingTop,gap:content.getBoundingClientRect().top-aside.getBoundingClientRect().top};
    })()`);
    assert.equal(panel.padding, '0px');
    assert.ok(Math.abs(panel.gap - 16) < .5);
    const closing = await sampleMotion();
    assert.ok(closing.length > 2, 'Closing must animate through intermediate transforms');
    assert.equal(await browser('eval', 'document.querySelector(".AniBtn").getAttribute("aria-expanded")'), 'false');
    await browser('set', 'media', 'light', 'reduced-motion');
    assert.equal(await browser('eval', 'getComputedStyle(document.querySelector(".AniBtn-Glyph path")).transitionDuration'), '0s');
    assert.equal((await sampleMotion()).length, 1, 'Reduced motion switches without intermediate transforms');
    console.log('PASS: no desktop handle, fullscreen/RSS layout, mobile/native directory, compact panel spacing, animated chevrons');
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
