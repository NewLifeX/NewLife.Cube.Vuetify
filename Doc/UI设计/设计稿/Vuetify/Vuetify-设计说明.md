# Vuetify 皮肤设计说明

> 版本：v2.0 | 日期：2026-12-20
>
> 配套设计稿：[Vuetify-设计稿.html](Vuetify-设计稿.html)（单文件、十屏、**离线**可预览：Vuetify 样式、MDI 图标字体子集与 ECharts 已内联，不请求外部网络）
>
> 依据：《[功能清单](../../../功能清单.md)》《[架构设计](../../../架构设计.md)》《[需求文档](../../../需求文档.md)》，以及仓库 `NewLife.Cube/Doc/UI设计/皮肤功能清单.md`（A-01…J-05）。


> **v2.0 更新（2026-12-20）**：新增屏 8「用户导航（UserNav）」，定义本人账户与系统管理员查看目标用户两种上下文，以及加载 / 目标不存在 / 无权限 / 长用户名 / 移动端 / 键盘与 ARIA 规格；个人中心页改为使用同一套 UserNav，去掉页内第二套 Tabs；同步更新设计令牌、圆角阴影、状态与可访问性细节；设计稿改为真正离线单文件。详见第 9、10、11 节。
>
> **版本更新（2026-12-04）**：仓库已升级 vuetify **3.8 → 4.3.6**、vite-plugin-vuetify **2.1.3**、vue **3.5.47**、vue-router **5.6.1**、pinia **4.1.0**、vite **8.4.1**、vue-tsc **3.3.14**、TypeScript **5.9.3**、echarts **6.1.0**、vitest **5.1.2**。
> - 迁移要点：补回 V4 移除的 CSS reset、MD2 字体类 → MD3（	ext-h5→text-headline-small 等）、-row dense → density="compact"、elevation 收敛到 0–5、浮动层 optimizeDeps。
> - 验证：pnpm build 与 124 个单测通过；登录 → 首页 → 列表 → 新增弹窗 → 深色模式运行验证通过。

## 1. 概述与定位

**一句话**：本设计稿是 Vuetify SPA 皮肤的十屏规格，用来把“已实现但缺细节”和“尚未实现”的能力收敛成可直接落地的页面结构、字段与交互。

### 1.1 现状判断

仓库当前已具备登录、通用实体列表/表单、列设置、工作台、多标签、账号中心、AI 助手、明暗主题与多语言；因此本稿**不重复设计已完成能力**，优先补齐以下缺口：

| 缺口 | 现状证据 | 本稿对应 |
| --- | --- | --- |
| F 通知域为 0 | `web/src` 无 `views/notify`、无铃铛组件；功能清单 FE-1…FE-18 无 F 条目 | 第 6 屏「通知」：铃铛、消息中心、偏好、SSE、设备 |
| H 系统特殊页缺失 | 仅有 `DynamicPage` 通用 `/meta` 页；无角色权限树、用户角色分配、设置中心、文件管理 | 第 8 屏「系统管理」：H-02 ~ H-05，H-06/H-07 兜底 |
| C-02 高级搜索控件缺口 | `components/SearchBar.vue` 只有关键字、枚举/布尔下拉、日期区间、数值/文本区间 | 第 3 屏搜索区：多选、LOV、地区级联、条件折叠 |
| C-08 删除全部缺口 | `DynamicPage.vue` 只调用 `deleteSelect`；无 `deleteAll` 入口与确认 | 第 3 屏「删除全部」二次确认 |
| B-06 菜单搜索缺口 | `utils/menu.ts` 只匹配 `name` / `displayName`，无拼音全拼、首字母、`~` 快捷入口 | 第 2 屏菜单搜索：名称 + 拼音 + 首字母 |
| J-05 字体间距无统一约定 | 颜色写在 `main.ts`，字号/间距散落在各组件 `scoped` 样式 | 设计令牌 + 十屏统一密度 |
| E-03 AI 诊断未落地 | 工作台只有 KPI/监控/快捷入口/布局编辑；AI 助手虽有诊断提示词，但无 E-03 专用入口与报告卡 | 第 5 屏 AI 诊断卡 |
| 用户导航缺管理员上下文 | `AccountNav.vue` 只有本人三项；管理员相关路径没有统一用户导航；`/Admin/User/Detail` 等深层链接落到通用动态页后元数据 404 | 第 8 屏 UserNav：两种上下文、状态、键盘与移动端 |

