const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const buildSite = require("../test-support/build-site");

test("numeric order sorts nav tabs before unordered groups with stable tie-breaks", (t) => {
  const root = buildSite(t, {
    "Home.md": "首页",
    "life/order-5.md": "---\nnav: life\norder: 5\n---\n生活第一页",
    "life/order-1.md": "---\nnav: life\nnavTitle: Life\norder: 1\n---\n生活第二页",
    "ai/article.md": "---\nnav: ai\nnavTitle: AI\norder: 10\n---\nAI",
    "beta/article.md": "---\nnav: beta\nnavTitle: Beta\norder: 10\n---\nBeta",
    "essays/article.md": "---\nnav: essays\nnavTitle: Essays\norder: 20\n---\nEssays",
    "zeta/article.md": "---\nnav: zeta\nnavTitle: Zeta\norder: invalid\n---\nZeta",
    "alpha/article.md": "---\nnav: alpha\nnavTitle: Alpha\n---\nAlpha",
  }, { basename: "/zh" });

  const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const globals = { window: {} };
  vm.runInNewContext(home.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], globals);
  assert.deepEqual(
    Array.from(globals.window.__navlist),
    ["life", "ai", "beta", "essays", "alpha", "zeta"],
  );

  const desktop = home.match(/<div class="ssr-nav-desktop">([\s\S]*?)<\/div>/)[1];
  const labels = [...desktop.matchAll(/class="ssr-topheader-a[^"]*"[^>]*>([^<]+)<\/a>/g)]
    .map((match) => match[1]);
  assert.deepEqual(labels, ["Life", "AI", "Beta", "Essays", "Alpha", "Zeta"]);
});
