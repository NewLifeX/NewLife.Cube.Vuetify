# Vuetify 皮肤设计说明

> 版本：v1.0 | 日期：2026-12-04
>
> 配套设计稿：[Vuetify-设计稿.html](Vuetify-设计稿.html)（单文件、九屏、可离线预览，CDN 资源需联网）
>
> 依据：《[功能清单](../../../功能清单.md)》《[架构设计](../../../架构设计.md)》《[需求文档](../../../需求文档.md)》，以及仓库 `NewLife.Cube/Doc/UI设计/皮肤功能清单.md`（A-01…J-05）。


> **版本更新（2026-12-04）**：仓库已升级 vuetify **3.8 → 4.3.6**、vite-plugin-vuetify **2.1.3**、vue **3.5.47**、vue-router **5.6.1**、pinia **4.1.0**、vite **8.4.1**、vue-tsc **3.3.14**、TypeScript **5.9.3**、echarts **6.1.0**、vitest **5.1.2**；设计稿 CDN 已同步为 Vuetify 4.3.6。
> - 迁移要点：补回 V4 移除的 CSS reset、MD2 字体类 → MD3（	ext-h5→text-headline-small 等）、-row dense → density="compact"、elevation 收敛到 0–5、浮动层 optimizeDeps。
> - 验证：pnpm build 与 124 个单测通过；登录 → 首页 → 列表 → 新增弹窗 → 深色模式运行验证通过。

## 1. 概述与定位

**一句话**：本设计稿是 Vuetify SPA 皮肤的九屏规格，用来把“已实现但缺细节”和“尚未实现”的能力收敛成可直接落地的页面结构、字段与交互。

### 1.1 现状判断

仓库当前已具备登录、通用实体列表/表单、列设置、工作台、多标签、账号中心、AI 助手、明暗主题与多语言；因此本稿**不重复设计已完成能力**，优先补齐以下缺口：

| 缺口 | 现状证据 | 本稿对应 |
| --- | --- | --- |
| F 通知域为 0 | `web/src` 无 `views/notify`、无铃铛组件；功能清单 FE-1…FE-18 无 F 条目 | 第 6 屏「通知」：铃铛、消息中心、偏好、SSE、设备 |
| H 系统特殊页缺失 | 仅有 `DynamicPage` 通用 `/meta` 页；无角色权限树、用户角色分配、设置中心、文件管理 | 第 8 屏「系统管理」：H-02 ~ H-05，H-06/H-07 兜底 |
| C-02 高级搜索控件缺口 | `components/SearchBar.vue` 只有关键字、枚举/布尔下拉、日期区间、数值/文本区间 | 第 3 屏搜索区：多选、LOV、地区级联、条件折叠 |
| C-08 删除全部缺口 | `DynamicPage.vue` 只调用 `deleteSelect`；无 `deleteAll` 入口与确认 | 第 3 屏「删除全部」二次确认 |
| B-06 菜单搜索缺口 | `utils/menu.ts` 只匹配 `name` / `displayName`，无拼音全拼、首字母、`~` 快捷入口 | 第 2 屏菜单搜索：名称 + 拼音 + 首字母 |
| J-05 字体间距无统一约定 | 颜色写在 `main.ts`，字号/间距散落在各组件 `scoped` 样式 | 设计令牌 + 九屏统一密度 |
| E-03 AI 诊断未落地 | 工作台只有 KPI/监控/快捷入口/布局编辑；AI 助手虽有诊断提示词，但无 E-03 专用入口与报告卡 | 第 5 屏 AI 诊断卡 |

### 1.2 已实现、不要重做

- 认证：密码/短信/邮箱登录、验证码、租户编码、MFA、OAuth、SSO 回跳、注册/找回/激活/退出。
- 通用实体页：`/meta` 字段渲染、列表 CRUD、导入导出、列设置、树表、统计行、图表切换、配置页。
- 壳层：递归菜单、多标签、侧栏折叠、面包屑、语言/主题、租户切换、响应式。
- 账号中心：资料、头像、改密、联系方式、MFA、第三方解绑、注销。
- AI 助手：`POST /Ai/AiChat` SSE、`run_js` 回填 `POST /Ai/OperationResult`、`fill_form`、Markdown/Mermaid。

### 1.3 落地顺序建议

