const { execSync } = require("child_process");
const fs = require("fs-extra");
const path = require("path");
const showdown = require("showdown");
const core = require("@actions/core");
const { createSitemap } = require("./sitemap");
const { createRss } = require("./rss");
const { selectRecentArticles, renderRecentList } = require("./recent-articles");
const { readingStyle } = require("./reading-style");
const { renderThirdPartyBootstrap } = require("./deferred-third-parties");
const { prepareTemplateStyles } = require("./template-styles");
const { loadBottomLinks, renderBottomLinks, bottomLinksStyle } = require("./bottom-links");
const {
  renderWikiMenu,
  getPathMd5Id,
  resolveMdLink,
  md5,
  createHtml404,
  parseTitle,
} = require("./renderWikiMenu");
const { createMdGitDatesJson } = require("./get-md-git-times");
const { parseMdMeta, sanitizeNav, escapeHtml } = require("./parseMdMeta");
const { resolvePageLanguage } = require("./page-metadata");
const { createCloudflareConfig, withDeploymentMarker, purgeCloudflareAfterPages } = require("./cloudflare-cache");
const { buildWikiMenu, scriptJSON, normalizeBasename, plainDescription, isContentMarkdown, selectHomeFile, collectMarkdownFiles, renderMarkdown, parseWikiLeaf } = require("./wiki-data");

const converter = new showdown.Converter({ tables: true, tasklists: true, strikethrough: true });

const getMdName = (mdFileName = "") => mdFileName.replace(/\.md$/, "");
const trimSlash = (value = "") => value.replace(/\/+$/, "");
const normalizeTextForLlms = (value = "") =>
  String(value).replace(/\s+/g, " ").trim();
const GISCUS_DEFAULTS = {
  mapping: "pathname",
  strict: "0",
  reactionsEnabled: "1",
  emitMetadata: "0",
  inputPosition: "bottom",
  theme: "preferred_color_scheme",
  lang: "zh-CN",
  loading: "lazy",
};
const GISCUS_REQUIRED = ["repo", "repoId", "category", "categoryId"];
const GISCUS_FIELDS = [...GISCUS_REQUIRED, ...Object.keys(GISCUS_DEFAULTS)];
const parseGiscusConfig = (raw = "") => {
  const value = String(raw).trim();
  if (!value) return null;
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("giscusConfig must be valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("giscusConfig must be a JSON object");
  }
  for (const field of GISCUS_REQUIRED) {
    if (!String(parsed[field] ?? "").trim()) {
      throw new Error(`giscusConfig.${field} is required`);
    }
  }
  return Object.fromEntries(GISCUS_FIELDS.map(field => [
    field,
    String(parsed[field] ?? GISCUS_DEFAULTS[field] ?? "").trim(),
  ]));
};
const renderGiscusPlaceholder = (config, chinese) => config
  ? `<section class="ssr-giscus" aria-label="${chinese ? "评论" : "Comments"}"><div class="ssr-giscus-host" data-giscus-host></div></section>`
  : "";
const buildNavList = (navSet, navOrders = {}) => {
  const getOrder = (nav) => Number.isFinite(navOrders[nav]) ? navOrders[nav] : Infinity;
  return [...navSet]
    .filter((item) => item && item !== "posts")
    .sort((a, b) => {
      const orderA = getOrder(a);
      const orderB = getOrder(b);
      if (orderA !== orderB) return orderA < orderB ? -1 : 1;
      return a < b ? -1 : a > b ? 1 : 0;
    });
};

