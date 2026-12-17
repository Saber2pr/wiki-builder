const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const { parse } = require("@saber2pr/tree-lang");
const buildSite = require("../test-support/build-site");
const { getPathMd5Id, resolveMdLink, parseWikiLeaf } = require("../renderWikiMenu");
const { convertPathToMd5Key } = require("../get-md-git-times");
const { selectHomeFile } = require("../wiki-data");

test("homepage selection excludes agent instructions and supports an explicit root entry", () => {
  const files = ["AGENTS.md", "CLAUDE.md", "Home.page.md", "README.md"];
  assert.equal(selectHomeFile(files), "README.md");
  assert.equal(selectHomeFile(files, "Home.page.md"), "Home.page.md");
  assert.throws(() => selectHomeFile(files, "missing.md"));
});

test("Git date keys agree with article routes even with a nested blog directory", () => {
  assert.equal(convertPathToMd5Key("docs/blog/版本.v1.2.md"), getPathMd5Id("/blog/docs/blog/版本.v1.2.md"));
});

test("wiki output keeps duplicate names, nested paths, SEO and injected data correct", (t) => {
  const specialTitle = '引号 "、反引号 `、${globalThis.changed=true} </script>';
  const root = buildSite(t, {
    "Home.page.md": '<img src="/background.webp">\n\n中文首页简介 & 欢迎。\n',
    "AGENTS.md": 'Do not publish these instructions.\n',
    "我的随笔/介绍.md": `---\nnav: essays\nnavTitle: 我的随笔\ntitle: ${specialTitle}\n---\n随笔内容。\n`,
    "生活娱乐/介绍.md": '---\nnav: life\nnavTitle: 生活娱乐\n---\n生活介绍。\n\n参考 [随笔](/blog/我的随笔/介绍.md#段落)、[相对](../我的随笔/介绍.md)、[外链](https://example.com/README.md)\n',
    "生活娱乐/子目录/介绍.md": '---\nnav: life\n---\n子目录文章。\n',
    "生活娱乐/介绍/第二篇.md": '---\nnav: life\n---\n同名目录的文章。\n',
    "生活娱乐/结构:路由.md": '---\nnav: life\n---\n带冒号的标题。\n',
    "技术/版本.v1.2.md": '版本介绍。\n',
    "技术/404.md": '正常标题为 404 的文章。\n',
    "生活娱乐:2026/子目录/测试.md": '---\nnav: life\n---\n目录名称含冒号和数字。\n',
    "root-life.md": '---\nnav: life\n---\n根目录生活文章。\n',
    "root-essay.md": '---\nnav: essays\n---\n根目录随笔。\n',
    "保留/constructor.md": '---\nnav: constructor\nnavTitle: 构造\n---\n构造文章。\n',
    "保留/prototype.md": '---\nnav: __proto__\nnavTitle: 原型\n---\n原型文章。\n',
  }, { basename: "/zh/", cname: "example.com", lang: "", title: "测试博客", home: "Home.page.md" });
  const read = (nav, source) => fs.readFileSync(path.join(root, nav, getPathMd5Id(`/blog/${source}`), "index.html"), "utf8");
  const globals = html => {
    const scope = { window: {} };
    vm.runInNewContext(html.match(/<script id="wiki-page-bootstrap">([\s\S]*?)<\/script>/)[1], scope);
    assert.equal(scope.changed, undefined);
    return scope.window;
  };
  const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const state = globals(home);
  assert.equal(state.__basename, "/zh");
  assert.equal(state.__homeId, getPathMd5Id("/blog/Home.page.md"));
  assert.doesNotMatch(state.__wiki, /AGENTS/);
  assert.equal(typeof state.__navFirst.constructor, "string");
  assert.equal(Object.hasOwn(state.__navTitles, "__proto__"), true);
  assert.equal(state.__navTitles.__proto__, "原型");
  assert.match(home, /<title>测试博客<\/title>/);
  assert.match(home, /<meta name="description" content="中文首页简介 &amp; 欢迎。">/);
  assert.match(home, /<link rel="canonical" href="https:\/\/example.com\/zh\/">/);
  assert.match(read("posts", "Home.page.md"), /<link rel="canonical" href="https:\/\/example.com\/zh\/">/);
  assert.doesNotMatch(home, /class="ssr-div-name[^"]*"[^>]*>[^<]*:\d/);
  const essay = read("essays", "我的随笔/介绍.md");
  assert.equal(globals(essay).__title, specialTitle);
  assert.match(essay, /引号 &quot;/);
  const life = read("life", "生活娱乐/子目录/介绍.md");
  const menu = life.match(/<aside class="ssr-wiki-menu">([\s\S]*?)<\/aside>/)[1];
  assert.ok(menu.includes(`/zh/life/${getPathMd5Id("/blog/生活娱乐/介绍.md")}/`));
  assert.ok(menu.includes(`/zh/life/${getPathMd5Id("/blog/生活娱乐/子目录/介绍.md")}/`));
  assert.ok(menu.includes(`/zh/life/${getPathMd5Id("/blog/生活娱乐/结构:路由.md")}/`));
  assert.doesNotMatch(menu, /root-essay|\/essays\//);
  assert.match(menu, /root-life/);
  assert.match(read("essays", "root-essay.md"), /window\.__nav = "essays"/);
  assert.match(read("life", "root-life.md"), /window\.__nav = "life"/);
  assert.match(menu, /ssr-div-name[^>]*>\s*介绍/);
  assert.match(menu, /ssr-a-active/);
  assert.ok(state.__wiki.includes(`版本.v1.2:${getPathMd5Id("/blog/技术/版本.v1.2.md")}`));
  const body = decodeURIComponent(globals(read("life", "生活娱乐/介绍.md")).__blog);
  assert.ok(body.includes(`/zh/essays/${getPathMd5Id("/blog/我的随笔/介绍.md")}/#段落`));
  const leaves = [];
  const collectLeaves = node => node.children ? node.children.forEach(collectLeaves) : leaves.push(parseWikiLeaf(node.name));
  collectLeaves(parse(state.__wiki));
  const articlePages = leaves
    .map(leaf => fs.readFileSync(path.join(root, leaf.nav, leaf.href, "index.html"), "utf8"));
  const errorPage = fs.readFileSync(path.join(root, "404.html"), "utf8");
  for (const html of [home, errorPage, ...articlePages]) {
    const current = globals(html);
    assert.equal(JSON.stringify(current.__navFirst), JSON.stringify(state.__navFirst));
    for (const match of html.matchAll(/<a\b[^>]*href="(\/zh\/[^\"]*)"/g)) {
      const relative = decodeURIComponent(match[1].split(/[?#]/)[0]).slice("/zh/".length);
      assert.ok(fs.existsSync(path.join(root, relative, "index.html")), match[1]);
    }
    const sidebar = html.match(/<aside class="ssr-wiki-menu">([^]*?)<\/aside>/)[1];
    const selected = [...sidebar.matchAll(/class="ssr-a ssr-a-active"/g)].length;
    assert.equal(selected, current.__isArticle ? 1 : 0);
    assert.equal([...html.matchAll(/<link rel="canonical"/g)].length, current.__is404 ? 0 : 1);
    assert.equal([...html.matchAll(/<meta name="description"/g)].length, 1);
  }
  const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
  assert.match(sitemap, /<loc>https:\/\/example.com\/zh\/<\/loc>/);
  assert.ok(sitemap.includes(`/zh/life/${getPathMd5Id("/blog/生活娱乐/子目录/介绍.md")}/`));
  assert.doesNotMatch(sitemap, /posts-wiki-review|<lastmod>/);
  assert.ok(!sitemap.includes(`/posts/${state.__homeId}/`));
  assert.equal(fs.readFileSync(path.join(root, "robots.txt"), "utf8"), "Sitemap: https://example.com/zh/sitemap.xml");
  const notFound = fs.readFileSync(path.join(root, "404.html"), "utf8");
  assert.equal(globals(notFound).__is404, true);
  assert.match(notFound, /name="robots" content="noindex,follow"/);
  assert.doesNotMatch(notFound, /rel="canonical"/);
  assert.equal(globals(read("posts", "技术/404.md")).__is404, false);
});

test("markdown source links resolve inline, in lists and in references without rewriting code", () => {
  const source = "- 参考 [文章](/blog/目录/文章.md?plain#段落)\n[id]: </blog/目录/文章.md>\n<a href=\"/blog/目录/文章.md\">查看</a>\n```md\n[示例](/blog/目录/文章.md)\n```\n`[代码](/blog/目录/文章.md)`";
  const id = getPathMd5Id("/blog/目录/文章.md");
  const output = resolveMdLink(source, "/zh", { "目录/文章.md": "life" });
  assert.ok(output.includes(`- 参考 [文章](/zh/life/${id}/?plain#段落)`));
  assert.ok(output.includes(`[id]: </zh/life/${id}/>`));
  assert.ok(output.includes(`href="/zh/life/${id}/"`));
  assert.ok(output.includes("```md\n[示例](/blog/目录/文章.md)\n```"));
  assert.ok(output.includes("`[代码](/blog/目录/文章.md)`"));
  const relative = resolveMdLink('参考 [文章](../目录/文章.md#段落) 和 [外链](https://example.com/README.md)', "/zh", { "目录/文章.md": "life" }, "其他/当前.md");
  assert.ok(relative.includes(`[文章](/zh/life/${id}/#段落)`));
  assert.ok(relative.includes("https://example.com/README.md"));
});
