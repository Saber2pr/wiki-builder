// WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-navigation-browser.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const buildSite = require('../test-support/build-site');
const { getPathMd5Id } = require('../renderWikiMenu');
const exec = promisify(execFile);

(async () => {
  assert.ok(process.env.WIKI_TEMPLATE_TAR, 'Set WIKI_TEMPLATE_TAR');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-navigation-'));
  const session = `wiki-navigation-${process.pid}`;
  process.env.WIKI_REVIEW_SITE = root;
  let server;
  const browser = async (...args) => {
    const { stdout } = await exec('agent-browser', ['--session', session, '--json', ...args]);
    const result = JSON.parse(stdout); assert.equal(result.success, true, stdout);
    return result.data.result;
  };
  const evaluate = source => browser('eval', source);
  const wait = async source => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await evaluate(`(async()=>{const end=Date.now()+12000;while(!(${source})){if(Date.now()>end)throw Error('Timed out: '+${JSON.stringify(source)});await new Promise(r=>setTimeout(r,40))}return true})()`); }
      catch (error) {
        if (attempt === 2 || !/navigated|context.*destroyed|Cannot find context/i.test(error.stdout || error.message)) throw error;
      }
    }
  };
  try {
    const long = '\n\n' + '连续阅读测试正文。\n\n'.repeat(100);
    buildSite({ after() {} }, {
      'README.md': '# 首页正文\n\n[第一篇](docs/A.md)\n\n[第二篇](essays/B.md)\n',
      'docs/A.md': '---\ntitle: 第一篇\nkeywords: alpha\nlang: en\n---\n<h2 id="anchor-a">Anchor A</h2>\n\n[第二篇](../essays/B.md)\n' + long,
      'essays/B.md': '---\nnav: essays\nnavTitle: 我的随笔\n---\n## 第二篇\n\n[第一篇](../docs/A.md)\n\n```mermaid\nflowchart LR\n A --> B\n```\n' + long,
      'essays/sub/C.md': '---\nnav: essays\n---\n## 子目录文章\n\n[第一篇](../../docs/A.md)\n' + long,
      'docs/Math.md': '## Math\n\n$$x^2$$\n' + long,
    }, { basename: '/zh', cname: 'example.com', lang: 'zh-CN', gaAdsSlotHtml: '<div class="test-ad"></div>' });
    const a = '/zh/posts/' + getPathMd5Id('/blog/docs/A.md') + '/';
    const b = '/zh/essays/' + getPathMd5Id('/blog/essays/B.md') + '/';
    const c = '/zh/essays/' + getPathMd5Id('/blog/essays/sub/C.md') + '/';
    const math = '/zh/posts/' + getPathMd5Id('/blog/docs/Math.md') + '/';
    let documents = 0;
    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (req.headers['sec-fetch-dest'] === 'document') documents++;
      if (url.pathname === '/native.html') { res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html><body>Native destination</body></html>'); return; }
      const relative = decodeURIComponent(url.pathname.replace(/^\/zh(?=\/|$)/, ''));
      let file = path.resolve(root, '.' + relative);
      if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' + url.search }).end(); return; }
        file = path.join(file, 'index.html');
      }
      let status = 200;
      if (!fs.existsSync(file)) { file = path.join(root, '404.html'); status = 404; }
      let body = fs.readFileSync(file);
      if (url.searchParams.has('incompatible') && req.headers['sec-fetch-dest'] === 'empty') body = Buffer.from(body.toString().replace('name="wiki-navigation"', 'name="old-wiki-navigation"'));
      if (url.searchParams.has('scripted') && req.headers['sec-fetch-dest'] === 'empty') body = Buffer.from(body.toString().replace('<div class="ssr-content-main">', '<div class="ssr-content-main"><script>localStorage.setItem("wiki-navigation-injected","yes")</script>'));
      if (url.searchParams.has('invalid-data') && req.headers['sec-fetch-dest'] === 'empty') body = Buffer.from(body.toString().replace(/window\.__title = [^\n]+/, 'window.__title = (localStorage.setItem("wiki-navigation-injected","yes"),"bad")'));
      if (url.searchParams.has('fail') && req.headers['sec-fetch-dest'] === 'empty') { res.writeHead(503).end(); return; }
      const send = () => {
        res.writeHead(status, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' });
        res.end(body);
      };
      if (url.searchParams.has('slow')) setTimeout(send, 350); else send();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const go = async (href, expected = href) => {
      await evaluate(`(()=>{const a=document.createElement('a');a.href=${JSON.stringify(href)};document.body.append(a);a.click();a.remove()})()`);
      await wait(`location.pathname+location.search+location.hash===${JSON.stringify(expected)}`);
    };
    await browser('set', 'viewport', '1440', '1000');
    await browser('open', base + '/zh/');
    await wait('!document.getElementById("root-pre") && typeof window.__navigateWiki === "function"');
    await evaluate('window.navigationSentinel=true;window.savedHeader=document.querySelector("header");window.savedFooter=document.querySelector("footer");window.savedTheme=document.querySelector(".Themer");true');
    await go(a);
    assert.equal(await evaluate('document.title'), '第一篇');
    assert.equal(await evaluate('document.documentElement.lang'), 'en');
    assert.equal(await evaluate('document.querySelector("meta[name=keywords]").content'), 'alpha');
    assert.equal(await evaluate('document.querySelector("header")===savedHeader && document.querySelector("footer")===savedFooter && document.querySelector(".Themer")===savedTheme'), true);
    const y = await evaluate('(async()=>{scrollTo(0,550);await new Promise(r=>setTimeout(r,100));return scrollY})()');
    await go(b);
    assert.equal(await evaluate('document.querySelector("meta[name=keywords]")'), null);
    assert.equal(await evaluate('document.documentElement.lang'), 'zh-CN');
    assert.equal(await evaluate('document.querySelector(".WikiNav-Link.nav-a-active").textContent'), '我的随笔');
    assert.equal(await evaluate(`!!document.querySelector('.Blog-A-Active[href="${b}"]')`), true);
    assert.equal(await evaluate('document.querySelectorAll(".test-ad").length'), 1);
    assert.equal(await evaluate('scrollY'), 0);
    await evaluate('document.querySelector(".WikiMermaid").scrollIntoView()');
    await wait('!!document.querySelector(".WikiMermaid-Diagram svg")');
    await browser('back'); await wait(`location.pathname===${JSON.stringify(a)} && document.title==='第一篇'`);
    await wait(`Math.abs(scrollY-${y})<3`);
    await browser('forward'); await wait(`location.pathname===${JSON.stringify(b)}`);
    await go(c); assert.equal(await evaluate('document.querySelector("h1").textContent'), 'C');
    assert.equal(await evaluate(`!!document.querySelector('.Blog-A-Active[href="${c}"]')`), true);
    await go(a + '#anchor-a');
    assert.equal(await evaluate('!!document.getElementById("anchor-a")'), true);
    assert.equal(await evaluate('!!document.querySelector("link[rel=canonical]").href.endsWith(location.pathname)'), true);
    await go(a + '#%E4%B8%AD%E6%96%87'); // Missing/encoded fragments remain safe.
    await go('/zh/not-a-page/');
    assert.equal(await evaluate('window.__is404'), true);
    assert.equal(await evaluate('document.querySelector("meta[name=robots]").content'), 'noindex,follow');
    assert.equal(await evaluate('document.querySelector("link[rel=canonical]")'), null);
    await go(a);
    assert.equal(await evaluate('window.__is404'), false);
    assert.equal(await evaluate('document.querySelector("meta[name=robots]")'), null);
    await browser('click', 'button.FullWinBtn');
    await go(b);
    assert.equal(await evaluate('document.documentElement.classList.contains("wiki-fullwin")'), true);
    assert.equal(await evaluate('document.querySelector("button.FullWinBtn").getAttribute("aria-pressed")'), 'true');
    await go(math);
    await wait('!!document.querySelector(".katex")');
    await go(a);
    assert.equal(await evaluate('!!document.querySelector(".katex")'), false);
    await browser('click', 'button.FullWinBtn');
    await go(a + '?from=rss');
    await wait('document.documentElement.classList.contains("wiki-fullwin")');
    assert.equal(await evaluate('document.documentElement.classList.contains("wiki-rss-reading")'), true);
    await browser('click', 'button.FullWinBtn');
    await go(a + '?from=rss#anchor-a');
    assert.equal(await evaluate('document.documentElement.classList.contains("wiki-fullwin")'), false);
    await go(b + '?from=rss');
    await wait('document.documentElement.classList.contains("wiki-fullwin")');
    assert.equal(await evaluate('document.querySelector("button.FullWinBtn").getAttribute("aria-pressed")'), 'true');
    await browser('click', 'button.FullWinBtn');
    await go(a + '?plain-blog');
    await wait('document.documentElement.classList.contains("wiki-fullwin")');
    await browser('click', 'button.FullWinBtn');
    await go(b + '?plain-blog');
    await wait('document.documentElement.classList.contains("wiki-fullwin")');
    await go(a + '?plain-menu-blog');
    await wait('!document.documentElement.classList.contains("wiki-fullwin") && !document.querySelector(".Blog").classList.contains("Blog-Wiki-AsideCollapsed")');
    assert.equal(await evaluate('document.querySelector("button.FullWinBtn").getAttribute("aria-pressed")'), 'true');
    await go(b + '?from=rss');
    await wait('document.documentElement.classList.contains("wiki-fullwin") && document.querySelector(".Blog").classList.contains("Blog-Wiki-AsideCollapsed")');
    await go(a + '?plain-menu-blog&from=rss');
    await wait('document.documentElement.classList.contains("wiki-fullwin") && document.querySelector(".Blog").classList.contains("Blog-Wiki-AsideCollapsed")');
    await go(b);
    assert.equal(await evaluate('document.documentElement.classList.contains("wiki-rss-reading")'), false);
    await browser('click', 'button.FullWinBtn');
    await evaluate(`(()=>{const click=href=>{const a=document.createElement('a');a.href=href;document.body.append(a);a.click();a.remove()};click(${JSON.stringify(a + '?slow=1')});click(${JSON.stringify(b)})})()`);
    await wait(`location.pathname===${JSON.stringify(b)}`);
    await evaluate('new Promise(r=>setTimeout(r,500))');
    assert.equal(await evaluate('location.pathname'), b);
    assert.equal(await evaluate('getComputedStyle(document.getElementById("wiki-reading-progress")).visibility'), 'visible');
    // Ordinary modified clicks/downloads keep their native default action.
    assert.deepEqual(await evaluate(`(()=>{return [{target:'_blank'},{download:''},{ctrlKey:true},{href:'/zh/feed.xml'},{href:'https://example.org/'}].map(options=>{const a=document.createElement('a');a.href=options.href||${JSON.stringify(a)};if('target'in options)a.target=options.target;if('download'in options)a.setAttribute('download','');document.body.append(a);let intercepted;const check=e=>{intercepted=e.defaultPrevented;e.preventDefault()};window.addEventListener('click',check,{once:true});a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:!!options.ctrlKey}));a.remove();return intercepted})})()`), [false,false,false,false,false]);
    await browser('set', 'viewport', '390', '844');
    await browser('click', '.SearchInput-Icon');
    await browser('fill', '.SearchInput-Input', 'A');
    await wait(`!!document.querySelector('.SearchInput-List-AText[href="${a}"]')`);
    await browser('click', `.SearchInput-List-AText[href="${a}"]`);
    await wait(`location.pathname===${JSON.stringify(a)}`);
    assert.equal(await evaluate('document.body.style.overflow'), '');
    await browser('click', '.SearchInput-Icon');
    await browser('fill', '.SearchInput-Input', 'A');
    await wait(`!!document.querySelector('.SearchInput-List-AText[href="${a}"]')`);
    await browser('click', `.SearchInput-List-AText[href="${a}"]`);
    assert.equal(await evaluate('document.querySelectorAll(".SearchInput-List-AText").length'), 0);
    await browser('click', '.WikiNav-DrawerToggle');
    await wait('document.querySelector(".WikiNav-Drawer").getBoundingClientRect().x>=0');
    await browser('click', `.WikiNav-Drawer a[href="${b}"]`);
    await wait(`location.pathname===${JSON.stringify(b)}`);
    assert.equal(await evaluate('document.querySelector(".WikiNav-DrawerToggle").getAttribute("aria-expanded")'), 'false');
    assert.equal(await evaluate('document.documentElement.style.overflow'), '');
    assert.equal(await evaluate('window.navigationSentinel'), true);
    assert.equal(documents, 1, 'All preceding transitions must share one document');
    // Both network failure and old/mixed deployments fall back to a document load.
    await go(a + '?fail=1');
    await wait('!document.getElementById("root-pre")');
    assert.equal(await evaluate('getComputedStyle(document.getElementById("wiki-reading-progress")).visibility'), 'visible');
    assert.equal(await evaluate('window.navigationSentinel===undefined'), true);
    await evaluate('window.navigationSentinel=true');
    await go(b + '?incompatible=1');
    await wait('!document.getElementById("root-pre")');
    assert.equal(await evaluate('window.navigationSentinel===undefined'), true);
    await evaluate('localStorage.removeItem("wiki-navigation-injected")');
    await go(a + '?scripted=1'); await wait('!document.getElementById("root-pre")');
    await go(b + '?invalid-data=1'); await wait('!document.getElementById("root-pre")');
    assert.equal(await evaluate('localStorage.getItem("wiki-navigation-injected")'), null);
    assert.equal(documents, 5);
    const reloadURL = a + '?reload-check=1';
    await go(reloadURL);
    const reloadY = await evaluate('(async()=>{scrollTo(0,720);await new Promise(r=>setTimeout(r,80));return scrollY})()');
    await browser('reload');
    await wait('!document.getElementById("root-pre") && typeof window.__navigateWiki === "function"');
    await wait(`Math.abs(scrollY-${reloadY})<3`);
    await evaluate('(async()=>{dispatchEvent(new Event("wheel"));scrollTo(0,300);await new Promise(r=>setTimeout(r,80));return true})()');
    await go(b);
    await browser('reload');
    await wait('!document.getElementById("root-pre") && typeof window.__navigateWiki === "function"');
    await browser('back');
    await wait(`location.pathname===${JSON.stringify(a)}`);
    await wait('Math.abs(scrollY-300)<3');
    await go(reloadURL + '#top'); await wait('scrollY===0');
    await evaluate('(async()=>{dispatchEvent(new Event("wheel"));scrollTo(0,740);await new Promise(r=>setTimeout(r,100));return true})()');
    await go('/native.html');
    await browser('back');
    await wait(`location.pathname===${JSON.stringify(a)} && typeof window.__navigateWiki==='function'`);
    await wait('Math.abs(scrollY-740)<3');
    await evaluate('window.navigationSentinel=true');
    await go(a.slice(0, -1) + '?canonical=1', a + '?canonical=1');
    await wait('!document.getElementById("root-pre") && typeof window.__navigateWiki === "function"');
    assert.equal(await evaluate('window.navigationSentinel===undefined'), true);
    assert.equal(await evaluate('location.pathname'), a);
    // Both indicators share the top edge. The reading line must stay hidden
    // throughout real navigation and the loader's fade-out, then recover.
    for (const theme of ['light', 'dark']) {
      await go(a + '?progress-origin=' + theme);
      await wait('!document.documentElement.classList.contains("nprogress-busy")');
      await evaluate(`document.documentElement.dataset.wikiTheme=${JSON.stringify(theme)}`);
      await evaluate('(async()=>{scrollTo(0,500);await new Promise(r=>setTimeout(r,80));return true})()');
      const target = b + '?slow=progress-' + theme;
      const pending = await evaluate(`(() => {
        const reading=document.getElementById('wiki-reading-progress');
        window.savedReadingProgress=reading;
        const before=getComputedStyle(reading).visibility;
        window.__navigateWiki(${JSON.stringify(target)});
        const loader=document.querySelector('#nprogress .bar');
        return {before, busy:document.documentElement.classList.contains('nprogress-busy'),
          reading:getComputedStyle(reading).visibility,
          loader:!!loader && getComputedStyle(loader).visibility==='visible'};
      })()`);
      assert.deepEqual(pending, {before:'visible', busy:true, reading:'hidden', loader:true});
      await wait(`location.pathname+location.search===${JSON.stringify(target)}`);
      assert.equal(await evaluate(`!document.getElementById('nprogress') || getComputedStyle(document.getElementById('wiki-reading-progress')).visibility==='hidden'`), true);
      await wait('!document.getElementById("nprogress") && !document.documentElement.classList.contains("nprogress-busy")');
      assert.deepEqual(await evaluate(`({visible:getComputedStyle(document.getElementById('wiki-reading-progress')).visibility, same:document.getElementById('wiki-reading-progress')===savedReadingProgress})`), {visible:'visible', same:true});
    }
    console.log('PASS: shared shell, body/SEO/nav/tree, back/forward/scroll/anchors, 404, fullscreen, math, race cancellation, native links, mobile search/drawer, failure/version fallback, reload/native-return scroll, #top, canonical redirects and route/reading progress priority');
  } catch (error) {
    console.error(await evaluate(`JSON.stringify({url:location.href,scrollY,full:document.documentElement.className,drawer:document.querySelector('.WikiNav-Drawer')?.getBoundingClientRect().toJSON(),header:document.querySelector('header')?.getBoundingClientRect().toJSON(),htmlStyle:document.documentElement.getAttribute('style'),bodyStyle:document.body.getAttribute('style'),button:document.querySelector('.WikiNav-DrawerToggle')?.outerHTML,links:[...document.querySelectorAll('.WikiNav-Drawer a')].map(a=>({href:a.getAttribute('href'),rect:a.getBoundingClientRect().toJSON()}))})`).catch(() => 'diagnostic unavailable'));
    throw error;
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
