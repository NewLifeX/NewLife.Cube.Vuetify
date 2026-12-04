<template>
  <div class="register-page">
    <v-card width="460" class="register-card pa-6">
      <v-card-title class="text-center text-headline-small font-weight-bold">{{ t('注册账号') }}</v-card-title>
      <v-card-text>
        <v-alert v-if="loadError" type="error" variant="tonal" density="compact" class="mb-4">
          {{ loadError }}
          <div class="mt-2">
            <v-btn size="small" variant="text" color="primary" @click="loadConfig">{{ t('重试') }}</v-btn>
          </div>
        </v-alert>

        <v-progress-linear v-else-if="configLoading" indeterminate class="mb-4" />

        <v-alert v-else-if="!registerAvailable" type="warning" variant="tonal" density="compact" class="mb-4">
          {{ t('系统未开放注册，请联系管理员。') }}
        </v-alert>

        <template v-else-if="pending">
          <v-alert type="success" variant="tonal" class="mb-4">{{ pending.message }}</v-alert>
          <v-alert v-if="pending.targets.length" type="info" variant="tonal" density="compact" class="mb-4">
             {{ t('激活信息已发送至：') }}{{ pending.targets.join('、') }}
          </v-alert>
          <v-alert v-else-if="pendingChannelText" type="info" variant="tonal" density="compact" class="mb-4">
            {{ t('请查收') }}{{ pendingChannelText }}{{ t('中的激活信息。') }}
          </v-alert>
          <v-btn block color="primary" size="large" @click="goLogin">{{ t('返回登录') }}</v-btn>
        </template>

        <template v-else>
          <v-alert v-if="notice" :type="notice.type" variant="tonal" density="compact" closable class="mb-4" @click:close="notice = null">
            {{ notice.text }}
          </v-alert>

          <v-tabs v-if="modes.length > 1" v-model="mode" density="compact" class="mb-4">
            <v-tab v-for="item in modes" :key="item" :value="item">{{ modeLabels[item] }}</v-tab>
          </v-tabs>
          <div v-else class="text-title-small text-medium-emphasis mb-4">{{ modeLabels[mode] }}</div>

          <v-form @submit.prevent="handleSubmit">
            <v-text-field
              v-model="form.username"
              :label="usernameLabel"
              prepend-inner-icon="mdi-account"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.username"
              @update:model-value="clearError('username')"
            />

            <v-text-field
              v-if="showEmail"
              v-model="form.email"
              :label="emailLabel"
              type="email"
              prepend-inner-icon="mdi-email-outline"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.email"
              @update:model-value="clearError('email')"
            />

            <v-text-field
              v-if="showMobile"
              v-model="form.mobile"
              :label="mobileLabel"
              prepend-inner-icon="mdi-cellphone"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.mobile"
              @update:model-value="clearError('mobile')"
            />

            <v-text-field
              v-if="mode !== 'password'"
              v-model="form.code"
              :label="codeLabel"
              prepend-inner-icon="mdi-shield-key-outline"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.code"
              @update:model-value="clearError('code')"
            >
              <template #append-inner>
                <v-btn
                  type="button"
                  variant="text"
                  size="small"
                  color="primary"
                  :disabled="countdown > 0 || sending"
                  :loading="sending"
                  @click="handleSendCode"
                >
                  {{ countdown > 0 ? `${countdown}s` : t('发送验证码') }}
                </v-btn>
              </template>
            </v-text-field>

            <v-text-field
              v-model="form.password"
              :label="passwordLabel"
              type="password"
              prepend-inner-icon="mdi-lock"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.password"
              @update:model-value="clearError('password')"
            />

            <v-text-field
              v-model="form.confirmPassword"
              :label="t('确认密码')"
              type="password"
              prepend-inner-icon="mdi-lock-check"
              variant="outlined"
              density="comfortable"
              class="mb-2"
              :error-messages="errors.confirmPassword"
              @update:model-value="clearError('confirmPassword')"
            />

            <template v-if="captchaRequired">
              <div class="d-flex align-center ga-2 mb-2">
                <v-img
                  v-if="captcha?.image"
                  :src="captcha.image"
                  width="120"
                  height="40"
                  contain
                  class="rounded"
                  :alt="t('图片验证码')"
                />
                <v-btn
                  type="button"
                  variant="text"
                  size="small"
                  color="primary"
                  prepend-icon="mdi-refresh"
                  :loading="captchaLoading"
                  @click="refreshCaptcha"
                >
                  {{ t('刷新') }}
                </v-btn>
              </div>
              <v-text-field
                v-model="form.captchaCode"
                :label="t('图片验证码')"
                prepend-inner-icon="mdi-image-outline"
                variant="outlined"
                density="comfortable"
                class="mb-4"
                :error-messages="errors.captchaCode"
                @update:model-value="clearError('captchaCode')"
              />
            </template>

            <v-btn type="submit" color="primary" block size="large" :loading="submitting">
              {{ mode === 'password' ? t('立即注册') : t('注册并登录') }}
            </v-btn>
          </v-form>
        </template>
      </v-card-text>

      <v-card-text class="text-center pt-0">
        <span class="text-body-medium text-medium-emphasis">{{ t('已有账号？') }}</span>
        <v-btn variant="text" color="primary" @click="goLogin">{{ t('去登录') }}</v-btn>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n';
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { LoginConfig } from '@newlifex/cube';
import { AuthLogic } from '@newlifex/cube';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import {
  buildRegisterPayload,
  getRegisterErrorMessage,
  isValidEmail,
  isValidMobile,
  resolveRegisterModes,
  resolveRegisterTenant,
  validateRegister,
  type RegisterFormErrors,
  type RegisterFormInput,
  type RegisterMode,
} from '@/utils/register';

