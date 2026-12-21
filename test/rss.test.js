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

const descriptionHtml = item => item.match(/<description>([^]*?)<\/description>/)[1]
  .replace(/&(lt|gt|quot|amp);/g, (_, name) => ({ lt: '<', gt: '>', quot: '"', amp: '&' })[name]);

test("rss false excludes only feed entries while preserving article routes, recent links and sitemap", t => {
  const root = buildSite(t, {
    "README.md": "Home",
    "excluded.md": "---\ntitle: Excluded\nrss: false\nnav: essays\n---\nExcluded content",
    "uppercase.md": "---\r\nRSS:  FALSE  \r\n---\r\nUppercase excluded content",
    "default.md": "Default content",
    "explicit.md": "---\nrss: true\n---\nExplicit content",
  }, { cname: "example.com", basename: "/zh", showRecentList: "true" });
  const feed = fs.readFileSync(path.join(root, "feed.xml"), "utf8");
  assert.equal(feed, fs.readFileSync(path.join(root, "rss.xml"), "utf8"));
  assert.equal((feed.match(/<item>/g) || []).length, 2);
  assert.doesNotMatch(feed, /Excluded content|Uppercase excluded content/);
  assert.match(feed, /Default content/);
  assert.match(feed, /Explicit content/);
  for (const [file, nav] of [["excluded.md", "essays"], ["uppercase.md", "posts"]]) {
    const id = getPathMd5Id(`/blog/${file}`);
    const route = `/zh/${nav}/${id}/`;
    assert.equal(fs.existsSync(path.join(root, nav, id, "index.html")), true);
    assert.ok(fs.readFileSync(path.join(root, "index.html"), "utf8").includes(`href="${route}"`));
    assert.ok(fs.readFileSync(path.join(root, "sitemap.xml"), "utf8").includes(route));
    assert.doesNotMatch(feed, new RegExp(id));
  }
});

test("RSS opt-outs do not consume the 50-entry limit and may leave an empty feed", t => {
  const files = { "README.md": "Home" };
  for (let n = 0; n < 50; n++) files[`included-${n}.md`] = `Visible article ${n}`;
  for (let n = 0; n < 3; n++) files[`excluded-${n}.md`] = "---\nrss: false\n---\nExcluded content";
  const root = buildSite(t, files, { cname: "example.com" });
  const feed = fs.readFileSync(path.join(root, "rss.xml"), "utf8");
  assert.equal((feed.match(/<item>/g) || []).length, 50);
  assert.doesNotMatch(feed, /Excluded content/);
  for (let n = 0; n < 50; n++) assert.ok(feed.includes(`<title>included-${n}</title>`));
  const empty = buildSite(t, { "README.md": "Home", "excluded.md": "---\nrss: false\n---\nContent" }, { cname: "example.com" });
  const emptyFeed = fs.readFileSync(path.join(empty, "rss.xml"), "utf8");
  assert.match(emptyFeed, /<channel>/);
  assert.doesNotMatch(emptyFeed, /<item>|lastBuildDate/);
  assert.equal(emptyFeed, fs.readFileSync(path.join(empty, "feed.xml"), "utf8"));
});

test("RSS full HTML preserves formatting while removing executable markup and resolving URLs", () => {
  const feed = create([{
    path: "/posts/123/", title: "Full article",
    html: '<h2 id="section">正文</h2><p><strong>加粗</strong> &amp; 字符</p>'
      + '<script>alert(1)</script><style>body{display:none}</style><iframe src="https://evil.example"></iframe>'
      + '<img src="/zh/image.png" onerror="alert(1)"><a href="javascript:alert(1)" onclick="bad()">bad</a>'
      + '<video poster="javascript:alert(1)" controls></video>'
      + '<a href="#section">标题</a><a href="//cdn.example/a?x=1&amp;y=2">外链</a>'
      + '<pre><code>&lt;img src="example"&gt;</code></pre>',
  }]);
  const html = descriptionHtml(feed.match(/<item>[^]*?<\/item>/)[0]);
  assert.match(html, /<h2 id="section">正文<\/h2>/);
  assert.match(html, /<strong>加粗<\/strong>/);
  assert.match(html, /src="https:\/\/example.com\/zh\/image.png"/);
  assert.match(html, /href="https:\/\/example.com\/zh\/posts\/123\/#section"/);
  assert.match(html, /href="https:\/\/cdn.example\/a\?x=1&amp;y=2"/);
  assert.match(html, /<code>&lt;img src="example"&gt;<\/code>/);
  assert.doesNotMatch(html, /<script|<style|<iframe|onerror|onclick|javascript:|display:none/);
  assert.doesNotMatch(feed, /<h2|<img|<script/); // HTML is XML-escaped once in the feed.
});

test("builder uses the complete Markdown body in RSS, with absolute article and asset URLs", t => {
  const tail = "这是文章末尾，不应被截断。";
  const body = '## 文章标题\n\n' + '很长的中文段落。'.repeat(80) + '\n\n'
    + '**重点** [其他文章](../other.md) [章节](#section)\n\n'
    + '![图片](../images/pic.png)\n\n<img src="../images/pic.png" alt="原生图片">\n\n'
    + '> 引用内容\n\n- [x] 任务完成\n\n'
    + '| A | B |\n| --- | --- |\n| 1 | 2 |\n\n'
    + '```js\nconst example = "<img src=demo>";\n```\n\n' + tail;
  const root = buildSite(t, {
    "Home.md": "首页", "docs/post.md": "---\nnav: essays\ndescription: SEO短摘要\n---\n" + body,
    "other.md": "---\nnav: life\n---\n其他文章", "images/pic.png": "image fixture",
  }, { cname: "example.com", basename: "/zh", home: "Home.md" });
  const feed = fs.readFileSync(path.join(root, "feed.xml"), "utf8");
  assert.equal(feed, fs.readFileSync(path.join(root, "rss.xml"), "utf8"));
  const id = getPathMd5Id("/blog/docs/post.md");
  const item = Array.from(feed.matchAll(/<item>[^]*?<\/item>/g), m => m[0])
    .find(value => value.includes(`<link>https://example.com/zh/essays/${id}/</link>`));
  const html = descriptionHtml(item);
  assert.ok(html.includes(tail));
  assert.ok(html.length > 1000);
  assert.doesNotMatch(html, /SEO短摘要/);
  assert.match(html, /<h2 id="文章标题">文章标题<\/h2>/);
  assert.match(html, /<strong>重点<\/strong>/);
  assert.ok(html.includes(`href="https://example.com/zh/life/${getPathMd5Id('/blog/other.md')}/"`));
  assert.ok(html.includes(`href="https://example.com/zh/essays/${id}/#section"`));
  assert.equal((html.match(/src="https:\/\/example.com\/zh\/images\/pic.png"/g) || []).length, 2);
  assert.match(html, /<blockquote>/);
  assert.match(html, /<table>/);
  assert.match(html, /<input[^>]*checked/);
  assert.match(html, /<input[^>]*disabled/);
  assert.match(html, /<pre><code class="js language-js">/);
  const page = fs.readFileSync(path.join(root, `essays/${id}/index.html`), "utf8");
  assert.match(page, /<meta name="description" content="SEO短摘要">/);
});
