const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { getPathMd5Id } = require("../renderWikiMenu");

test("navTitle changes menu labels while nav keeps paths and grouping", (t) => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-nav-title-"));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture, "articles"));
  fs.writeFileSync(path.join(fixture, "Home.md"), "# Home\n");
  const writeArticle = (name, meta) => fs.writeFileSync(
    path.join(fixture, "articles", `${name}.md`),
    `---\n${meta}\n---\n# ${name}\n[Related](/blog/articles/label.md)\n`,
  );
  const title = '教程 & <入门> "示例" </script><script>alert(1)</script>';
  writeArticle("label", `nav: guides\nnavTitle: ${title}`);
  writeArticle("shared", "nav: guides");
  fs.mkdirSync(path.join(fixture, "生活娱乐", "骑行"), { recursive: true });
  fs.writeFileSync(path.join(fixture, "生活娱乐", "骑行", "life.md"),
    "---\nnav: life\nnavTitle: 生活娱乐\n---\n骑行记录\n");
  writeArticle("fallback", "nav: 测试");
  writeArticle("empty", "nav: empty\nnavTitle:   ");
  writeArticle("default", "title: Default article");

  // Run the real generator with an offline template and no deployment side effects.
  const result = spawnSync(process.execPath, ["-e", `
    const fs = require('node:fs');
    const cp = require('node:child_process');
    const exec = cp.execSync;
    cp.execSync = (command, options) => {
      if (command.startsWith('git ')) return options?.encoding ? '' : Buffer.from('');
      if (command.startsWith('curl ')) {
        if (process.env.WIKI_TEMPLATE_TAR) {
          fs.copyFileSync(process.env.WIKI_TEMPLATE_TAR, 'wiki-release.tar.gz');
          return Buffer.from('');
        }
        fs.mkdirSync('release');
        fs.writeFileSync('release/index.html', '<html><head><title>saber2prの窝</title></head><body><div id="root"></div></body></html>');
        return Buffer.from('');
      }
      if (command.startsWith('tar ') && !process.env.WIKI_TEMPLATE_TAR) return Buffer.from('');
      return exec(command, options);
    };
    require(${JSON.stringify(process.env.WIKI_BUILDER_ENTRY || path.resolve(__dirname, "../index.js"))});
  `], {
    cwd: fixture,
    env: { ...process.env, INPUT_BASENAME: "/demo" },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);

  const readPage = (nav, name) => fs.readFileSync(path.join(
    fixture, nav, getPathMd5Id(`/blog/${nav === "life" ? "生活娱乐/骑行" : "articles"}/${name}.md`), "index.html",
  ), "utf8");
  const home = fs.readFileSync(path.join(fixture, "index.html"), "utf8");
  assert.match(home, /href="\/demo\/guides\/[^\"]+\/">教程 &amp; &lt;入门&gt; &quot;示例&quot; &lt;\/script&gt;/);
  // One copy for desktop and one in the native mobile drawer; each group is emitted once.
  for (const className of ["ssr-nav-panel", "ssr-nav-desktop"]) {
    const group = home.match(new RegExp(`<div class="${className}">([^]*?)</div>`))[1];
    assert.equal((group.match(/>教程 &amp;/g) || []).length, 1);
  }
  assert.match(home, /href="\/demo\/测试\/[^\"]+\/">测试<\/a>/);
  assert.match(home, /href="\/demo\/empty\/[^\"]+\/">empty<\/a>/);

  const globals = { window: {} };
  const script = home.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1];
  vm.runInNewContext(script, globals);
  assert.equal(globals.window.__navTitles.guides, title);
  assert.equal(globals.window.__navTitles.empty, undefined);
  assert.deepEqual(Array.from(globals.window.__navlist), ["empty", "guides", "life", "测试"]);

  const expectedNavFirst = JSON.stringify(globals.window.__navFirst);
  for (const [nav, name] of [
    ["posts", "default"], ["empty", "empty"], ["测试", "fallback"],
    ["guides", "label"], ["guides", "shared"], ["life", "life"],
  ]) {
    const page = readPage(nav, name);
    const pageGlobals = { window: {} };
    vm.runInNewContext(page.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], pageGlobals);
    assert.equal(JSON.stringify(pageGlobals.window.__navFirst), expectedNavFirst,
      `${nav}/${name} must include every navigation group's entry, even groups rendered later`);
    for (const group of globals.window.__navlist) {
      const first = globals.window.__navFirst[group];
      assert.ok(first);
      assert.ok(page.includes(`href="/demo/${group}/${first}/"`));
      assert.ok(fs.existsSync(path.join(fixture, group, first, "index.html")));
    }
  }

  for (const name of ["label", "shared"]) {
    const page = readPage("guides", name);
    assert.match(page, /window\.__nav = "guides"/);
    assert.match(page, /href="\/demo\/guides\//);
    assert.match(page, /ssr-a-active/);
    assert.match(page, /教程 &amp;/);
  }
  assert.match(readPage("posts", "default"), /window\.__nav = "posts"/);
  assert.match(readPage("测试", "fallback"), /window\.__nav = "测试"/);
  assert.match(readPage("empty", "empty"), /window\.__nav = "empty"/);
  const life = readPage("life", "life");
  assert.doesNotMatch(life, /ssr-div-name[^>]*>\s*生活娱乐/);
  assert.match(life, /ssr-div-name[^>]*>\s*骑行/);
  assert.equal(fs.existsSync(path.join(fixture, title)), false);
});
