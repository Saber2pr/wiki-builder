// Keep typography and directory emphasis in sync with wiki/src/style/wiki-article.less.
const readingStyle = `
.ssr-content-title {
  font-size:2.25rem; font-weight:700; line-height:1.3; letter-spacing:-0.025em;
  word-break:normal; overflow-wrap:anywhere; text-wrap:pretty; margin-bottom:1.5rem;
}
.ssr-content-main { color:#242b33; overflow-wrap:anywhere; }
.ssr-content-main h2, .ssr-content-main h3, .ssr-content-main h4 {
  line-height:1.45; font-weight:650; word-break:normal;
}
.ssr-content-main h2 { font-size:1.4em; margin:1.8em 0 0.7em; }
.ssr-content-main h3 { font-size:1.15em; margin:1.6em 0 0.65em; }
.ssr-content-main h4 { font-size:1em; margin:1.4em 0 0.6em; }
.ssr-content-main [id] { scroll-margin-top:4rem; }
.ssr-content-main blockquote {
  font-family:inherit; font-size:1em; font-style:normal; font-weight:400;
  color:#495663; background:#f5f8fa; border-left:3px solid #6bc9e2;
  border-radius:0 6px 6px 0; margin:1.4em 0; padding:0.85rem 1.1rem;
}
.ssr-content-main blockquote p { margin:0; }
.ssr-content-main blockquote p + p { margin-top:0.75em; }
.ssr-content-main :not(pre) > code {
  font-size:0.88em; padding:0.12em 0.35em; background:#f0f4f6; color:#36525e; border-radius:4px;
}
.ssr-content-main pre { overflow-wrap:normal; }
/* Reserve the same source area before the lazy Mermaid renderer takes over. */
.ssr-content-main pre:has(> code.language-mermaid) { min-height:200px; padding-top:2.75rem; }
.ssr-content-main hr { border:0; border-top:1px solid #e4e9ed; margin:2em 0; }
.ssr-content-dates { color:#74808b; line-height:1.6; font-size:0.8125rem; }
.ssr-wiki-menu { background:#f6f8fa; border-color:#e5eaee; }
.ssr-wiki-menu .ssr-a {
  display:block; padding:0.2rem 0.65rem; line-height:1.65; color:#5c6873;
  border-left:2px solid transparent; border-radius:0 5px 5px 0;
}
.ssr-wiki-menu .ssr-a:hover { background:#edf2f5; color:#243b46; }
.ssr-wiki-menu .ssr-a-active { background:#e7f5fa; color:#224b5a; border-left-color:#48bddc; font-weight:600; }
.ssr-dir { font-weight:500; letter-spacing:0; color:#5c6873; }
.ssr-dir-active { color:#243b46; font-weight:600; }
.ssr-div-name:hover { outline:none; color:#243b46; }
.ssr-wiki-menu a:focus-visible, .ssr-wiki-menu summary:focus-visible { outline:2px solid #48bddc; outline-offset:2px; }
.ssr-directory-label { border-radius:12px; padding:15px 10px; right:16px; bottom:calc(24px + env(safe-area-inset-bottom, 0px)); }
.ssr-directory-toggle { right:16px; bottom:calc(24px + env(safe-area-inset-bottom, 0px)); width:48px; height:48px; }
@media (max-width:740px) {
  .ssr-content-title { font-size:1.75rem; line-height:1.4; letter-spacing:-0.015em; }
}
html.wiki-rss-reading .ssr-content-title { line-height:1.3; }
@media (max-width:740px) { html.wiki-rss-reading .ssr-content-title { line-height:1.4; } }
html[data-wiki-theme="dark"] #root-pre { background:#11171d; color:#d5dde5; }
html[data-wiki-theme="dark"] .ssr-content-main { color:#d5dde5; }
html[data-wiki-theme="dark"] .ssr-content-main blockquote { color:#c2cdd6; background:#1b2730; border-color:#488da2; }
html[data-wiki-theme="dark"] .ssr-content-main :not(pre) > code { color:#a4dfed; background:#1c2a33; }
html[data-wiki-theme="dark"] .ssr-wiki-menu { background:#151e25; border-color:#293640; }
html[data-wiki-theme="dark"] .ssr-wiki-menu .ssr-a, html[data-wiki-theme="dark"] .ssr-dir { color:#b4c0cb; }
html[data-wiki-theme="dark"] .ssr-wiki-menu .ssr-a-active { background:#203b47; color:#ace6f4; }
`;
module.exports = { readingStyle };