### 1.2 已实现、不要重做

- 认证：密码/短信/邮箱登录、验证码、租户编码、MFA、OAuth、SSO 回跳、注册/找回/激活/退出。
- 通用实体页：`/meta` 字段渲染、列表 CRUD、导入导出、列设置、树表、统计行、图表切换、配置页。
- 壳层：递归菜单、多标签、侧栏折叠、面包屑、语言/主题、租户切换、响应式。
- 账号中心：资料、头像、改密、联系方式、MFA、第三方解绑、注销；v2.0 起顶部统一由 UserNav 承担「资料 / 账号安全 / 我的租户」三项切换，页面不再重复放 Tabs。
- AI 助手：`POST /Ai/AiChat` SSE、`run_js` 回填 `POST /Ai/OperationResult`、`fill_form`、Markdown/Mermaid。

### 1.3 落地顺序建议

1. **J-05 令牌先落**：抽 `web/src/styles/tokens.css`，再改组件，避免边做边漂移。
2. **C-02 + C-08 + B-06**：改动集中在 `SearchBar.vue`、`DynamicPage.vue`、`menu.ts`，可一个批次完成。
3. **F 通知域**：新建 `views/notify`、铃铛组件与 SSE 客户端，独立批次。
4. **H 特殊页**：角色权限树 → 用户角色 → 设置中心 → 文件管理，逐页接入。
5. **E-03**：最后接 AI 诊断，复用现有 AI 协议。

## 2. 技术栈与版本

### 2.1 版本事实（2026-12-20 核对）

| 项 | 仓库声明 | 设计稿 | 备注 |
| --- | --- | --- | --- |
| Vue | `^3.5.47` | 3.5 | — |
| Vuetify | `^4.3.6` | 4.3.6（内联样式） | 仓库与设计稿同一版本 |
| vite-plugin-vuetify | `^2.1.3` | — | — |
| Pinia | `^4.1.0` | — | 认证 Store 来自 `@newlifex/cube/pinia` |
| ECharts | `^6.1.0` | 6.1.0（内联脚本） | 只用标准 line/bar |
| @newlifex/cube | `0.3.0-beta.20261219164719` | — | 精确版本，认证/字段/页面编排/词表 |
| @mdi/font | `^7.4.0` | 7.4.47 子集（内联 WOFF） | 只打包设计稿实际用到的 165 个图标 |
| Vite | `^8.4.1` | — | — |
| vue-tsc | `^3.3.14` | — | 构建时先跑类型检查 |

> **结论**：设计稿与运行时统一在 **Vuetify 4.3.6 / Vue 3.5.47**；评审不会再看到“设计稿是 3.8、线上是 3.13”的假差异。

### 2.2 Vuetify 4.x 迁移状态

仓库已经完成 Vuetify 4.3.6 迁移（`vite-plugin-vuetify 2.1.3` 配套）。本轮设计只做视觉与信息架构优化，不再跨主版本：

- 保留 `v-data-table` / `v-field` / `v-dialog` 的现有组件用法；设计稿中的 `v-*` 类只作规格示意，不用手写 CSS 覆盖真实组件内部结构。
- 新的 UserNav 使用 `<nav>` + `RouterLink` + 原生链接语义，只引用本皮肤 `--cube-*` 令牌，不依赖 Vuetify 内部 `v-tabs` 的 DOM 结构。
- 图标继续用 MDI，图表继续用 ECharts，表单/表格继续用 Vuetify 组件；本轮不新增 UI 依赖。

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
| 阴影 | `--elevation-1` | v2.0 轻阴影（0 1px 2px + 0 1px 3px） | 卡片、顶栏；同时加 1px `--outline-variant` 描边 |
| 阴影 | `--elevation-4` | v2.0 柔和 4 档 | 悬浮菜单、登录卡 |
| 阴影 | `--elevation-8` | v2.0 柔和 8 档 | 弹出菜单、Snackbar |
| 阴影 | `--elevation-16` | v2.0 柔和 16 档 | 对话框、抽屉 |
| 圆角 | `--radius` / `--radius-lg` | 控件 4 / 导航条与卡片 8 | UserNav 外层 8px、导航项 4px |
| 触达 | 导航项命中区 | ≥ 40px 高（触屏返回键 44px） | UserNav 导航项、返回按钮 |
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
| selected | 主色 12% 透明叠层 + 主色文字；侧栏项加 3px 内嵌指示条 |
| active（UserNav） | 主色 10% 浅底 + 底部 2px 指示线 + 600 字重 + `aria-current="page"`（不只靠颜色） |
| focus | 2px 主色 outline 或输入框内 1px 主色 |
| disabled | 42% 不透明度，禁止 pointer |
| error | 输入框红边 + 输入框内 1px 红边 + 12px 错误文本 |
| loading | 骨架屏（首次）/ 顶部进度条（翻页） |
| empty | 图标 + 标题 + 一句说明 + 一个可执行按钮 |

