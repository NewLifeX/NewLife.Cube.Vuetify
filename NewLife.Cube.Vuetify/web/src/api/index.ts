/**
 * API 客户端：统一接入语言头与租户头。
 *
 * 服务端按 Accept-Language 解析菜单、元数据与运行时消息语言；
 * X-Tenant 传递多租户编码，实体接口与服务接口共用同一份附加请求头。
 */
import { createCubeApi, TokenManager } from '@newlifex/cube';
import { languageHeaders } from '@/utils/language';
import { applyPageRequestScope } from '@/utils/tenantScope';
import { tenantHeaders } from '@/utils/tenant';
import { createTokenRefreshPolicy } from '@/utils/tokenRefresh';

const tokenManager = new TokenManager();
const cubeApi = createCubeApi({
  baseURL: '',
  tokenManager,
  tokenRefresh: createTokenRefreshPolicy({
    getAccessToken: () => tokenManager.getToken(),
    setAccessToken: (token, expireIn) => tokenManager.setToken(token, expireIn),
  }),
  // 租户成员页的路由 tenantId 只附加到该页面路径下的请求；其他页面与服务接口原样放行
  onRequestHook: (config) => applyPageRequestScope(config),
  additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
});

export default cubeApi;