1. **J-05 令牌先落**：抽 `web/src/styles/tokens.css`，再改组件，避免边做边漂移。
2. **C-02 + C-08 + B-06**：改动集中在 `SearchBar.vue`、`DynamicPage.vue`、`menu.ts`，可一个批次完成。
3. **F 通知域**：新建 `views/notify`、铃铛组件与 SSE 客户端，独立批次。
4. **H 特殊页**：角色权限树 → 用户角色 → 设置中心 → 文件管理，逐页接入。
5. **E-03**：最后接 AI 诊断，复用现有 AI 协议。

## 2. 技术栈与版本

### 2.1 版本事实（2026-12-04 核对）

| 项 | 仓库声明 | lockfile 实际 | 设计稿 | 备注 |
| --- | --- | --- | --- | --- |
| Vue | `^3.5.33` | `3.5.46` | 3.5 | npm 最新 `3.5.47`，补丁级可升 |
| Vuetify | `^3.8.0` | `3.13.8` | 3.8.0 CDN | npm `latest=4.3.6`，`v3-stable=3.13.8` |
| vite-plugin-vuetify | `^2.1.0` | `2.1.3` | — | 与 Vuetify 3.x 配套 |
| Pinia | `^3.0.0` | 3.x | — | 认证 Store 来自 `@newlifex/cube/pinia` |
| ECharts | `^5.6.0` | `5.6.0` | 6.1.0 CDN | npm 最新 `6.1.0`；本稿只用标准 line/bar |
| @newlifex/cube | `0.2.0` | `0.2.0` | — | 精确版本，认证/字段/页面编排/词表 |
| @mdi/font | `^7.4.0` | 7.4.x | 7.4.47 CDN | 图标名以 `mdi-*` 为准 |
| Vite | `^6.4.3` | 6.4.x | — | — |

> **结论**：仓库运行时实际是 **Vuetify 3.13.8**，不是 3.8.0。设计稿按交付要求固定 3.8.0 CDN 作为视觉基线，但落地前应把 CDN 基线或文档统一到 3.13.8，否则评审会看到“设计稿与运行时不符”的假差异。

### 2.2 是否升级到 Vuetify 4.x

| 项 | 3.x（当前） | 4.x（npm latest 4.3.6） | 建议 |
| --- | --- | --- | --- |
| 主题 API | `createVuetify({ theme })` | 主题/默认值/工具类有调整 | 不在本迭代升级 |
| `v-data-table` | 当前 headers/slots 已在用 | 插槽与表头类型有破坏性变更风险 | 先做迁移切片 |
| `v-field` / 表单 | `v-field__*` 结构 | 内部结构与 CSS 变量变化 | 设计稿的 `v-field` 手写样式不可直接复用 |
| 工具类 | 3.x 工具类 | 4.x 可能调整命名/优先级 | 先跑视觉回归 |
| 生态 | `vite-plugin-vuetify 2.x` | 需确认 4.x 配套版本 | 等插件与测试稳定 |

**升级建议**：

1. **本轮锁定 3.13.8**（把 `^3.8.0` 改为精确版本，或至少更新设计基线），先补齐 F/H/C 功能。
2. Vuetify 4 单独立项：新建分支 → 升依赖 → 跑 `pnpm build`、单测、Playwright 9 个 spec → 逐屏视觉回归 → 再合并。
3. Vue 3.5.47、ECharts 6.1.0 可作为独立小批次升级；ECharts 6 的 line/bar/tooltip 用法与本稿一致，但需验证 tooltip formatter、legend 与暗色主题取值。
4. 不要为了设计稿新增 UI 依赖；图标继续用 MDI，图表继续用 ECharts，表格/表单用 Vuetify 组件。

## 3. 设计令牌（J-05 唯一事实源）

### 3.1 颜色

