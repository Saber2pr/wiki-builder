const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { resolvePageLanguage } = require("../page-metadata");
const { getCommitDates } = require("../get-md-git-times");
const { getPathMd5Id } = require("../renderWikiMenu");

test("page language respects overrides and recognizes Chinese site paths", () => {
  assert.equal(resolvePageLanguage("ja", "zh-CN", "/zh"), "ja");
  assert.equal(resolvePageLanguage("", "zh-cn", "/en"), "zh-CN");
  assert.equal(resolvePageLanguage("", "", "/zh/"), "zh");
  assert.equal(resolvePageLanguage("", "", "/zh-Hant"), "zh-Hant");
  assert.equal(resolvePageLanguage("", "", "/en"), "en");
  assert.equal(resolvePageLanguage('bad"lang', "", "/zh"), "zh");
  assert.equal(resolvePageLanguage("", "", "/weekly"), "en");
});

test("generated HTML separates landmarks and publishes real Git dates", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wiki-semantic-html-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 20 }));
  const repo = path.join(root, "repo");
  fs.mkdirSync(repo);
  const git = (args, cwd = repo, env = {}) => execFileSync("git", args, {
    cwd, env: { ...process.env, ...env }, encoding: "utf8", stdio: "pipe",
  });
  git(["init", "-q"]);
  git(["config", "user.name", "Test"]);
  git(["config", "user.email", "test@example.com"]);
  fs.mkdirSync(path.join(repo, "docs"));
  fs.writeFileSync(path.join(repo, "Home.md"), "Welcome\n");
  fs.writeFileSync(path.join(repo, "404.md"), "这是一篇真实文章，不是错误页。\n");
  fs.writeFileSync(path.join(repo, "docs/旧标题.md"), "## 正文\n中文内容\n");
  fs.writeFileSync(path.join(repo, "docs/english.md"), "---\nlang: en-GB\ntitle: API\n---\nEnglish content\n");
  const commit = (message, date) => {
    git(["add", "."]);
    git(["commit", "-qm", message], repo, { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
  };
  const published = "2020-01-02T03:04:05+08:00";
  const modified = "2022-03-04T05:06:07+08:00";
  commit("publish", published);
  fs.appendFileSync(path.join(repo, "docs/旧标题.md"), "更新的段落\n");
  commit("update", "2021-02-03T04:05:06+08:00");
  git(["mv", "docs/旧标题.md", "docs/新标题.md"]);
  commit("rename", modified);
  assert.deepEqual(getCommitDates(path.join(repo, "docs/新标题.md")), { published, modified });

  // A shallow checkout cannot establish the first commit; never invent a publication date.
  const shallow = path.join(root, "shallow");
  git(["clone", "-q", "--depth", "1", `file://${repo}`, shallow]);
  assert.deepEqual(getCommitDates(path.join(shallow, "docs/新标题.md")), { published: null, modified });
  fs.writeFileSync(path.join(repo, "docs/untracked.md"), "No history\n");

  const result = spawnSync(process.execPath, ["-e", `
    const fs = require('node:fs');
    const cp = require('node:child_process');
    const exec = cp.execSync;
    cp.execSync = (command, options) => {
      if (command.startsWith('git ')) return Buffer.from('');
      if (command.startsWith('curl ')) {
        if (process.env.WIKI_TEMPLATE_TAR) {
          fs.copyFileSync(process.env.WIKI_TEMPLATE_TAR, 'wiki-release.tar.gz');
          return Buffer.from('');
        }
        fs.mkdirSync('release');
        fs.writeFileSync('release/index.html', '<html lang="en" data-template="kept"><head><title>saber2prの窝</title></head><body><div id="root"></div></body></html>');
        return Buffer.from('');
      }
      if (command.startsWith('tar ') && !process.env.WIKI_TEMPLATE_TAR) return Buffer.from('');
      return exec(command, options);
    };
    require(${JSON.stringify(process.env.WIKI_BUILDER_ENTRY || path.resolve(__dirname, "../index.js"))});
  `], { cwd: repo, env: {
    ...process.env,
    INPUT_BASENAME: "/zh",
    INPUT_LANG: "",
    INPUT_HOME: "Home.md",
    INPUT_CNAME: "example.com",
    INPUT_HEADHTML: '<meta name="source-head-slot" content="trusted">\n<link rel="preconnect" href="https://example.com">',
    INPUT_GISCUSCONFIG: JSON.stringify({
      repo: "Saber2pr/zh",
      repoId: "R_kgDOLX-bCA",
      category: "Announcements",
      categoryId: "DIC_kwDOLX-bCM4DNWZb",
    }),
  }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const readPage = name => fs.readFileSync(path.join(repo, "posts", getPathMd5Id(`/blog/docs/${name}.md`), "index.html"), "utf8");
  const article = readPage("新标题");
  assert.match(article, /<html\b[^>]* lang="zh">/);
  if (!process.env.WIKI_TEMPLATE_TAR) assert.match(article, /data-template="kept"/);
  assert.match(article, /<header class="ssr-topheader"><nav aria-label="主导航">/);
  const header = article.match(/<header class="ssr-topheader">([^]*?)<\/header>/)[1];
  assert.match(header, /<details class="ssr-nav-drawer">/);
  assert.doesNotMatch(header, /<details[^>]*\bopen\b/);
  assert.match(header, /<summary class="ssr-nav-toggle" aria-label="切换导航">/);
  assert.ok(header.indexOf('<summary') < header.indexOf('href="/zh/"'));
  assert.match(header, /class="ssr-nav-panel">[^]*?href="\/zh\/"/);
  assert.match(article, /@media screen and \(max-width: 790px\)/);
  assert.match(article, /scroll-padding-bottom: calc\(16px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(article, /\.ssr-reading-column\s*\{[^}]*max-width: 1120px;[^}]*margin: 0 auto;[^}]*padding: 0 1rem;/s);
  assert.match(article, /\.ssr-content-main\s*\{[^}]*max-width: none;[^}]*font-size: 18px;[^}]*line-height: 1\.8;[^}]*margin: 1rem 0;[^}]*padding: 0;/s);
  assert.match(article, /\.ssr-content-main > p\s*\{[^}]*margin: 0 0 1em;/s);
  assert.match(article, /\.ssr-content-dates\s*\{[^}]*margin:\s*1\.5rem 0 0\.75rem;[^}]*color:\s*#74808b;/s);
  assert.match(article, /\.ssr-footer\s*\{[^}]*margin-top:\s*0;/s);
  assert.doesNotMatch(article, /\.ssr-footer\s*\{[^}]*margin-top:\s*[1-9]/);
  assert.match(article, /\.ssr-wiki\s*\{\s*padding-bottom:\s*4rem;/);
  assert.match(article, /\.ssr-wiki\s*\{\s*padding-bottom:\s*2rem;/);
  assert.match(article, /@media screen and \(max-width: 740px\)[\s\S]*?\.ssr-content-main\s*\{[^}]*max-width: none;[^}]*line-height: 1\.85;[^}]*font-size: 17px;/);
  assert.match(readPage("english"), /aria-label="Toggle navigation"/);
  assert.match(article, /<main class="ssr-wiki-content">\s*<article class="ssr-reading-column" aria-labelledby="ssr-page-title">/);
  assert.ok(
    article.indexOf('id="ssr-page-title"') <
    article.indexOf('<div class="ssr-content-main">') &&
    article.indexOf('<div class="ssr-content-main">') <
    article.indexOf('<p class="ssr-content-dates">'),
  );
  assert.ok(
    article.indexOf('<p class="ssr-content-dates">') <
    article.indexOf('class="ssr-giscus"'),
  );
  assert.match(article, /<\/article>\s*<\/main>\s*<aside class="ssr-wiki-menu">\s*<input[^>]*>\s*<label[^>]*>[^<]*<\/label>\s*<nav aria-label="文章目录"/);
  assert.match(article, new RegExp(`<time datetime="${published.replaceAll("+", "\\+")}">2020-01-02</time>`));
  assert.ok(article.includes(`window.__updateTime = "${Date.parse(modified) / 1000}"`));
  assert.match(article, /<meta property="article:published_time" content="2020-01-02T03:04:05\+08:00">/);
  assert.ok(article.includes(`window.__publishedTime = "${published}"`));
  assert.ok(article.includes(`window.__modifiedTime = "${modified}"`));
  assert.match(article, /window\.__isArticle = true/);
  const schema = JSON.parse(article.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema.datePublished, published);
  assert.equal(schema.dateModified, modified);
  assert.equal(schema.inLanguage, "zh");
  const feed = fs.readFileSync(path.join(repo, "feed.xml"), "utf8");
  const feedItems = Array.from(feed.matchAll(/<item>[^]*?<\/item>/g), match => match[0]);
  const itemFor = name => feedItems.find(item => item.includes(`<link>https://example.com/zh/posts/${getPathMd5Id(`/blog/docs/${name}.md`)}/?from=rss</link>`));
  assert.match(itemFor("新标题"), /<pubDate>Wed, 01 Jan 2020 19:04:05 GMT<\/pubDate>/);
  assert.match(feed, /<lastBuildDate>Thu, 03 Mar 2022 21:06:07 GMT<\/lastBuildDate>/);
  const untrackedItem = itemFor("untracked");
  assert.ok(untrackedItem);
  assert.doesNotMatch(untrackedItem, /pubDate/);
  assert.match(readPage("english"), /lang="en-GB"/);
  assert.match(readPage("english"), /window\.__title = "API"/);
  assert.doesNotMatch(readPage("untracked"), /article:published_time|datetime=|application\/ld\+json/);
  for (const html of [
    article,
    readPage("english"),
    fs.readFileSync(path.join(repo, "index.html"), "utf8"),
    fs.readFileSync(path.join(repo, "404.html"), "utf8"),
  ]) {
    assert.equal((html.match(/<meta name="source-head-slot" content="trusted">/g) || []).length, 1);
    assert.equal((html.match(/<link rel="preconnect" href="https:\/\/example.com">/g) || []).length, 1);
  }
  for (const name of ["index.html", "404.html"]) {
    const html = fs.readFileSync(path.join(repo, name), "utf8");
    assert.doesNotMatch(html, /class="ssr-giscus"/);
    assert.match(html, /lang="zh"/);
    assert.match(html, /<main /);
    assert.doesNotMatch(html, /<article\b|article:published_time|datetime=|application\/ld\+json/);
    assert.match(html, /window\.__updateTime = ""/);
  }
  const errorPage = fs.readFileSync(path.join(repo, "404.html"), "utf8");
  assert.match(errorPage, /window\.__updateTime = ""/);
  assert.doesNotMatch(errorPage.match(/<aside\b[^]*?<\/aside>/)[0], /class="ssr-a ssr-a-active"/);
  const real404 = fs.readFileSync(path.join(repo, "posts", getPathMd5Id("/blog/404.md"), "index.html"), "utf8");
  assert.match(real404, /window\.__is404 = false/);
  assert.match(real404, /window\.__isArticle = true/);
  assert.ok(real404.includes(`window.__publishedTime = "${published}"`));
  assert.match(real404, /class="ssr-a ssr-a-active"/);
  const homeAlias = fs.readFileSync(path.join(repo, "posts", getPathMd5Id("/blog/Home.md"), "index.html"), "utf8");
  assert.match(homeAlias, /window\.__isArticle = false/);
  assert.match(homeAlias, /window\.__updateTime = ""/);
  const sitemap = fs.readFileSync(path.join(repo, "sitemap.xml"), "utf8");
  assert.ok(sitemap.includes(`<loc>https://example.com/zh/</loc><lastmod>${published}</lastmod>`));
});