## 4. 十屏说明

| 屏 | 锚点 | 功能 | 内容与关键交互 |
| --- | --- | --- | --- |
| 1 登录与账号 | `#screen-login` | A-01 ~ A-08、J-01、J-03 | 品牌侧 + 登录卡；密码/短信/邮箱 Tabs；图形验证码、租户编码、记住我；错误与 429 限流就地提示；MFA 六位码；OAuth/SSO；注册/找回/激活入口；RTL 预留 |
| 2 壳层与导航 | `#screen-shell` | B-01 ~ B-09、J-01、J-02 | 256px 侧栏（可折叠 72px）；递归菜单与分组；菜单搜索（名称 + 拼音全拼 + 首字母）；多标签（关闭其它/全部/刷新）；面包屑；语言/主题；租户切换；用户菜单；通知铃铛；AI 助手悬浮面板；≤992px 抽屉 |
| 3 列表页 | `#screen-list` | C-01 ~ C-12、J-02、J-04 | 用户管理：8 个搜索条件（关键字/布尔/多选/数据源/地区/LOV/日期/数值）+ 折叠；工具栏（新增/导入/导出五格式/刷新/表格图表/列设置/高级）；批量条；全 ItemType 表格；统计行；分页；列设置抽屉；图表视图；删除全部二次确认；加载/空/错误示意 |
| 4 表单与详情 | `#screen-form` | D-01 ~ D-06、J-02、J-04 | 编辑用户：分组两列表单；文本/大文本/布尔/数字/金额/百分比/时长/日期/时间/Map/多选/地区/LOV/图片/附件/富文本/Markdown/Json/颜色/图标；邮箱错误；必填；未保存确认；右侧详情预览、字段覆盖、附件预览、变更摘要 |
| 5 工作台 | `#screen-workbench` | E-01 ~ E-03、J-02 | 问候 Banner；4 个 KPI；访问趋势 + 系统监控（ECharts）；最近登录/在线用户；快捷入口；个人信息；系统信息；布局编辑（拖动/隐藏/恢复/保存/重置）；AI 诊断进度与报告入口 |
| 6 通知 | `#screen-notify` | F-01 ~ F-04、J-02、J-03 | 铃铛预览（未读 8）；消息中心 Tabs；已读/分类/时间/关键字筛选；批量已读/处理/删除；消息行与操作；通知偏好（站内/邮件/短信/企微/推送 + 免打扰）；SSE 状态与断线重连；移动设备注册/注销；安全约束 |
| 7 个人中心与安全 | `#screen-account` | G-01 ~ G-03、J-02、J-03 | **UserNav 本人账户上下文**（个人资料 / 账号安全 / 我的租户，多租户开启才显示租户）；头像/角色/在线/登录次数/IP/注册时间；资料表单；改密强度；邮箱/手机换绑；MFA 二维码与恢复码；第三方绑定/解绑；登录记录；当前会话；关闭账号二次确认 |
| 8 用户导航（UserNav） | `#screen-usernav` | NAV-01、G-01、G-04、J-02、J-03 | 两种上下文（本人账户 / 管理员查看目标用户）；入口位置与 12/16px 间距；返回、头像、目标摘要与 #编号；六项关联链接与激活判定；加载 / 目标不存在 / 无权限 / 长用户名；390 两行 + 横向滚动 + 渐隐；键盘/ARIA；`--cube-*` 令牌映射 |
| 9 系统管理 | `#screen-admin` | H-01 ~ H-07、J-02 | 角色权限树（菜单 + 查看/新增/修改/删除/审批/导出六位）；用户角色分配（主角色 + 角色组）；设置中心 Tabs（站点/登录/安全/邮件/短信）；文件管理（浏览/上传/下载/删除/压缩/解压/复制/移动）；H-06 其它特殊页入口；H-07 无 `/meta` 降级说明 |
| 10 状态页 | `#screen-status` | B-08、J-02、J-03、J-04 | 403 无权限（缺失权限位 + 申请入口）；404 未找到（搜索/返回）；500 服务异常（trace-id/重试）；加载中（骨架/进度）；401/403/429/离线处理约定；令牌与 SSE ticket 安全 |