| 令牌 | 浅色 | 暗色 | 用途 |
| --- | --- | --- | --- |
| `--primary` | `#1867C0` | `#2196F3` | 主按钮、选中、链接、焦点 |
| `--primary-darken-1` | `#14549E` | `#1976D2` | 主按钮 hover |
| `--primary-lighten-1` | `#4A8AD4` | `#64B5F6` | 渐变、图表辅助 |
| `--primary-contrast` | `#FFFFFF` | `#0B1016` | 主色上的文字 |
| `--secondary` | `#5CBBF6` | `#424242` | 品牌辅助 |
| `--success` | `#2E7D32` | `#4CAF50` | 成功、在线、已读 |
| `--warning` | `#F57C00` | `#FB8C00` | 告警、待处理、折扣提示 |
| `--error` | `#D32F2F` | `#EF5350` | 删除、失败、停用 |
| `--info` | `#0288D1` | `#26C6DA` | 信息、提示、次级数据 |
| `--background` | `#F4F5F7` | `#121212` | 页面底色 |
| `--surface` | `#FFFFFF` | `#1E1E1E` | 卡片、菜单、输入 |
| `--surface-variant` | `#F5F6F8` | `#2A2A2A` | 表头、只读字段、代码底 |
| `--outline` | `#DADCE0` | `#424242` | 输入框、分隔线 |
| `--outline-variant` | `#EEF0F2` | `#333333` | 行分隔、弱边框 |
| `--on-surface` | `#1F1F1F` | `#E8EAED` | 主文字 |
| `--on-surface-variant` | `#5F6368` | `#A8ADB4` | 次文字、说明 |
| `--on-surface-disabled` | `#9AA0A6` | `#6B7075` | 占位、禁用 |

**规则**：语义色只表达语义，不做装饰；主色不用于大面积正文背景；暗色下主色提高亮度，主色上的文字用 `--primary-contrast`。

