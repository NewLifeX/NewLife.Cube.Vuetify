<template>
  <div class="login-page" :style="backgroundStyle">
    <v-card class="login-card" elevation="8">
      <div class="login-header">
        <v-img v-if="logoSrc" :src="logoSrc" width="52" height="52" contain class="mb-2" alt="" />
        <div class="text-h5 font-weight-bold">{{ siteConfig?.name || '魔方管理平台' }}</div>
        <div v-if="siteConfig?.loginTip" class="text-body-2 text-medium-emphasis mt-1">{{ siteConfig.loginTip }}</div>
      </div>

      <v-card-text>
        <v-alert v-if="pendingMessage" type="warning" variant="tonal" density="compact" class="mb-3">
          <div>{{ pendingMessage }}</div>
          <v-btn v-if="pendingAccount" size="small" variant="text" color="warning" class="mt-1 px-0" @click="resendActivation">
            重新发送激活信息
          </v-btn>
        </v-alert>
        <v-alert v-if="errorMessage" type="error" variant="tonal" density="compact" class="mb-3">{{ errorMessage }}</v-alert>

        <v-tabs v-if="tabItems.length > 1" v-model="activeTab" density="compact" class="mb-4">
          <v-tab v-for="item in tabItems" :key="item.value" :value="item.value">{{ item.title }}</v-tab>
        </v-tabs>

        <!-- 密码登录 -->
        <v-form v-if="activeTab === 'password'" @submit.prevent="handlePasswordLogin">
          <v-text-field
            v-model="form.username"
            label="用户名"
            placeholder="请输入用户名"
            prepend-inner-icon="mdi-account"
            variant="outlined"
            density="comfortable"
            autocomplete="username"
            class="mb-2"
          />
          <v-text-field
            v-model="form.password"
            label="密码"
            placeholder="请输入密码"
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
              label="验证码"
              placeholder="请输入验证码"
              variant="outlined"
              density="comfortable"
              hide-details
              class="captcha-input"
            />
            <div class="captcha-image" title="点击刷新" @click="loadCaptcha">
              <v-img v-if="captchaImageSrc" :src="captchaImageSrc" width="108" height="40" contain alt="验证码" />
              <span v-else class="captcha-svg" v-html="captchaSvg" />
            </div>
          </div>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            label="租户编码"
            placeholder="请输入租户编码"
            prepend-inner-icon="mdi-domain"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-checkbox v-model="remember" label="记住登录状态" density="compact" hide-details class="mb-2" />
          <v-btn type="submit" color="primary" block size="large" :loading="loading">登录</v-btn>
        </v-form>

        <!-- 手机验证码登录 -->
        <v-form v-else-if="activeTab === 'sms'" @submit.prevent="handleCodeLogin('mobile')">
          <v-text-field
            v-model="codeForm.username"
            label="手机号"
            placeholder="请输入手机号"
            prepend-inner-icon="mdi-cellphone"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-text-field v-model="codeForm.code" label="验证码" placeholder="请输入验证码" variant="outlined" density="comfortable" class="mb-2">
            <template #append-inner>
              <v-btn variant="text" size="small" :disabled="smsCountdown > 0" @click="sendLoginCode('Sms')">
                {{ smsCountdown > 0 ? `${smsCountdown}s` : '获取验证码' }}
              </v-btn>
            </template>
          </v-text-field>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            label="租户编码"
            placeholder="请输入租户编码"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-btn type="submit" color="primary" block size="large" :loading="codeLoading">登录</v-btn>
        </v-form>

        <!-- 邮箱验证码登录 -->
        <v-form v-else @submit.prevent="handleCodeLogin('mail')">
          <v-text-field
            v-model="emailForm.username"
            label="邮箱"
            placeholder="请输入邮箱地址"
            prepend-inner-icon="mdi-email-outline"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-text-field v-model="emailForm.code" label="验证码" placeholder="请输入验证码" variant="outlined" density="comfortable" class="mb-2">
            <template #append-inner>
              <v-btn variant="text" size="small" :disabled="mailCountdown > 0" @click="sendLoginCode('Mail')">
                {{ mailCountdown > 0 ? `${mailCountdown}s` : '获取验证码' }}
              </v-btn>
            </template>
          </v-text-field>
          <v-text-field
            v-if="enableTenant"
            v-model="tenantCode"
            label="租户编码"
            placeholder="请输入租户编码"
            variant="outlined"
            density="comfortable"
            class="mb-2"
          />
          <v-btn type="submit" color="primary" block size="large" :loading="mailLoading">登录</v-btn>
        </v-form>

        <!-- OAuth 第三方登录 -->
        <template v-if="oauthProviders.length">
          <v-divider class="my-4"><span class="text-body-2 text-medium-emphasis">第三方登录</span></v-divider>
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

        <div class="login-links">
          <v-btn v-if="registerEnabled" variant="text" size="small" color="primary" @click="goRegister">立即注册</v-btn>
          <v-btn v-if="forgotEnabled" variant="text" size="small" color="primary" @click="router.push('/forgot-password')">忘记密码？</v-btn>
        </div>

        <div v-if="siteConfig?.copyright || siteConfig?.registration" class="login-footer">
          <div v-if="siteConfig?.copyright" v-html="siteConfig.copyright" />
          <div v-if="siteConfig?.registration">
            <a href="https://www.beianx.cn/" target="_blank" rel="noopener noreferrer">{{ siteConfig.registration }}</a>
          </div>
        </div>
      </v-card-text>
    </v-card>

    <!-- MFA 二步验证 -->
    <v-dialog v-model="mfaVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>二步验证</v-card-title>
        <v-card-text>
          <v-alert v-if="mfaError" type="error" variant="tonal" density="compact" class="mb-3">{{ mfaError }}</v-alert>
          <v-text-field
            v-model="mfaCode"
            label="验证码"
            placeholder="请输入 Authenticator 验证码或备用码"
            variant="outlined"
            density="comfortable"
            autofocus
            @keyup.enter="submitMfa"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaVisible = false">取消</v-btn>
          <v-btn color="primary" :loading="mfaLoading" @click="submitMfa">验证</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { LoginConfig, LoginResult, OAuthProvider, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { useAppStore } from '@/stores/app';
import { saveTenant } from '@/utils/tenant';
import { resolveLoginRedirect } from '@/utils/redirect';
import { toast } from '@/utils/toast';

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
const remember = ref(false);
const tenantCode = ref('');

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

const logoSrc = computed(() => siteConfig.value?.logo || '');
const backgroundStyle = computed(() =>
  siteConfig.value?.loginBackground
    ? { backgroundImage: `url(${siteConfig.value.loginBackground})`, backgroundSize: 'cover' }
    : {},
);
const passwordEnabled = computed(() => loginConfig.value?.login?.password !== false);
const smsEnabled = computed(() => loginConfig.value?.login?.sms === true);
const mailEnabled = computed(() => loginConfig.value?.login?.mail === true);
const registerEnabled = computed(() => loginConfig.value?.register?.enabled === true);
const forgotEnabled = computed(() => smsEnabled.value || mailEnabled.value);
const enableTenant = computed(() => loginConfig.value?.enableTenant === true);

const tabItems = computed(() => {
  const list: Array<{ value: 'password' | 'sms' | 'email'; title: string }> = [];
  if (passwordEnabled.value) list.push({ value: 'password', title: '密码登录' });
  if (smsEnabled.value) list.push({ value: 'sms', title: '手机验证码' });
  if (mailEnabled.value) list.push({ value: 'email', title: '邮箱验证码' });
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
    errorMessage.value = message || '请输入图形验证码';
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
    pendingMessage.value = '账号尚未激活，请先完成激活后再登录';
    pendingAccount.value = form.username || codeForm.username || emailForm.username;
    pendingChannel.value = (data.channels ?? [])[0] === 'sms' ? 'Sms' : 'Mail';
    return false;
  }

  if (res.code === 0 && data.accessToken) return true;

  if (showCaptcha.value) void loadCaptcha();
  errorMessage.value = message || '登录失败';
  toast.error(errorMessage.value);
  return false;
}

async function finishLogin(): Promise<void> {
  await appStore.fetchSiteConfig().catch(() => undefined);
  toast.success('登录成功');
  await router.push(resolveLoginRedirect(route.query.redirect));
}

async function handlePasswordLogin() {
  errorMessage.value = '';
  if (!form.username || !form.password) {
    toast.warning('请输入用户名和密码');
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    toast.warning('请输入验证码');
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
    if (res.data?.accessToken) cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : '登录失败';
    toast.error(errorMessage.value);
  } finally {
    loading.value = false;
  }
}

async function handleCodeLogin(category: 'mobile' | 'mail') {
  errorMessage.value = '';
  const data = category === 'mobile' ? codeForm : emailForm;
  const loadingRef = category === 'mobile' ? codeLoading : mailLoading;
  if (!data.username) {
    toast.warning(category === 'mobile' ? '请输入手机号' : '请输入邮箱地址');
    return;
  }
  if (!data.code) {
    toast.warning('请输入验证码');
    return;
  }
  loadingRef.value = true;
  try {
    if (enableTenant.value) saveTenant(tenantCode.value.trim());
    const res = await cubeApi.user.login({ username: data.username, password: data.code, category });
    if (res.data?.accessToken) cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
    if (handleLoginResult(res)) await finishLogin();
  } catch (ex) {
    errorMessage.value = ex instanceof Error ? ex.message : '登录失败';
    toast.error(errorMessage.value);
  } finally {
    loadingRef.value = false;
  }
}

async function submitMfa() {
  if (!mfaCode.value) {
    mfaError.value = '请输入验证码';
    return;
  }
  mfaLoading.value = true;
  mfaError.value = '';
  try {
    const res = await cubeApi.user.mfaVerify({ mfaToken: mfaToken.value, code: mfaCode.value });
    if (res.data?.accessToken) {
      cubeApi.tokenManager.setToken(res.data.accessToken, res.data.expireIn);
      mfaVisible.value = false;
      await finishLogin();
      return;
    }
    mfaError.value = res.message || '验证码错误';
  } catch (ex) {
    mfaError.value = ex instanceof Error ? ex.message : '验证失败';
  } finally {
    mfaLoading.value = false;
  }
}

async function resendActivation() {
  if (!pendingAccount.value) return;
  try {
    await cubeApi.user.sendActivateCode(pendingChannel.value, pendingAccount.value);
    toast.success('激活信息已发送');
    pendingMessage.value = '激活信息已发送，请查收后完成激活';
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '发送失败');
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
    toast.warning(channel === 'Sms' ? '请输入手机号' : '请输入邮箱地址');
    return;
  }
  try {
    await cubeApi.user.sendCode({ channel, username: name, action: 'login' });
    toast.success('验证码已发送');
    startCountdown(channel === 'Sms' ? smsCountdown : mailCountdown);
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '发送失败');
  }
}

function oauthLogin(name: string) {
  const redirect = resolveLoginRedirect(route.query.redirect);
  window.location.href = `/Sso/Login/${name}?r=${encodeURIComponent(window.location.origin + redirect)}`;
}

/** 进入注册页时保留租户等查询参数 */
function goRegister() {
  router.push({ path: '/register', query: route.query });
}
</script>

<style scoped>
.login-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  padding: 24px 12px;
  background: linear-gradient(135deg, #1867c0 0%, #5cbbf6 100%);
}
.login-card {
  width: 460px;
  max-width: 100%;
}
.login-header {
  text-align: center;
  padding: 24px 24px 0;
  display: flex;
  flex-direction: column;
  align-items: center;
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
