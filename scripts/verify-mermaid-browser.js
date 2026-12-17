// Opt-in integration check: WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-mermaid-browser.js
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
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-mermaid-'));
  const session = `wiki-mermaid-${process.pid}`;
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
      'README.md': '## 按需渲染\n\n' + '普通正文。\n\n'.repeat(80) + '```mermaid\nflowchart LR\n A[输入] --> B[输出]\n```\n',
      '普通.md': '## 无图页面\n\n只包含普通文字。\n',
      '临近视口.md': '<div style="height:calc(100vh - 60px)"></div>\n\n```mermaid\nflowchart LR\n A[进入视口] --> B[开始绘制]\n```\n',
      '图表.md': '```mermaid\nflowchart LR\n A[输入] --> B[输出]\n```\n\n```mermaid\nsequenceDiagram\n participant 用户\n participant 系统\n 用户->>系统: 请求\n 系统-->>用户: 响应\n```\n\n```mermaid\ninvalid diagram\n```\n\n```mermaid\nflowchart TD\n A[队列继续] --> B[完成]\n```\n',
      '公式.md': '$$x^2 + y^2 = z^2$$\n\n```mermaid\nflowchart LR\n A[公式] --> B[图表]\n```\n',
    }, { lang: 'zh', title: 'Mermaid integration' });
    const initial = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script[^>]*src="([^"?]+\.js)"/g)]
      .map(match => match[1]).filter(src => src.startsWith('/release/'));
    fs.writeFileSync(path.join(root, 'blocked.html'), fs.readFileSync(path.join(root, 'index.html')));
    server = http.createServer((req, res) => {
      if (req.url.includes('/wiki-mermaid.') && (req.headers.referer || '').includes('/blocked.html')) { res.writeHead(503).end(); return; }
      let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
      fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const waitFor = async expression => browser('eval', `(async()=>{const end=Date.now()+20000;while(!(${expression})){if(Date.now()>end)throw Error('Timed out: ${expression.replace(/'/g, "")}');await new Promise(r=>setTimeout(r,40));}return true})()`);
    const article = name => base + '/posts/' + getPathMd5Id('/blog/' + name + '.md') + '/';
    await browser('set', 'viewport', '390', '844');
    await browser('open', article('普通'));
    const plainScripts = await browser('eval', 'performance.getEntriesByType("resource").filter(e=>e.initiatorType==="script"&&e.name.includes("/release/")).map(e=>new URL(e.name).pathname)');
    assert.deepEqual(plainScripts.sort(), initial.sort(), 'Plain page must load only the initial JS set');
    await browser('open', article('临近视口'));
    await waitFor('document.querySelector(".WikiMermaid") && !document.getElementById("root-pre")');
    const near = await browser('eval', 'document.querySelector(".WikiMermaid").getBoundingClientRect().top - innerHeight');
    assert.ok(near > 0 && near < 200, 'Fixture must be just below the viewport');
    assert.equal(await browser('eval', 'performance.getEntriesByType("resource").some(e=>e.name.includes("wiki-mermaid"))'), false, 'A near but invisible diagram must not load its engine');
    await browser('eval', 'document.querySelector(".WikiMermaid").scrollIntoView()');
    await waitFor('document.querySelector("code.language-mermaid").dataset.wikiMermaid === "true"');
    await browser('open', base + '/');
    await waitFor('document.querySelector(".WikiMermaid") && !document.getElementById("root-pre")');
    assert.equal(await browser('eval', 'performance.getEntriesByType("resource").some(e=>e.name.includes("wiki-mermaid"))'), false);
    assert.equal(await browser('eval', '!!document.querySelector(".WikiMermaid-Diagram svg")'), false);
    await browser('eval', 'document.querySelector(".WikiMermaid").scrollIntoView()');
    await waitFor('document.querySelector("code.language-mermaid").dataset.wikiMermaid === "true"');
    await browser('eval', `Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}});document.querySelector('.WikiMermaid .WikiCode-Copy').click();document.querySelector('.WikiMermaid-Toggle').click()`);
    await waitFor('window.copied === document.querySelector("code.language-mermaid").textContent');
    assert.equal(await browser('eval', 'document.querySelector(".WikiMermaid-Diagram").hidden && !document.querySelector("code.language-mermaid").parentElement.hidden'), true);
    await browser('eval', 'document.querySelector(".WikiMermaid-Toggle").click();window.previousDiagram=document.querySelector(".WikiMermaid-Diagram svg").id;document.documentElement.dataset.wikiTheme="dark"');
    await waitFor('document.querySelector(".WikiMermaid-Diagram svg").id !== window.previousDiagram');
    assert.equal(await browser('eval', 'document.documentElement.scrollWidth <= innerWidth'), true);
    await browser('open', base + '/blocked.html');
    await waitFor('document.querySelector(".WikiMermaid") && !document.getElementById("root-pre")');
    await browser('eval', 'document.querySelector(".WikiMermaid").scrollIntoView()');
    await waitFor('document.querySelector("code.language-mermaid").dataset.wikiMermaid === "error"');
    assert.equal(await browser('eval', '!document.querySelector("code.language-mermaid").parentElement.hidden && !!document.querySelector(".WikiMermaid .WikiCode-Copy")'), true);
    await browser('open', article('图表'));
    for (let i = 0; i < 4; i++) {
      await browser('eval', `document.querySelectorAll('.WikiMermaid')[${i}].scrollIntoView()`);
      await waitFor(`['true','error'].includes(document.querySelectorAll('code.language-mermaid')[${i}].dataset.wikiMermaid)`);
    }
    assert.deepEqual(await browser('eval', '[...document.querySelectorAll("code.language-mermaid")].map(c=>c.dataset.wikiMermaid)'), ['true', 'true', 'error', 'true']);
    assert.equal(await browser('eval', '!document.querySelectorAll("code.language-mermaid")[2].parentElement.hidden'), true);
    assert.equal(await browser('eval', 'document.querySelectorAll(".WikiMermaid-Diagram script, .WikiMermaid-Diagram [onerror]").length'), 0);
    await browser('open', article('公式'));
    await waitFor('document.querySelector(".katex") && document.querySelector(".WikiMermaid-Diagram svg")');
    assert.equal(await browser('eval', 'document.querySelectorAll("pre pre").length'), 0);
    console.log('PASS: plain/offscreen pages avoid Mermaid, lazy flowchart/sequence, copy/source toggle, invalid diagram queue recovery, blocked chunk fallback, theme, mobile, math');
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
