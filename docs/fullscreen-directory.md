# 全屏目录修复

原先 wiki-fullwin 和 wiki-rss-reading 强制隐藏 Blog-Aside、Blog-Aside-Btn 及 AniBtn，导致展开入口和内容一起消失。新版保留入口，进入全屏只默认折叠。

- 桌面折叠时目录宽度 0、内容隐藏、开关位于右边缘，正文全宽；展开后正文 70%、目录 30%，目录从窗口顶部开始。折叠的 aside 允许开关溢出显示。
- Blog 使用单独的折叠 class 表达布局；进入时记录普通模式的状态，退出时恢复。即使进入前已经折叠，按钮 aria-pressed 也同步更新。
- 手机保留浮动开关，目录覆盖阅读区；宽度覆盖旧内联样式，退出和跨断点时清理覆盖层状态。返回顶部与目录按钮错开，避免重叠。
- 桌面目录开关提供 button 角色、可访问名称、展开状态与 Enter/空格操作；standalone 保持原行为。
- builder 不再在 RSS 模式隐藏整个静态 aside。原生 checkbox 在桌面提供边缘开关，展开 30vw 的面板；支持 :has 的浏览器同步正文宽度，不支持时面板仍可覆盖展开。手机沿用原生浮动开关。React 接管前默认折叠，正文宽度一致。

验证：wiki 22 项、builder 32 项测试通过；wiki 与 standalone 生产构建和 builder dist 隔离运行检查通过。verify-fullwin-menu-browser.js 验证桌面开关位置、折叠/展开后的 1440/1008px 正文、键盘、退出恢复展开及折叠两种状态、RSS、手机 390px 目录、跨断点和无 React 的静态开关。既有 reading 与 Mermaid 浏览器回归也通过。

仅交付 PR，未发布。需要先 Build Wiki，再发布 builder 并重建站点，才能同时更新静态目录入口和 React 行为。
