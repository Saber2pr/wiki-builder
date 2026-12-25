// Opt-in: WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-first-load-browser.js
// Real release assets, deliberately delayed/failed network responses, no external services.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');
const exec = promisify(execFile);

(async () => {
  assert.ok(process.env.WIKI_TEMPLATE_TAR, 'Set WIKI_TEMPLATE_TAR');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-first-load-'));
  const session = `first-load-${process.pid}`;
  process.env.WIKI_REVIEW_SITE = root;
  let server, failIndex = false, failScripts = false, indexDelay = 1500, scriptDelay = 0;
  const requests = [];
  const browser = async (...args) => {
    const { stdout } = await exec('agent-browser', ['--session', session, '--json', ...args]);
    const result = JSON.parse(stdout); assert.equal(result.success, true, stdout); return result.data.result;
  };
  const evaluate = source => browser('eval', source);
  const wait = source => browser('wait', '--fn', source);
  const article = '/posts/' + getPathMd5Id('/blog/首页独有.md') + '/';
  const essays = '/essays/' + getPathMd5Id('/blog/随笔/随笔文章.md') + '/';
  try {
    buildSite({ after() {} }, {
      'README.md': '首页。\n\n' + '长篇正文，首屏不需要其他交互资源。\n\n'.repeat(100),
      '首页独有.md': '正文 100% 与中文。\n\n' + '文章段落。\n\n'.repeat(100),
      '随笔/随笔文章.md': '---\nnav: essays\nnavTitle: 随笔\n---\n随笔正文。\n\n' + '随笔文字。\n\n'.repeat(100),
      '随笔/子目录/文章.md': '---\nnav: essays\n---\n子目录正文。',
    }, { lang: 'zh', giscusConfig: JSON.stringify({ repo: 'example/blog', repoId: 'test', category: 'Comments', categoryId: 'test', theme: 'light' }) });
    // Intercept only the fixed external comment endpoint, before it can access the network.
    const instrument = `<script>
      window.commentLoads=[];
      const append=Element.prototype.appendChild;
      Element.prototype.appendChild=function(node){
        if(node.tagName==='SCRIPT'&&node.src==='https://giscus.app/client.js') {
          window.lastCommentScript=node; window.commentLoads.push({theme:node.getAttribute('data-theme')}); return node;
        }
        return append.call(this,node);
      };
    </script>`;
    const prepare = dir => {
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, item.name);
        if (item.isDirectory()) prepare(file);
        else if (item.name.endsWith('.html')) fs.writeFileSync(file, fs.readFileSync(file, 'utf8')
          .replace(/<script\b[^>]*src="\/click-mask\/[^"]+"[^>]*><\/script>/g, '')
          .replace('</head>', instrument + '</head>'));
      }
    };
    prepare(root);
    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      requests.push(url.pathname);
      let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      const index = /wiki-index\.[a-f0-9]+\.txt$/.test(file), script = file.endsWith('.js');
      const fail = index ? failIndex : script && failScripts;
      if (index && failIndex) failIndex = false;
      const send = () => {
        if (fail) { res.writeHead(503).end(); return; }
        res.setHeader('Content-Type', script ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8');
        if (scriptDelay && file.endsWith('.html')) {
          const capture = `<script>
            const pre=document.querySelector('.ssr-content-main');
            window.slowBefore={font:getComputedStyle(pre).fontSize,rect:pre.getBoundingClientRect().toJSON(),at:performance.now()};
            document.getElementById('ssr-directory-toggle').checked=true;
            const remove=Element.prototype.remove;
            Element.prototype.remove=function(){
              if(this.id==='root-pre'){
                const body=document.querySelector('.Blog-Main-Content');
                window.slowAfter={font:getComputedStyle(body).fontSize,rect:body.getBoundingClientRect().toJSON(),at:performance.now()};
                Element.prototype.remove=remove;
              }
              return remove.call(this);
            };
          </script>`;
          res.end(fs.readFileSync(file, 'utf8')
            .replace(/(src="\/release\/[^"?]+\.js)/g, '$1?slow=' + Date.now())
            .replace('</body>', capture + '</body>'));
        } else fs.createReadStream(file).pipe(res);
      };
      const delay = index ? indexDelay : script ? scriptDelay : 0;
      if (delay) setTimeout(send, delay); else send();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    await browser('set', 'viewport', '390', '844');
    await browser('open', base + '/');
    await wait('!!document.querySelector(".Blog-Wiki")');
    assert.equal(requests.some(url => /wiki-index|wiki-comments|wiki-code\./.test(url)), false, 'unused features must not download on a plain home page');
    await evaluate(`document.querySelector('.WikiNav a[href="${essays}"]').click()`);
    await wait('window.__nav === "essays" && !document.documentElement.classList.contains("nprogress-busy")');
    assert.equal(await evaluate(`!!document.querySelector('.Blog-Aside a[href="${article}"]')`), false);
    await browser('fill', '.SearchInput-Input', '首页独有');
    await wait('!!document.querySelector(".SearchInput-List [role=status]")');
    assert.equal(await evaluate('!!document.querySelector(".Blog-Main-Title")'), true, 'search latency must keep the reading shell');
    await wait(`!!document.querySelector('.SearchInput-List a[href="${article}"]')`);
    assert.equal(requests.filter(url => /wiki-index/.test(url)).length, 1);
    assert.equal(await evaluate('window.commentLoads.length'), 0);

    // A fresh document gets a failing cold index, retains current-tab search, then retries.
    failIndex = true;
    await browser('open', base + essays);
    await wait('!!document.querySelector(".Blog-Wiki")');
    await browser('fill', '.SearchInput-Input', '随笔');
    await wait('!!document.querySelector(".SearchInput-List [role=status]")?.textContent.includes("暂不可用")');
    assert.equal(await evaluate('document.querySelectorAll(".SearchInput-List a.SearchInput-List-AText").length > 0'), true);
    await browser('fill', '.SearchInput-Input', '首页独有');
    await wait(`!!document.querySelector('.SearchInput-List a[href="${article}"]')`);

    // Comment engine and its external client remain absent until near the reserved host.
    await browser('open', base + article);
    await wait('!!document.querySelector(".Blog-Giscus-Host")');
    assert.equal(await evaluate('window.commentLoads.length'), 0);
    await evaluate('document.documentElement.dataset.wikiTheme="dark"; document.querySelector(".Blog-Giscus-Host").scrollIntoView()');
    await wait('window.commentLoads.length === 1');
    assert.equal(await evaluate('window.commentLoads[0].theme'), 'dark');
    await evaluate('window.lastCommentScript.dispatchEvent(new Event("error"))');
    await wait('!!document.querySelector(".Blog-Giscus-Host button")');
    await browser('click', '.Blog-Giscus-Host button');
    await wait('window.commentLoads.length === 2');

    // Even when every client JS request fails, native HTML remains readable and navigable.
    failScripts = true;
    await browser('open', base + '/?failed-js');
    assert.equal(await evaluate('!!document.querySelector("#root-pre .ssr-content-main") && !document.querySelector(".Blog-Wiki")'), true);
    await evaluate('document.getElementById("ssr-directory-toggle").checked=true');
    assert.equal(await evaluate('getComputedStyle(document.querySelector(".ssr-wiki-menu > nav")).display !== "none"'), true);
    assert.equal(await evaluate(`!!document.querySelector('.ssr-wiki-menu a[href="${article}"]')`), true);
    failScripts = false;

    // Capture the real first commit in-page; open() itself waits for deferred scripts.
    scriptDelay = 4000;
    await browser('open', base + '/?slow-js');
    await wait('!!window.slowAfter');
    const slow = await evaluate('({before:window.slowBefore,after:window.slowAfter,open:document.querySelector(".AniBtn").getAttribute("aria-expanded")})');
    assert.equal(slow.after.font, slow.before.font);
    for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(slow.after.rect[key] - slow.before.rect[key]) < 0.75, key);
    assert.ok(slow.after.at - slow.before.at > 2000, 'capture must span actual network delay');
    assert.equal(slow.open, 'true', 'preserve native panel interaction during download');
    console.log('PASS: deferred index/comments/code, cross-tab search, 1.5s latency, retry, native HTML on script failure, and slow-script handoff');
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