type AlertType = 'success' | 'info' | 'warning' | 'error';

interface Notice {
  type: AlertType;
  text: string;
}

interface PendingResult {
  message: string;
  channels: string[];
  targets: string[];
}

const modeLabels: Record<RegisterMode, string> = {
  password: t('账号注册'),
  mobile: t('手机注册'),
  mail: t('邮箱注册'),
};

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const config = ref<LoginConfig | null>(null);
const configLoading = ref(true);
const loadError = ref('');
const mode = ref<RegisterMode>('password');
const form = reactive<RegisterFormInput>({
  username: '',
  email: '',
  mobile: '',
  password: '',
  confirmPassword: '',
  code: '',
  captchaCode: '',
});
const errors = ref<RegisterFormErrors>({});
const submitting = ref(false);
const sending = ref(false);
const countdown = ref(0);
const notice = ref<Notice | null>(null);
const pending = ref<PendingResult | null>(null);
const captcha = ref<{ captchaId: string; image: string } | null>(null);
const captchaLoading = ref(false);

// 复用共享认证逻辑：AuthLogic.register 已封装 Challenge 场景之外的注册请求、
// 令牌写入与 captcha/tenant 参数透传，皮肤只负责表单与反馈。
const authLogic = new AuthLogic(cubeApi, () => {});
const tenant = resolveRegisterTenant(route.query as Record<string, unknown>);
let timer: ReturnType<typeof setInterval> | null = null;

// OAuth 回跳注册（A-06）：后端把一次性 token 放在查询串，用于绑定第三方账号
const oauthToken = ref(String(route.query.token ?? route.query.oauthToken ?? ''));
const oauthProvider = ref('');