### 3.2 字体与字号

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--font-sans` | `Roboto, "PingFang SC", "Microsoft YaHei", system-ui, ...` | 全局正文 |
| `--font-mono` | `"Roboto Mono", ui-monospace, Consolas, ...` | ID、账号、IP、JSON、代码 |
| `--fs-page-title` | 20px / 600 / 1.3 | 页面标题 |
| `--fs-card-title` | 16px / 600 / 1.3 | 卡片标题 |
| `--fs-body` | 14px / 400 / 1.5 | 正文、表单 |
| `--fs-table` | 13px / 400 / 1.4 | 表格数据 |
| `--fs-caption` | 12px / 400 / 1.5 | 说明、表头、辅助 |

**J-05 约定**：正文 14px 是基线；表格用 13px 提升信息密度；不要出现 11px 以下正文（仅表头/徽标可用 10–11px）；数字用 `font-variant-numeric: tabular-nums`。

### 3.3 间距

| 令牌 | 值 | 典型用途 |
| --- | --- | --- |
| `--sp-1` | 4px | 图标与文字、标签内 |
| `--sp-2` | 8px | 行内按钮、chip 间 |
| `--sp-3` | 12px | 卡片内字段、紧凑堆叠 |
| `--sp-4` | 16px | 卡片 padding、栅格 gap、页面 padding |
| `--sp-5` | 24px | 区块之间、登录卡片 padding |
| `--sp-6` | 32px | 页面大区块、空态 |

**规则**：4px 阶梯；卡片统一 16px；表单两列 gap 16px；查询区 12×16；不要用 5/7/10/15 等非阶梯值。

### 3.4 圆角、阴影、密度、动效

| 类别 | 令牌 | 值 | 用途 |
| --- | --- | --- | --- |
| 圆角 | `--radius-sm` | 2px | 复选框、代码片 |
| 圆角 | `--radius` | 4px | 按钮、输入、卡片、菜单、对话框 |
| 圆角 | `--radius-lg` | 8px | 舞台/大浮层 |
| 圆角 | `--radius-pill` | 16px | chip、徽标 |
| 阴影 | `--elevation-1` | Material elevation 1 | 卡片、顶栏 |
| 阴影 | `--elevation-4` | elevation 4 | 悬浮菜单、登录卡 |
| 阴影 | `--elevation-8` | elevation 8 | 弹出菜单、Snackbar |
| 阴影 | `--elevation-16` | elevation 16 | 对话框、抽屉 |
| 密度 | `--h-app-bar` | 56px | 顶栏 |
| 密度 | `--h-btn` / `--h-btn-sm` | 36 / 32px | 按钮 |
| 密度 | `--h-field` | 40px | 输入、下拉 |
| 密度 | `--h-table-row` | 44px | 表格行 |
| 密度 | `--w-drawer` / `--w-drawer-rail` | 256 / 72px | 侧栏 / 折叠 |
| 动效 | `--motion` | 180ms cubic-bezier(.4,0,.2,1) | 颜色、背景、边框、位移 |

**规则**：卡片优先“轻阴影 + 1px 描边”；嵌套卡片不再加阴影；对话框/抽屉用 overlay + elevation 16；表格不做斑马纹（悬停/选中用主色 6–12% 透明叠层）。

### 3.5 状态与密度

| 状态 | 处理 |
| --- | --- |
| hover | 主色 6–8% 透明叠层 |
| selected | 主色 12% 透明叠层 + 主色文字 |
| focus | 2px 主色 outline 或输入框内 1px 主色 |
| disabled | 42% 不透明度，禁止 pointer |
| error | 输入框红边 + 输入框内 1px 红边 + 12px 错误文本 |
| loading | 骨架屏（首次）/ 顶部进度条（翻页） |
| empty | 图标 + 标题 + 一句说明 + 一个可执行按钮 |

## 4. 九屏说明

| 屏 | 锚点 | 功能 | 内容与关键交互 |
| --- | --- | --- | --- |
| 1 登录与账号 | `#screen-login` | A-01 ~ A-08、J-01、J-03 | 品牌侧 + 登录卡；密码/短信/邮箱 Tabs；图形验证码、租户编码、记住我；错误与 429 限流就地提示；MFA 六位码；OAuth/SSO；注册/找回/激活入口；RTL 预留 |
| 2 壳层与导航 | `#screen-shell` | B-01 ~ B-09、J-01、J-02 | 256px 侧栏（可折叠 72px）；递归菜单与分组；菜单搜索（名称 + 拼音全拼 + 首字母）；多标签（关闭其它/全部/刷新）；面包屑；语言/主题；租户切换；用户菜单；通知铃铛；AI 助手悬浮面板；≤992px 抽屉 |
| 3 列表页 | `#screen-list` | C-01 ~ C-12、J-02、J-04 | 用户管理：8 个搜索条件（关键字/布尔/多选/数据源/地区/LOV/日期/数值）+ 折叠；工具栏（新增/导入/导出五格式/刷新/表格图表/列设置/高级）；批量条；全 ItemType 表格；统计行；分页；列设置抽屉；图表视图；删除全部二次确认；加载/空/错误示意 |
| 4 表单与详情 | `#screen-form` | D-01 ~ D-06、J-02、J-04 | 编辑用户：分组两列表单；文本/大文本/布尔/数字/金额/百分比/时长/日期/时间/Map/多选/地区/LOV/图片/附件/富文本/Markdown/Json/颜色/图标；邮箱错误；必填；未保存确认；右侧详情预览、字段覆盖、附件预览、变更摘要 |
| 5 工作台 | `#screen-workbench` | E-01 ~ E-03、J-02 | 问候 Banner；4 个 KPI；访问趋势 + 系统监控（ECharts）；最近登录/在线用户；快捷入口；个人信息；系统信息；布局编辑（拖动/隐藏/恢复/保存/重置）；AI 诊断进度与报告入口 |
| 6 通知 | `#screen-notify` | F-01 ~ F-04、J-02、J-03 | 铃铛预览（未读 8）；消息中心 Tabs；已读/分类/时间/关键字筛选；批量已读/处理/删除；消息行与操作；通知偏好（站内/邮件/短信/企微/推送 + 免打扰）；SSE 状态与断线重连；移动设备注册/注销；安全约束 |
| 7 个人中心与安全 | `#screen-account` | G-01 ~ G-03、J-02、J-03 | 账号导航；头像/角色/在线/登录次数/IP/注册时间；资料表单；改密强度；邮箱/手机换绑；MFA 二维码与恢复码；第三方绑定/解绑；登录记录；当前会话；关闭账号二次确认 |
| 8 系统管理 | `#screen-admin` | H-01 ~ H-07、J-02 | 角色权限树（菜单 + 查看/新增/修改/删除/审批/导出六位）；用户角色分配（主角色 + 角色组）；设置中心 Tabs（站点/登录/安全/邮件/短信）；文件管理（浏览/上传/下载/删除/压缩/解压/复制/移动）；H-06 其它特殊页入口；H-07 无 `/meta` 降级说明 |
| 9 状态页 | `#screen-status` | B-08、J-02、J-03、J-04 | 403 无权限（缺失权限位 + 申请入口）；404 未找到（搜索/返回）；500 服务异常（trace-id/重试）；加载中（骨架/进度）；401/403/429/离线处理约定；令牌与 SSE ticket 安全 |

### 4.1 演示态说明

设计稿默认可交互的演示态：

