<template>
  <div class="activate-page">
    <v-card class="activate-card" elevation="5">
      <div class="activate-header">
        <div class="text-headline-small font-weight-bold">{{ t('账号激活') }}</div>
        <div v-if="siteConfig?.name" class="text-body-medium text-medium-emphasis mt-1">{{ siteConfig.name }}</div>
      </div>

      <v-card-text>
        <v-skeleton-loader v-if="linking" type="article" />

        <template v-else-if="linkResult">
          <v-alert :type="linkResult.success ? 'success' : 'error'" variant="tonal" class="mb-4" :title="linkResult.title">
            {{ linkResult.subtitle }}
          </v-alert>
          <v-btn color="primary" block size="large" @click="router.push('/login')">{{ t('去登录') }}</v-btn>
        </template>

        <template v-else>
          <v-alert v-if="message" :type="success ? 'success' : 'error'" variant="tonal" density="compact" class="mb-3">
            {{ message }}
          </v-alert>
          <v-form @submit.prevent="activate">
            <div class="text-title-small mb-2">{{ t('激活渠道') }}</div>
            <v-btn-toggle v-model="form.channel" mandatory variant="outlined" divided class="mb-4">
              <v-btn value="mail">{{ t('邮箱') }}</v-btn>
              <v-btn value="sms">{{ t('手机') }}</v-btn>
            </v-btn-toggle>
            <v-text-field
              v-model="form.account"
              :label="t('邮箱或手机号')"
              :placeholder="t('请输入注册时使用的邮箱或手机号')"
              prepend-inner-icon="mdi-account"
              variant="outlined"
              density="comfortable"
              class="mb-2"
            />
            <v-text-field v-model="form.code" :label="t('验证码')" :placeholder="t('请输入验证码')" variant="outlined" density="comfortable" class="mb-3">
              <template #append-inner>
                <v-btn variant="text" size="small" :disabled="countdown > 0" :loading="sending" @click="resend">
                  {{ countdown > 0 ? `${countdown}s` : t('获取验证码') }}
                </v-btn>
              </template>
            </v-text-field>
            <v-btn type="submit" color="primary" block size="large" :loading="activating">{{ t('激活账号') }}</v-btn>
            <div class="text-center mt-3">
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
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { SiteConfig } from '@newlifex/cube';
import cubeApi from '@/api';
import { toast } from '@/utils/toast';

const route = useRoute();
const router = useRouter();
const siteConfig = ref<SiteConfig | null>(null);
const linking = ref(false);
const linkResult = ref<{ success: boolean; title: string; subtitle: string } | null>(null);
const activating = ref(false);
const sending = ref(false);
const countdown = ref(0);
const success = ref(false);
const message = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const form = reactive({
  channel: 'mail' as 'mail' | 'sms',
  account: '',
  code: '',
});

async function activateByLink(token: string, account: string) {
  linking.value = true;
  try {
    const res = await cubeApi.user.activateByLink(token, account);
    const ok = res.code === 0 && !!res.data?.activated;
    linkResult.value = {
      success: ok,
      title: ok ? t('激活成功') : t('激活失败'),
      subtitle: ok ? t('账号已激活，请使用新账号登录') : res.message || t('激活链接无效或已过期'),
    };
  } catch (ex) {
    linkResult.value = { success: false, title: t('激活失败'), subtitle: ex instanceof Error ? ex.message : t('激活链接无效或已过期') };
  } finally {
    linking.value = false;
  }
}

async function activate() {
  if (!form.account || !form.code) {
    toast.warning(t('请填写邮箱/手机号与验证码'));
    return;
  }
  activating.value = true;
  message.value = '';
  try {
    const res = await cubeApi.user.activateByCode({ channel: form.channel, account: form.account, code: form.code });
    success.value = res.code === 0 && !!res.data?.activated;
    message.value = success.value ? t('激活成功，请使用该账号登录') : res.message || t('激活失败');
    if (success.value) {
      toast.success(t('激活成功'));
      await router.push('/login');
    }
  } catch (ex) {
    success.value = false;
    message.value = ex instanceof Error ? ex.message : t('激活失败');
  } finally {
    activating.value = false;
  }
}

async function resend() {
  if (!form.account) {
    toast.warning(t('请输入邮箱或手机号'));
    return;
  }
  sending.value = true;
  try {
    const res = await cubeApi.user.sendActivateCode(form.channel, form.account);
    if (res.code !== 0) {
      toast.error(res.message || t('发送失败'));
      return;
    }
    toast.success(t('激活信息已发送'));
    countdown.value = 60;
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    }, 1000);
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('发送失败'));
  } finally {
    sending.value = false;
  }
}

onMounted(async () => {
  try {
    const siteRes = await cubeApi.site.getSite().catch(() => null);
    siteConfig.value = siteRes?.data ?? null;
  } catch {
    /* ignore */
  }

  const token = String(route.query.token ?? '');
  const account = String(route.query.account ?? route.query.user ?? '');
  form.account = account;
  if (token && account) await activateByLink(token, account);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.activate-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  padding: 24px 12px;
  background: rgb(var(--v-theme-background));
}
.activate-card {
  width: 440px;
  max-width: 100%;
}
.activate-header {
  text-align: center;
  padding: 24px 24px 0;
}
</style>
