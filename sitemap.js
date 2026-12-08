const { escapeHtml } = require("./parseMdMeta");

const createSitemap = (cname = "", basename = "", urls, homeModified) => {
  const base = `https://${cname}${basename}`;
  const entry = (url, lastmod) => `<url><loc>${escapeHtml(encodeURI(url))}</loc>${lastmod ? `<lastmod>${escapeHtml(lastmod)}</lastmod>` : ""}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entry(`${base}/`, homeModified)}
${urls.map((value) => {
    const item = typeof value === "string" ? { path: value } : value;
    return entry(`${base}${item.path}`, item.lastmod);
  }).join("\n")}
</urlset>`;
};

module.exports = { createSitemap };
