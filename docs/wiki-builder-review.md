# Wiki-builder integration review

Scope: Markdown → wiki-builder → generated HTML/globals → wiki mode. The standalone app's routes and features are outside this review. Project knowledge stays in the repository, not `~/ai`.

## Confirmed issues and fixes

| Area | Issue | Fix |
| --- | --- | --- |
| Tab navigation | Earlier article pages lacked entries for groups rendered later | Collect the full navigation entry map before rendering any page |
| Homepage | First-file selection could choose an agent instruction document | Exclude instruction documents from menu/home selection, prefer README and support an explicit root home filename |
| Directory routes | Matching only a Markdown basename confused duplicate names and even directories with articles | Build the menu from complete source paths and attach route metadata only to leaves |
| Root articles | Only the selected home Markdown was copied into the menu source | Include all root Markdown files and identify the real home node explicitly |
| Nav trees | Root-level articles could leak into other groups; redundant group folders and nested paths could be mishandled | Share only the actual home node, filter all other articles by nav, lift only a matching outer tab folder, retain nested paths |
| Expansion | Browser URLs use hashed routes while tree nodes use source paths | Resolve the current route back to its tree node before expanding ancestors, with segment boundaries |
| Article links | Inline, list, reference, relative and HTML source links were not consistently rewritten; wiki rendering stripped external `.md` suffixes | Resolve known source links to their own nav/route while preserving query/fragment and code examples; preserve external `.md` URLs in wiki mode |
| Data injection | Quotes, backticks and closing script tags in titles/filenames could break page initialization | Serialize injected globals as escaped JSON; preserve dictionary keys such as `__proto__` safely |
| SEO | Raw Markdown/image markup leaked into summaries, template titles were matched literally, and nested-basename sitemap URLs could be wrong | Generate plain-text escaped summaries, replace template metadata generically, add canonical URLs, normalize basename and use explicit sitemap paths |
| Dates/semantics | React removed the prerendered publication dates and introduced nested main landmarks | Keep one main landmark and an article/section wrapper in wiki mode, preserving publication/modification time elements |
| 404 recovery | Substring matches could target directories or unrelated articles; percent decoding could throw; self redirects were possible | Match complete numeric routes/source paths first, retain ambiguous choices, do not auto-redirect partial matches, exclude the current URL and safely decode URLs |
| 404 SEO | Error pages could look indexable; an actual article titled `404` could be treated as an error | Emit an explicit error-page flag, noindex the generated 404 page and omit its canonical |
| Date keys | A nested directory named blog could truncate Git-date lookup keys | Keep relative source paths intact and verify agreement with article route IDs |
| Numeric nav | Colon-delimited metadata confused a numeric nav with an article ID | Generate explicit `name:id:@nav` leaves, keeping existing IDs/URLs and reading legacy payloads in both parsers; requires the companion template update |
| Source collection | Shell staging failed on a real blog directory and excluded names containing blog | Snapshot source Markdown directly with filesystem traversal before writing output, without moving/removing source directories |
| Named root folders | tree-lang treated every directory named root as its synthetic root | Compute wiki paths from parent identity and render only the actual root as synthetic; standalone parsing stays unchanged |
| Heading links | Chinese headings had empty IDs and React discarded heading IDs; hash changes also overwrote the SEO title | Supply unique Unicode fallback IDs while retaining existing English IDs, reuse IDs in ordinary/KaTeX rendering, and keep wiki document titles on hash changes |
| Home labels | Splitting metadata on the first colon truncated colon-containing home filenames | Parse the full leaf metadata before selecting its display name |
| Recovery suffixes | Exact 404 recovery dropped query parameters and fragments | Preserve both when redirecting to the recovered article |
| Local resources | Removing blog staging broke legacy resource URLs; relative images/attachments were resolved from hashed article URLs | Resolve known resources from the original source file and include basename/encoded filenames; rewrite each page once so actual blog directories are not mistaken for the legacy prefix |
| Literal directory names | Client-side folder lifting parsed colon/digit directory names as leaf metadata | Compare literal directory titles, consistent with the static renderer |
| Initial fragment position | React removed the prerendered anchor target and reset its initial position | Restore the fragment inside the new root after mount effects, including lazy KaTeX content and recovered 404 URLs |
| Wiki path collision | The legacy wiki data file collided with a real wiki directory or nav | Always emit wiki.txt and retain the legacy data file only when no directory/nav conflict exists; injected menu data remains the runtime source |
| 404 path certainty | A matching basename under a wrong parent was considered exact; blog numeric routes could be mistaken for numeric titles | Keep wrong-parent name matches as suggestions, consider complete numeric routes and source aliases together, retain ambiguous choices, and do not recover any known current route to a different article |
| 404 presentation | Candidate choices dropped the original 404 heading/explanation and lost query/fragment on manual clicks | Retain error content for suggestions/ambiguous results; only exact automatic recovery shows loading, and manual choices retain URL suffixes |
| Static GFM content | Tables, task lists and strikethrough were emitted as literal Markdown while the client rendered structure | Enable the same three syntax features in Showdown so source HTML and plain-text summaries contain meaningful structure/text |
| Parenthesized links | A regex stopped link destinations at the first parenthesis | Scan balanced/escaped destination parentheses before converting known article/resource paths, preserving external links and code examples |
| Root 404 dates | The error page reused the CRC ID of a real root 404.md article, leaking its legacy update timestamp into the error UI | Give the generated error page no article ID; retain timestamps and selection only for the real article. Static selection previously stayed empty because numeric and string IDs differed, so no static mis-selection is claimed as reproduced |
| Home fallback dates | The static home and its alias omitted dates, but the legacy update timestamp made React add a date after takeover | Emit the legacy timestamp only for articles; keep home/alias/error date fields empty while preserving the homepage sitemap lastmod |