### 4.1 演示态说明

设计稿默认可交互的演示态：

- 登录屏：密码错误 + 图形验证码 + MFA 卡。
- 壳层：菜单搜索命中面板展开；侧栏折叠可点击；用户菜单/租户切换在内容区展示展开态；AI 面板打开。
- 列表：导出菜单展开；列设置抽屉在桌面端打开（390 自动关闭）；批量选中 3 条；删除全部确认卡展示。
- 工作台：布局编辑中（虚线框 + 已隐藏卡片）。
- 通知：铃铛预览、SSE 已连接、静态 Snackbar 预览。
- 账号：顶部为 UserNav 本人账户上下文（三项）；MFA 已开启、注销确认卡。
- 用户导航：两种上下文、加载 / 目标不存在 / 无权限 / 长用户名四张状态卡、390 手机画框与键盘/ARIA 说明。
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
| 账号中心 | `views/account/profile.vue`、`security.vue`、`tenants.vue` | 保留三项本人路由；`AccountNav` 升级为 `UserNav` 并移入布局层，删除页内第二套导航；补安全评分、密码强度、登录信息等真实状态 |
| 用户导航（UserNav，v2.0） | `components/UserNav.vue`、`utils/userNav.ts`、`layouts/default.vue` | 新建纯逻辑 `buildUserNavModel`（目标 id 解析、权限、激活态、链接）；布局中渲染；管理员上下文按需取目标摘要并优雅降级为「用户 #id」 |
| 用户详情（v2.0） | `views/admin/user-detail.vue` | 新增 `/Admin/User/Detail`（含 `/Detail/:id`）与 `/Admin/User/Edit` 显式路由，替代落到通用动态页导致的 `/meta` 404；只展示 `/Admin/User/meta` 的 detail 字段与 `/Admin/User/{id}` 详情 |
| 用户关联列表（v2.0） | `views/dynamic/DynamicPage.vue` | 首次加载时把 `userId` / `channel` 等路由查询参数大小写不敏感地预填进搜索表单，让 `/Admin/UserConnect?userId=…` 等页面真正按目标用户过滤 |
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
{ path: 'Admin/User/Detail', name: 'UserDetail', component: () => import('@/views/admin/user-detail.vue'), meta: { title: '用户详情' } },
{ path: 'Admin/User/Detail/:id', name: 'UserDetailById', component: () => import('@/views/admin/user-detail.vue'), meta: { title: '用户详情' } },
{ path: 'Admin/User/Edit', name: 'UserEdit', component: () => import('@/views/admin/user-detail.vue'), meta: { title: '用户详情' } },
{ path: 'Admin/User/Edit/:id', name: 'UserEditById', component: () => import('@/views/admin/user-detail.vue'), meta: { title: '用户详情' } },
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
| `v-data-table` 插槽/表头类型变化 | 列表页渲染失败或列错位 | 迁移已完成；每次改动跑列表 E2E + 10 屏截图对比 |
| `v-field` 内部结构变化 | 表单控件样式与校验态错位 | 不直接复用设计稿的 `.v-field` 手写 CSS；用组件 props/slots |
| 主题/工具类变化 | 颜色、密度、间距漂移 | 令牌先落，主题只引用令牌；升级后跑视觉回归 |
| `vite-plugin-vuetify` 配套 | 构建失败 | 升级前确认插件版本矩阵 |
| MDI 图标路径 | 图标空白 | 锁定 `@mdi/font` 7.4.x，升级时同步 CSS |

**本轮不涉及主版本迁移**：仓库已经是 Vuetify 4.3.6；后续升级先跑 `pnpm build`、全量单测与 E2E，再做 10 屏回归。

### 6.2 其它风险

