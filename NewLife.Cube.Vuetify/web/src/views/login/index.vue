<template>
  <div class="login-page" :class="{ 'has-bg': hasBackground }" :style="backgroundStyle">
    <aside class="login-brand">
      <div class="brand-head">
        <v-img v-if="logoSrc" :src="logoSrc" width="44" height="44" contain class="brand-logo" alt="" />
        <div v-else class="brand-logo-fallback" />
        <div>
          <div class="brand-name">{{ siteConfig?.name || t('魔方管理平台') }}</div>
          <div class="brand-sub">{{ t('NewLife Cube · Vuetify 皮肤') }}</div>
        </div>
      </div>
      <h1 class="brand-title">{{ t('一套账号，管理所有业务') }}</h1>
      <p class="brand-slogan">
        {{ siteConfig?.loginTip || t('统一角色、菜单与权限位校验；多租户隔离、界面词表与完整审计日志，登录后直达工作台，常用功能一屏可达。') }}
      </p>
      <ul class="brand-features">
        <li><v-icon icon="mdi-shield-check-outline" size="18" /><span>{{ t('角色 + 菜单 + 权限位三层校验，按钮按权限隐藏') }}</span></li>
        <li><v-icon icon="mdi-account-multiple-outline" size="18" /><span>{{ t('一个账号可进入管理后台与多个租户，切换后刷新菜单') }}</span></li>
        <li><v-icon icon="mdi-translate" size="18" /><span>{{ t('界面文案走词表，实体名与字段名由后端按语言下发') }}</span></li>
        <li><v-icon icon="mdi-robot-outline" size="18" /><span>{{ t('AI 助手与系统诊断，管理员可在工作台直接触发') }}</span></li>
      </ul>
      <div class="brand-foot">NewLife Cube · {{ t('第三代魔方皮肤') }}</div>
    </aside>

    <v-card class="login-card" elevation="5">
      <div class="login-header">
        <div class="text-headline-small font-weight-bold">{{ t('登录') }}</div>
        <div class="text-body-medium text-medium-emphasis mt-1">{{ t('使用用户名、手机号或邮箱登录管理平台') }}</div>
        <div class="login-lang"><LanguageSwitch /></div>
      </div>

      <v-card-text>
        <v-alert v-if="pendingMessage" type="warning" variant="tonal" density="compact" class="mb-3">
          <div>{{ pendingMessage }}</div>
          <v-btn v-if="pendingAccount" size="small" variant="text" color="warning" class="mt-1 px-0" @click="resendActivation">
             {{ t('重新发送激活信息') }}
          </v-btn>
        </v-alert>
        <v-alert v-if="errorMessage" type="error" variant="tonal" density="compact" class="mb-3">{{ errorMessage }}</v-alert>
        <v-alert v-if="lockSeconds > 0" type="warning" variant="tonal" density="compact" class="mb-3">
          {{ t('操作过于频繁，请 {seconds} 秒后重试', { seconds: lockSeconds }) }}
        </v-alert>

        <v-tabs v-if="tabItems.length > 1" v-model="activeTab" density="compact" class="mb-4">
          <v-tab v-for="item in tabItems" :key="item.value" :value="item.value">{{ item.title }}</v-tab>
        </v-tabs>

        <!-- 密码登录 -->
        <v-form v-if="activeTab === 'password'" @submit.prevent="handlePasswordLogin">
          <v-text-field
            v-model="form.username"
            :label="t('用户名')"
            :placeholder="t('请输入用户名')"
            prepend-inner-icon="mdi-account"
            variant="outlined"
            density="comfortable"
            autocomplete="username"
            class="mb-2"
          />
          <v-text-field
            v-model="form.password"
            :label="t('密码')"
            :placeholder="t('请输入密码')"
            type="password"
            prepend-inner-icon="mdi-lock"
            variant="outlined"
            density="comfortable"
            autocomplete="current-password"
            class="mb-2"
          />
          <div v-if="showCaptcha" class="captcha-row mb-2">
            <v-text-field
              v-model="captchaCode"
              :label="t('验证码')"
              :placeholder="t('请输入验证码')"
              variant="outlined"
              density="comfortable"
              hide-details
              class="captcha-input"
            />
            <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
              <v-img v-if="captchaImageSrc" :src="captchaImageSrc" width="108" height="40" contain :alt="t('验证码')" />
              <span v-else class="captcha-svg" v-html="captchaSvg" />
            </div>
          </div>
          <!-- 多租户：明确告知正在登录哪个租户（后端已用 EnableTenant && LoginShowTenant 合成该开关） -->
          <v-alert v-if="tenantTip" type="info" variant="tonal" density="compact" class="mb-2">{{ tenantTip }}</v-alert>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            :label="t('租户编码')"
            :placeholder="t('请输入租户编码')"
            prepend-inner-icon="mdi-domain"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-checkbox v-model="remember" :label="t('记住登录状态')" density="compact" hide-details class="mb-2" />
          <v-btn type="submit" color="primary" block size="large" :loading="loading" :disabled="lockSeconds > 0">{{ t('登录') }}</v-btn>
        </v-form>

        <!-- 手机验证码登录 -->
        <v-form v-else-if="activeTab === 'sms'" @submit.prevent="handleCodeLogin('mobile')">
          <v-text-field
            v-model="codeForm.username"
            :label="t('手机号')"
            :placeholder="t('请输入手机号')"
            prepend-inner-icon="mdi-cellphone"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-text-field v-model="codeForm.code" :label="t('验证码')" :placeholder="t('请输入验证码')" variant="outlined" density="comfortable" class="mb-2">
            <template #append-inner>
              <v-btn variant="text" size="small" :disabled="smsCountdown > 0" @click="sendLoginCode('Sms')">
                {{ smsCountdown > 0 ? `${smsCountdown}s` : t('获取验证码') }}
              </v-btn>
            </template>
          </v-text-field>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            :label="t('租户编码')"
            :placeholder="t('请输入租户编码')"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <div v-if="showSendCaptcha" class="captcha-row mb-2">
            <v-text-field
              v-model="captchaCode"
              :label="t('图形验证码')"
              :placeholder="t('请输入验证码')"
              variant="outlined"
              density="comfortable"
              hide-details
              class="captcha-input"
            />
            <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
              <v-img v-if="captchaImageSrc" :src="captchaImageSrc" width="108" height="40" contain :alt="t('验证码')" />
              <span v-else class="captcha-svg" v-html="captchaSvg" />
            </div>
          </div>
          <v-btn type="submit" color="primary" block size="large" :loading="codeLoading" :disabled="lockSeconds > 0">{{ t('登录') }}</v-btn>
        </v-form>

        <!-- 邮箱验证码登录 -->
        <v-form v-else @submit.prevent="handleCodeLogin('mail')">
          <v-text-field
            v-model="emailForm.username"
            :label="t('邮箱')"
            :placeholder="t('请输入邮箱地址')"
            prepend-inner-icon="mdi-email-outline"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-text-field v-model="emailForm.code" :label="t('验证码')" :placeholder="t('请输入验证码')" variant="outlined" density="comfortable" class="mb-2">
            <template #append-inner>
              <v-btn variant="text" size="small" :disabled="mailCountdown > 0" @click="sendLoginCode('Mail')">
                {{ mailCountdown > 0 ? `${mailCountdown}s` : t('获取验证码') }}
              </v-btn>
            </template>
          </v-text-field>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            :label="t('租户编码')"
            :placeholder="t('请输入租户编码')"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <div v-if="showSendCaptcha" class="captcha-row mb-2">
            <v-text-field
              v-model="captchaCode"
              :label="t('图形验证码')"
              :placeholder="t('请输入验证码')"
              variant="outlined"
              density="comfortable"
              hide-details
              class="captcha-input"
            />
            <div class="captcha-image" :title="t('点击刷新')" @click="loadCaptcha">
              <v-img v-if="captchaImageSrc" :src="captchaImageSrc" width="108" height="40" contain :alt="t('验证码')" />
              <span v-else class="captcha-svg" v-html="captchaSvg" />
            </div>
          </div>
          <v-btn type="submit" color="primary" block size="large" :loading="mailLoading" :disabled="lockSeconds > 0">{{ t('登录') }}</v-btn>
        </v-form>

        <!-- OAuth / SSO 第三方登录（A-06/A-07） -->
        <template v-if="oauthProviders.length">
          <v-divider class="my-4"><span class="text-body-medium text-medium-emphasis">{{ t('第三方登录') }}</span></v-divider>
          <div class="oauth-list">
            <button
              v-for="provider in oauthProviders"
              :key="provider.name"
              type="button"
              class="oauth-item"
              :title="provider.nickName || provider.name"
              @click="oauthLogin(provider.name)"
            >
              <img v-if="provider.logo" :src="provider.logo" class="oauth-logo" :alt="provider.nickName || provider.name" />
              <span v-else class="oauth-fallback">{{ (provider.nickName || provider.name).charAt(0).toUpperCase() }}</span>
              <span class="oauth-name">{{ provider.nickName || provider.name }}</span>
            </button>
          </div>
        </template>
        <v-btn
          v-if="ssoProvider"
          variant="outlined"
          block
          class="mt-3"
          prepend-icon="mdi-shield-lock-outline"
          @click="oauthLogin(ssoProvider)"
        >
          {{ t('单点登录') }}
        </v-btn>

        <div class="login-links">
          <v-btn v-if="registerEnabled" variant="text" size="small" color="primary" @click="goRegister">{{ t('立即注册') }}</v-btn>
          <v-btn v-if="forgotEnabled" variant="text" size="small" color="primary" @click="router.push('/forgot-password')">{{ t('忘记密码？') }}</v-btn>
        </div>

        <div v-if="siteConfig?.copyright || siteConfig?.registration" class="login-footer">
          <div v-if="siteConfig?.copyright" v-html="copyrightHtml" />
          <div v-if="siteConfig?.registration">
            <a href="https://www.beianx.cn/" target="_blank" rel="noopener noreferrer">{{ siteConfig.registration }}</a>
          </div>
        </div>
      </v-card-text>
    </v-card>

    <!-- MFA 二步验证 -->
    <v-dialog v-model="mfaVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ t('二步验证') }}</v-card-title>
        <v-card-text>
          <v-alert v-if="mfaError" type="error" variant="tonal" density="compact" class="mb-3">{{ mfaError }}</v-alert>
          <v-text-field
            v-model="mfaCode"
            :label="t('验证码')"
            :placeholder="t('请输入 Authenticator 验证码或备用码')"
            variant="outlined"
            density="comfortable"
            autofocus
            @keyup.enter="submitMfa"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="mfaLoading" @click="submitMfa">{{ t('验证') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { LoginConfig, LoginResult, OAuthProvider, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { useAppStore } from '@/stores/app';
import LanguageSwitch from '@/components/LanguageSwitch.vue';
import { saveTenant } from '@/utils/tenant';
import { resolveLoginRedirect } from '@/utils/redirect';
import { sanitizeHtml } from '@/utils/sanitize';
import { describeError } from '@/utils/errors';
import { toast } from '@/utils/toast';
import {
  clearRefreshSession,
  getRememberLogin,
  rememberLoginSession,
  setRememberLogin,
} from '@/utils/tokenRefreshState';
import { t } from '@/i18n';
import type { LoginTenantFields } from '@/utils/tenantDenied';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();

const form = reactive({ username: '', password: '' });
const codeForm = reactive({ username: '', code: '' });
const emailForm = reactive({ username: '', code: '' });
const loading = ref(false);
const codeLoading = ref(false);
const mailLoading = ref(false);
const smsCountdown = ref(0);
const mailCountdown = ref(0);
const activeTab = ref<'password' | 'sms' | 'email'>('password');
const oauthProviders = ref<OAuthProvider[]>([]);
const loginConfig = ref<LoginConfig | null>(null);
const siteConfig = ref<SiteConfig | null>(null);
const errorMessage = ref('');
const pendingMessage = ref('');
const pendingAccount = ref('');
const pendingChannel = ref('mail');
const remember = ref(getRememberLogin());
const tenantCode = ref('');
watch(remember, (value) => setRememberLogin(!!value));

// 图形验证码
const showCaptcha = ref(false);
const captchaId = ref('');
const captchaSvg = ref('');
const captchaImageSrc = ref('');
const captchaCode = ref('');

// MFA
const mfaVisible = ref(false);
const mfaToken = ref('');
const mfaCode = ref('');
const mfaError = ref('');
const mfaLoading = ref(false);
const pendingMfaRemember = ref(false);
const pendingMfaUser = ref('');

// 限流（429）：按 Retry-After 或默认 60s 锁定提交按钮
const lockSeconds = ref(0);
let lockTimer: ReturnType<typeof setInterval> | null = null;

function startLock(seconds: number) {
  lockSeconds.value = Math.max(1, Math.round(seconds));
  if (lockTimer) clearInterval(lockTimer);
  lockTimer = setInterval(() => {
    lockSeconds.value -= 1;
    if (lockSeconds.value <= 0) {
      lockSeconds.value = 0;
      if (lockTimer) clearInterval(lockTimer);
      lockTimer = null;
    }
  }, 1000);
}

/** 统一失败处理：429 锁定并倒计时，其它错误就地提示 */
function applyFailure(ex: unknown, fallback = t('登录失败')) {
  const info = describeError(ex, fallback);
  if (info.status === 429 || info.code === 429) {
    startLock(info.retryAfter ?? 60);
    errorMessage.value = t('操作过于频繁，请 {seconds} 秒后重试', { seconds: lockSeconds.value });
    return;
  }
  errorMessage.value = info.detail || info.title;
  toast.error(errorMessage.value);
}

const logoSrc = computed(() => siteConfig.value?.logo || '');
/** 版权 HTML 经白名单清理后渲染（J-04） */
const copyrightHtml = computed(() => sanitizeHtml(siteConfig.value?.copyright ?? ''));
const backgroundStyle = computed(() =>
  siteConfig.value?.loginBackground
    ? { backgroundImage: `url(${siteConfig.value.loginBackground})`, backgroundSize: 'cover' }
    : {},
);
const hasBackground = computed(() => !!siteConfig.value?.loginBackground);
const passwordEnabled = computed(() => loginConfig.value?.login?.password !== false);
const smsEnabled = computed(() => loginConfig.value?.login?.sms === true);
const mailEnabled = computed(() => loginConfig.value?.login?.mail === true);
const registerEnabled = computed(() => loginConfig.value?.register?.enabled === true);
const forgotEnabled = computed(() => smsEnabled.value || mailEnabled.value);
const enableTenant = computed(() => loginConfig.value?.enableTenant === true);
// 已开启「登录页显示租户」且解析到租户时提示，避免用户进到默认租户而毫不知情
const tenantTip = computed(() => {
  // 共享包类型尚未含租户字段，按后端契约断言（见 utils/tenantDenied）
  const cfg = loginConfig.value as (typeof loginConfig.value & LoginTenantFields) | null;
  if (!cfg?.loginShowTenant || !cfg.tenantName) return '';
  return t('正在登录：{name}', { name: cfg.tenantName });
});
/** 发送验证码需要图形验证码（防短信轰炸） */
const showSendCaptcha = computed(() => loginConfig.value?.login?.sendCode === true);
/** OIDC/SSO 平台：单独展示单点登录入口 */
const ssoProvider = computed(() => {
  const hit = oauthProviders.value.find((item) => /oidc|sso|openid|azure|adfs/i.test(item.name ?? ''));
  return hit?.name ?? '';
});

const tabItems = computed(() => {
  const list: Array<{ value: 'password' | 'sms' | 'email'; title: string }> = [];
  if (passwordEnabled.value) list.push({ value: 'password', title: t('密码登录') });
  if (smsEnabled.value) list.push({ value: 'sms', title: t('手机验证码') });
  if (mailEnabled.value) list.push({ value: 'email', title: t('邮箱验证码') });
  return list;
});

onMounted(async () => {
  if (cubeApi.tokenManager.getToken()) {
    void router.replace(resolveLoginRedirect(route.query.redirect));
    return;
  }
  try {
    const [configRes, siteRes] = await Promise.all([cubeApi.user.getLoginConfig(), cubeApi.site.getSite().catch(() => null)]);
    loginConfig.value = configRes.data;
    siteConfig.value = siteRes?.data ?? null;
    if (siteRes?.data) appStore.siteConfig = siteRes.data;
    oauthProviders.value = configRes.data?.oauth ?? [];
    tenantCode.value = configRes.data?.code ?? '';

    if (configRes.data?.login?.password === false) {
      if (configRes.data.login.sms) activeTab.value = 'sms';
      else if (configRes.data.login.mail) activeTab.value = 'email';
    }
    if (configRes.data?.login?.captcha) {
      showCaptcha.value = true;
      await loadCaptcha();
    }
  } catch {
    /* 配置加载失败不阻塞登录 */
  }
});

async function loadCaptcha() {
  try {
    const res = await cubeApi.user.getCaptcha();
    const data = res.data;
    captchaId.value = data?.captchaId ?? '';
    const image = String(data?.image ?? '');
    if (image.startsWith('data:') || image.startsWith('/')) {
      captchaImageSrc.value = image;
      captchaSvg.value = '';
    } else {
      captchaImageSrc.value = '';
      captchaSvg.value = image;
    }
    captchaCode.value = '';
  } catch {
    /* 验证码获取失败时保持隐藏 */
  }
}

/** 登录结果统一处理：图形验证码、MFA、待激活与成功分支 */
function handleLoginResult(res: { code: number; message?: string; data?: LoginResult | null }): boolean {
  const message = res.message ?? '';
  const data = (res.data ?? {}) as LoginResult & {
    mfaToken?: string;
    captchaRequired?: boolean;
    captchaId?: string;
    captchaImage?: string;
    pendingActivation?: boolean;
    channels?: string[];
  };

  if (data.captchaRequired || /CaptchaRequired/i.test(message)) {
    showCaptcha.value = true;
    if (data.captchaId) captchaId.value = data.captchaId;
    if (data.captchaImage) {
      const image = String(data.captchaImage);
      captchaImageSrc.value = image.startsWith('data:') || image.startsWith('/') ? image : '';
      captchaSvg.value = captchaImageSrc.value ? '' : image;
    } else {
      void loadCaptcha();
    }
    errorMessage.value = message || t('请输入图形验证码');
    return false;
  }

  const token = data.mfaToken ?? /mfa_required:(\S+)/.exec(message)?.[1];
  if (token) {
    mfaToken.value = token;
    mfaCode.value = '';
    mfaError.value = '';
    mfaVisible.value = true;
    return false;
  }

  if (data.pendingActivation) {
    pendingMessage.value = t('账号尚未激活，请先完成激活后再登录');
    pendingAccount.value = form.username || codeForm.username || emailForm.username;
    pendingChannel.value = (data.channels ?? [])[0] === 'sms' ? 'Sms' : 'Mail';
    return false;
  }

  if (res.code === 0 && data.accessToken) return true;

  if (showCaptcha.value) void loadCaptcha();
  errorMessage.value = message || t('登录失败');
  toast.error(errorMessage.value);
  return false;
}

async function finishLogin(): Promise<void> {
  await appStore.fetchSiteConfig().catch(() => undefined);
  toast.success(t('登录成功'));
  await router.push(resolveLoginRedirect(route.query.redirect));
}

async function handlePasswordLogin() {
  errorMessage.value = '';
  if (!form.username || !form.password) {
    toast.warning(t('请输入用户名和密码'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    toast.warning(t('请输入验证码'));
    return;
  }
  loading.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.loginWithPassword(form.username, form.password, {
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
      remember: remember.value,
    });
    pendingMfaRemember.value = remember.value;
    pendingMfaUser.value = form.username.trim();
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      rememberLoginSession(remember.value, pendingMfaUser.value, res.data.refreshToken);
    }
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    applyFailure(ex);
  } finally {
    loading.value = false;
  }
}

async function handleCodeLogin(category: 'mobile' | 'mail') {
  errorMessage.value = '';
  const data = category === 'mobile' ? codeForm : emailForm;
  const loadingRef = category === 'mobile' ? codeLoading : mailLoading;
  if (!data.username) {
    toast.warning(category === 'mobile' ? t('请输入手机号') : t('请输入邮箱地址'));
    return;
  }
  if (!data.code) {
    toast.warning(t('请输入验证码'));
    return;
  }
  loadingRef.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.login({ username: data.username, password: data.code, category });
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      clearRefreshSession();
    }
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    applyFailure(ex);
  } finally {
    loadingRef.value = false;
  }
}

async function submitMfa() {
  if (!mfaCode.value) {
    mfaError.value = t('请输入验证码');
    return;
  }
  mfaLoading.value = true;
  mfaError.value = '';
  try {
    const res = await cubeApi.user.mfaVerify({ mfaToken: mfaToken.value, code: mfaCode.value });
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      rememberLoginSession(
        pendingMfaRemember.value,
        pendingMfaUser.value,
        res.data.refreshToken,
      );
      mfaVisible.value = false;
      await finishLogin();
      return;
    }
    mfaError.value = res.message || t('验证码错误');
  } catch (ex) {
    mfaError.value = ex instanceof Error ? ex.message : t('验证失败');
  } finally {
    mfaLoading.value = false;
  }
}