const modes = computed(() => resolveRegisterModes(config.value?.register));
const registerAvailable = computed(() => modes.value.length > 0);
const registerCaptchaRequired = computed(() => config.value?.register?.captcha === true);
const sendCodeCaptchaRequired = computed(() => config.value?.login?.sendCode === true);
const captchaRequired = computed(() => registerCaptchaRequired.value || sendCodeCaptchaRequired.value);
const requireMailVerify = computed(() => config.value?.register?.requireMailVerify === true);
const requireMobileVerify = computed(() => config.value?.register?.requireMobileVerify === true);
const showEmail = computed(() => mode.value !== 'mobile' || requireMailVerify.value);
const showMobile = computed(() => mode.value !== 'mail' || requireMobileVerify.value);
const usernameLabel = computed(() => (mode.value === 'password' ? t('用户名') : t('用户名（可选）')));
const emailLabel = computed(() => (mode.value === 'mail' || requireMailVerify.value ? t('邮箱 *') : t('邮箱（可选）')));
const mobileLabel = computed(() => (mode.value === 'mobile' || requireMobileVerify.value ? t('手机号 *') : t('手机号（可选）')));
const passwordLabel = computed(() => (mode.value === 'password' ? t('密码 *') : t('密码（可选）')));
const codeLabel = computed(() => (mode.value === 'mobile' ? t('手机验证码') : t('邮箱验证码')));
const pendingChannelText = computed(() => {
  const labels: Record<string, string> = { mail: t('邮箱'), sms: t('手机短信') };
  return pending.value?.channels.map((item) => labels[item] ?? item).join('、') ?? '';
});

onMounted(async () => {
  await loadConfig();
  await loadOAuthPending();
});
onUnmounted(stopCountdown);

/** 加载 OAuth 回跳预填信息（A-06）：失效时提示重新授权，不阻断手动注册 */
async function loadOAuthPending() {
  if (!oauthToken.value) return;
  try {
    const res = await cubeApi.user.getOAuthPendingInfo(oauthToken.value);
    const data = res.data;
    if (!data || res.code !== 0) {
      oauthToken.value = '';
      notice.value = { type: 'warning', text: res.message || t('第三方授权信息已失效，请重新授权或直接注册') };
      return;
    }
    oauthProvider.value = data.provider ?? '';
    if (data.username) form.username = data.username;
    if (data.email) form.email = data.email;
    if (data.mobile) form.mobile = data.mobile;
    if (data.email && modes.value.includes('mail')) mode.value = 'mail';
    notice.value = {
      type: 'info',
      text: t('已从{0}获取资料，补充信息后完成绑定注册', { 0: oauthProvider.value || t('第三方平台') }),
    };
  } catch (error) {
    oauthToken.value = '';
    notice.value = { type: 'warning', text: getRegisterErrorMessage(error) };
  }
}

/** 加载登录/注册配置，按租户参数对齐后端能力 */
async function loadConfig() {
  configLoading.value = true;
  loadError.value = '';
  try {
    const res = await cubeApi.user.getLoginConfig(tenant.tenantCode);
    config.value = res.data ?? null;
    if (modes.value.length > 0 && !modes.value.includes(mode.value)) mode.value = modes.value[0];
    if (captchaRequired.value) await refreshCaptcha();
  } catch (error) {
    loadError.value = getRegisterErrorMessage(error);
  } finally {
    configLoading.value = false;
  }
}

/** 刷新图片验证码 */
async function refreshCaptcha() {
  captchaLoading.value = true;
  try {
    const res = await cubeApi.user.getCaptcha();
    captcha.value = res.data ? { captchaId: res.data.captchaId, image: res.data.image } : null;
    form.captchaCode = '';
    clearError('captchaCode');
  } catch {
    captcha.value = null;
    notice.value = { type: 'error', text: t('图片验证码加载失败，请点击刷新重试') };
  } finally {
    captchaLoading.value = false;
  }
}

