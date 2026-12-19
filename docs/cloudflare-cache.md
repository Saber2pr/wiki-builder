# 可选的 Cloudflare 自动清缓存

`cloudflarePurge` 默认 `false`。关闭时不要求 Cloudflare 凭证，不增加部署标记，也不等待 Pages 或请求 Cloudflare。开启示例见 [README](../README.md#optional-cloudflare-cache-purge)。

## 配置

| Action input | 默认值 | 用途 |
| --- | --- | --- |
| `cloudflarePurge` | `false` | 显式设为 `true` 开启 |
| `cloudflareZoneId` | 空 | 从 `secrets.CF_ZONE_ID` 传入目标 Zone ID |
| `cloudflareApiToken` | 空 | 从 `secrets.CF_API_TOKEN` 传入 API Token，仅需目标 Zone 的 Cache Purge 权限 |
| `github_token` | `${{ github.token }}` | 查询当前 gh-pages 引用和 Pages 发布任务，需要 `contents: read` 和 `actions: read` |
| `cname` | 空 | 开启时必填，自定义域名，不含协议、路径或端口 |
| `basename` | 空 | 沿用博客的路径前缀，例如 `/zh`，根站留空 |

原有推送权限保持不变；通常 workflow 显式声明 `contents: write`、`actions: read`。不要在不可信 PR 构建中传入部署凭证。输入会注册为 GitHub Actions 日志掩码，凭证不写入 HTML、RSS 或总结。

当前支持 GitHub.com 上由本 Action 推送 `gh-pages` 后触发的 legacy Pages 发布。不是针对任意外部托管或单独的 `actions/deploy-pages` 发布流程。开启后建议 job 的 `timeout-minutes` 至少为 40，以留出构建、Pages 排队及网络重试时间。

## 严格的执行顺序

1. 构建前验证配置；为所有 HTML 自动注入唯一的 `wiki-deployment` meta，包含仓库、源提交、构建 run ID 和 attempt。已有手工同名 meta 会被替换，其他 headHtml 保留。
2. 生成内容并推送 gh-pages，读取实际推送的提交 SHA。
3. 验证该 SHA 仍是 gh-pages 最新引用，且该不可变提交的首页标记确实属于本次构建。
4. 每 10 秒查询 Pages 任务，只接受工作流名 `pages build and deployment`、仓库、gh-pages 分支及提交 SHA 全部匹配的发布成功。最多查询 60 次；未出现、失败、取消或超时均不清理。
5. 等待 15 秒，使用 GitHub.io 的 HTTPS 主机名验证 TLS，同时用自定义域名 HTTP Host 路由到正确站点，绕过 Cloudflare 检查源站。不开启不安全 TLS，也不跟随回 CDN 的重定向。必须连续两次、间隔 5 秒返回本次构建标记。
6. 调用 Cloudflare Purge Cache API，使用 `purge_everything: true`。仅接受 HTTP 2xx 且 JSON `success === true`。网络错误、429 和 5xx 最多三次；认证等错误不重试。
7. 对正式公网首页进行两次连续版本验证，不加随机参数或 no-cache 头，避免绕过真实 CDN 缓存。打印 CF-Cache-Status、Age 和 CF-Ray 供诊断，以内容版本为准，不强制要求 MISS→HIT。

等待源站和公网分别最多 36 次，每次网络请求有超时。轮询及每次 Purge 前都检查 gh-pages SHA；若已被新构建替代则跳过，由新构建接管。清理失败或公网校验超时会让 Action 失败，即使 HTML 已经部署，也不会误报完整发布成功。任务失败后可以重新运行博客构建。

两个博客共享同一个 Cloudflare Zone 时，全站清理会同时清除两站缓存；两站都应开启自身的后置验证。建议整个构建工作流配置 concurrency，避免旧构建晚完成后覆盖新 gh-pages。

## 从独立工作流迁移

1. 先发布包含此功能的 wiki-builder release。
2. 在博客构建 Action 中升级版本，加入三个 `cloudflare*` inputs，并声明所需 GitHub 权限。保留仓库的 CF_ZONE_ID、CF_API_TOKEN Secrets。
3. 删除旧的 `.github/workflows/cloudflare-cache.yml`、`.github/workflows/test-pages-cache.yml` 及仅供这两者使用的 `.github/scripts/cloudflare-after-pages*`、`.github/scripts/wait-for-pages*` 文件。
4. 移除 headHtml 中手工配置的 wiki-deployment meta；保留站点验证等其他标签。删除或更新旧的 `.github/CLOUDFLARE_CACHE.md`，避免保留过期流程。
5. 触发博客构建，确认日志中实际 Pages success 早于源站两次确认和 Cloudflare purge accepted，最后出现公网版本验证成功。

不要在旧 builder 尚未升级时提前删除独立清理任务。迁移后的测试由 wiki-builder 自身 CI 维护，博客不再需要一份重复的测试工作流。

## 实现和验证

实现位于仓库相对路径 `cloudflare-cache.js`，通过 `index.js` 集成，并打包进 `dist/index.js`；仅使用 Node.js 标准库。专项测试在 `test/cloudflare-cache.test.js`、`test/cloudflare-action.test.js`，完整 Action 和隔离 dist 的网络及部署均由离线 fixture 模拟。

在仓库根目录运行 `yarn test` 和 `yarn package`。隔离包测试确认只携带 dist 也能执行开启和关闭两种流程，不要求调用方安装依赖。
