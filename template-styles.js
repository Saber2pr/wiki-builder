const fs = require('node:fs');
const path = require('node:path');

// Only optimize the simple, local stylesheets emitted by the wiki template.
// Keep stylesheet positions unchanged so the SSR/client cascade stays identical.
const prepareTemplateStyles = (html, releaseDir) => {
  const hints = new Set();
  html = html.replace(/<link\b[^>]*>/gi, tag => {
    const href = tag.match(/\bhref\s*=\s*(["'])(.*?)\1/i);
    if (!href || !/\brel\s*=\s*(["'])stylesheet\1/i.test(tag)) return tag;
    // Leave media, integrity, disabled and other custom stylesheet semantics alone.
    if (tag.replace(/\b(?:href|rel)\s*=\s*(["']).*?\1/gi, '').replace(/^<link\b|\/?\s*>$/gi, '').trim()) return tag;
    const file = href[2].match(/^\/__\$basename\$__\/release\/([a-zA-Z0-9_.~\-]+\.css)$/);
    if (!file) return tag;
    let css;
    try { css = fs.readFileSync(path.join(releaseDir, file[1]), 'utf8'); }
    catch { return tag; }
    if (!css.trim()) return '';
    // Only the versioned native shell supplies the identical theme in its critical CSS.
    if (html.includes('name="wiki-menu-data" content="dom-v1"') && /^wiki-theme\.[a-f0-9]+\.css$/.test(file[1])) return '';
    hints.add(`<link rel="preload" as="style" href="${href[2]}">`);
    return tag;
  });
  return { html, preloads: [...hints].join('') };
};

module.exports = { prepareTemplateStyles };
