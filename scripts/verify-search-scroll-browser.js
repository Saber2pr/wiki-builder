// Run against the local preview: node scripts/verify-search-scroll-browser.js [url]
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);

(async () => {
  const session = `wiki-search-scroll-${process.pid}`;
  const browser = async (...args) => {
    const { stdout } = await exec('agent-browser', ['--session', session, '--json', ...args]);
    const result = JSON.parse(stdout);
    assert.equal(result.success, true, stdout);
    return result.data.result;
  };
  const waitFor = expression => browser('eval', `(async()=>{const end=Date.now()+5000;while(!(${expression})){if(Date.now()>end)throw Error('Timed out: '+${JSON.stringify(expression)});await new Promise(r=>setTimeout(r,30));}return true})()`);
  try {
    for (const width of [1440, 390]) {
      await browser('set', 'viewport', String(width), '300');
      await browser('open', process.argv[2] || 'http://127.0.0.1:4173/zh/');
      await waitFor('!document.getElementById("root-pre") && document.querySelector(".SearchInput-Input")');
      await browser('eval', 'window.scrollTo(0,400);window.searchScrollY=scrollY;document.querySelector(".SearchInput-Input").focus()');
      await browser('fill', '.SearchInput-Input', 'AI');
      await waitFor('!!document.querySelector(".SearchInput-Backdrop") && document.querySelectorAll(".SearchInput-List-AText").length > 0');
      assert.equal(await browser('eval', 'getComputedStyle(document.documentElement).overflowY === "hidden" && getComputedStyle(document.body).overflowY === "hidden"'), true);
      assert.equal(await browser('eval', `[...document.querySelectorAll('.SearchInput-List *')].some(e=>/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight)`), false, 'No nested result scroll containers');
      await browser('scroll', 'down', '500', '--selector', '.SearchInput-List');
      await waitFor('document.querySelector(".SearchInput-List").scrollTop > 0');
      await browser('mouse', 'move', String(width - 4), '280');
      await browser('mouse', 'wheel', '500');
      assert.equal(await browser('eval', 'scrollY === window.searchScrollY'), true, 'Background must stay still');
      await browser('mouse', 'down');
      await browser('mouse', 'up');
      await waitFor('!document.querySelector(".SearchInput-Backdrop") && getComputedStyle(document.documentElement).overflowY !== "hidden"');
      await browser('mouse', 'wheel', '500');
      await waitFor('scrollY > window.searchScrollY');
      await browser('eval', 'document.querySelector(".SearchInput-Input").focus()');
      await browser('fill', '.SearchInput-Input', 'AI');
      await waitFor('!!document.querySelector(".SearchInput-Backdrop")');
      await browser('fill', '.SearchInput-Input', '');
      await waitFor('!document.querySelector(".SearchInput-Backdrop") && getComputedStyle(document.documentElement).overflowY !== "hidden"');
    }
    console.log('PASS: desktop/mobile popup-only scrolling, background wheel lock, outside dismissal, query-clear restoration');
  } finally { await browser('close').catch(() => {}); }
})().catch(error => { console.error(error); process.exitCode = 1; });