| 风险 | 说明 | 缓解 |
| --- | --- | --- |
| 设计稿与运行时版本 | v2.0 已统一为 Vuetify 4.3.6 / Vue 3.5.47 / ECharts 6.1.0 | 内联版本与 package.json 同批升级，不依赖 CDN |
| ECharts 内联体积 | 单文件约 2.1MB | 只用标准 line/bar；页面级图表均在需要时才初始化，切屏释放 |
| J-05 令牌与 scoped 样式并存 | 旧页面硬编码字号/间距 | 先建 tokens，再逐页替换；新增代码禁止硬编码 |
| RTL | 侧栏/面包屑/表格对齐 | 用逻辑属性 `margin-inline`/`padding-inline`；图标只镜像方向性图标 |
| SSE 断线 | 消息延迟 | 5s 重连 + 指数退避 + 30s 轮询 `/Notify/Incremental` |
| 权限按钮 | 误显示导致 403 | 统一 `hasPermissionAction`；无权限不渲染 |
| 包体积 | MDI 全量字体 + ECharts 全量 | 设计稿只内联 165 个用到的图标子集（WOFF 13.6KB）；生产站点按需引入 |

## 7. 验收清单

### 7.1 设计稿结构（已自检）

- [x] `<section>` 开始/结束各 10 个，10 个 `screen-*` id。
- [x] `.spec-bar` 10 个，每屏有功能编号、标题、用途、等级标签。
- [x] 无重复 id；无占位文本；真实中文数据。
- [x] 相对链接均指向仓库内已存在文件（设计说明、功能清单、架构设计、需求文档、web/src 文件）。
- [x] 1440 / 390 无页面级横向溢出（`documentElement.scrollWidth === clientWidth`）；0 控制台错误；ECharts 列表 1 图、工作台 2 图。
- [x] 暗色主题可切换；宽度 1440 / 2560 / 390 可切换；切屏同步 `#screen-*` 并刷新恢复。
- [x] 离线单文件：0 个非 `file:` 请求；Vuetify CSS、MDI 子集字体、ECharts 全部内联；工具栏 10 个切屏按钮，含「用户导航 UserNav」。
- [x] 新增屏在 1440 / 390 / 暗色下截图核验：UserNav 两种上下文、状态卡、390 手机画框（上下文首行 + 导航第二行、横向滚动）显示正常。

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
| NAV-01 | UserNav 两种上下文、id 解析、权限、激活态、URL 查询 | 单测 `user-nav.spec.ts` + E2E `user-nav.spec.ts` |
| NAV-02 | 手机 390 横向滚动、无页面级溢出、键盘可操作、普通页面不显示 | E2E（Playwright 390 视口 + 键盘） |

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

1. **设计稿内联 Vuetify 4.3.6 / ECharts 6.1.0 / MDI 子集**：从 `web/node_modules` 取与 lockfile 一致的内容，评审离线可开；升级依赖时需重新内联。
2. **UserNav 用原生 `<nav>` + `RouterLink`，不用 `v-tabs`**：为的是控制激活线、横向渐隐、返回按钮和 ARIA 语义，避免依赖组件内部 DOM。
3. **列设置抽屉默认打开**：便于评审看到 C-04 完整状态；390/≤992 自动关闭，真实实现按需打开。
4. **删除全部用内联 v-dialog 结构预览**：避免与列设置抽屉叠加遮罩，同时保留 `v-dialog` 结构；真实实现用 modal overlay。
5. **通知静态 Snackbar 预览**：展示删除撤销的反馈；真实实现由 `utils/toast.ts` 统一弹出。
6. **账号中心统一用 UserNav 三项**：不再保留页内第二套 Tabs；通知偏好归通知中心、第三方绑定/登录记录归安全设置页内区块。
7. **管理员上下文允许“目标为本人”**：与新版 Vue 同口径（isSystemAdmin 或 targetId === currentUserId）；非管理员通过 ?userId 指向他人永远不生成导航。

## 9. 用户导航（UserNav）规格（v2.0 新增）

### 9.1 两种上下文

| 上下文 | 出现条件 | 左侧上下文 | 导航项 |
| --- | --- | --- | --- |
| **本人账户** `kind=account` | 路径为 `/account/profile`、`/account/security`、`/account/tenants`（大小写不敏感） | 头像首字（32px）+「我的账户」+ 当前显示名 | 个人资料、账号安全、我的租户；前三项固定顺序，第三项只在 `enableTenant === true` 或当前就是租户页时出现 |
| **管理员目标用户** `kind=user` | 路径命中用户相关页 **且** 能解析出正整数目标 **且**（`isSystemAdmin === true` 或目标就是当前用户） | 返回按钮（36px）、头像首字、管理员查看、目标姓名、`@账号 · 角色`、`#id` 胶囊 | 资料详情、关联账号、令牌、OAuth 日志、操作日志、通知记录 |

