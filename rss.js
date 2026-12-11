const { escapeHtml } = require("./parseMdMeta");
const sanitizeHtml = require("sanitize-html");

const renderFeedHtml = (html, articleUrl) => sanitizeHtml(html, {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img", "del", "input", "video", "audio", "source"]),
  allowedSchemesAppliedToAttributes: ["href", "src", "poster"],
  allowedAttributes: {
    "*": ["id"],
    a: ["href", "name", "title"],
    img: ["src", "alt", "title", "width", "height"],
    code: ["class"],
    input: ["type", "checked", "disabled"],
    video: ["src", "poster", "controls", "width", "height"],
    audio: ["src", "controls"],
    source: ["src", "type"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan", "scope"],
  },
  transformTags: {
    "*": (tagName, attribs) => {
      for (const name of ["href", "src", "poster"]) {
        if (!attribs[name]) continue;
        try { attribs[name] = new URL(attribs[name], articleUrl).href; }
        catch { delete attribs[name]; }
      }
      if (tagName === "input") {
        // Preserve Markdown task checkboxes, without introducing interactive forms.
        attribs.type = "checkbox";
        attribs.disabled = "disabled";
      }
      return { tagName, attribs };
    },
  },
});

// XML 1.0 excludes control characters and unpaired surrogates, even in CDATA.
const xml = (value = "") => escapeHtml(String(value).replace(
  /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "",
));
const timestamp = value => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;
const rssDate = value => new Date(value).toUTCString();

const createRss = ({ base, title, description, language, items }) => {
  const articles = items.map(item => ({
    ...item,
    publishedAt: timestamp(item.published),
    modifiedAt: timestamp(item.modified),
  })).sort((a, b) =>
    (b.publishedAt ?? b.modifiedAt ?? -Infinity) - (a.publishedAt ?? a.modifiedAt ?? -Infinity)
      || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
  ).slice(0, 50);
  const changes = articles.flatMap(item => [item.modifiedAt, item.publishedAt]).filter(value => value !== null);
  const lastChange = changes.length ? Math.max(...changes) : null;
  const homeUrl = encodeURI(`${base}/`);
  const feedUrl = encodeURI(`${base}/feed.xml`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${xml(title)}</title>
<link>${xml(homeUrl)}</link>
<description>${xml(description || title)}</description>
<language>${xml(language)}</language>
<atom:link href="${xml(feedUrl)}" rel="self" type="application/rss+xml" />
${lastChange !== null ? `<lastBuildDate>${rssDate(lastChange)}</lastBuildDate>` : ""}
${articles.map(item => {
    const url = encodeURI(`${base}${item.path}`);
    const readingUrl = new URL(url);
    readingUrl.searchParams.set('from', 'rss');
    return `<item>
<title>${xml(item.title)}</title>
<link>${xml(readingUrl.href)}</link>
<guid isPermaLink="true">${xml(url)}</guid>
<description>${xml(item.html === undefined ? escapeHtml(item.description) : renderFeedHtml(item.html, url))}</description>
<category>${xml(item.category)}</category>
${item.publishedAt !== null ? `<pubDate>${rssDate(item.publishedAt)}</pubDate>` : ""}
</item>`;
  }).join("\n")}
</channel>
</rss>\n`;
};

module.exports = { createRss };
