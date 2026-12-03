# NewLife.Cube.Vuetify 前端源码

基于 **Vue 3 + Vuetify 3 + Vite** 的魔方管理后台前端。

## 技术栈

- Vue 3
- Vuetify 3（Material Design 组件库）
- Vite 6
- Pinia 3
- TypeScript
- pnpm

## 开发

```bash
pnpm install
pnpm dev
```

## 功能

- 认证：密码登录、图片验证码、MFA 二步验证、多租户编码、OAuth 第三方登录、注册、找回密码、账号激活
- 工作台：KPI、监控曲线、系统信息、登录与在线、个人信息、快捷入口；卡片拖动排序 / 隐藏 / 重置
- 账号中心：个人资料与头像上传、修改密码、联系方式验证、MFA 启停、第三方解绑、注销账号
- 实体页：元数据驱动的搜索、列表、表单、详情；列设置（按用户持久化）、树形表格、导入导出、开发操作、表格/图表切换、批量删除、统计行
- 布局：Ctrl+K 菜单搜索、多标签页持久化、深浅主题、界面语言、多租户切换、侧边栏折叠
- AI 助手：右下角悬浮球 + 对话面板，SSE 流式输出（POST /Ai/AiChat）、工具调用展示、智能填表、Markdown/Mermaid 渲染

## 测试

```bash
# 单元测试（Vitest）
pnpm test:unit

# E2E（Playwright，需先启动 UserCenter 的 7122 端口）
cd ../../E2ETest && pnpm install && npx playwright install chromium && pnpm test
```

## 构建

构建产物输出到 `../wwwroot/`，嵌入 .NET 程序集作为静态资源：

```bash
pnpm build
```

## 目录结构

```
web/
├── src/
│   ├── api/          # API 调用层（复用 @newlifex/cube）
│   ├── components/   # 字段控件、列设置、菜单树、语言切换、AI 助手、全局提示
│   ├── layouts/      # 布局组件
│   ├── router/       # 路由配置
│   ├── stores/       # Pinia 状态管理
│   ├── views/        # 页面视图
│   ├── App.vue
│   └── main.ts
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```
