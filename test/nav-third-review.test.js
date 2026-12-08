const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const buildSite = require("../test-support/build-site");
const { getPathMd5Id, resolveMdLink } = require("../renderWikiMenu");

test("original assets work from home and nested nav articles without blog staging", (t) => {
  const source = "生活娱乐:2026/深层/文章.md";
  const root = buildSite(t, {
    "README.md": "首页 ![图片](<./assets/图 片.svg>)\n[跳到段落](/blog/生活娱乐:2026/深层/文章.md#段落)\n[数学段落](/blog/生活娱乐:2026/深层/数学.md#公式)",
    [source]: `---\nnav: life\nnavTitle: 生活娱乐\n---\n![旧图片](/blog/assets/图%20片.svg)\n<img src=\"../../assets/图%20片.svg\">\n![真实blog目录](../../blog/assets/图%20片.svg)\n[附件](../../assets/附件.pdf)\n${"\n正文段落。\n".repeat(90)}\n## 段落\n${"\n末尾正文。\n".repeat(30)}`,
    "assets/图 片.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>',
    "assets/附件.pdf": "fixture attachment",
    "blog/assets/图 片.svg": '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"/>',
    "生活娱乐:2026/深层/数学.md": `---\nnav: life\n---\n$$x^2$$\n${"\n数学正文。\n".repeat(90)}\n## 公式\n${"\n末尾正文。\n".repeat(30)}`,
  }, { basename: "/zh", cname: "example.com" });
  const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const article = fs.readFileSync(path.join(root, "life", getPathMd5Id(`/blog/${source}`), "index.html"), "utf8");
  const image = "/zh/assets/" + encodeURIComponent("图 片.svg");
  assert.ok(home.includes(`src="${image}"`));
  assert.equal((article.match(new RegExp(`src="${image}"`, "g")) || []).length, 2);
  assert.ok(article.includes(`/zh/assets/${encodeURIComponent("附件.pdf")}`));
  assert.ok(article.includes(`src="/zh/blog/assets/${encodeURIComponent("图 片.svg")}"`));
  assert.ok(fs.existsSync(path.join(root, "assets/图 片.svg")));
  assert.match(article, /ssr-div-name[^>]*>\s*生活娱乐:2026/);
});

test("asset rewriting preserves external, missing and code-example destinations", () => {
  const input = '![本地](../assets/pic.png?raw=1#part) ![外链](https://example.com/pic.png) ![未知](missing.png) `![代码](../assets/pic.png)`';
  const output = resolveMdLink(input, "/zh", {}, "docs/文章.md", new Set(["assets/pic.png"]));
  assert.ok(output.includes('![本地](/zh/assets/pic.png?raw=1#part)'));
  assert.ok(output.includes('![外链](https://example.com/pic.png)'));
  assert.ok(output.includes('![未知](missing.png)'));
  assert.ok(output.includes('`![代码](../assets/pic.png)`'));
  const html = resolveMdLink('<video poster="../assets/pic.png" src="../assets/clip.mp4" data-src="../assets/pic.png"></video>', "/zh", {}, "docs/文章.md", new Set(["assets/pic.png", "assets/clip.mp4"]));
  assert.ok(html.includes('poster="/zh/assets/pic.png" src="/zh/assets/clip.mp4"'));
  assert.ok(html.includes('data-src="../assets/pic.png"'));
});

test("a wiki source directory and nav do not collide with generated menu data", (t) => {
  for (const nav of ["wiki", "posts"]) {
    const root = buildSite(t, {
      "README.md": "首页",
      "wiki/指南.md": `---\nnav: ${nav}\nnavTitle: 知识库\n---\n指南正文。`,
    });
    assert.ok(fs.existsSync(path.join(root, nav, getPathMd5Id("/blog/wiki/指南.md"), "index.html")));
    assert.ok(fs.readFileSync(path.join(root, "wiki.txt"), "utf8").includes(`:@${nav}`));
    assert.match(fs.readFileSync(path.join(root, "wiki/指南.md"), "utf8"), /指南正文/);
  }
});
