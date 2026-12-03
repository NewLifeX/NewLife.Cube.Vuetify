/**
 * 用户认证 Store — 基于 @newlifex/cube/pinia 统一适配器。
 *
 * 共享适配器提供 userInfo/menus/permissions、登录登出、用户信息与菜单加载，
 * 以及按路径解析菜单权限，皮肤不再重复实现。
 */
import { createPiniaAuthStore } from '@newlifex/cube/pinia';
import cubeApi from '@/api';

export const useUserStore = createPiniaAuthStore(cubeApi, 'user');
