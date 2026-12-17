// WIKI_TEMPLATE_TAR=/absolute/wiki-release.tar.gz node scripts/verify-recent-list-browser.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const buildSite = require('../test-support/build-site');
const exec = promisify(execFile);

(async () => {
  assert.ok(process.env.WIKI_TEMPLATE_TAR, 'Set WIKI_TEMPLATE_TAR to a wiki template archive');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-recent-list-'));
  const previousRoot = process.env.WIKI_REVIEW_SITE;
  const session = `wiki-recent-list-${process.pid}`;
  let server;
  const browser = async (...args) => {
    const { stdout } = await exec('agent-browser', ['--session', session, '--json', ...args]);
    const result = JSON.parse(stdout);
    assert.equal(result.success, true, stdout);
    return result.data.result;
  };
  const waitFor = expression => browser('eval', `(async()=>{const end=Date.now()+15000;while(!(${expression})){if(Date.now()>end)throw Error('Timed out');await new Promise(r=>setTimeout(r,40));}return true})()`);
  const listStyle = () => browser('eval', `(() => {
    const link = document.querySelector('.wiki-recent-list a');
    const style = getComputedStyle(link);
    const heading = getComputedStyle(document.querySelector('.wiki-recent h2'));
    return { font:style.fontSize, color:style.color, background:style.backgroundColor,
      border:style.borderBottomWidth, lineHeight:style.lineHeight,
      headingFont:heading.fontSize, headingWeight:heading.fontWeight,
      bullet:getComputedStyle(link.parentElement).listStyleType,
      arrow:getComputedStyle(link,'::after').content };
  })()`);
  try {
    for (const kind of ['plain', 'math']) {
      process.env.WIKI_REVIEW_SITE = path.join(root, kind);
      const files = { 'Home.md': '# 简介\n\n首页正文。\n' + (kind === 'math' ? '\n$$x^2 + y^2 = z^2$$\n' : '') };
      const titles = ['AI评测系统设计：用例、版本与Skill迭代闭环', 'AI时代转行：从执行型智力到不可替代性', '关于我', 'Agent流水线的设计理念：无人值守与知识飞轮', '太湖骑行路线', '径山骑行路线', '千岛湖骑行路线', '杭州骑行露营', '2026年后，慎重买房', 'AI时代，真正稀缺的是亲手沉淀的认知'];
      for (let i = 0; i < 12; i++) files[`docs/article${String(i).padStart(2, '0')}.md`] = `---\nnav: posts\ntitle: ${titles[i] || '文章 ' + i}\n---\n正文。\n`;
      buildSite({ after() {} }, files, { home: 'Home.md', lang: 'zh', basename: '/' + kind, showRecentList: 'true' });
      let html = fs.readFileSync(path.join(root, kind, 'index.html'), 'utf8');
      const scripts = [];
      html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
        if (src.includes('/release/')) scripts.push(src);
        return '';
      });
      html = html.replace('</body>', `<script>window.startReact=()=>{
        window.originalList=document.querySelector('.wiki-recent-list');
        window.originalRect=window.originalList.getBoundingClientRect().toJSON();
        window.originalLinks=[...window.originalList.querySelectorAll('a')].map(a=>a.getAttribute('href'));
        window.samples=[];let n=0;function sample(){window.samples.push(document.querySelectorAll('.wiki-recent-list li').length);if(++n<90)requestAnimationFrame(sample)}sample();
        ${JSON.stringify(scripts)}.forEach(src=>{const node=document.createElement('script');node.src=src;node.async=false;document.body.appendChild(node)});
      };</script></body>`);
      fs.writeFileSync(path.join(root, kind, 'delayed.html'), html);
    }
    server = http.createServer((req, res) => {
      let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
      fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const width of [1440, 390]) {
      await browser('set', 'viewport', String(width), '1000');
      for (const theme of ['light', 'dark']) {
        for (const kind of ['plain', 'math']) {
          await browser('open', base + `/${kind}/`);
          await browser('eval', `localStorage.setItem('theme', ${JSON.stringify(theme)})`);
          await browser('open', base + `/${kind}/delayed.html`);
          assert.equal(await browser('eval', 'document.querySelectorAll(".wiki-recent-list li").length'), 10);
          const beforeStyle = await listStyle();
          assert.equal(beforeStyle.font, '16px');
          assert.equal(beforeStyle.headingFont, '20px');
          assert.equal(beforeStyle.headingWeight, '500');
          assert.equal(beforeStyle.bullet, 'none');
          assert.equal(beforeStyle.border, '0px');
          assert.equal(beforeStyle.background, 'rgba(0, 0, 0, 0)');
          await browser('eval', 'window.startReact()');
          await waitFor('!document.getElementById("root-pre") && document.querySelector("[data-wiki-static-content]")' + (kind === 'plain' ? '' : ' || !document.getElementById("root-pre") && !!document.querySelector(".katex")'));
          if (kind === 'math') await waitFor('!!document.querySelector(".katex")');
          await waitFor('window.samples.length >= 90');
          assert.deepEqual(await listStyle(), beforeStyle, `List styles changed at ${width}px in ${theme}/${kind}`);
          assert.equal(await browser('eval', 'document.documentElement.scrollWidth <= innerWidth'), true, 'Long titles must wrap without horizontal overflow');
          assert.equal(await browser('eval', 'window.samples.every(count=>count===10)'), true, 'List must remain visible on every painted frame');
          assert.deepEqual(await browser('eval', '[...document.querySelectorAll(".wiki-recent-list a")].map(a=>a.getAttribute("href"))'), await browser('eval', 'window.originalLinks'));
          if (kind === 'plain') {
            assert.equal(await browser('eval', 'document.querySelector(".wiki-recent-list")===window.originalList'), true);
            const rect = await browser('eval', '({before:window.originalRect,after:document.querySelector(".wiki-recent-list").getBoundingClientRect().toJSON()})');
            for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(rect.before[key] - rect.after[key]) < 1, `List ${key} moved at ${width}px: ${JSON.stringify(rect)}`);
          }
          if (kind === 'plain' && process.env.WIKI_REVIEW_SCREENSHOTS) {
            fs.mkdirSync(process.env.WIKI_REVIEW_SCREENSHOTS, { recursive: true });
            await browser('screenshot', path.join(process.env.WIKI_REVIEW_SCREENSHOTS, `recent-${width}-${theme}.png`));
          }
        }
      }
    }
    await browser('open', base + '/plain/');
    await waitFor('!document.getElementById("root-pre")');
    const href = await browser('eval', 'document.querySelector(".wiki-recent-list a").getAttribute("href")');
    await browser('open', base + href);
    assert.equal(await browser('eval', 'window.__isArticle === true && !document.querySelector(".wiki-recent-list") && !location.search'), true);
    console.log('PASS: static list, same DOM and geometry across takeover, no empty painted frames, math fallback, desktop/mobile, light/dark computed styles, long-title wrapping, normal article links');
  } finally {
    await browser('close').catch(() => {});
    if (server) await new Promise(resolve => server.close(resolve));
    if (previousRoot === undefined) delete process.env.WIKI_REVIEW_SITE;
    else process.env.WIKI_REVIEW_SITE = previousRoot;
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