**用户相关路径**：`/Admin/User/Detail`（兼容 `/Detail/:id`）、`/Admin/User/Edit`（兼容 `/Edit/:id`）、`/Admin/UserConnect`、`/Admin/UserToken`、`/Admin/OAuthLog`、`/Admin/Log`、`/Admin/NotificationRecord`。其它页面（含普通 `/Admin/User` 列表页、`/home`、`/notify`）不显示 UserNav。

**目标 id 解析优先级**

1. 路由参数 `id`（`/Detail/:id`、`/Edit/:id`）；
2. 查询参数 `userId`；
3. 查询参数 `Id` / `id`（**仅** Detail / Edit 用户主对象页面，关联列表页上的普通记录 `id` 不会被当成用户编号）。

只接受十进制正整数字符串或安全范围内的正整数：`0`、负数、小数、科学计数法、十六进制、带空格/字符的值一律返回 0（无目标）。无目标不显示 UserNav。路由查询参数里的数组只取第一个标量。

### 9.2 链接与激活

| 项 | 链接 | 激活判定 |
| --- | --- | --- |
| 个人资料 | `/account/profile` | 路径 `/account/profile` |
| 账号安全 | `/account/security` | 路径 `/account/security` |
| 我的租户 | `/account/tenants` | 路径 `/account/tenants` |
| 资料详情 | `/Admin/User/Detail?Id={id}` | Detail、Detail/:id、Edit、Edit/:id（Edit 激活资料） |
| 关联账号 | `/Admin/UserConnect?userId={id}` | 路径 `/Admin/UserConnect` |
| 令牌 | `/Admin/UserToken?userId={id}` | 路径 `/Admin/UserToken` |
| OAuth 日志 | `/Admin/OAuthLog?userId={id}` | 路径 `/Admin/OAuthLog` |
| 操作日志 | `/Admin/Log?userId={id}` | 路径 `/Admin/Log` |
| 通知记录 | `/Admin/NotificationRecord?userId={id}&channel=InApp` | 路径 `/Admin/NotificationRecord` |

所有项用 router link（`RouterLink` / `to`）切换，不整页刷新。链接只带目标编号与固定参数（通知记录额外带 `channel=InApp`），**不把当前页的筛选、分页、排序等无关查询串复制到别的上下文**；Edit 与 Detail 路径的 `Id` 保持同一目标。

### 9.3 入口、尺寸与间距

- **入口**：布局层 `layouts/default.vue` 的内容区，位于多标签条之下、`<router-view>` 页面标题/主内容之上；不在任何 `v-card` 内。所有用户/账户页面共用同一个实例，因此不会与页面内导航重复。
- **间距**：与上方标签条 12px；与下方页面内容 16px；左右与页面内容左缘对齐；移动端沿用 `.app-content` 内边距。
- **桌面单行**：容器最小高度 56px（上下 8px 内边距）；导航项 40px 高、左右 12px 内边距、图标 18px、文字 13px；上下文头像 32px、返回按钮 36px、编号胶囊 22px 高。
- **圆角与边线**：容器圆角 8px（`--cube-radius-lg`）+ 1px `--cube-outline-variant` 描边 + 轻阴影；导航项圆角 4px（`--cube-radius`）；不使用独立的新颜色体系。
- **上下文区**：最多两行（眉题 10.5px / 标题 13px 600 / 副文案 11px）；标题与副文案最大宽 220px，单行省略并带 `title` 全文；`#id` 胶囊 `flex: none` 不会被压缩；上下文区可收缩，导航区 `min-width: 0`。
- **桌面溢出**：导航区 `overflow-x: auto`（隐藏滚动条）+ `scroll-snap-type: x proximity`，不换行；有溢出时在行内末端显示 28px 渐隐提示（`is-scrollable`），RTL 下镜像渐隐方向。导航容器本身 `max-width: 100%`，不造成页面级横向滚动。

### 9.4 状态