async function resendActivation() {
  if (!pendingAccount.value) return;
  try {
    await cubeApi.user.sendActivateCode(pendingChannel.value, pendingAccount.value);
    toast.success(t('激活信息已发送'));
    pendingMessage.value = t('激活信息已发送，请查收后完成激活');
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('发送失败'));
  }
}

function startCountdown(target: typeof smsCountdown) {
  target.value = 60;
  const timer = setInterval(() => {
    target.value -= 1;
    if (target.value <= 0) clearInterval(timer);
  }, 1000);
}

async function sendLoginCode(channel: 'Sms' | 'Mail') {
  const name = channel === 'Sms' ? codeForm.username : emailForm.username;
  if (!name) {
    toast.warning(channel === 'Sms' ? t('请输入手机号') : t('请输入邮箱地址'));
    return;
  }
  if (showSendCaptcha.value) {
    if (!captchaId.value) await loadCaptcha();
    if (!captchaCode.value) {
      toast.warning(t('请输入图形验证码'));
      return;
    }
  }
  try {
    await cubeApi.user.sendCode({
      channel,
      username: name,
      action: 'login',
      captchaId: showSendCaptcha.value ? captchaId.value || undefined : undefined,
      captchaCode: showSendCaptcha.value ? captchaCode.value || undefined : undefined,
    });
    toast.success(t('验证码已发送'));
    startCountdown(channel === 'Sms' ? smsCountdown : mailCountdown);
    if (showSendCaptcha.value) await loadCaptcha();
  } catch (ex) {
    applyFailure(ex, t('发送失败'));
  }
}

