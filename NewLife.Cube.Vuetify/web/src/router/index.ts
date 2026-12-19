import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import DefaultLayout from '@/layouts/default.vue';
import cubeApi from '@/api';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';
import { applyDocumentLocale, t } from '@/i18n';

/** 无需登录即可访问的页面 */
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/activate', '/403', '/500'];

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/views/register/index.vue'),
    meta: { title: '注册' },
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    component: () => import('@/views/login/forgot-password.vue'),
    meta: { title: '重置密码' },
  },
  {
    path: '/activate',
    name: 'Activate',
    component: () => import('@/views/activate/index.vue'),
    meta: { title: '账号激活' },
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: '没有访问权限' },
  },
  {
    path: '/500',
    name: 'ServerError',
    component: () => import('@/views/error/500.vue'),
    meta: { title: '服务异常' },
  },
  {
    path: '/',
    component: DefaultLayout,
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'Home',
        component: () => import('@/views/home/index.vue'),
        meta: { title: '首页' },
      },
      {
        // Cube 菜单「首页」指向 Admin/Index，SPA 的工作台在 /home
        path: 'Admin/Index',
        redirect: '/home',
      },
      {
        // 后端菜单沿用 MVC 专用页路径，映射到 SPA 的专用页实现（H-05 / H-06）
        path: 'Admin/File',
        redirect: '/admin/files',
      },
      {
        path: 'Admin/NotificationSend',
        redirect: '/admin/notify-send',
      },
      {
        path: 'Cube/Widget',
        redirect: '/admin/widgets',
      },
      {
        path: 'notify',
        name: 'Notify',
        component: () => import('@/views/notify/index.vue'),
        meta: { title: '通知中心' },
      },
      {
        path: 'account/profile',
        name: 'Profile',
        component: () => import('@/views/account/profile.vue'),
        meta: { title: '个人资料' },
      },
      {
        path: 'account/tenants',
        name: 'MyTenants',
        component: () => import('@/views/account/tenants.vue'),
        meta: { title: '我的租户' },
      },
      {
        path: 'account/security',
        name: 'Security',
        component: () => import('@/views/account/security.vue'),
        meta: { title: '安全设置' },
      },
      {
        // 用户详情：管理员查看指定用户；兼容 /Detail?Id={id} 与 /Detail/{id}
        path: 'Admin/User/Detail',
        name: 'UserDetail',
        component: () => import('@/views/admin/user-detail.vue'),
        meta: { title: '用户详情' },
      },
      {
        path: 'Admin/User/Detail/:id',
        name: 'UserDetailById',
        component: () => import('@/views/admin/user-detail.vue'),
        meta: { title: '用户详情' },
      },
      {
        // 编辑入口沿用同一详情页（UserNav 的「资料详情」在 Edit 路径保持激活）
        path: 'Admin/User/Edit',
        name: 'UserEdit',
        component: () => import('@/views/admin/user-detail.vue'),
        meta: { title: '用户详情' },
      },
      {
        path: 'Admin/User/Edit/:id',
        name: 'UserEditById',
        component: () => import('@/views/admin/user-detail.vue'),
        meta: { title: '用户详情' },
      },
      // 系统特殊页（H-02 ~ H-06）：必须早于 :type+ 通配
      {
        // SPA-63r 成员管理专用页：成员列表 + 按用户模糊搜索加入 + 启停/移除（不走通用动态页）
        path: 'Admin/TenantMembers',
        name: 'TenantMembers',
        component: () => import('@/views/admin/tenant-members.vue'),
        meta: { title: '成员管理' },
      },
      {
        // SPA-63r 成员管理专用页：成员列表 + 按用户模糊搜索加入 + 启停/移除（不走通用动态页）
        path: 'Admin/TenantMembers',
        name: 'TenantMembers',
        component: () => import('@/views/admin/tenant-members.vue'),
        meta: { title: '成员管理' },
      },
      {
        path: 'admin/role-permission',
        name: 'RolePermission',
        component: () => import('@/views/admin/role-permission.vue'),
        meta: { title: '角色权限' },
      },
      {
        path: 'admin/user-roles',
        name: 'UserRoles',
        component: () => import('@/views/admin/user-roles.vue'),
        meta: { title: '用户角色' },
      },
      {
        path: 'admin/settings',
        name: 'Settings',
        component: () => import('@/views/admin/settings.vue'),
        meta: { title: '设置中心' },
      },
      {
        path: 'admin/files',
        name: 'FileManager',
        component: () => import('@/views/admin/files.vue'),
        meta: { title: '文件管理' },
      },
      {
        path: 'admin/db',
        name: 'Databases',
        component: () => import('@/views/admin/database.vue'),
        meta: { title: '数据库' },
      },
      {
        path: 'admin/lov',
        name: 'ValueSets',
        component: () => import('@/views/admin/lov.vue'),
        meta: { title: '值集' },
      },
      {
        path: 'admin/widgets',
        name: 'Widgets',
        component: () => import('@/views/admin/widgets.vue'),
        meta: { title: '工作台部件' },
      },
      {
        path: 'admin/notify-send',
        name: 'NotifySend',
        component: () => import('@/views/admin/notify-send.vue'),
        meta: { title: '通知发送' },
      },
      {
        path: 'admin/special',
        name: 'SpecialPages',
        component: () => import('@/views/admin/special.vue'),
        meta: { title: '系统工具' },
      },
      {
        path: ':type+',
        name: 'DynamicPage',
        component: () => import('@/views/dynamic/DynamicPage.vue'),
        meta: { title: '动态页面' },
      },
    ],
  },
  {
    path: '/404',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面不存在' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFoundCatchAll',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面不存在' },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach((to) => {
  applyDocumentLocale();
  if (isAuthPath(to.path) || PUBLIC_PATHS.includes(to.path)) return true;
  if (!cubeApi.tokenManager.getToken()) return buildLoginLocation(to.fullPath);
  return true;
});

router.afterEach((to) => {
  const title = to.meta.title ? t(to.meta.title as string) : '';
  document.title = title ? `${title} - ${t('魔方')}` : t('魔方');
});

export default router;