| 状态 | 呈现 | 行为 |
| --- | --- | --- |
| 加载目标摘要 | 标题显示「用户 #id」，副文案「正在加载用户…」+ 小旋转图标，容器 `aria-busy="true"`；高度不变 | 只发一次 `GET /Admin/User/{id}`；目标 id 不变时不重复请求；失败不弹窗、不阻塞导航 |
| 目标不存在 / 摘要失败 | 标题退回「用户 #id」；副文案留空或「未找到用户摘要」 | 403 / 404 / 网络失败都降级为编号；不显示敏感字段；不写 localStorage；导航链接照常可用 |
| 无权限 / 非系统管理员（他人） | **完全不渲染**，也不请求目标摘要 | `isSystemAdmin` 缺失按无权限处理；普通用户在本人账户页仍有账户导航 |
| 长用户名 / 长角色 | 单行省略 + `title`；编号胶囊始终显示 | 不撑破导航、不把其它项挤出滚动区 |
| 当前页加载失败 | 由页面自己的错误状态处理（如「用户不存在」/「没有权限查看该用户」） | UserNav 仍可返回或切换到其它目标数据页；不因摘要失败隐藏导航 |

### 9.5 移动端、键盘与 ARIA

- **≤760px**：管理员上下文独占第一行（返回、头像、姓名/副文案、编号），导航项换到第二行并独立横向滚动；本人账户隐藏左侧上下文，只保留横向滚动导航；页面 `documentElement.scrollWidth ≤ clientWidth`，仅导航容器自身可横向滚动。
- **键盘**：`Tab` 依次聚焦返回按钮与各导航项，`Shift+Tab` 反向；`Enter` 激活；焦点环 `2px solid var(--cube-primary)`、`outline-offset: 2px`；焦点移至不可见项时自动横向滚入可视区。
- **ARIA**：`<nav aria-label="用户导航">`；当前项 `aria-current="page"`；图标 `aria-hidden="true"`；返回按钮 `aria-label="返回用户列表"`；加载时 `aria-busy="true"`；装饰性分隔线 `aria-hidden="true"`。不使用 `role="listitem"` 覆盖链接语义。
- **点击区域**：导航项高 40px；返回按钮 36×36（`pointer: coarse` 时 44×44）；不使用只有图标的链接而无标签。
- **动效**：只过渡背景色/前景色 180ms；`prefers-reduced-motion: reduce` 时取消旋转与过渡。

### 9.6 令牌映射

| 部位 | 设计稿令牌 | 落地（Vuetify 4 / 本皮肤） |
| --- | --- | --- |
| 容器表面 / 描边 | `--surface` / `--outline-variant` | `--cube-surface` / `--cube-outline-variant` |
| 主色（当前项、图标、指示线） | `--primary` + 10% 浅底 | `--cube-primary` + `color-mix()` |
| 主/次/禁用文字 | `--on-surface` / `--on-surface-variant` / `--on-surface-disabled` | `--cube-on-surface*` |
| 悬停叠层 | 主色 6% | `color-mix(in srgb, var(--cube-primary) 6%, transparent)` |
| 圆角 / 间距 | `--radius-lg` / `--sp-2/3/4` | `--cube-radius-lg` / `--cube-sp-*` |
| 焦点环 | 2px 主色 + 2px 偏移 | 全局 `:focus-visible` + 组件内确认 |
| 编号胶囊 | `--surface-variant` + 等宽数字 | `--cube-surface-variant` + `font-variant-numeric: tabular-nums` |

### 9.7 验收点

- [ ] 本人从资料 → 安全中心 → 我的租户（开租户时）切换，激活态正确、页面可用、无双重导航；关闭多租户时只显示资料/账号安全，当前在租户页仍保留该项。
- [ ] 管理员从用户列表/用户详情进入目标上下文，依次切换关联账号、令牌、OAuth 日志、操作日志、通知记录，`userId` 保持、对应列表按目标过滤、刷新后可用；通知记录带 `channel=InApp`。
- [ ] 非管理员即使拼 `?userId=` 指向他人也不显示目标上下文、不请求目标摘要；`isSystemAdmin` 缺失按无权限处理。
- [ ] 手机 390 宽度横向滚动正常、无页面级横向溢出，Tab / Enter 可操作；普通无关页面不显示。
- [ ] 目标摘要失败退回「用户 #id」，不阻塞导航；长用户名省略且编号仍可见。

## 10. v2.0 设计优化：保留 / 改进 / 新增

### 10.1 保留

- 原有九屏的内容、功能编号（A-01…J-05）与真实中文数据；不删既有页面的能力。
- Vuetify Material 的组件语言、4px 间距阶梯、12/14/16/20 字号层级、紧凑表格密度（44px 行高）。
- 原有设计令牌命名（`--primary`、`--surface`、`--outline-variant` 等）与浅/深主题切换、宽度示意、`#screen-*` 深链、`clean=1` 思路。
- 列表、表单、详情仍由 `/meta` 驱动；设计稿不手写实体字段标签。