async function main() {
  const basename = normalizeBasename(core.getInput("basename"));
  const siteLanguage = core.getInput("lang");
  const cname = core.getInput("cname");
  const showRecentList = core.getInput("showRecentList").toLowerCase() === "true";
  const gaId = core.getInput("gaId");
  const gaAdId = core.getInput("gaAdId");
  const gaAdsTxt = core.getInput("gaAdsTxt");
  const gaAdsSlotHtml = core.getInput("gaAdsSlotHtml");
  const iconUrl = core.getInput("iconUrl");
  const cloudflareInputs = {
    enabled: core.getInput("cloudflarePurge"),
    zoneId: core.getInput("cloudflareZoneId"),
    apiToken: core.getInput("cloudflareApiToken"),
    githubToken: core.getInput("github_token"),
    cname, basename,
  };
  for (const value of new Set([cloudflareInputs.zoneId, cloudflareInputs.apiToken, cloudflareInputs.githubToken].flatMap(value => [value, value.trim()]).filter(Boolean))) {
    core.setSecret(value);
  }
  const cloudflareConfig = createCloudflareConfig(cloudflareInputs);
  const headHtml = withDeploymentMarker(core.getInput("headHtml"), cloudflareConfig);
  const backgroundImage = core.getInput("backgroundImage");
  const i18nConfig = core.getInput("i18nConfig");
  const expandAllMenu = core.getInput("expandAllMenu");
  const ignoreCnameFile = core.getInput("ignoreCnameFile");
  const buttomlinksUri = core.getInput("buttomlinksUri");
  const copyrightName = core.getInput("copyrightName");
  const giscusConfig = parseGiscusConfig(core.getInput("giscusConfig"));

  // seo
  const params_title = core.getInput("title");
  const params_keywords = core.getInput("keywords");
  const params_description = core.getInput("description");
  const headHtmlMarkup = headHtml.trim() ? `\n    ${headHtml.trim()}` : "";

  let timeMap = {};
  try {
    timeMap = createMdGitDatesJson(process.cwd());
  } catch (error) {
    console.log(error);
  }

  // config
  execSync("git config user.name github-actions");
  execSync("git config user.email github-actions@github.com");

  // get home md
  const rootFiles = await fs.readdir(process.cwd());
  const homeFile = selectHomeFile(rootFiles, core.getInput("home"));
  const appName = getMdName(homeFile);
  const homeRaw = await fs.readFile(`./${homeFile}`, "utf-8");
  const { meta: homeMeta, body: homeBody } = parseMdMeta(homeRaw);

  // Snapshot original Markdown before writing any generated output.
  const assetPaths = new Set();
  const files = await collectMarkdownFiles(process.cwd(), assetPaths);

  // download wiki app
  execSync(
    `curl "https://raw.githubusercontent.com/Saber2pr/wiki/master/build/wiki-release.tar.gz" > ./wiki-release.tar.gz`,
  );
  execSync(`tar -xvf ./wiki-release.tar.gz`);
  execSync("touch .nojekyll");

  // inject static props
  // 1. add __wiki
  // 2. add content
  const preparedStyles = prepareTemplateStyles(await fs.readFile("./release/index.html", "utf-8"), "./release");
  const template = preparedStyles.html;
  const nativeMenuData = template.includes('name="wiki-menu-data" content="dom-v1"');
  const stylePreloads = preparedStyles.preloads.replaceAll('/__$basename$__', basename);

  // replace all js basename
  const releaseFiles = await fs.readdir("./release");
  for (const releaseFile of releaseFiles) {
    if (/\.js$/.test(releaseFile)) {
      // replace basename
      const content = await fs.readFile(`./release/${releaseFile}`, "utf8");
      if (content && content.includes("__$basename$__")) {
        await fs.writeFile(
          `./release/${releaseFile}`,
          content.replaceAll("/__$basename$__", basename),
          "utf8",
        );
      }
    }
  }

  const navSet = new Set(["posts"]);
  const navByPath = Object.create(null);
  const navFirst = Object.create(null);
  const navTitles = Object.create(null);
  const navOrders = Object.create(null);

  for (const file of files) {
    const relPath = file.relPath;
    const { meta, body } = parseMdMeta(file.content);
    file.meta = meta;
    file.content = body;
    file.nav = sanitizeNav(meta.nav) || "posts";
    // Every page must know all navigation targets before rendering starts.
    if (!navFirst[file.nav]) {
      navFirst[file.nav] = getPathMd5Id(`/blog/${relPath}`);
    }
    if (file.nav !== "posts") {
      navSet.add(file.nav);
      if (meta.navtitle && !Object.hasOwn(navTitles, file.nav)) {
        navTitles[file.nav] = meta.navtitle;
      }
      const order = Number(meta.order);
      if (meta.order && Number.isFinite(order) &&
          (!Number.isFinite(navOrders[file.nav]) || order < navOrders[file.nav])) {
        navOrders[file.nav] = order;
      }
    }
    navByPath[relPath] = file.nav;
    navByPath[relPath.replace(/\.md$/, "")] = file.nav;
  }

  const navList = buildNavList(navSet, navOrders);
  const articleByPath = new Map(files.filter(file => file.relPath !== homeFile).map(file => {
    const id = getPathMd5Id(`/blog/${file.relPath}`);
    return [file.relPath, {
      path: `/${file.nav}/${id}/`,
      title: parseTitle(file.meta.title || path.parse(file.path).name),
      category: navTitles[file.nav] || file.nav,
      published: timeMap[id]?.published,
      modified: timeMap[id]?.modified,
    }];
  }));
  const recentArticles = showRecentList ? selectRecentArticles([...articleByPath.values()], 10) : [];

  const wikiMd5 = buildWikiMenu(files, getPathMd5Id);
  const homeId = getPathMd5Id(`/blog/${homeFile}`);
  const feedBase = cname ? `https://${cname}${basename}` : "";
  const feedTitle = homeMeta.title || params_title || appName;
  const bottomLinks = await loadBottomLinks({
    uri: buttomlinksUri,
    base: `${cname ? `https://${cname}` : 'https://wiki-builder.invalid'}${basename}/`,
    warn: message => core.warning(message),
  });
  const copyrightYear = new Date().getFullYear();
  const bottomMarkup = renderBottomLinks(bottomLinks, copyrightName || 'saber2pr', copyrightYear);
  await fs.writeFile("./wiki.txt", wikiMd5);
  const wikiIndexUri = `${basename}/release/wiki-index.${require('node:crypto').createHash('sha256').update(wikiMd5).digest('hex').slice(0, 16)}.txt`;
  if (nativeMenuData) await fs.writeFile(`.${wikiIndexUri.slice(basename.length)}`, wikiMd5);
  const homeTitle = wikiMd5.split('\n').find(line => !line.startsWith(' ') && parseWikiLeaf(line).href === homeId);
  const wikiHome = homeTitle ? { title: homeTitle, path: `/blog/${homeTitle}` } : null;
  // Preserve the old data endpoint when it does not collide with a source
  // directory or the wiki nav. Pages themselves always use the injected data.
  const legacyMenu = await fs.stat("./wiki").catch(() => null);
  if (!navSet.has("wiki") && !legacyMenu?.isDirectory()) {
    await fs.writeFile("./wiki", wikiMd5);
  }

  // Shared shell identity: mixed deployments/configurations use a normal navigation.
  const navigationSite = md5(JSON.stringify({
    template, readingStyle, bottomLinksStyle, wikiMd5, navList, navFirst, navTitles, homeId, homeFile, homeMeta, copyrightYear, bottomLinks, timeMap,
    basename, cname, gaId, gaAdId, gaAdsSlotHtml, iconUrl, headHtml, backgroundImage,
    i18nConfig, expandAllMenu, buttomlinksUri, copyrightName, giscusConfig,
    params_title, params_keywords, params_description, showRecentList, siteLanguage,
  }));

  const createHtml = (
    title,
    content,
    md5Id,
    fPath,
    pageMeta = {},
    pageNav = "posts",
  ) => {
    const isIndex = fPath === "/";
    const isHome = isIndex || fPath === `/blog/${homeFile}`;
    const seoTitle = pageMeta.title || parseTitle(title);
    const seoDescription = pageMeta.description || (isIndex ? params_description : "") || plainDescription(content, converter);
    const documentTitle = pageMeta.title || (isHome ? params_title || appName : `${parseTitle(title)} - ${params_title || appName}`);
    const isNotFound = fPath === "/404";
    const canonical = cname && !isNotFound ? encodeURI(`https://${cname}${basename}${isHome ? "/" : `/${pageNav}/${md5Id}/`}`) : "";
    const language = resolvePageLanguage(
      pageMeta.lang, resolvePageLanguage(siteLanguage, homeMeta.lang, basename), basename,
    );
    const isArticle = !isHome && !isNotFound;
    const dates = isArticle ? timeMap[md5Id] : null;
    const isChinese = language.startsWith("zh");
    const dateParts = [];
    if (dates?.published) {
      dateParts.push(`${isChinese ? "发布于" : "Published"} <time datetime="${dates.published}">${dates.published.slice(0, 10)}</time>`);
    }
    if (dates?.modified && dates.modified !== dates.published) {
      dateParts.push(`${isChinese ? "更新于" : "Updated"} <time datetime="${dates.modified}">${dates.modified.slice(0, 10)}</time>`);
    }
    const dateMarkup = dateParts.length
      ? `<p class="ssr-content-dates">${dateParts.join(" · ")}</p>` : "";
    const giscusMarkup = isArticle ? renderGiscusPlaceholder(giscusConfig, isChinese) : "";
    const dateMetadata = dates
      ? `${dates.published ? `<meta property="article:published_time" content="${dates.published}">` : ""}
    <meta property="article:modified_time" content="${dates.modified}">
    <script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: seoTitle,
      inLanguage: language,
      ...(dates.published ? { datePublished: dates.published } : {}),
      dateModified: dates.modified,
    }).replace(/</g, "\\u003c")}</script>`
      : "";

    content = resolveMdLink(content, basename, navByPath, isHome ? homeFile : fPath.slice("/blog/".length), assetPaths);
    if (isHome && showRecentList) content += renderRecentList(recentArticles, basename, isChinese);
    const rendered = renderMarkdown(content, converter);
    const { menu: wikiMenu, expandDirs } = renderWikiMenu(
      basename,
      wikiMd5,
      md5Id,
      fPath,
      pageNav,
      navTitles[pageNav] || pageNav,
      homeId,
      expandAllMenu === "on",
    );
    const navHeaderLinks = navList
      .map(
        (nav) =>
          `<a class="ssr-topheader-a${pageNav === nav ? " ssr-topheader-current" : ""}" href="${basename}/${nav}/${navFirst[nav] || ""}/">${escapeHtml(navTitles[nav] || nav)}</a>`,
      )
      .join("\n    ");

    // Native details keeps navigation usable while the release bundle is loading (or unavailable).
    const homeHeaderLink = `<a class="ssr-topheader-a${pageNav === "posts" ? " ssr-topheader-current" : ""}" href="${basename}/">${escapeHtml(appName)}</a>`;

    let outHtml = template
      .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
      .replace(/<meta\b[^>]*>/gi, (tag) => /\bname\s*=\s*['"](?:description|keywords|robots)['"]/i.test(tag) ? "" : tag)
      .replace(/<link\b[^>]*>/gi, (tag) => /\brel\s*=\s*['"]canonical['"]/i.test(tag) ? "" : tag)
      .replaceAll(`/__$basename$__`, basename)
      .replace(/<html\b[^>]*>/i, (tag) =>
        tag.replace(/\s+lang\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/ig, "")
          .replace(/>$/, ` data-wiki-design="reading" lang="${language}">`),
      )
      .replace(
        "<head>",
        () => `<head>${stylePreloads}
    <meta name="wiki-navigation" content="1:${navigationSite}">
    <title>${escapeHtml(documentTitle)}</title>
    <meta name="description" content="${escapeHtml(seoDescription)}">
    ${pageMeta.keywords || params_keywords ? `<meta name="keywords" content="${escapeHtml(pageMeta.keywords || params_keywords)}">` : ""}
    ${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : ""}
    ${feedBase ? `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(feedTitle)}" href="${escapeHtml(encodeURI(`${feedBase}/feed.xml`))}">` : ""}
    ${isNotFound ? '<meta name="robots" content="noindex,follow">' : ""}
    ${dateMetadata}${headHtmlMarkup}
    <style${nativeMenuData ? ' data-wiki-critical' : ''}>
    html,
    body {
      padding: 0;
      margin: 0;
    }

    img {
      max-width: 100%;
    }

    @keyframes skeleton-loading {
      0% {
        background-position: 100% 50%;
      }

      100% {
        background-position: 0 50%;
      }
    }

    .skeleton-loading-list {
      margin: 3rem 1rem 10rem;
    }

    .skeleton-loading-item {
      background: linear-gradient(90deg, rgba(0, 0, 0, 0.06) 25%, rgba(0, 0, 0, 0.15) 37%, rgba(0, 0, 0, 0.06) 63%);
      background-size: 400% 100%;
      animation-name: skeleton-loading;
      animation-duration: 1.4s;
      animation-timing-function: ease;
      animation-iteration-count: infinite;
      height: 16px;
      margin-top: 16px;
    }
    </style>

    <style${nativeMenuData ? ' data-wiki-critical' : ''}>
      .ssr-a {
        color: #6d6d6d;
        text-decoration: none;
        cursor: pointer;
      }

      .ssr-a:hover {
        color: black;
      }

      .ssr-a-active {
        color: black;
        font-weight: 700;
        border-left: 0.25rem solid #61dafb;
        padding-left: 10px;
      }

      .ssr-li {
        line-height: 2rem;
      }

      .ssr-ul {
        list-style: none;
        padding-left: 16px;
        margin: 4px;
      }

      .ssr-dir {
        color: #6d6d6d;
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.08em;
      }

      .ssr-dir-active {
        color: #1a1a1a;
      }

      .ssr-div-name:hover {
        outline: -webkit-focus-ring-color auto 1px;
        color: #1a1a1a;
      }

      .ssr-topheader {
        width: 100%;
        height: 2.5rem;
        background-color: #20232a;
        position: fixed;
        left:0;
        top:0;
      }
      .ssr-topheader-a {
        text-align: center;
        text-decoration: none;
        user-select: none;
        display: inline-block;
        padding-left: 0.7rem;
        padding-right: 0.7rem;
        color: #d5d5d7;
        border-bottom: none;
        box-sizing: border-box;
        height: 2.5rem;
        line-height: 2.5rem;
        white-space: nowrap;
      }
      .ssr-topheader nav {
        display: flex;
        align-items: center;
        white-space: nowrap;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen,
          Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif;
      }
      .ssr-topheader-current {
        color: #61dafb;
        border-bottom: 3px solid #61dafb;
      }
      .ssr-nav-drawer { display: none; }
      .ssr-nav-desktop {
        display: flex;
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .ssr-nav-desktop > a { flex-shrink: 0; }
      @media screen and (max-width: 790px) {
        .ssr-topheader, .ssr-topheader-a {
          height: 2rem;
          line-height: 2rem;
        }
        .ssr-topheader-a { padding: 0 0.3rem; }
        .ssr-topheader nav > .ssr-topheader-a {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ssr-nav-desktop { display: none; }
        .ssr-nav-drawer { display: block; flex: 0 0 2rem; }
        .ssr-nav-toggle {
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          width: 2rem;
          height: 2rem;
          color: #d5d5d7;
          cursor: pointer;
          list-style: none;
        }
        .ssr-nav-toggle::-webkit-details-marker { display: none; }
        .ssr-nav-toggle:focus-visible { outline: 2px solid #61dafb; outline-offset: -2px; }
        .ssr-nav-close { display: none; }
        .ssr-nav-drawer[open] .ssr-nav-open { display: none; }
        .ssr-nav-drawer[open] .ssr-nav-close { display: inline; }
        .ssr-nav-panel {
          position: fixed;
          top: 2rem;
          left: 0;
          bottom: 0;
          width: 20rem;
          max-width: calc(100vw - 3rem);
          box-sizing: border-box;
          overflow-y: auto;
          overscroll-behavior: contain;
          padding: 1rem 0 calc(16px + env(safe-area-inset-bottom, 0px));
          scroll-padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          background: #20232a;
          box-shadow: 0 6px 20px #0005;
        }
        .ssr-nav-panel .ssr-topheader-a {
          display: block;
          height: auto;
          padding: 0.65rem 1rem;
          line-height: 1.4;
          text-align: left;
          white-space: normal;
          overflow-wrap: anywhere;
          border-bottom: 0;
        }
        .ssr-nav-panel .ssr-topheader-current { background: #373940; }
      }

      .ssr-content-title {
        line-height: 1.5em;
        word-break: break-all;
        font-size: 2.5rem;
        margin-top: calc(3rem + 40px);
        margin-left: 0;
        margin-right: 0;
      }

      .ssr-reading-column {
        box-sizing: border-box;
        width: 100%;
        max-width: 1120px;
        margin: 0 auto;
        padding: 0 1rem;
      }
      .ssr-directory-toggle, .ssr-directory-label { display:none; }
      .ssr-wiki {
        padding-bottom: 4rem;
        font-size: 14px;
        line-height: 1.5em;
        margin: 0 4.5rem;
        min-height: calc(100vh - 17rem);
        display: flex;
      }

      .ssr-wiki-content {
        width:70%;
      }

      .ssr-wiki-menu {
        width: 30%;
        background-color: #f7f7f7;
        border-left: 1px solid #ececec;
        height: calc(100vh - 40px);
        position: fixed;
        right:-1rem;
        top:40px;
        overflow-y:auto;
      }

      .ssr-content-main {
        max-width: none;
        font-size: 18px;
        line-height: 1.8;
        margin: 1rem 0;
        padding: 0;
      }

      .ssr-content-main pre {
        box-sizing: border-box;
        margin: 1em 0;
        padding: 1rem;
        overflow: auto;
        border-radius: 8px;
        background: #1d1f21;
        color: #c5c8c6;
        font: 14px/1.5 monospace;
      }

      .ssr-content-main > p {
        margin: 0 0 1em;
      }

      .ssr-content-main > p:first-child {
        margin-top: 0;
      }

      .ssr-content-main > p:last-child {
        margin-bottom: 0;
      }

      .ssr-content-dates {
        margin: 1rem 0 0;
        color: #6d6d6d;
        font-size: 0.875rem;
      }

      #root-pre {
        width: 100vw;
        height: 100vh;
        overflow: auto;
        position: fixed;
        left:0;
        top:0;
        z-index:999;
      }
      #root {
        position: relative;
        z-index:0;
      }

      @media screen and (max-width: 790px) { .ssr-wiki { min-height:unset; } }
      @media screen and (max-width: 740px) {
        .ssr-wiki {
          flex-direction: column;
          margin: 0;
          padding: 0;
        }

        .ssr-wiki { padding-bottom: 2rem; }
        .ssr-wiki-content {
          width: 100%;
        }

        .ssr-wiki-menu { position:fixed; width:0; height:0; top:auto; bottom:0; right:0; border:0; overflow:visible; z-index:1000; }
        .ssr-wiki-menu > nav { display:none; }
        .ssr-directory-label { display:block; position:fixed; bottom:44px; right:20px; padding:18px 12px; border-radius:50%; background:#20232a; color:#61dafb; cursor:pointer; z-index:1002; }
        .ssr-directory-toggle { display:block; position:fixed; bottom:44px; right:20px; width:64px; height:58px; opacity:0; cursor:pointer; z-index:1003; }
        .ssr-directory-toggle:focus-visible + label { outline:2px solid #61dafb; }
        .ssr-directory-toggle:checked ~ nav { display:block; }
        .ssr-wiki-menu nav { position:fixed; right:0; top:2rem; bottom:0; width:80vw; max-width:20rem; overflow:auto; background:#f7f7f7; border-left:1px solid #ececec; padding-bottom:7rem; box-sizing:border-box; }


        .ssr-content-title {
          font-size: 1.875rem;
          margin-top: 4rem;
          margin-left: 0;
          margin-right: 0;
        }

        .ssr-content-main {
          max-width: none;
          margin: 1rem 0;
          padding: 0;
          line-height: 1.85;
          font-size: 17px;
        }
      }
      ${bottomLinksStyle}
      html.wiki-rss-reading .ssr-topheader,
      html.wiki-rss-reading .ssr-footer { display:none; }
      html.wiki-rss-reading .ssr-wiki { margin:0; padding-bottom:0; }
      html.wiki-rss-reading .ssr-wiki-content { width:100%; margin:0 auto; }
      html.wiki-rss-reading .ssr-content-title { margin-top:3rem; line-height:1.5em; }
      @media screen and (max-width:740px) {
        html.wiki-rss-reading .ssr-wiki-content { width:100%; }
        html.wiki-rss-reading .ssr-content-title { margin-top:2rem; }
      }
    ${readingStyle}
    </style>
    <script id="wiki-page-bootstrap">
    try {
      const theme = new URLSearchParams(location.search).get('theme') || localStorage.getItem('theme');
      if (theme === 'dark' || theme === 'light') document.documentElement.dataset.wikiTheme = theme;
    } catch {}

    if (${isArticle} && typeof location !== 'undefined' && new URLSearchParams(location.search).get('from') === 'rss') {
      document.documentElement.classList.add('wiki-rss-reading');
    }
    window.__navlist = ${scriptJSON(navList)}
    window.__navFirst = JSON.parse(${scriptJSON(JSON.stringify(navFirst))})
    window.__navTitles = JSON.parse(${scriptJSON(JSON.stringify(navTitles))})
    window.__nav = ${scriptJSON(pageNav)}
    window.__homeId = ${scriptJSON(homeId)}
    window.__is404 = ${scriptJSON(isNotFound)}
    window.__isArticle = ${scriptJSON(isArticle)}
    window.__publishedTime = ${scriptJSON(dates?.published || "")}
    window.__modifiedTime = ${scriptJSON(dates?.modified || "")}
    window.__title = ${scriptJSON(seoTitle)}
    window.__backgroundImage = ""
    window.__basename = ${scriptJSON(basename)}
    window.__buttomlinksUri = ${scriptJSON(buttomlinksUri)}
    window.__bottomLinks = JSON.parse(${scriptJSON(JSON.stringify(bottomLinks))})
    window.__copyrightYear = ${copyrightYear}
    window.__expandAllMenu = ${scriptJSON(expandAllMenu || "")}
    window.__adsSlotHtml = ${scriptJSON(encodeURIComponent(gaAdsSlotHtml))}
    window.__i18nConfig = ${scriptJSON(i18nConfig ? JSON.parse(i18nConfig) : null)}
    window.__expandDirs = ${scriptJSON(expandDirs)}
    ${nativeMenuData ? `window.__wikiIndexUri = ${scriptJSON(wikiIndexUri)}
    window.__wikiHome = ${scriptJSON(wikiHome)}` : `window.__wiki = ${scriptJSON(wikiMd5)}`}
    window.__headingIds = ${scriptJSON(rendered.headingIds)}
    ${nativeMenuData ? 'window.__blogEncoding = "text"' : ''}
    window.__blog = ${scriptJSON(nativeMenuData ? content : encodeURIComponent(content))}
    window.__updateTime = ${scriptJSON(isArticle && timeMap[md5Id] ? String(Math.floor(Date.parse(timeMap[md5Id].modified) / 1000)) : "")}
    window.__copyrightName = ${scriptJSON(copyrightName || "")}
    window.__giscusConfig = ${scriptJSON(giscusConfig)}
    </script>`,
      )
      .replace(
        '<div id="root"></div>',
        () => `<div id="wiki-reading-progress" aria-hidden="true"></div><div id="root-pre"><header class="ssr-topheader"><nav aria-label="${isChinese ? "主导航" : "Main navigation"}">
    <details class="ssr-nav-drawer">
      <summary class="ssr-nav-toggle" aria-label="${isChinese ? "切换导航" : "Toggle navigation"}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">
          <path class="ssr-nav-open" d="M4 6h16M4 12h16M4 18h16" />
          <path class="ssr-nav-close" d="M6 6l12 12M6 18L18 6" />
        </svg>
      </summary>
      <div class="ssr-nav-panel">${homeHeaderLink}${navHeaderLinks}</div>
    </details>
    ${homeHeaderLink}
    <div class="ssr-nav-desktop">${navHeaderLinks}</div>
    </nav></header><div class="ssr-wiki">
      <main class="ssr-wiki-content">
        <${isArticle ? "article" : "section"} class="ssr-reading-column" aria-labelledby="ssr-page-title">
          <h1 id="ssr-page-title" class="ssr-content-title">${escapeHtml(seoTitle)}</h1>
          <div class="ssr-content-main">${rendered.html}</div>
          ${dateMarkup}
          ${giscusMarkup}
        </${isArticle ? "article" : "section"}>
        ${gaAdsSlotHtml ? '<div class="ssr-reading-column"><div class="ssr-ads-placeholder" aria-hidden="true" style="min-height:280px;margin:0 auto 2rem"></div></div>' : ""}
      </main>
      <aside class="ssr-wiki-menu">
        <input class="ssr-directory-toggle" type="checkbox" id="ssr-directory-toggle" aria-label="${isChinese ? "切换文章目录" : "Toggle article navigation"}">
        <label class="ssr-directory-label" for="ssr-directory-toggle"><svg class="AniBtn-Glyph" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 9l5-5 5 5"/><path d="M7 15l5 5 5-5"/></svg></label>
        <nav aria-label="${isChinese ? "文章目录" : "Article navigation"}" style="margin: 3rem 0 10rem">${wikiMenu}</nav>
      </aside>
    </div>${bottomMarkup}</div><div id="root"></div>`,
      );

    const thirdPartyMarkup = renderThirdPartyBootstrap(gaId, gaAdId);
    if (thirdPartyMarkup) outHtml = outHtml.replace("<head>", `<head>${thirdPartyMarkup}`);

    if (iconUrl) {
      outHtml = outHtml.replace(
        "<head>",
        `<head>
      <link rel="icon" href="${iconUrl}" type="image/x-icon" />`,
      );
    }

    if (nativeMenuData) {
      const critical = [];
      outHtml = outHtml.replace(/<style data-wiki-critical>([\s\S]*?)<\/style>/g, (_, css) => {
        critical.push(`<style>${css}</style>`);
        return '';
      });
      // Keep the shared theme after legacy client rules, before the first paint.
      outHtml = outHtml.replace('</head>', () => critical.join('') + '</head>');
    }

    return outHtml;
  };

  const urls = [];
  const mdLinks = [];
  const feedItems = [];

  for (const file of files) {
    const title = path.parse(file.path).name;
    const fPath = `/blog/${file.relPath}`;
    const md5Id = getPathMd5Id(fPath);
    const navRootDir = path.join(process.cwd(), file.nav);
    const postDir = path.join(navRootDir, `${md5Id}`);
    await fs.mkdir(postDir, { recursive: true });

    const pageTitle = file.meta.title || title;
    const pageContent = resolveMdLink(file.content, basename, navByPath, file.relPath, assetPaths);

    await fs.writeFile(
      path.join(postDir, "index.html"),
      createHtml(
        pageTitle,
        file.content,
        md5Id,
        fPath,
        file.meta,
        file.nav,
      ),
    );
    await fs.writeFile(
      path.join(navRootDir, `${md5Id}.md`),
      pageContent,
    );

    if (file.relPath !== homeFile) {
      const articlePath = `/${file.nav}/${md5Id}/`;
      urls.push({ path: articlePath, lastmod: timeMap[md5Id]?.modified });
      if (file.meta.rss?.toLowerCase() !== "false") {
        feedItems.push({
          ...articleByPath.get(file.relPath),
          html: renderMarkdown(pageContent, converter).html,
        });
      }
    }
    mdLinks.push({
      title: parseTitle(pageTitle),
      path: `/${file.nav}/${md5Id}.md`,
    });
  }

  if (cname) {
    const rss = createRss({
      base: feedBase,
      title: feedTitle,
      description: params_description || homeMeta.description || plainDescription(homeBody, converter),
      language: resolvePageLanguage(siteLanguage, homeMeta.lang, basename),
      items: feedItems,
    });
    await fs.writeFile(path.join(process.cwd(), "feed.xml"), rss);
    await fs.writeFile(path.join(process.cwd(), "rss.xml"), rss);
    await fs.writeFile(
      path.join(process.cwd(), "robots.txt"),
      `Sitemap: https://${cname}${basename}/sitemap.xml`,
    );
    await fs.writeFile(
      path.join(process.cwd(), "sitemap.xml"),
      createSitemap(cname, basename, urls, timeMap[homeId]?.modified),
    );
  }

  await fs.writeFile(
    path.join(process.cwd(), "404.html"),
    createHtml(`404`, createHtml404(basename), "", "/404", {}, "posts"),
  );
  await fs.writeFile(
    path.join(process.cwd(), "index.html"),
    createHtml(
      homeMeta.title || appName,
      homeBody,
      md5(appName),
      "/",
      homeMeta,
      "posts",
    ),
  );
  const siteBase = `${trimSlash(cname ? `https://${cname}` : "")}${trimSlash(
    basename,
  )}`;
  const seoTitle = normalizeTextForLlms(params_title || appName);
  const seoKeywords = normalizeTextForLlms(params_keywords || "");
  const seoDescription = normalizeTextForLlms(params_description || "");
  const llmsTxt = [
    `# ${appName}`,
    "",
    "> Markdown index for LLM consumption.",
    "",
    "## SEO",
    `- title: ${seoTitle}`,
    ...(seoKeywords ? [`- keywords: ${seoKeywords}`] : []),
    ...(seoDescription ? [`- description: ${seoDescription}`] : []),
    "",
    "## Markdown Files",
    ...mdLinks.map(
      (item) =>
        `- [${item.title}](${siteBase ? `${siteBase}${item.path}` : item.path})`,
    ),
    "",
  ].join("\n");
  await fs.writeFile(path.join(process.cwd(), "llms.txt"), llmsTxt);

  if (ignoreCnameFile) {
    // noop
  } else {
    if (cname) {
      await fs.writeFile(path.join(process.cwd(), "CNAME"), cname);
    }
  }

  if (gaAdsTxt) {
    await fs.writeFile(path.join(process.cwd(), "ads.txt"), gaAdsTxt);
  }

  // deploy
  execSync("git add .");
  const staged = String(execSync("git diff --cached --name-only", { encoding: "utf8" })).trim();
  if (staged) execSync(`git commit . -m 'chore: deploy wiki'`);
  execSync(`git push origin -u -f master:gh-pages`);
  if (cloudflareConfig) {
    const sha = String(execSync("git rev-parse HEAD", { encoding: "utf8" })).trim();
    const result = await purgeCloudflareAfterPages(cloudflareConfig, sha, { log: message => core.info(message) });
    await core.summary.addHeading("Cloudflare cache", 3).addRaw(
      result.skipped
        ? "Superseded deployment: stopped processing; the newer build owns cache invalidation.\n"
        : `Purge accepted and public build verified.\n\nPages SHA: ${result.sha}\n`,
    ).write();
  }
}

main().catch((error) => core.setFailed(error instanceof Error ? error.message : String(error)));
