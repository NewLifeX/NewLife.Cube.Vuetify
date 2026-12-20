# 发版与 CI

> 更新：2026-12-21

## 1. 流水线

| 工作流 | 触发 | 内容 |
| --- | --- | --- |
| `test.yml` | push / PR / workflow_dispatch / 被发布流水线调用 | Web 构建、Vitest、.NET Release 构建、mock E2E、真实后端 E2E |
| `publish-beta.yml` | master push / PR / workflow_dispatch | 先跑 `verify`；非 PR 时打包并发布测试版到 GitHub Packages（NuGet.org 有凭据时发布） |
| `publish.yml` | `v*` tag / workflow_dispatch | 先跑 `verify`；发布 GitHub Packages；NuGet.org 有凭据时发布；tag 触发时创建或更新 GitHub Release 并上传 `nupkg` / `snupkg` |
| `readme.yml` | README 相关文件变化 / workflow_dispatch | 校验 11 种语言的切换行 |

## 2. NuGet.org 凭据门禁

`publish.yml` 和 `publish-beta.yml` 支持两条路径：

1. 在 GitHub 仓库 Secrets 配置 `NUGET_KEY` 或 `NUGET_API_KEY`。
2. 在 nuget.org 为仓库的对应发布工作流配置 Trusted Publishing 策略，再把 GitHub 仓库变量 `NUGET_TRUSTED_PUBLISHING` 设为 `true`。

两条路径都未配置时，流水线会发出明确警告并跳过 NuGet.org；GitHub Packages 和正式 tag 的 GitHub Release 仍会正常完成。当前仓库没有 NuGet 凭据，NuGet.org 尚未发布过 `NewLife.Cube.Vuetify`。

## 3. 正式发版门禁

正式 tag 前必须把 `NewLife.Cube` 与 `@newlifex/cube` 切到最新正式版（当前基线分别是 `6.17.2026.1202` 和 `0.2.0`）。本轮按用户要求使用最新测试版，因此只验证测试与打包，不创建正式 tag。

## 4. 本地验证命令

```powershell
pnpm --dir NewLife.Cube.Vuetify/web build
pnpm --dir NewLife.Cube.Vuetify/web test:unit
dotnet build 魔方Vuetify.slnx -c Release -p:UseLocalNewLifeSource=false
```

```powershell
$env:E2E_MOCK_BASE_URL = 'http://127.0.0.1:53950'
pnpm --dir E2ETest exec playwright test -c playwright.mock.config.ts --timeout=180000 --global-timeout=600000 --reporter=line
$env:E2E_DOTNET_CONFIG = 'Release'
pnpm --dir E2ETest exec playwright test --timeout=180000 --global-timeout=900000 --reporter=line
```

真实后端 E2E 由 `E2ETest/playwright.config.ts` 自动启动 `UserCenter`；干净环境没有 SQLite 数据时会自动创建库与默认管理员 `admin/admin`。

## 5. 正式发布步骤

1. 确认 `test.yml` 中单测与两套 E2E 全部通过。
2. 确认所有 `NewLife.*` 与 npm 引用为最新正式版，更新正式发版记录。
3. 创建并推送 `v1.1.YYYY.MMDD` 标签到全部远端。
4. 查看 `publish` 工作流：`verify` → 打包 → GitHub Packages → （可选）NuGet.org → GitHub Release。

GitHub Release 资产包含 `*.nupkg` 与 `*.snupkg`。
