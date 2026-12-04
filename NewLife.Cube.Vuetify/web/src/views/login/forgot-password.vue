<template>
  <div class="forgot-page">
    <v-card class="forgot-card" elevation="5">
      <div class="forgot-header">
        <div class="text-headline-small font-weight-bold">{{ t('重置密码') }}</div>
        <div v-if="siteConfig?.name" class="text-body-medium text-medium-emphasis mt-1">{{ siteConfig.name }}</div>
      </div>

      <v-card-text>
        <v-alert v-if="channels.length === 0" type="warning" variant="tonal" density="compact">
          {{ t('站点未开启短信或邮件通道，暂不支持自助重置密码，请联系管理员') }}
        </v-alert>

        <template v-else>
          <v-form v-if="step === 'input'" @submit.prevent="onSendCode">
            <v-text-field
              v-model="form.username"
              :label="t('手机号或邮箱')"
              :placeholder="t('请输入手机号或邮箱')"
              prepend-inner-icon="mdi-account"
              variant="outlined"
              density="comfortable"
              class="mb-2"
            />
            <v-radio-group v-if="channels.length > 1" v-model="form.channel" inline class="mb-2" :label="t('验证渠道')">
              <v-radio v-for="channel in channels" :key="channel" :label="channel === 'Sms' ? t('短信') : t('邮箱')" :value="channel" />
            </v-radio-group>
            <div v-if="showCaptcha" class="captcha-row mb-2">
              <v-text-field
                v-model="captchaCode"
                :label="t('图形验证码')"
                :placeholder="t('请输入图形验证码')"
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
            <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>
            <v-btn type="submit" color="primary" block size="large" :loading="sending">{{ t('发送验证码') }}</v-btn>
            <div class="text-center mt-3">
              <v-btn variant="text" size="small" @click="router.push('/login')">{{ t('返回登录') }}</v-btn>
            </div>
          </v-form>

          <v-form v-else @submit.prevent="onConfirmReset">
            <v-text-field v-model="form.code" :label="t('验证码')" :placeholder="t('请输入验证码')" variant="outlined" density="comfortable" class="mb-2">
              <template #append-inner>
                <v-btn variant="text" size="small" :disabled="countdown > 0" :loading="sending" @click="onSendCode">
                  {{ countdown > 0 ? `${countdown}s` : t('重新发送') }}
                </v-btn>
              </template>
            </v-text-field>
            <v-text-field
              v-model="form.newPassword"
              :label="t('新密码')"
              type="password"
              :placeholder="t('请输入新密码')"
              variant="outlined"
              density="comfortable"
              class="mb-2"
            />
            <v-text-field
              v-model="form.confirmPassword"
              :label="t('确认密码')"
              type="password"
              :placeholder="t('请再次输入新密码')"
              variant="outlined"
              density="comfortable"
              class="mb-2"
            />
            <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>
            <v-btn type="submit" color="primary" block size="large" :loading="submitting">{{ t('确认重置') }}</v-btn>
            <div class="text-center mt-3 d-flex justify-center ga-2">
              <v-btn variant="text" size="small" @click="onBack">{{ t('上一步') }}</v-btn>
              <v-btn variant="text" size="small" @click="router.push('/login')">{{ t('返回登录') }}</v-btn>
            </div>
          </v-form>
        </template>
      </v-card-text>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n';
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { encryptPassword } from '@newlifex/cube';
import type { LoginConfig, SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { toast } from '@/utils/toast';

const router = useRouter();

const config = ref<LoginConfig | null>(null);
const siteConfig = ref<SiteConfig | null>(null);
const step = ref<'input' | 'verify'>('input');
const sending = ref(false);
const submitting = ref(false);
const countdown = ref(0);
const error = ref('');
const captchaId = ref('');
const captchaCode = ref('');
const captchaSvg = ref('');
const captchaImageSrc = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const form = reactive({
  username: '',
  channel: 'Sms' as 'Sms' | 'Mail',
  code: '',
  newPassword: '',
  confirmPassword: '',
});

const channels = computed(() => {
  const login = config.value?.login;
  const list: Array<'Sms' | 'Mail'> = [];
  if (login?.sms) list.push('Sms');
  if (login?.mail) list.push('Mail');
  return list;
});

const showCaptcha = computed(() => config.value?.login?.sendCode === true);

function startCountdown(seconds = 60) {
  if (timer) clearInterval(timer);
  countdown.value = seconds;
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }, 1000);
}

