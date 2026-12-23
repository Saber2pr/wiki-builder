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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-reading-'));
  const session = `wiki-reading-${process.pid}`;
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
      'README.md': '## 中文标题\n\n> 引用正文，保持一致的字体。\n\n原始段落。\n\n```typescript\nconst hello: string = "world";\n```\n\n|a|b|\n|---|---|\n|1|2|\n\n'
        + '普通文字段落。\n\n'.repeat(80) + '```python\nprint("later")\n```\n',
      '数学.md': '## 数学\n\n$$x^2 + y^2 = z^2$$\n',
      '目录/文章.md': '目录里的文章。\n',
      '随笔/测试.md': '---\nnav: essays\nnavTitle: 我的随笔\n---\n随笔内容。\n',
    }, { lang: 'zh', title: 'Reading integration', gaAdsSlotHtml: '<div data-test-ad style="height:280px"></div>' });
    let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const scripts = [];
    html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
      if (src.startsWith('/release/')) scripts.push(src);
      return '';
    });
    html = html.replace('</body>', `<script>window.startReact = () => {
      window.original = document.querySelector('.ssr-content-main p');
      window.originalCode = document.querySelector('.ssr-content-main pre code');
      window.quoteRect = document.querySelector('.ssr-content-main blockquote').getBoundingClientRect().toJSON();
      window.adRect = document.querySelector('.ssr-ads-placeholder').getBoundingClientRect().toJSON();
      ${JSON.stringify(scripts)}.forEach(src => { const node = document.createElement('script'); node.src = src; node.async = false; document.body.appendChild(node); });
    };</script></body>`);
    fs.writeFileSync(path.join(root, 'delayed.html'), html);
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
    await browser('set', 'viewport', '390', '844');
    await browser('open', base + '/delayed.html');
    await browser('eval', 'window.startReact()');
    const waitFor = async expression => browser('eval', `(async()=>{const end=Date.now()+10000;while(!(${expression})){if(Date.now()>end)throw Error('Timed out');await new Promise(r=>setTimeout(r,30));}return true})()`);
    await waitFor('document.querySelector("pre code")?.dataset.wikiHighlighted === "true"');
    assert.deepEqual(await browser('eval', `({
      paragraph: window.original === document.querySelector('.Blog-Main-Content p'),
      code: window.originalCode === document.querySelector('.Blog-Main-Content pre code'),
      table: !!document.querySelector('.blog_table_wrap table'),
      deferred: !document.querySelectorAll('pre code')[1].dataset.wikiHighlighted,
      removed: !document.getElementById('root-pre')
    })`), { paragraph: true, code: true, table: true, deferred: true, removed: true });
    const quote = await browser('eval', `({before:window.quoteRect, after:document.querySelector('blockquote').getBoundingClientRect().toJSON(), font:getComputedStyle(document.querySelector('blockquote')).fontStyle})`);
    assert.equal(quote.font, 'normal');
    for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(quote.before[key] - quote.after[key]) < 1, `quote ${key} moved`);
    const checkAdAlignment = () => browser('eval', `(() => {
      const ad=document.querySelector('.WikiAds').getBoundingClientRect();
      const body=document.querySelector('.Blog-Main-Content').getBoundingClientRect();
      return Math.abs(ad.x-body.x)<1 && Math.abs(ad.width-body.width)<1;
    })()`);
    const ad = await browser('eval', 'document.querySelector(".WikiAds").getBoundingClientRect().toJSON()');
    const beforeAd = await browser('eval', 'window.adRect');
    for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(beforeAd[key] - ad[key]) < 1, `ad ${key} moved: ${JSON.stringify({beforeAd,ad})}`);
    assert.equal(await checkAdAlignment(), true, 'Mobile ad aligns with article');
    await browser('set', 'viewport', '1440', '1000');
    await waitFor('document.querySelector(".Blog-Main").getBoundingClientRect().width < innerWidth * 0.8');
    assert.equal(await checkAdAlignment(), true, 'Desktop ad aligns with article');
    await browser('set', 'viewport', '390', '844');
    await waitFor('Math.abs(document.querySelector(".Blog-Main").getBoundingClientRect().width - innerWidth) < 1');
    assert.equal(await browser('eval', 'document.documentElement.scrollWidth <= innerWidth'), true);
    await browser('eval', `Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}}); document.querySelector('.WikiCode-Copy').click()`);
    await waitFor('window.copied === window.originalCode.textContent');
    await browser('eval', `document.querySelectorAll('pre code')[1].scrollIntoView()`);
    await waitFor('document.querySelectorAll("pre code")[1].dataset.wikiHighlighted === "true"');
    await browser('open', base + '/posts/' + getPathMd5Id('/blog/数学.md') + '/');
    await waitFor('document.querySelector(".katex")');
    await browser('open', base + '/essays/' + getPathMd5Id('/blog/随笔/测试.md') + '/');
    await waitFor('document.querySelector("a.nav-a-active")?.textContent === "我的随笔"');
    assert.match(await browser('eval', 'document.querySelector(".Blog-Main-Content").textContent'), /随笔内容/);
    await browser('open', base + '/essays/' + getPathMd5Id('/blog/随笔/测试.md') + '/?from=rss');
    await waitFor('document.documentElement.classList.contains("wiki-rss-reading") && !document.getElementById("root-pre")');
    assert.equal(await checkAdAlignment(), true, 'RSS ad aligns with article');
    await browser('open', base + '/?theme=dark');
    await waitFor('document.documentElement.dataset.wikiTheme === "dark" && !document.getElementById("root-pre")');
    assert.equal(await browser('eval', 'getComputedStyle(document.querySelector("blockquote")).backgroundColor'), 'rgb(32, 31, 29)');
    await browser('set', 'viewport', '1440', '1000');
    // Reproduce a late-loaded legacy dark stylesheet, which colors descendants
    // directly. Checking only the outer .Ul-Name misses this regression.
    await browser('eval', `(() => {
      const style = document.createElement('style');
      style.textContent = '* { color:white } .Blog .Ul-Name span { color:#6d6d6d } .Blog .Ul-Btn * { color:#6d6d6d }';
      document.head.appendChild(style);
      window.scrollTo(0, 0);
    })()`);
    await browser('hover', '.Themer');
    const directoryColors = () => browser('eval', `(() => {
      const label=document.querySelector('.Ul-Name'), arrow=label.previousElementSibling;
      return { text:getComputedStyle(label.querySelector('span')).color,
        arrow:getComputedStyle(arrow.querySelector('svg path')).color,
        background:getComputedStyle(label).backgroundColor };
    })()`);
    assert.deepEqual(await directoryColors(), { text:'rgb(168, 162, 158)', arrow:'rgb(168, 162, 158)', background:'rgba(0, 0, 0, 0)' });
    await browser('find', 'first', '.Ul-Name', 'hover');
    assert.deepEqual(await directoryColors(), { text:'rgb(255, 146, 107)', arrow:'rgb(255, 146, 107)', background:'rgba(0, 0, 0, 0)' });
    await browser('open', base + '/404.html');
    await waitFor('!document.getElementById("root-pre") && document.querySelector("main")');
    assert.match(await browser('eval', 'document.querySelector("main").textContent'), /404/);
    console.log('PASS: node identity, deferred highlighting, copy, tables, math, nav, 404, resize, static/React geometry, ad alignment, dark palette');
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
