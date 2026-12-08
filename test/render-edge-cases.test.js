const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const buildSite = require("../test-support/build-site");
const { getPathMd5Id, resolveMdLink } = require("../renderWikiMenu");

test("original HTML preserves GFM table, task and strikethrough semantics", (t) => {
  const root = buildSite(t, {
    "README.md": "首页 [记录](docs/记录.md) [笔记](docs/笔记(一(修订)).md#说明)",
    "docs/记录.md": "---\nnav: blog\nnavTitle: 博客\n---\n| 项目 | 结果 |\n| --- | --- |\n| 导航 | 通过 |\n\n- [x] 完成\n- [ ] 待处理\n\n~~旧内容~~",
    "docs/笔记(一(修订)).md": "---\nnav: life\nnavTitle: 生活娱乐\n---\n## 说明\n正文。",
  }, { basename: "/zh", cname: "example.com" });
  const html = fs.readFileSync(path.join(root, "blog", getPathMd5Id("/blog/docs/记录.md"), "index.html"), "utf8");
  assert.match(html, /<table>/);
  assert.match(html, /<th[^>]*>项目<\/th>/);
  assert.match(html, /<td[^>]*>通过<\/td>/);
  assert.match(html, /<input\b[^>]*checked/);
  assert.match(html, /<del>旧内容<\/del>/);
  const description = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.doesNotMatch(description, /\||~~|\[x\]/);
  const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(home.includes(`href="/zh/life/${getPathMd5Id("/blog/docs/笔记(一(修订)).md")}/#说明"`));
});

test("Markdown destinations support balanced and escaped parentheses", () => {
  const target = "docs/笔记(一(修订)).md";
  const url = `/zh/life/${getPathMd5Id(`/blog/${target}`)}/`;
  const source = '[嵌套](./笔记(一(修订)).md#段落) [转义](./笔记\\(一\\(修订\\)\\).md) [外链](https://example.com/a(b))';
  const result = resolveMdLink(source, "/zh", { [target]: "life" }, "docs/当前.md");
  assert.ok(result.includes(`[嵌套](${url}#段落)`));
  assert.ok(result.includes(`[转义](${url})`));
  assert.ok(result.includes('[外链](https://example.com/a(b))'));
});
