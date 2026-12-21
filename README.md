# wiki-builder

powered by saber2pr.github.io

```yml
name: Wiki Builder

on:
  workflow_dispatch:
  push:
    branches:
      - master

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4.1.1
        with:
          fetch-depth: 0 # fetch full history for docs update time show.
      - uses: Saber2pr/wiki-builder@master
```

1. live demo: [Saber2pr's Blog](https://saber2pr.top/)
2. live demo source: [saber2pr.github.io](https://github.com/Saber2pr/saber2pr.github.io)

## How to use

The examples track `master`; use a release containing these features if you prefer
a pinned version.

In the git repo, just write markdown files, and support tree directory level generation of side menu bars.

The homepage defaults to the root `README.md`, then the first root content
Markdown file. Set the Action's `home` input to select another root filename
(for example, `home: 妖梦博客.md`). `AGENTS.md` and `CLAUDE.md` are not used as
homepage/menu articles. Other root Markdown files are included as articles.

When CI is built, it will be compiled into HTML static files, which is SEO friendly.

### Client navigation

With the matching wiki template, ordinary links within the current blog switch
pages without reloading the document. The builder still emits complete HTML for
first visits, direct links and search engines. The shared header/footer remain
mounted while article content, navigation, metadata and language update.

Back/forward navigation restores scroll positions; fragments, search results,
mobile menus, fullscreen and RSS reading mode remain supported. External links,
modified clicks, downloads and language-site changes keep normal browser behavior.
Network failures, incompatible templates/configuration and custom articles that
require inline scripts or event handlers fall back to full page navigation.
Use `data-wiki-reload` on an anchor to explicitly request a full navigation.

### Navigation metadata

Add front matter at the start of a Markdown file:

```md
---
nav: tutorials
navTitle: 教程
order: 10
---
```

`nav` identifies the navigation group and URL path (for example, `/tutorials/.../`).
`navTitle` sets its menu label; when omitted or empty, the label falls back to `nav`.
Files with the same `nav` share one menu item. The first nonempty `navTitle` found
for that group is used across the site, so keep titles consistent within a group.
`order` controls top-level navigation-tab order: lower finite numbers appear first,
groups without `order` follow in alphabetical order, and equal values fall back to
alphabetical nav-key order. If several files in one group set `order`, the lowest
finite value wins. The home `posts` entry always remains first and ignores `order`.
Without `nav`, files keep the default `posts` behavior.
Numeric groups such as `nav: 2026` are supported with the updated wiki template.

Custom nav tabs omit a top-level directory whose name matches that tab's `nav`
or `navTitle`. For example, the `我的随笔` directory is omitted in a tab with
`nav: essays` and `navTitle: 我的随笔`, while its articles and nested subdirectories
are preserved. Other directory names and the default `posts` tree stay visible.
Subdirectories can be nested at multiple levels; each Markdown file must still
declare its own `nav`, since navigation metadata is not inherited from folders.

Custom labels require the wiki frontend template with `__navTitles` support.

### HTML language and article dates

Generated HTML separates the main content (`main` and `article`) from the header
navigation (`header`/`nav`) and article directory (`aside`/`nav`). Existing CSS
classes and article URLs are preserved. The corresponding wiki frontend update
also preserves these landmarks and article dates after React takes over.

Set `lang` in Markdown front matter to override the language for a page:

```md
---
lang: zh-CN
---
```

For the site default, set the Action's `lang` input (for example, `zh-CN` or `en`).
Without that input, the home Markdown's `lang` is used. Otherwise a `/zh` or `/en`
basename (including locale variants such as `/zh-Hant`) determines the language;
other paths default to `en`.

Article publication dates come from the first Git commit affecting the file,
following renames; modification dates come from the latest commit. The builder
outputs visible `time` elements, article date meta tags and `BlogPosting` JSON-LD.
Git dates are a fallback for publication history, not a record of when the page
first went live. Use `fetch-depth: 0` to supply full history. Shallow checkouts
omit the publication date, and files without history omit dates entirely.
The home page (including its article alias) and 404 page do not display article
dates or receive article date metadata. The home page's sitemap `lastmod` remains
available.

Page titles and summaries are emitted into the original HTML. When no description
is supplied, the builder derives plain text from Markdown instead of copying its
raw markup. With `cname`, pages receive canonical URLs and the sitemap/robots
links include `basename`; the home Markdown's article alias canonicalizes to the
site home. Generated 404 pages receive `noindex,follow` and no canonical URL.
The generated error page has no article ID or update timestamp, even when a
real root article named `404.md` exists.

### Article reading column

The page title, Markdown body and trailing publication dates share one
`.ssr-reading-column`: at most 1120px wide including 1rem padding on each side.
Only that common column is centered; the body does not independently shrink to
760px. The matching wiki frontend uses the same column and gutters, so their
horizontal positions stay aligned when React takes over. Desktop body text stays
18px with 1.8 line height; at 740px and below it stays 17px with 1.85 line height.

RSS fullwin removes the outer page margin and percentage-based width reduction;
the reading column alone limits line length. Manual fullwin uses the equivalent
layout in the wiki frontend. Keep both repositories' column rules in sync.

### RSS subscriptions

When `cname` is configured, every build automatically generates `feed.xml` and
`rss.xml` (the same RSS 2.0 content). For `cname: saber2pr.top` and `basename: /zh`,
readers can subscribe to `https://saber2pr.top/zh/feed.xml` or
`https://saber2pr.top/zh/rss.xml`. Generated HTML advertises the canonical
`feed.xml` URL with a `rel="alternate"` link. No wiki frontend update is needed.

The feed includes the latest 50 articles across all nav groups, with titles,
full HTML article bodies in each item's `description`, absolute article links
and category labels (`navTitle`, falling back to `nav`). The homepage and generated 404 page are excluded;
a real article named `404.md` remains included. RSS bodies render the complete
Markdown content (including headings, lists, tables, code blocks and images)
without the SEO summary's 160-character limit. Markdown `description` continues
to control the webpage's SEO summary and does not replace RSS article content.
Article links and image URLs are made absolute for feed readers. Scripts,
embedded iframes, event handlers and unsafe URLs are removed; interactive widgets
and website CSS/JavaScript are not included. The RSS item's HTML is XML-escaped
once so readers can render it directly.

Items are ordered by their first Git commit date, falling back to the latest
commit when publication is unknown; undated items follow in stable path order.
`pubDate` is omitted when the first commit is unknown, and `lastBuildDate` comes
from the selected articles' latest known dates. Use `fetch-depth: 0` for complete
publication history. Missing dates are never replaced with the build time.
Site title, description and language reuse existing site/home metadata.
Without `cname`, feeds and their discovery links are omitted because RSS needs
absolute site URLs. No additional Action inputs are required.

RSS item `link` and GUID use the original article URL, without an automatically
appended source parameter. Opening an article from a newly generated feed uses
the normal page view. Existing subscriptions retain the same item identity.

To exclude an article from both `rss.xml` and `feed.xml`, set `rss: false` in
its top front matter:

```md
---
title: My article
rss: false
---
Article content
```

Articles are included by default; `rss: true` also keeps them included. The
value `false` is case-insensitive. Excluded articles do not count toward the
50-item feed limit. This setting only controls feed inclusion: the article,
navigation, homepage recent list and sitemap remain available.

### Prerendered bottom links

The existing `buttomlinksUri` setting also supplies the static footer. If it
points to the site's own `links.json`, the builder first reads the current
repository's root `links.json` (query cache keys are ignored). Other HTTP(S)
endpoints are fetched once per build with a five-second timeout; fetch/JSON
failures warn and leave an empty link set without failing the build.

Category names and link labels are HTML-escaped, and unsafe URL schemes are
removed. The static footer uses wiki's two-column categories, copyright and
mobile layout. The same validated link snapshot and copyright year are injected
as `window.__bottomLinks` and `window.__copyrightYear`; the matching wiki frontend
uses them on its first render instead of fetching an initially empty footer.
The mobile static directory is collapsed behind an accessible native toggle so
it does not push the footer down by an extra screen before React takes over.
Fullwin initialization and footer takeover require the corresponding wiki
frontend update; older frontends retain their existing loading behavior.

Menus identify articles by complete source paths, so identically named files in
different directories remain separate. Known `/blog/...` links are rewritten to
the article's own nav path, including relative Markdown links, inline/list/reference
links and query/hash suffixes. External `.md` links retain their suffix in wiki
mode. The wiki runtime safely recovers exact legacy routes and offers choices
for ambiguous or partial matches; it does not redirect a missing URL to itself.
Exact recovery preserves query parameters and heading fragments. Heading IDs
remain stable after React renders the page, including Chinese headings; English
heading IDs retain their existing format. Source directories named `blog`,
`my-blog` or `root` are supported without a staging-directory conflict.
Known local images and attachments are resolved from their Markdown source
directory, including legacy `/blog/...` resource URLs. Their generated URLs
include `basename` and encode filenames; external URLs remain unchanged.
Direct fragment links are restored after React takes over, including lazy KaTeX
content. Directory labels containing colons are kept as literal directory names.

The generated menu is available as `wiki.txt`. The legacy `wiki` data file is
also written when it does not conflict with a source directory or `nav: wiki`.

Original HTML includes tables, task lists and strikethrough markup, matching
these GFM features in the client renderer. Markdown article destinations can
contain balanced or escaped parentheses.

404 recovery only treats a full route, full source path or title-only request
as exact. A matching title under a wrong parent remains a suggestion. Numeric
`blog` paths can represent either a nav route or a legacy source path; multiple
exact interpretations are offered as choices. Manual choices preserve the
original query/fragment and retain the 404 heading and explanation.

See [the integration review](docs/wiki-builder-review.md) for verified coverage
and hosting/type-check limitations.

## More config

```yml
- uses: actions/checkout@v4.1.1
  with:
    fetch-depth: 0
- uses: Saber2pr/wiki-builder@master
  with:
    lang: zh-CN # optional, default HTML language; Markdown lang overrides this
    showRecentList: true # optional, defaults to false; append recent 10 articles on the homepage
    cname: saber2pr.top # optional, your website cname
    gaId: G-XXX # optional, your google analytics gid 
    gaAdId: ca-pub-XXX # optional, your google adsense id
    gaAdsTxt: google.com, pub-xxx, DIRECT, xxx # optional, your google adsense txt
    gaAdsSlotHtml: <ins class="adsbygoogle"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script> # optional, your google adsense html
    iconUrl: //saber2pr.top/MyWeb/resource/image/saber2pr-top.ico # optional, your website icon
    headHtml: | # optional, trusted raw HTML inserted into every generated page's <head>
      <meta name="site-verification" content="token">
      <link rel="preconnect" href="https://example.com">
    giscusConfig: |
      {"repo":"owner/repo","repoId":"R_xxx","category":"Announcements","categoryId":"DIC_xxx","mapping":"pathname","strict":"0","reactionsEnabled":"1","emitMetadata":"0","inputPosition":"bottom","theme":"preferred_color_scheme","lang":"zh-CN","loading":"lazy"}
    i18nConfig: '[{"name":"English","key":"/"},{"name":"Chinese","key":"/zh"}]' # optional, your website i18n support
    title: MyBlog
    keywords: blog,js,html,css
    description: this is my blog
```

`headHtml` is inserted verbatim after the generated title, description,
canonical, RSS, robots and article-date tags, and before the built-in styles.
It applies to the home page, articles and generated 404 pages. Treat it as
trusted Action configuration: malformed or unsafe HTML can break the page.

`giscusConfig` is an optional JSON object for article-only comments. The loader
is placed after the article body and dates; the home page and 404 page never
receive a comments placeholder. `repo`, `repoId`, `category` and `categoryId`
are required. The remaining Giscus client options use the camelCase keys shown
above and are written as the corresponding `data-*` attributes in the browser.
The configuration is per Action invocation, so different documentation sites
can use different repositories/categories or omit it to disable comments.
See [Giscus comments](docs/giscus.md) for the complete configuration and
article-only behavior.

### Optional Cloudflare cache purge

`cloudflarePurge` defaults to `false`. Enable it for a custom domain behind
Cloudflare when this Action publishes to the repository's legacy `gh-pages`
Pages source:

```yml
permissions:
  contents: write
  actions: read

# Avoid older builds publishing over newer ones.
concurrency:
  group: wiki-builder-deploy
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 40
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: Saber2pr/wiki-builder@master
        with:
          cname: example.com
          basename: /zh # omit for the root site
          cloudflarePurge: true
          cloudflareZoneId: ${{ secrets.CF_ZONE_ID }}
          cloudflareApiToken: ${{ secrets.CF_API_TOKEN }}
```

The Action automatically adds a public build marker, pushes `gh-pages`, waits
for the matching **actual Pages deployment** to succeed, then verifies the new
build twice at the GitHub Pages origin before purging the entire Cloudflare
zone. It verifies the canonical public homepage twice after the purge. Build
completion or artifact upload alone never authorizes a purge. `github_token`
defaults to `github.token`; the workflow needs `actions: read` to inspect Pages
runs. Cloudflare credentials must come from repository Secrets and are never
included in generated HTML.

Once using a release containing this option, standalone purge workflows,
scripts and manually injected deployment markers can be removed. See
[Cloudflare configuration and migration](docs/cloudflare-cache.md) for limits,
failure behavior and migration details.

### Packaging the GitHub Action

Build from source with Node.js 22.12 or newer. Run `yarn package` before committing Action changes. This installs dependencies
from the lockfile, builds `dist/index.js` and runs `yarn test:dist`. The bundle test
copies only `dist/` into a temporary directory and executes a fixture build while
rejecting dependency resolution outside that directory (Node built-ins remain
available). It checks HTML, full RSS content and the static footer; Git and
release downloads are mocked, so this test does not deploy.

Do not use a successful bare `ncc build` as the release check: unresolved
dependencies can be left as external runtime requires. A JavaScript GitHub
Action must ship its runtime dependencies in dist; the caller's workflow does
not need to install `sanitize-html` or other Action internals.

### Publish with GitHub Actions

Run the **Release** workflow manually from the Actions page, or run
`yarn pub:action` (`gh workflow run release.yml --ref master`) while signed in to
GitHub CLI. The workflow always checks out master, builds on Node.js 22, packages the Action with the
lockfile and isolated dist test, then runs all regression tests and verifies the isolated dist on the declared Node.js 20 Action runtime. It increments
the patch version like `sa release`, commits the version and dist, atomically
pushes master plus the new annotated tag, and creates a GitHub Release with
generated notes. Releases are serialized and existing tags are never replaced.

This does not publish an npm package. Once the Release job succeeds, update the
consumer workflow's `uses: Saber2pr/wiki-builder@vX.Y.Z` to that tag. For paired
wiki frontend changes, complete wiki's manual **Build Wiki** workflow before
rebuilding the blogs. The existing local `yarn pub` command remains available.

### Reading performance

普通文章的静态正文供新版 wiki 直接复用，代码块的基础尺寸和字体与客户端保持一致，避免接管时先替换全文再高亮。公式和旧模板保留客户端异步渲染回退。图片处理不变。

配置 `gaId` 时先建立事件队列，页面 load 后在空闲时加载统计脚本。配置 `gaAdId` 时提供共享的 `window.__loadWikiAds()`，页面 load 和空闲后才发起广告脚本请求；显式广告位接近视口时可以调用它，Auto Ads 最迟会在 load 后 3 秒开始排队。浏览器调度、后台标签或网络可继续延后执行。显式广告位在静态页和 React 层均预留至少 280px；Auto Ads 的后续布局变化由广告服务控制。

`yarn test` 覆盖延迟、排队、请求复用、失败、配置转义和生成 HTML；`yarn package` 更新 dist 并执行隔离依赖测试。使用新 wiki 模板做浏览器链路回归：

```sh
WIKI_TEMPLATE_TAR=/absolute/path/to/wiki/build/wiki-release.tar.gz node scripts/verify-reading-browser.js
```

脚本需要本机安装 `agent-browser`，只启动临时本地站点和独立浏览器会话，结束后清理。检查移动端正文节点复用、表格、按视口高亮、复制、公式回退、nav、RSS 阅读模式与 404，不连接广告或统计服务。

前端首屏 JS 体积与稳定缓存指纹的对比记录见 [性能验证记录](docs/reading-performance.md)。本次不修改 CDN 缓存规则。

### Reading style

静态页面与 wiki 客户端同步标题、引用、行内代码、目录和深色配色，正文与图片保持原尺寸策略。CSS 位于 `reading-style.js`，对应 wiki 的 `src/style/wiki-article.less`。已有主题偏好在静态页绘制前读取；存储受限时安全回退。

跨仓库浏览器脚本同时检查引用块接管前后几何位置、首次跨越移动端断点时的列宽和深色引用配色。实现及验证见 [阅读样式记录](docs/reading-design.md)。

### Mermaid 图表

配套 wiki 模板支持 `mermaid` 围栏代码块，接近视口后才加载与绘图；builder 保留原始代码作为静态首屏、RSS 和无 JS 回退，不在构建时启动浏览器。静态代码区与客户端统一预留最小 200px，复杂图的实际高度在绘制后确定。

```sh
WIKI_TEMPLATE_TAR=/absolute/path/to/wiki/build/wiki-release.tar.gz node scripts/verify-mermaid-browser.js
```

此脚本验证普通页/离屏图不加载、流程/时序图、源码复制及切换、错误恢复、资源失败、主题、小屏与公式混排。实现及性能记录见 [Mermaid 按需渲染](docs/mermaid.md)。


### Fullscreen directory

普通桌面页面显示右侧目录，不再提供侧边折叠按钮。全屏和 RSS 阅读使用完整正文宽度并隐藏桌面目录；手机仍保留圆形目录开关。静态 HTML 与 React 接管后的布局一致，退出全屏后恢复普通目录。

```sh
WIKI_TEMPLATE_TAR=/absolute/path/to/wiki/build/wiki-release.tar.gz node scripts/verify-fullwin-menu-browser.js
```

该回归检查桌面开关已移除、全屏与 RSS 布局、退出状态恢复、移动端尺寸切换和静态 HTML 的移动端原生开关。整站样式与本地预览见 [阅读样式说明](docs/reading-preview.md)。


### Homepage recent articles

Set `showRecentList: true` in the Action's `with` section to append a recent-article list below the homepage Markdown. It is **disabled by default**; omit the input or set it to `false` to keep the original homepage. No Markdown placeholder is required.

The list takes the first 10 articles in the same order as RSS: publication date descending, modification date when publication is unknown, then route path for deterministic ties. It includes all nav groups and excludes the homepage and agent instruction files. Missing dates are placed last; there is no time-window filter. Fewer than 10 articles produce a shorter list; no articles produce no section. The heading follows the page language (`最近文章` / `Recent posts`).

Links use normal article routes with the configured basename, without `from=rss`. The feature works without `cname` even though RSS itself requires a domain. Both the root homepage and its article-route alias receive the list; article pages and generated 404 do not.

The builder writes the list into static HTML and the existing `window.__blog` payload. The wiki frontend reuses the original body DOM on ordinary pages, so the list does not wait for a network request or a second client-side append. The original homepage Markdown and SEO description remain unchanged. Math/legacy renderer fallbacks receive the expanded content as well.

The recent section follows the [design reference](DESIGN.md): a 20px medium heading, 16px article links, subtle separators and full-row touch targets. Links have no bullets or highlighted background; arrows provide a quiet affordance with an orange hover/focus accent. The same inline CSS covers static HTML, React takeover and the math fallback in both themes, using system fonts without additional requests. These styles are scoped to the generated recent section and do not restyle article Markdown or navigation.

Opt-in browser verification with the current wiki template:

```sh
WIKI_TEMPLATE_TAR=/absolute/path/to/wiki/build/wiki-release.tar.gz node scripts/verify-recent-list-browser.js
```

It checks the static list, original DOM identity and geometry through takeover on ordinary pages, continuously present items on painted frames (including math fallback), computed styles in both themes, long-title wrapping at desktop/mobile widths and normal article navigation. Set `WIKI_REVIEW_SCREENSHOTS=/absolute/output/path` to save preview screenshots.