function oauthLogin(name: string) {
  const redirect = resolveLoginRedirect(route.query.redirect);
  window.location.href = `/Sso/Login/${name}?source=front-end&redirect_uri=${encodeURIComponent(window.location.origin + redirect)}`;
}

/** 进入注册页时保留租户等查询参数 */
function goRegister() {
  router.push({ path: '/register', query: route.query });
}

onBeforeUnmount(() => {
  if (lockTimer) clearInterval(lockTimer);
  lockTimer = null;
});
</script>

<style scoped>
.login-page {
display: grid;
  justify-content: center;
align-items: stretch;
  min-height: 100vh;
padding: 0;
  grid-template-columns: minmax(0, 1.15fr) minmax(420px, 0.85fr);
  gap: 0;
  background: var(--cube-background, #f4f5f7);
}

/* 左侧品牌区：设计稿主色渐变，承载产品主张；窄屏隐藏 */
.login-brand {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 56px 48px 40px;
  background: linear-gradient(150deg, #1867c0 0%, #14549e 58%, #0d3c74 100%);
  color: #fff;
}

.brand-head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-logo-fallback {
  width: 44px;
  height: 44px;
  border-radius: var(--cube-radius-lg);
  background: rgba(255, 255, 255, 0.18);
}

.brand-name {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.3;
}

.brand-sub {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
}

.brand-title {
  margin: 8px 0 0;
  font-size: 30px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.brand-slogan {
  margin: 0;
  max-width: 480px;
  font-size: 15px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.86);
}

.brand-features {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.brand-features li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13px;
  line-height: 1.55;
  color: rgba(255, 255, 255, 0.88);
}

.brand-features .v-icon {
  margin-top: 2px;
  color: rgba(255, 255, 255, 0.92);
}

.brand-foot {
  margin-top: auto;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.login-card {
  width: 460px;
  max-width: 100%;
  align-self: center;
  justify-self: center;
}

/* 配置了登录背景图时，整页铺图并回到居中单卡 */
.login-page.has-bg {
  display: flex;
  grid-template-columns: none;
  align-items: center;
  padding: 24px 12px;
}

.login-page.has-bg .login-brand {
  display: none;
}

@media (max-width: 900px) {
  .login-page {
    display: flex;
    grid-template-columns: none;
    align-items: center;
    padding: 24px 12px;
  }
  .login-brand {
    display: none;
  }
}

.login-header {
  text-align: center;
  padding: 24px 24px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
}
.login-lang {
  position: absolute;
  inset-inline-end: 8px;
  inset-block-start: 8px;
}
.captcha-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.captcha-input {
  flex: 1;
}
.captcha-image {
  width: 108px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(0, 0, 0, 0.24);
  border-radius: 4px;
  cursor: pointer;
  overflow: hidden;
}
.captcha-svg :deep(svg) {
  width: 100%;
  height: 100%;
}
.oauth-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: center;
}
.oauth-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  color: inherit;
  background: none;
  border: none;
  padding: 0;
  text-decoration: none;
}
.oauth-logo {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: contain;
}
.oauth-fallback {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 600;
}
.oauth-name {
  font-size: 12px;
  margin-top: 4px;
  max-width: 120px;
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.login-links {
  display: flex;
  justify-content: center;
  gap: 4px;
  margin-top: 8px;
}
.login-footer {
  text-align: center;
  margin-top: 16px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.6);
}
.login-footer a {
  color: inherit;
  text-decoration: none;
}
</style>