/** 发送手机/邮箱注册验证码 */
async function handleSendCode() {
  if (sending.value || countdown.value > 0) return;

  const isSms = mode.value === 'mobile';
  const account = (isSms ? form.mobile : form.email).trim();
  if (!account) {
    errors.value = { ...errors.value, [isSms ? 'mobile' : 'email']: isSms ? t('请输入手机号') : t('请输入邮箱') };
    return;
  }
  if (isSms && !isValidMobile(account)) {
    errors.value = { ...errors.value, mobile: t('手机号格式不正确') };
    return;
  }
  if (!isSms && !isValidEmail(account)) {
    errors.value = { ...errors.value, email: t('邮箱格式不正确') };
    return;
  }
  if (sendCodeCaptchaRequired.value) {
    if (!captcha.value?.captchaId) {
      errors.value = { ...errors.value, captchaCode: t('图片验证码加载失败，请刷新') };
      return;
    }
    if (!form.captchaCode.trim()) {
      errors.value = { ...errors.value, captchaCode: t('请输入图片验证码') };
      return;
    }
  }

  sending.value = true;
  try {
    // 发码需要按 login.sendCode 透传图片验证码，AuthLogic/RegisterLogic 当前未覆盖该场景，
    // 因此这里直接调用 api-core 的 sendCode；注册提交仍统一走 AuthLogic.register。
    await cubeApi.user.sendCode({
      channel: isSms ? 'Sms' : 'Mail',
      username: account,
      action: 'register',
      ...(sendCodeCaptchaRequired.value && captcha.value
        ? { captchaId: captcha.value.captchaId, captchaCode: form.captchaCode.trim() }
        : {}),
    });
    notice.value = { type: 'success', text: t('验证码已发送，请查收') };
    startCountdown();
    if (sendCodeCaptchaRequired.value) await refreshCaptcha();
  } catch (error) {
    notice.value = { type: 'error', text: getRegisterErrorMessage(error) };
    if (sendCodeCaptchaRequired.value) await refreshCaptcha();
  } finally {
    sending.value = false;
  }
}

/** 提交注册 */
async function handleSubmit() {
  if (submitting.value) return;

  const result = validateRegister(form, config.value, mode.value, {
    captchaRequired: registerCaptchaRequired.value,
    captchaId: registerCaptchaRequired.value ? captcha.value?.captchaId : undefined,
  });
  errors.value = result.errors;
  if (!result.valid) {
    notice.value = { type: 'warning', text: t('请检查输入信息') };
    return;
  }

  submitting.value = true;
  notice.value = null;
  const payload = buildRegisterPayload(form, mode.value, {
    captchaId: registerCaptchaRequired.value ? captcha.value?.captchaId : undefined,
    captchaCode: registerCaptchaRequired.value ? form.captchaCode : undefined,
    appId: tenant.appId,
    tenantCode: tenant.tenantCode,
  });
  // OAuth 回跳绑定注册：携带一次性 token，后端据此完成账号与第三方绑定（A-06）
  if (oauthToken.value) (payload as unknown as Record<string, unknown>).oauthToken = oauthToken.value;

  try {
    const res = await authLogic.register(payload);

    // 待激活：后端已发送激活邮件/短信，不返回 token
    if (res.data?.pendingActivation) {
      pending.value = {
        message: res.message || t('注册成功，请先激活邮箱/手机后再登录'),
        channels: res.data.channels ?? [],
        targets: res.data.targets ?? [],
      };
      return;
    }

    // 注册成功并已登录
    if (res.data?.accessToken) {
      notice.value = { type: 'success', text: res.message || t('注册成功，正在进入系统...') };
      await userStore.fetchUserInfo().catch(() => undefined);
      await userStore.fetchMenus().catch(() => undefined);
      await router.replace('/home');
      return;
    }

    notice.value = { type: 'success', text: res.message || t('注册成功，请登录') };
    await goLogin();
  } catch (error) {
    notice.value = { type: 'error', text: getRegisterErrorMessage(error) };
    if (registerCaptchaRequired.value) await refreshCaptcha();
  } finally {
    submitting.value = false;
  }
}

/** 返回登录页，保留租户查询参数 */
async function goLogin() {
  await router.push({
    path: '/login',
    query: tenant.tenantCode ? { tenant: tenant.tenantCode } : undefined,
  });
}

/** 清除单个字段错误 */
function clearError(field: keyof RegisterFormErrors) {
  if (!errors.value[field]) return;
  errors.value = { ...errors.value, [field]: undefined };
}

/** 启动发码倒计时 */
function startCountdown(seconds = 60) {
  stopCountdown();
  countdown.value = seconds;
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) stopCountdown();
  }, 1000);
}

/** 停止发码倒计时 */
function stopCountdown() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (countdown.value < 0) countdown.value = 0;
}
</script>

<style scoped>
.register-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 24px;
  background: linear-gradient(135deg, #1867c0 0%, #5cbbf6 100%);
}

.register-card {
  max-width: 100%;
}
</style>
