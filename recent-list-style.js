// GitBook tokens exported by getdesign.md; see DESIGN.md for the source analysis.
// Scope to builder-owned markup. The same inline rules survive React takeover,
// including the lazy Markdown fallback, without a font or stylesheet request.
const recentListStyle = `
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent {
  --recent-ink:#1c1917;
  --recent-muted:#79716b;
  --recent-line:#efeeed;
  --recent-hover:#fafaf9;
  --recent-accent:#fe551b;
  margin:2rem 0 0;
  padding:1.5rem 0 0;
  border-top:1px solid var(--recent-line);
  color:var(--recent-ink);
  font-family:inherit;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent h2 {
  margin:0 0 0.75rem; padding:0; border:0;
  color:var(--recent-ink); font-size:20px; font-weight:500;
  line-height:1.5; letter-spacing:-0.4px;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list {
  list-style:none; margin:0; padding:0;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li {
  list-style:none; margin:0; padding:0;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li + li {
  border-top:1px solid var(--recent-line);
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a {
  display:flex; align-items:center; gap:16px; box-sizing:border-box;
  min-height:48px; margin:0; padding:10px 0; border:0;
  background:transparent; box-shadow:none; color:var(--recent-ink);
  font-size:16px; font-weight:400; line-height:1.6; letter-spacing:0;
  text-decoration:none; overflow-wrap:anywhere;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a::after {
  content:'→'; flex:none; margin-left:auto; color:var(--recent-muted);
  font-size:16px; font-weight:400;
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:hover,
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:focus-visible {
  background:var(--recent-hover); color:var(--recent-ink);
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:hover::after,
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:focus-visible::after {
  color:var(--recent-accent);
}
:is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:focus-visible {
  outline:2px solid var(--recent-accent); outline-offset:3px; border-radius:4px;
}
html[data-wiki-theme="dark"] :is(.ssr-content-main, .Blog-Wiki .Blog-Main-Content) .wiki-recent {
  --recent-ink:#e7e5e4;
  --recent-muted:#a8a29e;
  --recent-line:#30363c;
  --recent-hover:#1b242c;
  --recent-accent:#ff926b;
}
`;
module.exports = { recentListStyle };