- 登录屏：密码错误 + 图形验证码 + MFA 卡。
- 壳层：菜单搜索命中面板展开；侧栏折叠可点击；用户菜单/租户切换在内容区展示展开态；AI 面板打开。
- 列表：导出菜单展开；列设置抽屉在桌面端打开（390 自动关闭）；批量选中 3 条；删除全部确认卡展示。
- 工作台：布局编辑中（虚线框 + 已隐藏卡片）。
- 通知：铃铛预览、SSE 已连接、静态 Snackbar 预览。
- 账号：MFA 已开启、注销确认卡。
- 系统管理：权限树已勾选、文件已选中。
- 状态页：403/404/500/加载四态同屏。

这些演示态只用于评审，不代表默认运行状态；真实实现按“用户触发后打开”处理。

## 5. 落地映射（web/src 真实文件）

### 5.1 文件映射

| 设计元素 | 现有文件 | 落地动作 |
| --- | --- | --- |
| 主题色 `#1867C0` / `#2196F3` | `web/src/main.ts` | 抽 `plugins/vuetify.ts` 与 `styles/tokens.css`；`theme.themes.light/dark.colors` 引用令牌 |
| 明暗切换 | `web/src/utils/theme.ts`、`stores/app.ts` | 保留 `localStorage` 键；补 `prefers-color-scheme` 监听与 `data-theme` 同步 |
| 壳层/侧栏/顶栏 | `web/src/layouts/default.vue` | 按屏 2 调整宽度 256/72、菜单搜索、标签条、用户菜单、租户菜单 |
| 菜单搜索 | `web/src/utils/menu.ts`、`layouts/default.vue` | `filterMenus` 增加 `pinYin` / `initials` 匹配；`~` 根菜单快捷入口；结果只留叶子 |
| 面包屑/当前高亮 | `utils/menu.ts`、`layouts/default.vue` | 保留 `findMenuChain`；补最长前缀匹配与多级分隔 |
| 列表页 | `views/dynamic/DynamicPage.vue` | 保留 `PageLogic`；补删除全部、图表/表格切换、列设置抽屉、统计行、状态示意 |
| 搜索区 | `components/SearchBar.vue` | 按 `resolveSearchControl` 增加多选、LOV、地区级联、条件折叠；`dataSource` 优先于数值类型 |
| 列设置 | `components/ColumnSetting.vue` | 保留现有显隐/排序/恢复默认；补固定列与移动端取消固定 |
| 单元格渲染 | `components/CellValue.ts`、`utils/format.ts` | 保留全 ItemType；补行底色、虚拟列、超链接 target |
| 表单控件 | `components/FieldInput.vue`、`utils/form.ts`、`utils/lov.ts` | 保留现有控件；补 LOV 弹窗多选、地区级联、时长空值、Json 格式化、Markdown 预览 |
| 工作台 | `views/home/index.vue` | 保留 KPI/监控/快捷入口/布局编辑；补 AI 诊断卡（E-03） |
| 通知（新建） | `views/notify/index.vue`、`components/NotifyBell.vue`、`utils/notifyStream.ts` | 新建；用 `cubeApi.client` 调 `/Notify/*`；SSE 一次性 ticket + 轮询兜底 |
| 账号中心 | `views/account/profile.vue`、`security.vue` | 保留；补账号导航 Tabs、登录记录、当前会话、安全评分 |
| 角色权限树（新建） | `views/admin/role-permission.vue` | `GET /api/Admin/Role/PermissionTree` + `POST /api/Admin/Role/SavePermission` |
| 用户角色（新建） | `views/admin/user-roles.vue` | 用户搜索 + `PUT /api/Admin/User { roleId, roleIds }` |
| 设置中心（新建） | `views/admin/settings.vue` | `api.page.getPage(type)` 读配置；PUT `apiPrefix` 保存 |
| 文件管理（新建） | `views/admin/files.vue` | `/api/Admin/File/*` 浏览/上传/下载/删除/压缩/解压/复制/移动 |
| 403/404/500/加载 | `views/error/403.vue`、`404.vue` | 保留 403/404；补 500 与加载态；统一插画与 trace-id |
| 路由 | `web/src/router/index.ts` | 新增 `/notify`、`/admin/role-permission`、`/admin/user-roles`、`/admin/settings`、`/admin/files`；保留 `/Admin/Index → /home` |
| AI 助手 | `components/AiAssistant.vue` | 保留；补页面上下文与 `fill_form` 目标标识；诊断走 `/api/Admin/Index/AiDiagnose` |
| 全局提示 | `components/AppToast.vue`、`utils/toast.ts` | 保留；Snackbar 统一 3.6s 自动关闭 + 可撤销动作 |

