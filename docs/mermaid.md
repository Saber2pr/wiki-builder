# Mermaid 按需渲染

范围为 wiki-builder → wiki 链路。前端支持 `mermaid` 围栏代码，builder 与 RSS 保留可读源码。Mermaid 11.17.2 固定到 lockfile，已验证 Node.js 20 安装与 wiki 构建；本次不升级构建运行时。

## 加载与生命周期

- 复用现有 IntersectionObserver，距离视口 200px 时才请求 `wiki-mermaid` 入口；纯文字、普通代码和离屏 Mermaid 均不请求渲染器。
- Mermaid 核心动态 import，具体图形定义按库自身的拆包加载。请求由浏览器缓存复用，库只初始化于绘制任务，不调用全页扫描或自动启动。
- 全页绘制队列串行，空闲回调开始，异步边界检查节点存活、可见范围和主题是否仍一致。单图失败不阻塞后续图；卸载断开观察器、移除按钮/临时测量节点并恢复源码。
- 深色主题只重绘可视区附近的图，离屏图再次接近时更新。无 IntersectionObserver 回退到异步绘制。
- Formula/legacy 路径通过 React Markdown 的 code 插槽复用同一增强器，避免嵌套 pre。standalone 构建裁剪 wiki 专用入口，不携带 Mermaid 分包。

## 交互与边界

保留原始 pre/code 节点用于复制和源码切换。成功后展示 SVG，失败保留源码。采用 Mermaid strict、禁用 HTML labels 和点击指令，限制文本 50,000 字符和 500 条边；不执行图中绑定函数。临时测量容器绘制后总会清理。

静态 Mermaid pre 和客户端最小预留 200px；真实复杂图高度在绘制后决定，因此无法承诺所有图零位移。SVG 随阅读列适配宽度。RSS 不运行 JS，继续展示源码。

## 验证

`verify-mermaid-browser.js` 构建临时站点，检查普通页只加载 HTML 指定的初始 JS；离屏 Mermaid 无渲染器请求；滚动后中文流程/时序图正常；复制保留源码；图表/源码可切换；错误图后续任务继续；阻断入口资源时源码可读；主题重绘、390px 无横向溢出、KaTeX 混排无嵌套 pre。脚本结束清理站点与独立浏览器会话。

同时运行已有 reading-browser 链路验证、wiki 测试及两种入口生产构建、builder 测试和 dist 隔离运行。发布前先 Build Wiki，再发布 builder 并重建消费者；本次交付只创建 PR。

性能对比：以 wiki `f3e7bd76` 为基线，读取 HTML 引用的初始 JS、逐文件使用 Node zlib 默认 gzip 后相加，基线 311,346 / gzip 84,541 字节，新版 313,198 / gzip 85,680 字节。初始 gzip 增加 1,139 字节（约 1.1 KiB），主要来自按需入口和 runtime 分包映射；Mermaid 核心与图形定义不在该初始集合。这个数字不包含首次图表所需的异步资源，也不代表完整发布包大小或线上 LCP。

最终验证：wiki 22 项、builder 32 项测试通过，两套浏览器回归通过；Node.js 20 下 wiki 安装和生产构建成功；standalone 生产构建没有 Mermaid 入口/分包，builder dist 已更新并通过隔离运行测试。
