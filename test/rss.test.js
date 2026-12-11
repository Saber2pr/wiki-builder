const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createRss } = require("../rss");
const { getPathMd5Id } = require("../renderWikiMenu");
const buildSite = require("../test-support/build-site");

const create = items => createRss({
  base: "https://example.com/zh", title: '中文 & <博客> "标题"', description: "站点简介",
  language: "zh-CN", items,
});

test("RSS escapes XML, keeps Unicode and safely encodes plain summaries as HTML", () => {
  const feed = create([{
    path: "/测试/123/", title: "中文 🐱\u0000\ud800 & <标题>",
    description: '<img src=x onerror=alert(1)> & ]]> 示例', category: "生活 & 娱乐",
    published: "2020-01-02T03:04:05+08:00", modified: "2022-03-04T05:06:07+08:00",
  }]);
  assert.match(feed, /<rss version="2.0"/);
  assert.match(feed, /<title>中文 🐱 &amp; &lt;标题&gt;<\/title>/);
  assert.match(feed, /<category>生活 &amp; 娱乐<\/category>/);
  assert.match(feed, /<description>&amp;lt;img src=x onerror=alert\(1\)&amp;gt; &amp;amp; \]\]&amp;gt; 示例<\/description>/);
  assert.doesNotMatch(feed, /\u0000|\ud800|<img/);
  assert.match(feed, /<link>https:\/\/example.com\/zh\/%E6%B5%8B%E8%AF%95\/123\/<\/link>/);
  assert.match(feed, /<pubDate>Wed, 01 Jan 2020 19:04:05 GMT<\/pubDate>/);
  assert.match(feed, /<lastBuildDate>Thu, 03 Mar 2022 21:06:07 GMT<\/lastBuildDate>/);
  assert.match(feed, /<atom:link href="https:\/\/example.com\/zh\/feed.xml" rel="self"/);
});

test("RSS selects 50 latest publications with modification fallback and deterministic ties", () => {
  const items = Array.from({ length: 55 }, (_, index) => ({
    path: `/posts/${index}/`, title: `Article ${index}`, description: "Summary", category: "posts",
    published: new Date(Date.UTC(2020, 0, index + 1)).toISOString(),
    modified: "2025-01-01T00:00:00Z",
  }));
  const feed = create(items.reverse());
  assert.equal((feed.match(/<item>/g) || []).length, 50);
  assert.match(feed, /<item>\s*<title>Article 54<\/title>/);
  assert.doesNotMatch(feed, /<title>Article [0-4]<\/title>/);
  assert.equal(feed, create(items.reverse()));
  const fallback = create([
    { path: "/c/", title: "Undated" },
    { path: "/b/", title: "Recent change", modified: "2024-01-01" },
    { path: "/a/", title: "Old publication", published: "2020-01-01", modified: "2025-01-01" },
  ]);
  assert.ok(fallback.indexOf("Recent change") < fallback.indexOf("Old publication"));
  assert.ok(fallback.indexOf("Old publication") < fallback.indexOf("Undated"));
});

test("RSS omits missing and invalid dates and never uses build time as publication", () => {
  for (const value of [undefined, null, "", "bad date"]) {
    const feed = create([{ path: "/a/", title: "No date", published: value, modified: value }]);
    assert.doesNotMatch(feed, /pubDate|lastBuildDate|Invalid Date/);
  }
  assert.match(create([{ path: "/epoch/", title: "Epoch", published: "1970-01-01T00:00:00Z" }]),
    /Thu, 01 Jan 1970 00:00:00 GMT/);
  assert.doesNotMatch(create([]), /<item>|Invalid Date|lastBuildDate/);
});

test("builder generates both feed names, excludes home/instructions and advertises canonical feed", t => {
  const files = {
    "Home.md": "---\ntitle: 中文博客\n---\n首页简介",
    "AGENTS.md": "Internal instructions",
    "目录/文章.md": "---\nnav: 测试\nnavTitle: 我的随笔\ntitle: 标题 & 示例\ndescription: 摘要 <标签>\n---\n正文内容",
    "404.md": "这是一篇真实文章",
  };
  const root = buildSite(t, files, { cname: "example.com", basename: "/zh/", home: "Home.md" });
  const feed = fs.readFileSync(path.join(root, "feed.xml"), "utf8");
  assert.equal(feed, fs.readFileSync(path.join(root, "rss.xml"), "utf8"));
  assert.equal((feed.match(/<item>/g) || []).length, 2);
  assert.match(feed, /<title>中文博客<\/title>/);
  assert.match(feed, /<category>我的随笔<\/category>/);
  assert.match(feed, /<language>zh<\/language>/);
  assert.doesNotMatch(feed, /Internal instructions|<title>Home<\/title>|<link>[^<]*404\.html/);
  const id = getPathMd5Id("/blog/目录/文章.md");
  const url = encodeURI(`https://example.com/zh/测试/${id}/`);
  assert.ok(feed.includes(`<guid isPermaLink="true">${url}</guid>`));
  for (const name of ["index.html", "404.html", `测试/${id}/index.html`]) {
    const html = fs.readFileSync(path.join(root, name), "utf8");
    assert.match(html, /<link rel="alternate" type="application\/rss\+xml" title="中文博客" href="https:\/\/example.com\/zh\/feed.xml">/);
  }
  const noDomain = buildSite(t, { "Home.md": "首页" }, { home: "Home.md" });
  assert.equal(fs.existsSync(path.join(noDomain, "feed.xml")), false);
  assert.equal(fs.existsSync(path.join(noDomain, "rss.xml")), false);
  assert.doesNotMatch(fs.readFileSync(path.join(noDomain, "index.html"), "utf8"), /application\/rss\+xml/);
});
