const { escapeHtml } = require('./parseMdMeta');

const timestamp = value => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : null;

// Keep RSS and the homepage on the same publication/modification fallback order.
const selectRecentArticles = (items, limit = 50) => items.map(item => ({
  ...item,
  publishedAt: timestamp(item.published),
  modifiedAt: timestamp(item.modified),
})).sort((a, b) =>
  (b.publishedAt ?? b.modifiedAt ?? -Infinity) - (a.publishedAt ?? a.modifiedAt ?? -Infinity)
    || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
).slice(0, limit);

const renderRecentList = (articles, basename, isChinese) => {
  if (!articles.length) return '';
  const links = articles.map(item => `<li><a href="${escapeHtml(encodeURI(`${basename}${item.path}`))}">${escapeHtml(item.title)}</a></li>`).join('\n');
  return `\n\n<section class="wiki-recent" aria-label="${isChinese ? '最近文章' : 'Recent posts'}">\n<h2>${isChinese ? '最近文章' : 'Recent posts'}</h2>\n<ul class="wiki-recent-list">\n${links}\n</ul>\n</section>\n`;
};

module.exports = { selectRecentArticles, renderRecentList };
