# 阅读样式与本地预览

## 范围与同步

- 48px 浅色导航、细线与少量橙色强调；统一导航抽屉、语言菜单、搜索结果和页脚。
- 16px 中文正文与 1.8 行高，统一标题、引用、表格、代码块、日期和最近文章。
- 保留深色模式、移动端安全距离、按需代码高亮和 Mermaid 加载方式。
- 普通桌面页面显示目录，移除 wiki 的侧边折叠按钮；全屏和 RSS 阅读隐藏桌面目录。移动端保留 48px 圆形目录按钮，双箭头使用同一 SVG 坐标系，点击无默认 outline，键盘焦点保留提示。
- 搜索每个结果显示一次完整标题；弹层打开后锁定背景滚动，清空或关闭时恢复。输入框无边框与阴影，仅使用淡底色。选中目录项的左侧标记为直线。

`wiki/src/style/wiki-design.css` 与本仓库 `wiki-design-style.js` 的 CSS 保持一致。前端仅在 wiki 入口引入，并以 `html[data-wiki-design="reading"]` 隔离。builder 直接在 HTML 声明该属性并内联相同样式；普通正文沿用原 DOM，公式回退也使用同样规则。使用系统字体，无新增外部字体、脚本或样式请求。独立应用保持既有外观与操作。

## 本地启动

预览脚本 `/Users/muhai/github/wiki-builder/scripts/preview-design.js` 是本仓库提供的本地工具，依赖现有 `test-support/build-site.js` 的隔离构建机制。它拦截 Git 写入和远端模板下载，使用本地模板归档、中文站内容和 links.json，关闭广告、统计和评论。预览 Git 日期不代表正式构建，最近文章顺序仅用于样式检查。

先在 `/Users/muhai/github/wiki` 执行 `yarn build:wiki`。不要提交本地生成的 release/ 或 build/wiki-release.tar.gz。

```sh
cd /Users/muhai/github/wiki-builder
WIKI_TEMPLATE_TAR=/Users/muhai/github/wiki/build/wiki-release.tar.gz \
node /Users/muhai/github/wiki-builder/scripts/preview-design.js /Users/muhai/github/zh
```

访问 `http://127.0.0.1:4173/zh/`。生成文件位于仓库 `.preview/reading-*`，由 `.preview/.gitignore` 忽略；用 `PORT` 指定其他端口。修改后重建模板与 dist，再重启预览进程。

## 回归检查

使用 `WIKI_TEMPLATE_TAR` 指向本地模板归档，并在 wiki-builder 根目录运行：

```sh
node scripts/verify-reading-browser.js
node scripts/verify-recent-list-browser.js
node scripts/verify-fullwin-menu-browser.js
```

覆盖正文原 DOM 接管、几何尺寸、按需高亮、复制、表格、公式、导航、404、暗色、尺寸切换、最近文章连续可见性，以及移除侧边开关后的全屏/RSS/移动端目录布局。最近文章检查包含 1440px / 390px、两种主题、普通与数学页面。

启动本地预览后，`node scripts/verify-search-scroll-browser.js` 验证桌面和移动端的单层列表滚动、背景滚轮锁定、点击背景关闭与清空恢复。

原始标题的尺寸与位置与 React 保持一致，避免样式优先级造成接管时 48px 偏移；搜索输入框固定 32px 高，避免继承导航行高导致溢出。

目录按钮的双箭头各自绕中心旋转 200ms，保留固定位置与对称间距；开启减少动态效果时直接切换。移动端目录已经从 48px 导航下方开始，因此不再叠加顶部 padding，目录内容上边距为 16px，RSS/全屏沿用顶部 0 的布局。广告容器与静态占位均复用阅读列宽度和内边距，避免旧正文容器限宽造成错位；浏览器回归检查其接管前后尺寸及桌面、移动端、RSS 下的正文对齐。

表格的 24px 外边距统一放到滚动容器外部，避免 React 加入滚动容器后让后续内容和广告整体下移 24px。