## Verification

- `yarn test`: 16 builder tests, including homepage selection and full static generation, duplicate basenames, dotted/colon names, dictionary keys, inline/reference/parenthesized links, canonical/sitemap/robots, all-page nav entries, nesting, Git dates, error-page flags, numeric nav, named source directories, heading IDs, local resources, static GFM content and wiki directory/nav collisions.
- `yarn package`: Action bundle built successfully.
- Companion wiki `yarn test:wiki`: 14 tests covering nav trees, literal directory names, nested route lookup, numeric nav and named roots, heading ID reuse/fragment restoration, 404 ambiguity/full-route matching/wrong-parent suggestions/blog numeric ambiguity/malformed percent sequences/self-loop protection and automatic/manual query/fragment retention, real articles titled 404 and external Markdown URLs without changing standalone behavior.
- Companion wiki `yarn build:wiki`: succeeded.
- Full-generation tests were also run against the newly built wiki template and packaged Action entry.
- Local browser checks used a generated fixture site: home → essays → life, nested article expansion/highlighting, cross-group search followed by navigation, exact legacy-path 404 recovery, multiple 404 choices, partial suggestions without redirect, wrong-parent numeric routes, malformed-percent URLs and normal articles titled 404.
- React takeover was checked to leave one main landmark; article publication/modification dates were checked with seeded fixture timestamps. Real timestamp extraction is separately covered using actual Git commits and a rename.
- Second-pass local browser checks confirmed numeric-tab → life navigation/highlighting, real root/subdirectory expansion, full colon-containing home labels, Chinese anchor targets with unchanged document titles, and 404 recovery from the wrong group to a numeric nav.
- Third-pass checks reproduced the initial fragment loss after React takeover and verified the fix with long articles, direct links, 404 query/fragment recovery and lazy KaTeX rendering. Browser checks also confirmed successful image loading from home/nested articles, literal colon/digit directories, canonical/language/title retention and one main landmark.
- Fourth-pass checks verified nested-parenthesis article links, active blog navigation, matching GFM tables/task/strikethrough content after takeover, wrong-parent requests staying on a noindex 404 with its heading/explanation, and manual recovery retaining query/fragment.
- Fifth-pass checks expanded permanent generation assertions to every page's links, selected menu entry, canonical and description counts, including literal metadata-like directory names. An additional 15-page/7-group comparison used the companion frontend's actual tree parsing/filtering/path lookup modules and confirmed identical static/client menu links and expanded directories, valid tab targets, and seeded Git publication dates.
- A root 404.md article with real Git history reproduced timestamp leakage on the generated error page. The corrected packaged Action and browser checks confirmed the error page has no update timestamp, visible date, canonical or selected article; the real 404 article retains its publication date, canonical and selected state.
- Sixth-pass browser checks reproduced the home-only legacy date appearing after takeover, then verified its removal on both home URLs while normal articles retained Git publication/modification data and active navigation. The real-Git generation regression also checks that the homepage sitemap lastmod is preserved.
- Additional one-off seeded model checks (seed 137) used 40 directory trees with numeric/Chinese/reserved-key navs, literal root/colon/dotted directory names, root articles and nested paths: 3,640 static/client menu comparisons and 520 reachable-page expansion comparisons passed. These are helper-level comparisons, not 3,640 browser page visits.

The repository's default `tsc --noEmit` remains blocked by the existing `lz-string` ambient type package. An explicit-ambient-types diagnostic additionally reports existing dependency declaration conflicts and unrelated API lyric typing errors. These are outside the wiki integration scope; a clean whole-repository type check is not claimed.

## Publishing

These checks are local, not a production deployment. Merge the companion wiki changes and manually trigger its Build Wiki workflow; do not commit local `release/` or template archives. Then update the consuming site to the fixed builder and rebuild it. `dist/index.js` is part of the builder change.

The host remains responsible for returning real HTTP 404 statuses and for the domain-root robots.txt. Generated 404 markup supplies noindex and safe client recovery, not a server-side redirect. Git first-commit dates are historical publication fallbacks, not proof of the first live publication date.

## 静态导航与 React 接管（2026-12-08）

移动端导航统一以 790px 为断点，静态 HTML 在首页链接前渲染 2rem × 2rem 的原生 details/summary 抽屉按钮；图标尺寸、首页链接内边距、字体与 wiki 的 WikiNav 保持一致。JS 未加载或失败时仍可展开分类，分类链接继续由 nav 生成路径、由 navTitle 提供标题，并预留 16px 加底部安全区。桌面静态导航保留横向滚动。

使用真实 wiki release（导航抽屉分支产物）生成页面，在浏览器比较静态页和 React 接管页：320、768、790px 的首页链接 x=32、导航高度32；791、1440px 的首页链接 x=0、导航高度40。该验证只覆盖导航按钮和首页链接几何位置，不表示整页 CLS 为0：React 的桌面溢出测量以及搜索、语言、主题控件仍可能带来后续变化。原生抽屉打开状态不会传递给 React，接管后以 React 初始关闭状态为准。
