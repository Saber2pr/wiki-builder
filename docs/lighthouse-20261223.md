# Lighthouse 复测与样式发现优化

2026-12-23，基线 wiki `92dcc3d0`、wiki-builder `070c0cd`（v0.0.129）。本轮仅修改 builder，不改图片、广告、统计、评论或主题切换效果，也未发布。

## 方法与原始报告

Lighthouse 13.9.0、Chrome 159.0.8154.113、Node 24.13.0。默认移动端模拟：412×823、DPR 1.75、RTT 150ms、1638.4kbps、CPU 4 倍降速。每次启动独立 Chrome，冷缓存。原始 HTML/JSON 报告及 summary.json 在本机仓库 `.preview/lighthouse-20261223/`，不纳入 Git。

线上包含真实第三方服务。首次首页、文章采集出现 NO_FCP，无分数；首页一次重试存在加载超时警告，均不作为稳定成绩。HTTP/1.1 排障运行显式使用了 `--disable-http2 --disable-quic`，不能把它产生的 modern-http 提示视作站点缺陷，也不能直接与默认协议运行比较。

默认协议、延长加载上限至 120 秒的首页样本（`live-home-standard`）无运行警告：性能 62、无障碍 100、最佳实践 73、SEO 100；FCP 3.59s、LCP 4.99s、TBT 190ms、CLS 0。这是本次单次网络样本，不能与此前日期分数直接作代码回归判断。

同条件文章样本（`live-article-standard`）无运行警告：性能 58、无障碍 98、最佳实践 100、SEO 100；FCP/LCP 6.01s、TBT 110ms、CLS 0。实际协议为 h2，文档下载约 10.7s，有效 CSS 请求约 2.5s，空 CSS 请求约 5.5s，网络耗时波动显著。另一次 HTTP/1.1 排障文章样本为 81 分，不混入默认协议对照。

## 发现与改动

- 模板引用了一个 0 字节 CSS 文件，仍形成渲染阻塞请求。builder 现在只删除确认存在且内容为空的普通本地 CSS 引用。
- 有效样式的链接原本在约 70KB 内联样式和页面数据之后。builder 在 head 前部添加同 URL 的 style preload，提前发现资源；原 stylesheet 的位置、属性和级联顺序保持原样。不使用异步切换 media，不引入新样式或首次绘制后补样式。
- 仅处理 wiki 模板中普通的本地 release CSS。外链、文件缺失、media、integrity、disabled 等自定义链接保持原样；不预加载异步公式/图表样式。
- `dist/index.js` 已重新打包，未手工修改 wiki 的 release 产物。

## 三轮受控对照

使用现有 `scripts/lighthouse-site.js`、同一份 zh Markdown 和 wiki 正式模板。两个本地站提供相同 gzip/缓存头，均关闭第三方请求，保留广告占位。对照顺序为基线、优化后交替串行；测量时未运行构建。URL 为 `/zh/essays/3854724251/2348064310/`，未进入视口的 Mermaid 不加载。

| 指标 | 基线三轮 | 优化后三轮 |
| --- | --- | --- |
| 性能 | 98 / 98 / 98 | 99 / 99 / 99 |
| FCP | 1.93 / 1.85 / 1.88s | 1.56 / 1.54 / 1.54s |
| LCP | 1.93 / 1.85 / 1.88s | 1.86 / 1.84 / 1.84s |
| TBT | 0 / 0 / 0ms | 5 / 0 / 0ms |
| CLS | 0 / 0 / 0 | 0 / 0 / 0 |
| 无障碍 / 最佳实践 / SEO | 98 / 100 / 100 | 98 / 100 / 100 |

FCP 中位数约减少 334ms；LCP 变化较小，不宣称有显著改善。这些本地成绩只隔离代码变化，不代表发布后的线上成绩。

## 验证及保留项

63 项 builder 测试通过，含源码、隔离 dist 执行及新增样式资源测试；确认首页、嵌套文章和 404 的 preload 路径正确。浏览器运行既有 `scripts/verify-reading-browser.js`，通过正文 DOM 复用、代码延迟高亮/复制、表格、公式、导航/404、移动端/桌面布局、广告对齐、静态 HTML 与 React 几何及深色模式检查。

线上首页的 LCP 是首图，已有 fetchpriority=high；网络记录仍存在明显下载等待，图片按此前约定保持不变。广告和统计脚本产生大部分未使用 JS；广告第三方 Cookie 及 unload 权限告警影响最佳实践，未通过禁用功能刷分。浏览器资源缓存仍遵循源站 600 秒 TTL，需要单独的 CDN/缓存策略调整，builder 无法通过 HTML 覆盖响应头。文章无障碍剩余项是 Markdown 从页面 h1 跳到 h3 的标题层级，不自动改写作者内容。

复现时沿用 `docs/lighthouse-review.md` 的本地服务命令，分别传入主线与本分支的 dist/index.js；Lighthouse 命令示例：

```sh
npx --yes lighthouse@13.9.0 http://127.0.0.1:4186/zh/essays/3854724251/2348064310/ \
  --chrome-flags='--headless=new' \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output=html --output-path=.preview/lighthouse-20261223/recheck
```
