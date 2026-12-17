const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const buildSite = require("../test-support/build-site");
const { getPathMd5Id } = require("../renderWikiMenu");

test("Giscus config renders one article-only comments placeholder after dates", (t) => {
  const giscusConfig = {
    repo: "Saber2pr/zh",
    repoId: "R_kgDOLX-bCA",
    category: "Announcements",
    categoryId: "DIC_kwDOLX-bCM4DNWZb",
    mapping: "pathname",
    strict: "0",
    reactionsEnabled: "1",
    emitMetadata: "0",
    inputPosition: "bottom",
    theme: "preferred_color_scheme",
    lang: "zh-CN",
    loading: "lazy",
  };
  const source = "我的随笔/评论测试.md";
  const root = buildSite(t, {
    "Home.md": "# 首页",
    [source]: "---\nnav: essays\nnavTitle: 我的随笔\n---\n正文",
  }, {
    basename: "/zh",
    giscusConfig: JSON.stringify(giscusConfig),
  });

  const article = fs.readFileSync(
    path.join(root, "essays", getPathMd5Id(`/blog/${source}`), "index.html"),
    "utf8",
  );
  assert.equal((article.match(/class="ssr-giscus"/g) || []).length, 1);
  assert.ok(article.indexOf('<div class="ssr-content-main">') < article.indexOf('class="ssr-giscus"'));
  const scope = { window: {} };
  vm.runInNewContext(article.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], scope);
  assert.equal(scope.window.__giscusConfig.repo, "Saber2pr/zh");
  assert.equal(scope.window.__giscusConfig.category, "Announcements");

  for (const page of ["index.html", "404.html"]) {
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, page), "utf8"),
      /class="ssr-giscus"/,
    );
  }
});
