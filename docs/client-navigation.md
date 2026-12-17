# wiki-builder 客户端导航

本轮实现仅用于 wiki 模式。源码分别在 wiki/src/utils/wikiNavigation.ts、wiki/src/wiki.tsx、wiki/src/pages/blog/index.tsx，以及本仓库 index.js。

首次访问仍使用完整静态 HTML，原文、语义结构、SEO 与无 JS 导航不变。接管后的普通站内链接通过 fetch 获取目标静态 HTML、pushState 更新地址，并复用 React 外壳；不另建正文接口、不新增路由依赖、不重复注入统计脚本。保留现有 GA 配置，不额外手工上报 page_view，以免与 GA4 的历史变化监测重复。

## 数据约定

- meta[name=wiki-navigation] 的值为 1:共享外壳指纹。指纹包含模板、菜单、站点配置、底部链接与 Git 时间数据。混合部署或配置变更时回退到整页加载。
- #wiki-page-bootstrap 保持原有 window.__* 字面量注入格式。客户端只从指定脚本中提取白名单页面字段并 JSON.parse，不 eval、不执行抓取到的脚本，也不额外复制一份正文数据。
- 页面标题、description、keywords、robots、canonical、article/OG/Twitter 元数据、JSON-LD、html lang 同步替换。主题保持当前用户选择。
- 普通正文直接移动 builder 已生成的节点，高亮/Mermaid 保持按需；公式页保留原来的异步渲染。切页卸载旧正文观察器、图表与评论，广告节点每页重建一次。
- 有 script 或 on* 属性的自定义正文使用原生整页访问，保留其完整生命周期。

## 交互与边界

支持导航、正文、最近文章、目录与搜索结果的链接；目录按目标页展开，移动菜单和搜索弹窗正确关闭。全屏模式在连续阅读中保留，from=rss 可以进入全屏；离开 RSS 入口时清理其专属 class。404 的标记按当前页读取，精确恢复使用 replace 导航。

点击只接管当前 basename 内的普通左键；保留修饰键、新窗口、下载、外链、资源文件及 data-wiki-reload。跨语言站点的外壳身份不同，使用原生访问。

历史条目保留其他 history.state 字段。滚动事件只更新内存坐标，不高频 replaceState；切页时保存历史条目，前进后退恢复坐标，普通跳转滚到顶部或指定锚点。公式/图片的延迟布局最多恢复 5 秒，用户输入立即终止恢复。快速连续点击通过 AbortController 和提交序号保证最后一次导航生效；请求超时 12 秒后回退原生访问。

内存 HTML 缓存最多 6 页、每条有效期 60 秒；滚动坐标最多 100 条。旧 builder 或旧模板没有该协议时不启用接管。

## 验证入口

本仓库现有 test-support/build-site.js 提供隔离构建；新增 /Users/muhai/github/wiki-builder/scripts/verify-navigation-browser.js 使用 agent-browser CLI（按本机 PATH 调用），以新 wiki 模板跑浏览器集成验证：

```sh
WIKI_TEMPLATE_TAR=/Users/muhai/github/wiki/build/wiki-release.tar.gz \
node /Users/muhai/github/wiki-builder/scripts/verify-navigation-browser.js
```

在工作树测试时，把脚本和模板路径替换为各自 .worktrees/client-navigation 中的路径。该脚本禁用真实统计/评论请求，验证共享 DOM、正文/SEO/语言/目录、前进后退/滚动/锚点、404、全屏/RSS、公式与图表、请求竞态、原生链接行为、移动搜索/抽屉，以及失败/版本不兼容/脚本正文/非法数据的回退。项目实现资料仅保存在仓库内。

## 本轮验证（2026-12-17）

24 项 wiki 测试、37 项 builder 测试与隔离 dist 验证通过。wiki 和 standalone 生产构建通过；standalone 保留既有两项体积提示。客户端导航浏览器验证通过，正常连续切页只加载一个 document；另外验证原节点接管、代码高亮/复制/表格、Mermaid/公式、主题、全屏与移动目录。

模板首屏四个 JS 的独立 gzip 合计从 84,203B 到 87,516B，增加约 3.2KiB；没有引入新的路由库。该数据是构建体积对照，不是线上 Lighthouse 成绩。

## 发布前复查（2026-12-17）

补充检查发现并修复三个边界：刷新/原生导航返回缺少离页坐标保存，#top 无匹配元素时未回到页顶，以及接管补斜杠重定向后保留旧地址。现在 pagehide 保存坐标并释放恢复任务，标签页 sessionStorage 有界保存最近 100 条离页坐标，重新挂载与 BFCache 返回恢复位置，带时间标记防止旧坐标覆盖新历史；目录定位只滚动侧栏，避免副作用拉动正文；#top 仍优先匹配实际元素；所有服务器重定向交给原生导航，保证地址与相对资源基准一致。浏览器集成脚本新增这些回归场景。

修复只涉及 wiki 模板运行时代码；builder 的 Action 实现与 dist 无变化，v0.0.125 可配合修复后的模板使用。

第二轮复查修复 RSS/相同阅读查询跨文章的状态复用：手动退出全屏后访问另一篇同样带 from=rss（或 plain-blog）的文章，按新页面入口重新进入阅读模式；同一文章内的锚点变化保留用户手动退出的选择。浏览器集成新增连续两篇相同查询、手动退出再进入的断言，检查 class 与按钮 aria-pressed 一致。

反向检查同时覆盖已处于阅读模式时切换 plain-blog / plain-menu-blog / RSS：统一按新入口同步全屏 class、菜单显隐与按钮状态，避免仅因 API 已是全屏就漏掉模式切换。RSS 与 plain-blog 优先使用无菜单阅读；standalone 保留原参数处理。
