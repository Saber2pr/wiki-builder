# Lighthouse 检查与优化（2026-12-17）

基线为 wiki `bfe091ab` 与 wiki-builder `a8b329d` / v0.0.121。仅修改 wiki-builder 链路及 wiki 模式，不处理图片，不改变生产环境的广告、统计、评论配置。本轮包含源码优化与发布后线上复测；下表基线与受控对照分别记录，发布后的线上报告另行保存。

## 测试方式

Lighthouse 13.9.0，Chrome 159.0.8154.107，Node 24.13.0。移动端为 412×823、DPR 1.75，模拟 RTT 150ms、吞吐 1638.4kbps、CPU 4 倍降速。每次 CLI 启动独立 Chrome 配置，冷启动、默认清理存储。测试串行执行，测量期间没有运行构建。

原始 HTML / JSON 报告和 `summary.json` 保存在本机仓库 `/Users/muhai/github/wiki-builder/.preview/lighthouse-20261217/`，共 14 份，未纳入 Git。报告里的 TBT 是实验室阻塞指标，不作为线上 INP。

## 线上基线

| 页面 | 设备 | 性能 | 无障碍 | 最佳实践 | SEO | LCP | TBT | CLS |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/zh/` 首页 | 移动 | 88 | 96 | 100 | 100 | 3.1s | 30ms | 0 |
| 随笔 `2348064310`（含 Mermaid、无图片） | 移动 | 89 | 94 | 100 | 100 | 1.6s | 360ms | 0 |
| 随笔 `3043895874`（无图片、无代码） | 移动 | 77 | 94 | 100 | 100 | 3.9s | 50ms | 0 |
| 随笔 `2348064310` | 桌面 | 91 | 91 | 100 | 100 | 0.9s | 0ms | 0 |

这些是不同 URL 的单次线上样本，包含网络与第三方差异，不是站点稳定分数或优化前后对照。纯文字页的较低分数主要落在 LCP，而不是长任务。文档响应约 0.75–0.86s，LCP 分解里的 TTFB 还会随采样变化。

### 发现

1. **图表未进入视口就触发引擎。** 文章 Mermaid 块顶部约 849px，视口 823px；原 200px 预取范围提前加载图表引擎。线上记录 9 个长任务，多个大任务来自图表脚本。
2. **首屏 CSS 偏重且未压缩。** 初始样式共 81,153B，独立 gzip 之和 20,100B；Lighthouse 提示约 4KiB 可压缩及 14KiB 未使用 CSS。入口经组件/页面聚合导出引入了额外样式。
3. **页脚小字对比度。** 12px 的 `#fe551b` 在 `#fafaf9` 上对比度 3.07:1，低于该检查的 4.5:1 要求。
4. **桌面目录根节点语义。** Tree 的根 `li.Tree-Li` 直接落在 section 内，缺少列表父元素。
5. **内容与平台相关项。** 部分 Markdown 从外层 h1 直接进入 h3；首页图片缺少固定尺寸且有尺寸/压缩建议。缓存期限、Cloudflare beacon 和 Google Analytics 也进入了机会项。

## 实施

- 普通代码仍在视口附近 200px 加载高亮；Mermaid 改为实际进入视口后才加载引擎、绘图。保留全部图表类型、源码/失败回退、复制、主题更新及公式页，不新增首屏依赖。首次滚动到图表时仍需要异步加载与绘制。
- wiki 入口和博客组件使用直接导入，减少聚合导出的样式副作用。wiki 构建增加 CSS 压缩；standalone 继续使用原构建最小化设置。
- 页脚文字使用独立的深橙文字色 `#c2410c`，保留既有亮橙线条与焦点色；深色模式保持原色。
- wiki 目录增加原生 ul 根容器，清除根容器默认外边距和缩进；standalone 返回 Fragment，保持原 DOM。
- builder 的内联样式和 wiki 样式同步，更新 dist。

## 受控前后对照