### 10.2 改进（有具体差异）

1. **阴影减半 + 卡片 1px 描边**：`--elevation-*` 由 Material 旧式重阴影改为轻阴影（如 1 档为 `0 1px 2px` + `0 1px 3px`），`.v-card` 默认加 `--outline-variant` 描边与 1px 浅阴影；嵌套卡片不再叠阴影，层级更干净。
2. **导航激活态不再只靠颜色**：侧栏当前项加 3px 内嵌主色指示条；UserNav 当前项为主色 10% 浅底 + 底部 2px 指示线 + 600 字重 + `aria-current="page"`；暗色/弱视用户同样可辨。
3. **信息密度与留白**：页头与内容间距统一 16px；卡片内边距按 4/8/12/16 阶梯；UserNav 与标签条 12px、与内容 16px；编号/时间/统计统一等宽数字（tabular-nums）。
4. **可访问性**：导航项命中区 ≥40px；焦点环统一 2px 主色、偏移 2px；图标装饰 `aria-hidden`；触屏返回键 44px；`prefers-reduced-motion` 尊重系统设置。
5. **状态语义**：加载、失败、无权限、长文本都有独立规格；状态不单靠颜色（文字 + 图标 + ARIA）。
6. **账号页面导航去重**：个人中心从「页内 5 个 Tabs」改为布局层 UserNav 的 3 个真实路由；通知偏好归通知中心，第三方绑定/登录记录归安全设置页内区块。
7. **单文件离线**：Vuetify 4.3.6 CSS、165 个 MDI 图标子集（WOFF 13.6KB base64）、ECharts 6.1.0 全部内联；移除 jsDelivr 链接。
8. **版本事实统一**：设计稿与运行时统一为 Vuetify 4.3.6 / Vue 3.5.47 / ECharts 6.1.0，删除“设计 3.8、线上 3.13”的旧说明。

### 10.3 新增

- 屏 8「用户导航（UserNav）」：两种上下文的静态画板、位置标注（12/16px）、六项链接表、四张边界状态卡、390 手机画框、键盘/ARIA 清单、令牌映射表。
- 个人中心的 UserNav 本人账户示例；UserNav 两侧上下文、深色与移动端展示。
- 状态与验收：加载不抖动、摘要失败降级、无权限不渲染、长用户名省略、横向滚动渐隐。

### 10.4 设计稿核验证据（2026-12-20）

用本机 Playwright Chromium 以 `file://` 打开设计稿，拦截外网请求并检查：

- 10 个屏 / 10 个切屏按钮；默认 `#screen-login`，点击「用户导航 UserNav」后 `#screen-usernav` 激活；`#screen-*` 刷新可恢复。
- 1440×960（浅色 / 深色）与 390×844（浅色）下 `documentElement.scrollWidth === clientWidth`（1440 / 390）；0 个 console error、0 个 pageerror、0 个非 `file:` 请求。
- 列表屏 1 个 ECharts canvas、工作台 2 个 canvas 正常渲染；工具栏明暗、宽度、切屏可交互；390 手机画框内 UserNav 为两行（上下文 355px 宽、导航滚动区 `scrollWidth 602 > clientWidth 354`）。
- 截图仅保存在系统临时目录 / `.tmp`，不进入仓库。

## 11. 离线单文件说明

- 生成来源：`NewLife.Cube.Vuetify/web/node_modules` 的 `vuetify/dist/vuetify.min.css`、`@mdi/font`（按设计稿实际出现的 165 个 `mdi-*` 类名做字体子集）、`echarts/dist/echarts.min.js`，与 `pnpm-lock.yaml` 同版本。
- 图标字体由 `fontTools` 生成 WOFF（13,636 字节）并以 data URI 内联；缺失的 `mdi-dingtalk` / `mdi-account-online-outline` 换成语义接近的 `mdi-forum-outline` / `mdi-account-check-outline`。
- ECharts 内联脚本仅含 `http://www.w3.org/...` 等 SVG 命名空间常量与许可证注释，不会发起网络请求。
- 后续升级 Vuetify / ECharts / `@mdi/font` 时需重新内联并复跑上述检查；设计稿本身不参与前端构建或打包。

（完）
