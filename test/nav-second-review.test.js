const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const buildSite = require("../test-support/build-site");
const { getPathMd5Id, parseWikiLeaf, renderWikiMenu } = require("../renderWikiMenu");
const { renderMarkdown } = require("../wiki-data");
const showdown = require("showdown");

test("heading IDs retain legacy English anchors and give Chinese duplicates stable IDs", () => {
  const { html, headingIds } = renderMarkdown("## Hello World\n## 段落\n## 段落\n<!-- <h2 id=\"\">ignored</h2> -->\n<h2 id=\"custom\">自定义</h2>", new showdown.Converter());
  assert.deepEqual(headingIds, [
    { tagName: "h2", id: "helloworld" },
    { tagName: "h2", id: "段落" },
    { tagName: "h2", id: "段落-1" },
    { tagName: "h2", id: "custom" },
  ]);
  assert.match(html, /id="段落"/);
});

test("numeric navs, blog-named source folders and real root folders retain their routes", (t) => {
  const root = buildSite(t, {
    "Home:示例.md": "首页。\n",
    "my-blog/文章.md": "---\nnav: 2026\nnavTitle: 年度\n---\n## 段落\n[段落](#段落)\n",
    "blog/嵌套.md": "---\nnav: life\nnavTitle: 生活娱乐\n---\n现有 blog 源目录。\n",
    "root/子目录/默认:2026.md": "根目录名称是 root。\n",
  }, { basename: "/zh", home: "Home:示例.md", cname: "example.com" });
  const read = (nav, source) => fs.readFileSync(path.join(root, nav, getPathMd5Id(`/blog/${source}`), "index.html"), "utf8");
  const state = {};
  vm.runInNewContext(read("2026", "my-blog/文章.md").match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], { window: state });
  const row = state.__wiki.split("\n").find(line => line.trim().startsWith("文章:"));
  assert.deepEqual(parseWikiLeaf(row.trim()), { name: "文章", href: getPathMd5Id("/blog/my-blog/文章.md"), nav: "2026" });
  assert.ok(read("2026", "my-blog/文章.md").includes(`/zh/2026/${getPathMd5Id("/blog/my-blog/文章.md")}/`));
  assert.match(read("life", "blog/嵌套.md"), /现有 blog 源目录/);
  const posts = read("posts", "root/子目录/默认:2026.md");
  assert.match(posts, /ssr-div-name[^>]*>\s*Root/);
  const expanded = renderWikiMenu("/zh", state.__wiki, "", "/blog/root/子目录/默认:2026.md", "posts", "posts", state.__homeId).expandDirs;
  assert.ok(expanded.includes("/blog/root/子目录"));
});