使用同一份中文站文件，分别由已发布模板与本分支模板构建；两个 localhost 服务提供 gzip 和相同缓存头。两组均关闭广告请求、统计、评论和 click-mask，保留 280px 广告占位。这样可隔离应用代码变化，**这些本地结果不等同于优化后的线上成绩**。生产代码的第三方配置没有关闭。

图表页进行了三组串行移动端对照，数值如下（KB 为 1000B）：

| 指标 | 基线 | 优化后 |
| --- | ---: | ---: |
| 性能分（三轮） | 98 / 98 / 98 | 98 / 98 / 98 |
| TBT（三轮） | 84 / 94 / 106ms | 0 / 0 / 0ms |
| 首屏观测到的脚本传输量 | 291,220B | 85,774B（减少约 70.5%） |
| LCP（三轮范围） | 1.85–1.88s | 1.84–1.85s |
| CLS | 0 | 0 |
| 文章无障碍 | 94 | 98 |

最后一组图表页两侧最佳实践、SEO 均为 100。前两组及纯文字对照中，本地 favicon 缺失使最佳实践为 96；最终服务对无图标请求返回 204，独立复核恢复 100，相关原始报告保留。

纯文字页单组对照：性能 98→98、TBT 0→0ms、LCP 1.89→1.84s、CLS 0→0；不能据此宣称稳定的 50ms 线上改善。优化后的首页只复核非性能类别，均为 100；桌面文章无障碍 98，最佳实践与 SEO 均为 100，剩余为 Markdown 标题层级。

### 初始构建资源

从各模板 `release/index.html` 引用中读取资源，逐文件 gzip 后相加：

| 资源 | 基线原始 / gzip | 优化后原始 / gzip |
| --- | ---: | ---: |
| 首屏 JS（4 个） | 317,757 / 86,795B | 310,086 / 84,687B |
| 首屏 CSS（2 个） | 81,153 / 20,100B | 56,847 / 14,276B |

CSS gzip 减少约 29%。图表页较大的脚本收益来自按需加载边界，而非初始 JS 文件本身减少 70%。

## 验证与复现

36 项 builder 测试、24 项 wiki 测试通过，包含隔离 dist 执行。wiki 与 standalone 生产构建通过。浏览器验证普通/临近视口/离屏 Mermaid、流程和时序图、失败恢复、源码与复制、暗色、公式混排，以及正文原 DOM 接管、导航/404、全屏与移动端、最近文章不闪烁。

本仓库新增 `/Users/muhai/github/wiki-builder/scripts/lighthouse-site.js` 用于受控测试，基于仓库现有 `test-support/build-site.js` 进行本地隔离构建，拦截 Git 写入与远端模板下载。示例按主工作区路径书写，工作树测试时替换 `--template`、`--entry` 对应路径：

```sh
node /Users/muhai/github/wiki-builder/scripts/lighthouse-site.js \
  --source /Users/muhai/github/zh \
  --template /Users/muhai/github/wiki/build/wiki-release.tar.gz \
  --entry /Users/muhai/github/wiki-builder/dist/index.js \
  --out /Users/muhai/github/wiki-builder/.preview/new-lighthouse-site \
  --port 4185
```

Lighthouse CLI 来自 npm 的 `lighthouse@13.9.0`，通过 npx 运行，未全局安装。独立 npm 缓存绕开本机旧缓存权限问题：

```sh
npm_config_cache=/Users/muhai/github/wiki-builder/.preview/npm-cache \
npx --yes lighthouse@13.9.0 http://127.0.0.1:4185/zh/essays/3854724251/2348064310/ \
  --chrome-flags='--headless=new --disable-dev-shm-usage' \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output=html --output-path=/Users/muhai/github/wiki-builder/.preview/new-audit
```

## 保留项

图片按用户要求保持原样。原始 Markdown 标题层级没有自动重排，避免改变文章结构和外观。CDN/源站响应头及第三方脚本仍影响线上加载；Lighthouse 的缓存和未使用第三方代码提示不能直接在 builder 里全部消除。上线后需在同样的页面、设备、限速条件复测线上分数。
