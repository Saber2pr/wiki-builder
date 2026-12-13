const fs = require('fs/promises');
const path = require('path');
const { escapeHtml } = require('./parseMdMeta');

const normalizeBottomLinks = (data, base) => {
  const result = Object.create(null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return result;
  for (const [category, entries] of Object.entries(data)) {
    if (!Array.isArray(entries)) continue;
    const links = entries.flatMap(item => {
      if (!item || typeof item.name !== 'string' || typeof item.href !== 'string') return [];
      try {
        const url = new URL(item.href, base);
        return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol)
          ? [{ name: item.name, href: url.origin === 'https://wiki-builder.invalid' ? `${url.pathname}${url.search}${url.hash}` : url.href }] : [];
      } catch { return []; }
    });
    if (links.length) result[category] = links;
  }
  return result;
};

const loadBottomLinks = async ({ uri, base, cwd = process.cwd(), fetcher = fetch, warn = console.warn }) => {
  if (!uri) return Object.create(null);
  try {
    const url = new URL(uri, base);
    let data;
    if (url.origin === new URL(base).origin && url.pathname === new URL('links.json', base).pathname) {
      // The configured same-site endpoint is deployed from this repository.
      // Read the source snapshot, instead of the previous deployment's links.
      try { data = JSON.parse(await fs.readFile(path.join(cwd, 'links.json'), 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    if (data === undefined) {
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('links URI must use HTTP(S)');
      const response = await fetcher(url.href, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
    }
    return normalizeBottomLinks(data, base);
  } catch (error) {
    warn(`Unable to prerender bottom links: ${error.message}`);
    return Object.create(null);
  }
};

const renderBottomLinks = (data, copyrightName, year) => {
  const categories = Object.keys(data);
  return `<footer class="footer ssr-footer"><div class="sitebottom-links"><div class="sitebottom-links_content">
<div class="sitebottom-links-head${categories.length ? '' : ' sitebottom-links-head-empty'}"><span>Copyright © ${year} ${escapeHtml(copyrightName)}</span></div>
<div class="sitebottom-block"><div class="container">${categories.map(category => `<div class="column"><div class="sitebottom-block-title">${escapeHtml(category)}</div><ul class="sitebottom-block-list">${data[category].map(item => `<li class="sitebottom-block-list-item"><a referrerpolicy="no-referrer" rel="noopener noreferrer" href="${escapeHtml(item.href)}" target="_blank" class="sitebottom-block-list-item-link">${escapeHtml(item.name)}</a></li>`).join('')}</ul></div>`).join('')}</div></div>
</div></div></footer>`;
};

// Keep these rules aligned with wiki's bottom-links/style.less and app.less footer.
const bottomLinksStyle = `
.ssr-footer { margin-top:4rem; background:#20232a; color:#999; line-height:1.5rem; padding:7rem 0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,Ubuntu,Cantarell,'Open Sans','Helvetica Neue',sans-serif; }
.ssr-footer .sitebottom-links { width:70%; }
.ssr-footer .sitebottom-links-head { width:calc(100% / 3); color:#999; order:1; text-align:center; padding-right:48px; }
.ssr-footer .sitebottom-links-head-empty { width:100%; }
.ssr-footer .sitebottom-block { flex-grow:1; order:2; }
.ssr-footer .sitebottom-block-title { color:#999; font-size:14px; font-weight:700; text-align:start; letter-spacing:0.08em; }
.ssr-footer .sitebottom-block-list-item-link { color:#fff; line-height:2; text-decoration:none; font-size:16px; }
.ssr-footer .sitebottom-links_content { padding-right:20px; padding-left:48px; display:flex; margin-left:auto; margin-right:auto; }
.ssr-footer .container { display:grid; grid-template-columns:1fr 1fr; gap:20px; }
.ssr-footer ul { list-style-type:none; padding:0; margin-top:8px; }
.ssr-footer a:hover { color:#61dafb; }
@media screen and (max-width:740px) {
 .ssr-footer { margin-top:2rem; }
 .ssr-footer .sitebottom-links_content { flex-direction:column; padding:0 40px; }
 .ssr-footer .sitebottom-links-head { width:100%; padding-right:0; order:2; text-align:center; margin-top:72px; }
 .ssr-footer .sitebottom-block { order:1; }
 .ssr-footer .sitebottom-links { width:100%; }
}
`;
module.exports = { loadBottomLinks, normalizeBottomLinks, renderBottomLinks, bottomLinksStyle };
