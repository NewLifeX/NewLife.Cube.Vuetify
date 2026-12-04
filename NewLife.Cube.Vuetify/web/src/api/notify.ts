/**
 * 消息通知 API（F-01 / F-02 / F-04）。
 *
 * 端点全部来自后端 `NotifyController`（服务路由 `/Notify/*`，不带 `/api` 前缀）：
 * Count / Recent / List / Detail / Incremental / Read / ReadAll / Handle / Delete
 * StreamTicket / Preferences / SavePreferences / RegisterDevice / UnregisterDevice。
 *
 * 共享包未封装通知域，这里按响应信封 `{ code, message, data }` 统一解包。
 */
import type { ApiResponse } from '@newlifex/cube';
import cubeApi from '@/api';

/** 站内消息条目 */
export interface NotifyItem {
  id: number;
  /** 业务消息编号（团队共享消息按它聚合已读） */
  bizId?: string;
  /** 团队共享消息 */
  shared?: boolean;
  title?: string;
  content?: string;
  /** 分类：System / Business / Security / Task / Marketing */
  category?: string;
  /** 级别：Info / Warning / Error 等 */
  level?: string;
  /** 站内跳转地址（只接受站内相对路径） */
  link?: string;
  read?: boolean;
  readTime?: string;
  handled?: boolean;
  handledBy?: string;
  handledTime?: string;
  createTime?: string;
}

/** 分页结果 */
export interface NotifyPage {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  items: NotifyItem[];
}

/** 分类渠道偏好 */
export interface NotifyPreference {
  category: string;
  /** 渠道：GET 返回数组，POST 提交逗号分隔字符串 */
  channels: string | string[];
}

/** 默认渠道（对齐后端 NotificationChannels） */
export const NOTIFY_CHANNELS = ['InApp', 'Mail', 'Sms', 'AppPush'] as const;

/** 默认分类（对齐后端默认分类） */
export const NOTIFY_CATEGORIES = ['System', 'Business', 'Security', 'Task', 'Marketing'] as const;

/** 统一取响应信封 */
function unwrap<T>(res: { data?: unknown } | undefined): ApiResponse<T> {
  return (res?.data ?? { code: -1, message: '' }) as ApiResponse<T>;
}

export const notifyApi = {
  /** 未读数 */
  async count(): Promise<ApiResponse<{ count: number }>> {
    return unwrap<{ count: number }>(await cubeApi.client.get('/Notify/Count'));
  },

  /** 最近未读（铃铛下拉） */
  async recent(size = 10): Promise<ApiResponse<NotifyItem[]>> {
    return unwrap<NotifyItem[]>(await cubeApi.client.get('/Notify/Recent', { params: { size } }));
  },

  /** 分页查询 */
  async list(params: {
    pageIndex?: number;
    pageSize?: number;
    category?: string;
    read?: boolean;
    start?: string;
    end?: string;
    key?: string;
  }): Promise<ApiResponse<NotifyPage>> {
    return unwrap<NotifyPage>(await cubeApi.client.get('/Notify/List', { params }));
  },

  /** 详情 */
  async detail(id: number): Promise<ApiResponse<NotifyItem>> {
    return unwrap<NotifyItem>(await cubeApi.client.get('/Notify/Detail', { params: { id } }));
  },

  /** 增量拉取（轮询兜底） */
  async incremental(lastId = 0, size = 20): Promise<ApiResponse<NotifyItem[]>> {
    return unwrap<NotifyItem[]>(await cubeApi.client.get('/Notify/Incremental', { params: { lastId, size } }));
  },

  /** 标记已读 */
  async read(request: { id?: number; bizId?: string; channel?: string }): Promise<ApiResponse<unknown>> {
    return unwrap<unknown>(await cubeApi.client.post('/Notify/Read', request));
  },

  /** 全部已读 */
  async readAll(): Promise<ApiResponse<{ count: number }>> {
    return unwrap<{ count: number }>(await cubeApi.client.post('/Notify/ReadAll'));
  },

  /** 处理（团队共享消息任一成员处理即闭环） */
  async handle(bizId: string, result?: string): Promise<ApiResponse<unknown>> {
    return unwrap<unknown>(await cubeApi.client.post('/Notify/Handle', { bizId, result }));
  },

  /** 删除 */
  async remove(id: number): Promise<ApiResponse<{ count: number }>> {
    return unwrap<{ count: number }>(await cubeApi.client.post('/Notify/Delete', { id }));
  },

  /** 申请 SSE 一次性票据（令牌不放 URL，J-03） */
  async streamTicket(): Promise<ApiResponse<{ ticket: string; expiresIn: number }>> {
    return unwrap<{ ticket: string; expiresIn: number }>(await cubeApi.client.post('/Notify/StreamTicket'));
  },

  /** 读取分类偏好 */
  async preferences(): Promise<ApiResponse<NotifyPreference[]>> {
    return unwrap<NotifyPreference[]>(await cubeApi.client.get('/Notify/Preferences'));
  },

  /** 保存分类偏好 */
  async savePreferences(category: string, channels: string): Promise<ApiResponse<unknown>> {
    return unwrap<unknown>(await cubeApi.client.post('/Notify/SavePreferences', { category, channels }));
  },

  /** 注册移动推送设备（F-04） */
  async registerDevice(token: string, platform: string): Promise<ApiResponse<unknown>> {
    return unwrap<unknown>(await cubeApi.client.post('/Notify/RegisterDevice', { token, platform }));
  },

  /** 注销移动推送设备（F-04） */
  async unregisterDevice(token: string): Promise<ApiResponse<{ count: number }>> {
    return unwrap<{ count: number }>(await cubeApi.client.post('/Notify/UnregisterDevice', { token }));
  },
};

export default notifyApi;