### 5.2 路由建议

```ts
// web/src/router/index.ts（示意，不改变现有 path 约定）
{ path: 'notify', name: 'Notify', component: () => import('@/views/notify/index.vue'), meta: { title: '消息中心' } },
{ path: 'admin/role-permission', name: 'RolePermission', component: () => import('@/views/admin/role-permission.vue'), meta: { title: '角色权限' } },
{ path: 'admin/user-roles', name: 'UserRoles', component: () => import('@/views/admin/user-roles.vue'), meta: { title: '用户角色' } },
{ path: 'admin/settings', name: 'Settings', component: () => import('@/views/admin/settings.vue'), meta: { title: '设置中心' } },
{ path: 'admin/files', name: 'Files', component: () => import('@/views/admin/files.vue'), meta: { title: '文件管理' } },
```

### 5.3 现有端点对照（不发明接口）

| 能力 | 端点 |
| --- | --- |
| 菜单树 | `GET /Cube/MenuTree` |
| 用户信息 / 租户 | `GET /Auth/Info`、`POST /Auth/SwitchTenant` |
| 登录 / 退出 | `POST /Auth/Login`、`POST /Auth/Logout`、`POST /Mfa/Verify` |
| 页面元数据 / 列表 | `GET {type}/meta`、`GET {type}/list` |
| 新增 / 修改 / 详情 | `POST {type}/add`、`PUT {type}`、`GET {type}/detail` |
| 删除选中 / 删除全部 | `DELETE {type}?ids=…`、`DELETE {type}?<当前查询条件>` |
| 导入 / 导出 | `POST {type}/import`、`GET {type}/export` |
| 通知 | `GET /Notify/Count`、`/Recent`、`/List`、`/Detail`、`/Incremental`、`/Preferences` |
| 通知操作 | `POST /Notify/Read`、`/ReadAll`、`/Handle`、`/Delete`、`/SavePreferences` |
| SSE / 设备 | `POST /Notify/StreamTicket`、`GET /Notify/Stream`、`POST /Notify/RegisterDevice`、`/UnregisterDevice` |
| 角色权限 | `GET /api/Admin/Role/PermissionTree`、`POST /api/Admin/Role/SavePermission` |
| 用户角色 | `PUT /api/Admin/User`（`roleId` / `roleIds`） |
| 文件管理 | `GET /api/Admin/File`、`POST /api/Admin/File/Upload`、`/Delete`、`/Compress`、`/Decompress`、`/Copy`、`/Paste`、`/Move`、`/Download` |
| AI | `POST /Ai/AiChat`、`POST /Ai/OperationResult`、`POST /api/Admin/Index/AiDiagnose` |

> 设置中心（H-04）的 5 个单对象配置 + 4 个列表型配置走 `ConfigController` 的 `getPage` 与项目请求层 PUT；不新增专用接口。

## 6. 迁移与风险

### 6.1 Vuetify 4 迁移风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| `v-data-table` 插槽/表头类型变化 | 列表页渲染失败或列错位 | 先写迁移切片，跑列表 E2E + 9 张截图对比 |
| `v-field` 内部结构变化 | 表单控件样式与校验态错位 | 不直接复用设计稿的 `.v-field` 手写 CSS；用组件 props/slots |
| 主题/工具类变化 | 颜色、密度、间距漂移 | 令牌先落，主题只引用令牌；升级后跑视觉回归 |
| `vite-plugin-vuetify` 配套 | 构建失败 | 升级前确认插件版本矩阵 |
| MDI 图标路径 | 图标空白 | 锁定 `@mdi/font` 7.4.x，升级时同步 CSS |

**不建议**在本迭代直接升 4.x；先把 F/H/C/B/J 的缺口补齐，再单独做 4.x 迁移。

### 6.2 其它风险

