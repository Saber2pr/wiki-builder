// Keep this CSS aligned with wiki/src/style/wiki-design.css.
const wikiDesignStyle = `
/* Wiki reading theme. Keep identical to wiki-builder/wiki-design-style.js.
   Wiki entry only; standalone app does not import this stylesheet. */
html[data-wiki-design="reading"] {
  --wiki-canvas:#fff; --wiki-soft:#fafaf9; --wiki-panel:#f4f3f2;
  --wiki-ink:#1c1917; --wiki-muted:#57534d; --wiki-subtle:#79716b;
  --wiki-line:#efeeed; --wiki-border:#dddddb; --wiki-accent:#fe551b; --wiki-accent-text:#c2410c;
  --wiki-tint:#fff6f3; --wiki-on-ink:#fff; --wiki-input-fill:rgba(28,25,23,.025); --wiki-shadow:0 8px 32px #1c191712;
  --wiki-nav-height:48px;
  background:var(--wiki-canvas); color:var(--wiki-ink);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  -webkit-font-smoothing:antialiased;
  accent-color:var(--wiki-accent);
}
html[data-wiki-design="reading"][data-wiki-theme="dark"] {
  --wiki-canvas:#191817; --wiki-soft:#201f1d; --wiki-panel:#2a2825;
  --wiki-ink:#f5f5f4; --wiki-muted:#d6d3d1; --wiki-subtle:#a8a29e;
  --wiki-line:#34312e; --wiki-border:#49443f; --wiki-accent:#ff926b; --wiki-accent-text:#ff926b;
  --wiki-tint:#35251e; --wiki-on-ink:#1c1917; --wiki-input-fill:rgba(245,245,244,.035); --wiki-shadow:0 8px 32px #0003;
}
html[data-wiki-design="reading"] #wiki-reading-progress {
  position:fixed; top:0; left:0; width:100%; height:2px; z-index:1101;
  background:#e9a7bb; pointer-events:none; transform:scaleX(0); transform-origin:left center;
}
html[data-wiki-design="reading"][data-wiki-theme="dark"] #wiki-reading-progress { background:#f2b6c9; }
/* Give the route loader sole use of the top edge, including its fade-out. */
html[data-wiki-design="reading"].nprogress-busy #wiki-reading-progress { visibility:hidden; }
html[data-wiki-design="reading"] body,
html[data-wiki-design="reading"] #root-pre,
html[data-wiki-design="reading"] #root > .main {
  background:var(--wiki-canvas); color:var(--wiki-ink);
}
html[data-wiki-design="reading"] :is(.ssr-topheader,.nav) {
  height:48px; line-height:48px; box-sizing:border-box;
  background:var(--wiki-canvas); color:var(--wiki-muted); border-bottom:1px solid var(--wiki-line);
}
html[data-wiki-design="reading"] .nav .wiki-nav {
  --wiki-nav-height:48px; height:48px; padding:0 16px; box-sizing:border-box;
  font-size:14px;
}
html[data-wiki-design="reading"] .ssr-topheader > nav {
  height:48px; padding:0 16px; box-sizing:border-box; font-size:14px;
}
html[data-wiki-design="reading"] :is(.ssr-topheader-a,.nav .wiki-nav .WikiNav-Link,.nav .wiki-nav .WikiNav-Control) {
  height:48px; line-height:48px; padding:0 16px; font-size:14px;
  font-weight:400; color:var(--wiki-muted); border:0; background:transparent;
}
html[data-wiki-design="reading"] :is(.ssr-topheader-current,.nav .wiki-nav .nav-a-active) {
  color:var(--wiki-ink); font-weight:500; border:0;
  box-shadow:inset 0 -2px var(--wiki-accent);
}
html[data-wiki-design="reading"] :is(.ssr-topheader-a:hover,.nav .wiki-nav .WikiNav a:hover,.nav .wiki-nav .WikiNav button:hover) {
  color:var(--wiki-ink); background:var(--wiki-soft);
}
html[data-wiki-design="reading"] .nav .wiki-nav .WikiNav-DrawerToggle {
  color:var(--wiki-muted); width:40px; height:48px;
}
html[data-wiki-design="reading"] .nav .wiki-nav .WikiNav-DrawerBackdrop { top:48px; background:#1c191733; }
html[data-wiki-design="reading"] :is(.nav .wiki-nav .WikiNav-Drawer,.nav .wiki-nav .WikiNav-Overflow,.ssr-nav-panel) {
  background:var(--wiki-canvas); border:1px solid var(--wiki-line); color:var(--wiki-ink);
  box-shadow:var(--wiki-shadow); padding:12px 8px calc(24px + env(safe-area-inset-bottom,0px));
}
html[data-wiki-design="reading"] .nav .wiki-nav .WikiNav-Drawer { top:48px; max-height:calc(100dvh - 48px); }
html[data-wiki-design="reading"] .nav .wiki-nav .WikiNav-Overflow { border-radius:12px; }
html[data-wiki-design="reading"] :is(.nav .wiki-nav .WikiNav-Drawer,.nav .wiki-nav .WikiNav-Overflow,.ssr-nav-panel) a {
  height:auto; min-height:44px; padding:12px 16px; line-height:1.5; border-radius:8px; box-shadow:none;
}
html[data-wiki-design="reading"] :is(.nav .wiki-nav .WikiNav-Drawer,.nav .wiki-nav .WikiNav-Overflow,.ssr-nav-panel) :is(.nav-a-active,.ssr-topheader-current) {
  background:var(--wiki-tint); color:var(--wiki-ink); box-shadow:none;
}
html[data-wiki-design="reading"] .nav .nav-tool { margin:0 16px 0 12px; }
html[data-wiki-design="reading"] :is(.Themer,.rn-i18n-select,.SearchInput) { color:var(--wiki-muted); }
html[data-wiki-design="reading"] .Themer:hover { color:var(--wiki-accent); }
html[data-wiki-design="reading"] .rn-i18n-select-name { margin:0 12px; }
html[data-wiki-design="reading"] .rn-i18n-select-list {
  top:48px; background:var(--wiki-canvas); border:1px solid var(--wiki-line);
  border-radius:12px; box-shadow:var(--wiki-shadow); overflow:hidden; min-width:100px;
}
html[data-wiki-design="reading"] .rn-i18n-select-list-item { color:var(--wiki-muted); border:0; }
html[data-wiki-design="reading"] .rn-i18n-select-list-item:hover { background:var(--wiki-soft); color:var(--wiki-ink); border:0; }
html[data-wiki-design="reading"] .SearchInput { font-size:14px; padding:0 8px; }
html[data-wiki-design="reading"] .SearchInput-Icon { margin-right:8px; }
html[data-wiki-design="reading"] .SearchInput-Icon:hover { color:var(--wiki-ink); }
html[data-wiki-design="reading"] .SearchInput-Input {
  background:transparent; color:var(--wiki-ink); border-radius:8px;
  font:inherit; line-height:20px; height:32px; box-sizing:border-box; vertical-align:middle;
  padding:6px 0; transition:width .18s ease;
}
html[data-wiki-design="reading"] .SearchInput-Input:focus { background:var(--wiki-input-fill); padding:6px 8px; border:0; outline:none; box-shadow:none; }
html[data-wiki-design="reading"] .SearchInput-List:not(:empty) {
  top:56px; right:24px; margin:0; width:440px; box-sizing:border-box; max-width:calc(100vw - 32px);
  max-height:calc(100dvh - 80px - env(safe-area-inset-bottom,0px)); overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain;
  padding:8px; border:1px solid var(--wiki-line); border-radius:16px;
  background:var(--wiki-canvas); color:var(--wiki-muted); box-shadow:var(--wiki-shadow);
}
html[data-wiki-design="reading"] .SearchInput-List:empty { display:none; }
html[data-wiki-design="reading"] .SearchInput-List-Name {
  color:var(--wiki-subtle); background:transparent; font-size:12px; font-weight:500;
  line-height:1.6; padding:8px 12px 0;
}
html[data-wiki-design="reading"] .SearchInput-List li a {
  color:var(--wiki-ink); background:transparent; padding:8px 12px 12px;
  border:0; border-radius:8px; font-size:14px; white-space:normal;
}
html[data-wiki-design="reading"] .SearchInput-List li a:hover { background:var(--wiki-soft); border:0; color:var(--wiki-ink); }
html[data-wiki-design="reading"] .SearchInput-List-Key { background:var(--wiki-tint); color:var(--wiki-ink); }
html[data-wiki-design="reading"] .SearchInput-List-Head { display:none; }
html[data-wiki-design="reading"] .main-wiki { margin-top:48px; padding-bottom:64px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki,.ssr-wiki) { margin:0 32px; }
html[data-wiki-design="reading"] .ssr-wiki { padding-bottom:64px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki-Body,.ssr-reading-column) {
  max-width:960px; padding:0 40px; box-sizing:border-box;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Title,.ssr-content-title) {
  font-size:38px; font-weight:500; line-height:1.25; letter-spacing:-0.76px;
  color:var(--wiki-ink); margin:48px 0 32px; overflow-wrap:anywhere;
}
html[data-wiki-design="reading"] .ssr-wiki .ssr-content-title { margin-top:96px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) {
  font-size:16px; font-weight:400; line-height:1.8;
  color:var(--wiki-muted); background:transparent; margin:16px 0; padding:0;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) :is(h1,h2,h3,h4,h5,h6) {
  color:var(--wiki-ink); font-weight:500; line-height:1.4; word-break:normal; scroll-margin-top:72px;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) h1 { font-size:32px; letter-spacing:-0.64px; margin:40px 0 20px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) h2 { font-size:24px; letter-spacing:-0.48px; margin:40px 0 16px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) h3 { font-size:20px; letter-spacing:-0.4px; margin:32px 0 12px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) h4 { font-size:18px; margin:24px 0 12px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) :is(ul,ol) { padding-left:24px; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) li { margin:6px 0; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) a:not(.Blog-Main-Content-Edit-A) {
  color:var(--wiki-ink); background:transparent; border:0;
  text-decoration:underline; text-decoration-color:var(--wiki-accent); text-underline-offset:4px; text-decoration-thickness:1px;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) a:not(.Blog-Main-Content-Edit-A):hover { background:var(--wiki-tint); color:var(--wiki-ink); }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) blockquote {
  margin:24px 0; padding:16px 20px; border-left:2px solid var(--wiki-accent);
  background:var(--wiki-soft); color:var(--wiki-muted); border-radius:0 8px 8px 0;
  font-family:inherit; font-size:16px; font-weight:400; font-style:normal;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) blockquote p { background:transparent; color:inherit; margin:0; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) :not(pre) > code {
  color:var(--wiki-ink); background:var(--wiki-panel); border-radius:4px; padding:2px 5px; font-size:.875em;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) pre {
  margin:24px 0; padding:20px; border-radius:12px; font:14px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;
  background:#24211f; color:#e7e5e4;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) hr { margin:32px 0; border:0; border-top:1px solid var(--wiki-line); }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) table {
  width:100%; border-collapse:collapse; background:var(--wiki-canvas); color:var(--wiki-muted);
  font-size:14px; line-height:1.6; margin:24px 0;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) :is(th,td) {
  min-width:0; padding:12px 16px; border:1px solid var(--wiki-line); text-align:left;
  background:var(--wiki-canvas); color:var(--wiki-muted); font-size:14px;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Content,.ssr-content-main) th { font-weight:500; color:var(--wiki-ink); background:var(--wiki-soft); }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Wiki-Date,.ssr-content-dates) {
  margin:32px 0 12px; color:var(--wiki-subtle); font-size:12px; line-height:1.6;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside,.ssr-wiki-menu) {
  top:48px; height:calc(100dvh - 48px); background:var(--wiki-soft); border-color:var(--wiki-line); right:0;
}
/* Hide the directory scrollbar while retaining native scrolling and its bounds. */
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside,.ssr-wiki-menu,.ssr-wiki-menu > nav) { scrollbar-width:none; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside,.ssr-wiki-menu,.ssr-wiki-menu > nav)::-webkit-scrollbar { display:none; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside-Content { margin:40px 24px 96px; }
html[data-wiki-design="reading"] .ssr-wiki-menu > nav { margin:40px 24px 96px !important; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Blog-A,.ssr-wiki-menu .ssr-a) {
  display:block; color:var(--wiki-muted); padding:6px 12px; border:0; border-radius:6px;
  font-size:14px; line-height:1.65; font-weight:400; white-space:normal; overflow-wrap:anywhere;
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Blog-A:hover,.ssr-wiki-menu .ssr-a:hover) { background:var(--wiki-panel); color:var(--wiki-ink); }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Blog-A-Active,.ssr-wiki-menu .ssr-a-active) {
  background:var(--wiki-tint); color:var(--wiki-ink) !important; font-weight:500; border:0; border-radius:0 6px 6px 0; box-shadow:inset 2px 0 var(--wiki-accent);
}
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul-Name,.ssr-dir) {
  color:var(--wiki-subtle); font-size:12px; font-weight:500; letter-spacing:0; line-height:1.6;
}
/* Legacy dark CSS colors nested labels and SVGs directly; keep them in sync with the row. */
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul-Name,.Blog-Wiki .Blog-Aside .Ul-Btn,.ssr-dir) * { color:inherit; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul-Name:hover,.ssr-dir:hover) { background:transparent; color:var(--wiki-ink); outline:none; }
html[data-wiki-design="reading"] .ssr-div-name:hover { color:inherit; outline:none; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside .Ul-Btn { color:var(--wiki-subtle); }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside :is(.Ul-Btn:hover,.Tree-Li:has(> .Ul-Name:hover) > .Ul-Btn) { color:var(--wiki-ink); }
/* Match the static and React directory boxes, including nested lists. */
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside,.ssr-wiki-menu) { box-sizing:border-box; font-size:14px; line-height:1.65; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul,.ssr-wiki-menu .ssr-ul) { list-style:none; margin:0; padding:0 0 0 1.2rem; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Blog-Tree-Root,.ssr-wiki-menu .ssr-tree-root) { list-style:none; margin:0; padding:0; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside .Tree-Li { display:grid; grid-template-columns:16px minmax(0,1fr); line-height:1.65; overflow:visible; white-space:normal; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside .Tree-Li > :is(.Ul,.Blog-A) { grid-column:1 / -1; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul-Name,.ssr-div-name) { display:block; box-sizing:border-box; min-height:32px; margin:0; padding:6px 0; font-size:12px; line-height:1.6; overflow-wrap:anywhere; white-space:normal; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside .Ul-Name { grid-column:2; }
html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Aside .Ul-Btn,.ssr-dir-btn) { display:flex; align-items:center; justify-content:center; width:16px; }
html[data-wiki-design="reading"] .ssr-dir { display:grid; grid-template-columns:16px minmax(0,1fr); min-height:32px; list-style:none; cursor:pointer; }
html[data-wiki-design="reading"] .ssr-dir::-webkit-details-marker { display:none; }
html[data-wiki-design="reading"] .ssr-dir .TreeBtn { transform:rotateX(0deg); }
html[data-wiki-design="reading"] .ssr-dir-node[open] > .ssr-dir .TreeBtn { transform:rotateX(180deg); }
html[data-wiki-design="reading"] .ssr-li { line-height:1.65; }
html[data-wiki-design="reading"] :is(.ssr-directory-label,.Blog-Wiki .FullWinBtn,.Blog-Wiki .AniBtn,.Blog-Wiki .ScrollToTop) {
  color:var(--wiki-muted); background:var(--wiki-soft); border-color:var(--wiki-border); box-shadow:none;
}
html[data-wiki-design="reading"] .Blog-Wiki :is(.FullWinBtn,.AniBtn,.ScrollToTop) { border-radius:99px; }
html[data-wiki-design="reading"] .WikiMermaid-Diagram { background:var(--wiki-soft); border-color:var(--wiki-line); border-radius:12px; }
html[data-wiki-design="reading"] :is(.WikiCode-Copy,.WikiMermaid-Toggle) { border-radius:99px; border-color:#625952; color:#e7e5e4; background:#302b26; }
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) {
  margin-top:0; padding:64px 0 32px; background:var(--wiki-soft); border-top:1px solid var(--wiki-line);
  color:var(--wiki-subtle); font-size:14px; line-height:1.6;
}
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links { width:70%; }
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links_content { padding:0 72px; gap:48px; }
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links-head {
  padding-right:0; text-align:left; color:var(--wiki-subtle); font-size:12px; line-height:1.8;
}
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .container { gap:32px; }
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-block-title {
  color:var(--wiki-accent-text); font-size:12px; line-height:1.5; letter-spacing:.04em; font-weight:500;
}
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-block-list-item-link {
  color:var(--wiki-muted); font-size:14px; line-height:2; text-decoration:none;
}
html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-block-list-item-link:hover { color:var(--wiki-ink); text-decoration:underline; text-decoration-color:var(--wiki-accent); text-underline-offset:4px; }
html[data-wiki-design="reading"] :is(a,button,summary,[role="button"]):focus-visible { outline-color:var(--wiki-accent); }
html[data-wiki-design="reading"] #nprogress .bar { background:var(--wiki-accent); }
html[data-wiki-design="reading"] #nprogress .peg { box-shadow:none; }
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent {
  --recent-ink:var(--wiki-ink); --recent-muted:var(--wiki-subtle); --recent-line:var(--wiki-line);
  --recent-hover:var(--wiki-soft); --recent-accent:var(--wiki-accent);
}
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent h2 { font-size:20px; line-height:1.5; margin:0 0 12px; }
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent-list { margin:0; padding:0; list-style:none; }
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li { margin:0; padding:0; }
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a {
  background:transparent; color:var(--wiki-ink); text-decoration:none; border:0;
}
html[data-wiki-design="reading"] :is(.ssr-content-main,.Blog-Wiki .Blog-Main-Content) .wiki-recent-list > li > a:hover { background:var(--wiki-soft); }
html[data-wiki-design="reading"].wiki-fullwin :is(.Blog-Wiki,.ssr-wiki),
html[data-wiki-design="reading"].wiki-rss-reading :is(.Blog-Wiki,.ssr-wiki) { margin:0; }
html[data-wiki-design="reading"].wiki-rss-reading .ssr-content-title { margin-top:48px; }
@media (max-width:790px) {
  html[data-wiki-design="reading"] .nav .wiki-nav { padding:0 8px; }
  html[data-wiki-design="reading"] .ssr-topheader > nav { padding:0 8px; }
  html[data-wiki-design="reading"] .ssr-nav-drawer { flex-basis:40px; }
  html[data-wiki-design="reading"] .ssr-nav-toggle { width:40px; height:48px; color:var(--wiki-muted); }
  html[data-wiki-design="reading"] .ssr-nav-panel { top:48px; }
  html[data-wiki-design="reading"] :is(.ssr-topheader-a,.nav .wiki-nav .WikiNav-Link,.nav .wiki-nav .WikiNav-Control) { padding-left:8px; padding-right:8px; }
  html[data-wiki-design="reading"] .nav .nav-tool { margin:0 8px; }
  html[data-wiki-design="reading"] .rn-i18n-select-name { margin:0 8px; }
}
@media (max-width:740px) {
  html[data-wiki-design="reading"] :is(.Blog-Wiki,.ssr-wiki) { margin:0; }
  html[data-wiki-design="reading"] :is(.Blog-Wiki-Body,.ssr-reading-column) { padding:0 24px; }
  html[data-wiki-design="reading"] :is(.Blog-Wiki .Blog-Main-Title,.ssr-content-title) { font-size:28px; line-height:1.4; letter-spacing:-.4px; margin:32px 0 24px; }
  html[data-wiki-design="reading"] .ssr-wiki .ssr-content-title { margin-top:80px; }
  html[data-wiki-design="reading"] .ssr-wiki .ssr-wiki-menu { top:auto; height:0; }
  html[data-wiki-design="reading"] .ssr-wiki-menu > nav {
    top:48px; width:100vw; max-width:none; border-left:0; margin:0 !important; padding:16px 16px calc(100px + env(safe-area-inset-bottom,0px));
    background:var(--wiki-soft); border-color:var(--wiki-line);
  }
  html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside { top:48px; padding-top:0; height:calc(100dvh - 48px); box-sizing:border-box; }
  html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside-Content { margin:16px 16px 100px; }
  html[data-wiki-design="reading"] .Blog-Wiki .Blog-Main-Content > pre { margin:24px 0 !important; border-radius:12px !important; }
  html[data-wiki-design="reading"] .SearchInput { padding:0 4px; }
  html[data-wiki-design="reading"] .SearchInput-List:not(:empty) { left:16px; right:16px; width:auto; }
  html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links { width:100%; }
  html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links_content { padding:0 24px; gap:32px; }
  html[data-wiki-design="reading"] :is(.footer-wiki,.ssr-footer) .sitebottom-links-head { text-align:left; margin-top:0; }
  html[data-wiki-design="reading"].wiki-rss-reading .ssr-content-title { margin-top:32px; }
}
@media (prefers-reduced-motion:reduce) {
  html[data-wiki-design="reading"] *,html[data-wiki-design="reading"] *::before,html[data-wiki-design="reading"] *::after { scroll-behavior:auto; }
}

/* Reading mode uses the entire viewport and keeps its directory handle. */
html[data-wiki-design="reading"].wiki-fullwin .main-wiki,
html[data-wiki-design="reading"].wiki-rss-reading .main-wiki { margin-top:0 !important; padding-bottom:0; }
html[data-wiki-design="reading"]:not(.wiki-fullwin):not(.wiki-rss-reading) .main-wiki { margin-top:48px !important; }
html[data-wiki-design="reading"].wiki-fullwin .Blog-Wiki .Blog-Aside,
html[data-wiki-design="reading"].wiki-rss-reading .Blog-Wiki .Blog-Aside,
html[data-wiki-design="reading"].wiki-rss-reading .ssr-wiki-menu { top:0; height:100dvh; padding-top:0; }
html[data-wiki-design="reading"].wiki-rss-reading .ssr-directory-toggle:checked ~ nav { background:var(--wiki-soft); border-color:var(--wiki-line); }
@media(max-width:740px) {
  html[data-wiki-design="reading"].wiki-rss-reading .ssr-wiki-menu { height:0; }
  html[data-wiki-design="reading"].wiki-rss-reading .ssr-wiki-menu > nav { top:0; }
}

html[data-wiki-design="reading"] .SearchInput-List li .SearchInput-List-AText { box-sizing:border-box; display:flex; align-items:center; justify-content:space-between; gap:16px; min-height:44px; line-height:1.6; padding:12px; }
html[data-wiki-design="reading"] .SearchInput-List-Arrow { flex:none; color:var(--wiki-subtle); margin-left:auto; }
html[data-wiki-design="reading"] .SearchInput-List-More { border-top:1px solid var(--wiki-line); margin-top:8px; padding-top:8px; }

/* The search popup owns scrolling while its backdrop covers the reading surface. */
html[data-wiki-design="reading"] .SearchInput-Backdrop { position:fixed; inset:48px 0 0; z-index:1; touch-action:none; }
html[data-wiki-design="reading"] .SearchInput-List { z-index:2; }
html[data-wiki-design="reading"] .SearchInput-List li a { overflow:visible; }
html[data-wiki-design="reading"] .SearchInput-List-AText > span:first-child { min-width:0; overflow-wrap:anywhere; }
html[data-wiki-design="reading"] .SearchInput-List .SearchInput-List-More { height:auto; padding:8px 12px 4px; font-size:12px; line-height:1.6; }
html[data-wiki-design="reading"] .SearchInput-List .SearchInput-List-More a { padding:0; font-size:12px; line-height:1.6; }

html[data-wiki-design="reading"] .Blog-Wiki :is(.AniBtn,.ScrollToTop) {
  box-sizing:border-box; width:48px; height:48px; padding:0; border-radius:50%; line-height:48px;
}
html[data-wiki-design="reading"] .Blog-Wiki .AniBtn {
  appearance:none; -webkit-tap-highlight-color:transparent; outline:none;
}
html[data-wiki-design="reading"] .Blog-Wiki .AniBtn-Col {
  box-sizing:border-box; width:100%; height:100%; line-height:1; outline:none;
}
html[data-wiki-design="reading"] .Blog-Wiki .AniBtn:focus-visible {
  outline:2px solid var(--wiki-accent); outline-offset:3px;
}
@media(max-width:740px) {
  html[data-wiki-design="reading"] .ssr-directory-label {
    display:flex; align-items:center; justify-content:center; border:1px solid var(--wiki-border);
    box-sizing:border-box; width:48px; height:48px; padding:0; border-radius:50%; text-align:center; line-height:48px;
  }
  html[data-wiki-design="reading"] .ssr-directory-toggle { width:48px; height:48px; margin:0; padding:0; }
  html[data-wiki-design="reading"] .ssr-directory-toggle:checked + .ssr-directory-label .AniBtn-Glyph path { transform:rotate(180deg); }
}

html[data-wiki-design="reading"] .Blog-Wiki .AniBtn-Col { align-items:center; justify-content:center; }
html[data-wiki-design="reading"] .AniBtn-Glyph { display:block; flex:none; }

@media(min-width:741px) {
  html[data-wiki-design="reading"].wiki-rss-reading .ssr-wiki-menu { display:none; }
}

/* Rotate each chevron around its own center, without swapping their positions. */
html[data-wiki-design="reading"] .AniBtn-Glyph path {
  transform-box:fill-box; transform-origin:center; transform:rotate(0deg);
  transition:transform .2s ease;
}
html[data-wiki-design="reading"] .AniBtn[aria-expanded="true"] .AniBtn-Glyph path { transform:rotate(180deg); }
@media(prefers-reduced-motion:reduce) {
  html[data-wiki-design="reading"] .AniBtn-Glyph path { transition:none; }
}

/* Keep table margins outside the scroll wrapper so adjacent margins still collapse. */
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Main-Content .blog_table_wrap { margin:24px 0; }
html[data-wiki-design="reading"] .Blog-Wiki .Blog-Main-Content .blog_table_wrap table { margin:0; }

html[data-wiki-design="reading"] .Blog-Wiki .Blog-Aside .Blog-Tree-Root { list-style:none; margin:0; padding:0; }

/* Prevent touch browsers from zooming when the search field receives focus. */
@media (max-width:740px), (pointer:coarse) {
  html[data-wiki-design="reading"] .SearchInput-Input { font-size:16px; }
}
`;
module.exports = { wikiDesignStyle };
