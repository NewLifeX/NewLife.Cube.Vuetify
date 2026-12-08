/**
 * 我的租户请求：读取成员关系与切换租户。
 *
 * 使用专用静默请求客户端：不注册任何错误回调，页面按真实响应只提示一次，
 * 也不影响其他页面的全局错误行为；401 仍沿用现有全局行为（cube:unauthorized 回登录页）。
 */
import { createApiClient, createRequest } from '@newlifex/cube';
import cubeApi from '@/api';
import { t } from '@/i18n';
import { languageHeaders } from '@/utils/language';
import {
  buildSwitchTenantRequest,
  isSwitchSuccess,
  normalizeMembershipResult,
  TenantResponseError,
  type TenantMembershipResult,
} from '@/utils/myTenants';
import { runTenantSwitch } from '@/utils/tenantSwitchLock';
import { saveTenant, tenantHeaders } from '@/utils/tenant';

const tenantRequest = createRequest(
  createApiClient({
    baseURL: '',
    tokenManager: cubeApi.tokenManager,
    additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
  }),
);

const guard = async <T>(config: Parameters<typeof tenantRequest>[0], invalidMessage: string): Promise<T> => {
  try {
    return (await tenantRequest<unknown>(config)) as T;
  } catch (error) {
    // 响应体不是预期信封（如 JSON null）时，共享请求层的拦截器会抛解析异常：统一按响应无效处理
    if (error instanceof TypeError) throw new TenantResponseError(invalidMessage);
    throw error;
  }
};

/**
 * 读取当前用户的全部租户成员关系。
 *
 * 响应必须是 code===0 且结构完整的信封；204、HTML、空体、缺 items 等一律抛 TenantResponseError，
 * 不得当作"暂无租户"或"未开启多租户"。
 */
export async function fetchTenantMemberships(): Promise<TenantMembershipResult> {
  const invalid = t('租户数据无效，请稍后重试');
  const body = await guard<{ code?: unknown; data?: unknown } | null | undefined>({ url: '/Auth/Tenants', method: 'get' }, invalid);
  const result = body && typeof body === 'object' && body.code === 0 ? normalizeMembershipResult(body.data) : null;
  if (!result) throw new TenantResponseError(invalid);
  return result;
}

/**
 * 切换租户。0=管理后台（仅系统管理员），>0=后端允许的租户。
 *
 * 全局互斥：切换进行中再次调用抛 TenantSwitchBusyError。只有响应 code===0 且 data===true 才清除本地保存的旧租户编码
 * （X-Tenant 头在服务端优先于 Cookie，不清除会让刷新后的请求仍按旧租户解析）；其它情况按失败处理。
 * 调用方负责整页刷新。
 */
export async function switchTenant(tenantId: number): Promise<void> {
  const invalid = t('切换未生效：服务端响应无效，请稍后重试');
  await runTenantSwitch(async () => {
    const body = await guard<unknown>(buildSwitchTenantRequest(tenantId), invalid);
    if (!isSwitchSuccess(body)) throw new TenantResponseError(invalid);
    saveTenant('');
  });
}