async function loadCaptcha() {
  if (!showCaptcha.value) return;
  try {
    const res = await cubeApi.user.getCaptcha();
    captchaId.value = res.data?.captchaId ?? '';
    const image = String(res.data?.image ?? '');
    if (image.startsWith('data:') || image.startsWith('/')) {
      captchaImageSrc.value = image;
      captchaSvg.value = '';
    } else {
      captchaImageSrc.value = '';
      captchaSvg.value = image;
    }
    captchaCode.value = '';
  } catch {
    /* ignore */
  }
}

async function onSendCode() {
  if (!form.username) {
    toast.warning(t('请输入手机号或邮箱'));
    return;
  }
  if (showCaptcha.value && !captchaCode.value) {
    toast.warning(t('请输入图形验证码'));
    return;
  }
  if (channels.value.length === 1) form.channel = channels.value[0];
  sending.value = true;
  error.value = '';
  try {
    const res = await cubeApi.user.sendCode({
      channel: form.channel,
      username: form.username,
      action: 'reset',
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
    });
    if (res.code !== 0) {
      error.value = res.message || t('发送失败，请稍后重试');
      if (showCaptcha.value) await loadCaptcha();
      return;
    }
    step.value = 'verify';
    startCountdown();
    toast.success(t('验证码已发送'));
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('发送失败，请稍后重试');
  } finally {
    sending.value = false;
  }
}

async function onConfirmReset() {
  if (!form.code) {
    error.value = t('请输入验证码');
    return;
  }
  const passwordError = validatePassword(form.newPassword, config.value?.security);
  if (passwordError) {
    error.value = passwordError;
    return;
  }
  const confirmError = validatePasswordConfirm(form.newPassword, form.confirmPassword);
  if (confirmError) {
    error.value = confirmError;
    return;
  }

  submitting.value = true;
  error.value = '';
  try {
    let finalPassword = form.newPassword;
    let finalConfirm = form.confirmPassword;
    let challengeId: string | undefined;
    try {
      const challenge = (await cubeApi.user.getChallenge()).data;
      if (challenge?.publicKey) {
        finalPassword = await encryptPassword(form.newPassword, challenge.publicKey);
        finalConfirm = await encryptPassword(form.confirmPassword, challenge.publicKey);
        challengeId = challenge.challengeId;
      }
    } catch {
      // 挑战接口不可用时降级明文
    }

    const res = await cubeApi.user.resetPassword({
      username: form.username,
      code: form.code,
      newPassword: finalPassword,
      confirmPassword: finalConfirm,
      challengeId,
    });
    if (res.code !== 0) {
      error.value = res.message || t('重置失败，请重试');
      return;
    }
    toast.success(t('密码重置成功，请使用新密码登录'));
    await router.push('/login');
  } catch (ex) {
    error.value = ex instanceof Error ? ex.message : t('重置失败，请重试');
  } finally {
    submitting.value = false;
  }
}

function onBack() {
  step.value = 'input';
  error.value = '';
  form.code = '';
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  countdown.value = 0;
}

onMounted(async () => {
  try {
    const [configRes, siteRes] = await Promise.all([cubeApi.user.getLoginConfig(), cubeApi.site.getSite().catch(() => null)]);
    config.value = configRes.data;
    siteConfig.value = siteRes?.data ?? null;
    if (channels.value.length === 1) form.channel = channels.value[0];
    await loadCaptcha();
  } catch {
    /* ignore */
  }
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.forgot-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  padding: 24px 12px;
  background: rgb(var(--v-theme-background));
}
.forgot-card {
  width: 460px;
  max-width: 100%;
}
.forgot-header {
  text-align: center;
  padding: 24px 24px 0;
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
</style>