| 风险 | 说明 | 缓解 |
| --- | --- | --- |
| 设计基线 3.8 vs 运行时 3.13 | 组件细节可能略有差异 | 统一到 3.13.8 CDN 或把差异写入评审说明 |
| ECharts 5.6 vs 6.1 | 本稿只用标准 line/bar，但暗色取值、tooltip 可能不同 | 升级时补图表视觉回归；按需引入 `echarts/core` |
| J-05 令牌与 scoped 样式并存 | 旧页面硬编码字号/间距 | 先建 tokens，再逐页替换；新增代码禁止硬编码 |
| RTL | 侧栏/面包屑/表格对齐 | 用逻辑属性 `margin-inline`/`padding-inline`；图标只镜像方向性图标 |
| SSE 断线 | 消息延迟 | 5s 重连 + 指数退避 + 30s 轮询 `/Notify/Incremental` |
| 权限按钮 | 误显示导致 403 | 统一 `hasPermissionAction`；无权限不渲染 |
| 包体积 | MDI 全量字体 + ECharts 全量 | Vuetify 自动按需；ECharts 按需；字体考虑子集化 |

## 7. 验收清单

### 7.1 设计稿结构（已自检）

- [x] `<section>` 开始/结束各 9 个，9 个 `screen-*` id。
- [x] `.spec-bar` 9 个，每屏有功能编号、标题、用途、等级标签。
- [x] 无重复 id；无占位文本；真实中文数据。
- [x] 相对链接均指向仓库内已存在文件（设计说明、功能清单、架构设计、需求文档、web/src 文件）。
- [x] 1440 / 390 无横向溢出；0 控制台错误；ECharts 列表 1 图、工作台 2 图。
- [x] 暗色主题可切换；宽度 1440 / 2560 / 390 可切换；切屏同步 `#screen-*` 并刷新恢复。

### 7.2 功能落地验收

| 编号 | 验收点 | 证据 |
| --- | --- | --- |
| F-01 | 铃铛未读数、最近消息、查看全部 | 组件/E2E + `/Notify/Count`、`/Notify/Recent` |
| F-02 | 分类/已读/时间/关键字筛选；已读/处理/删除；偏好保存 | E2E + `/Notify/List`、`/Notify/SavePreferences` |
| F-03 | SSE 连接、断线重连、轮询兜底 | E2E + `/Notify/StreamTicket`、`/Notify/Stream` |
| F-04 | 设备注册/注销 | 单测 + `/Notify/RegisterDevice` |
| H-02 | 权限树勾选、父级联动、保存 | E2E + `PermissionTree`/`SavePermission` |
| H-03 | 主角色 + 角色组保存 | E2E + `PUT /api/Admin/User` |
| H-04 | 5 个单对象配置保存；4 个列表型配置入口 | E2E + `getPage` + PUT |
| H-05 | 浏览/上传/下载/删除/压缩/解压/复制/移动 | E2E（至少上传/删除/下载） |
| H-07 | 无 `/meta` 显示说明页，不白屏/404 | 单测 + E2E |
| C-02 | 多选、LOV、地区、折叠；`dataSource` 优先 | 单测 + E2E 每种控件 |
| C-08 | 删除全部取当前条件；无条件禁用；二次确认 | 单测 + E2E |
| B-06 | 拼音全拼/首字母命中；`~` 根菜单 | 单测 + E2E |
| J-05 | 令牌落地；无散落字号/间距；暗色对比度 | 代码审查 + 视觉回归 |
| E-03 | AI 诊断触发、进度、报告 | E2E（可 mock SSE） |

### 7.3 工程命令

```bash
# 前端
cd NewLife.Cube.Vuetify/web
pnpm install
pnpm build            # vue-tsc -b && vite build
pnpm test:unit        # Vitest

# E2E（仓库根/E2ETest）
cd E2ETest
pnpm test             # Playwright
```

---

## 8. 取舍记录

1. **设计稿固定 Vuetify 3.8.0 CDN**：按交付要求；但仓库 lock 是 3.13.8，评审时以 3.13.8 为准，并在下一版设计稿同步。
2. **ECharts 6.1.0 CDN**：仓库实际 5.6.0；本稿只用 line/bar，升级 6.x 时补图表回归即可。
3. **列设置抽屉默认打开**：便于评审看到 C-04 完整状态；390/≤992 自动关闭，真实实现按需打开。
4. **删除全部用内联 v-dialog 结构预览**：避免与列设置抽屉叠加遮罩，同时保留 `v-dialog` 结构；真实实现用 modal overlay。
5. **通知静态 Snackbar 预览**：展示删除撤销的反馈；真实实现由 `utils/toast.ts` 统一弹出。
6. **账号中心用顶部 Tabs + 分节内容**：不新增左侧二级导航，复用现有 `profile.vue` / `security.vue` 结构。

（完）
