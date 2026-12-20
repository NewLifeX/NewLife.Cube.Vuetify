<template>
  <v-container class="security-page">
    <v-row density="compact">
      <v-col cols="12">
        <v-card class="security-posture">
          <v-card-text class="d-flex flex-wrap align-center ga-4">
            <v-progress-circular :model-value="securityScore" :size="64" :width="6" color="primary" :aria-label="t('安全评分')">
              <span class="text-title-medium">{{ securityScore }}</span>
            </v-progress-circular>
            <div class="grow min-width-0">
              <div class="text-title-medium">{{ t('安全状态') }} · {{ securityScore }} / 100</div>
              <div class="cube-caption mt-1">{{ securitySummary }}</div>
            </div>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>{{ t('账号安全') }}</v-card-title>
          <v-card-text>
            <v-row density="compact">
              <v-col cols="12" sm="6">
                <div class="text-body-small text-medium-emphasis">{{ t('用户名') }}</div>
                <div>{{ profile?.name || '-' }}</div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-body-small text-medium-emphasis">{{ t('角色') }}</div>
                <div>{{ profile?.roleName || '-' }}</div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-body-small text-medium-emphasis">{{ t('邮箱') }}</div>
                <div class="d-flex align-center ga-2">
                  <span>{{ profile?.mail || t('未绑定') }}</span>
                  <v-chip v-if="profile?.mail" size="x-small" :color="profile.mailVerified ? 'success' : 'warning'" variant="tonal">
                    {{ profile.mailVerified ? t('已验证') : t('未验证') }}
                  </v-chip>
                </div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-body-small text-medium-emphasis">{{ t('手机') }}</div>
                <div class="d-flex align-center ga-2">
                  <span>{{ profile?.mobile || t('未绑定') }}</span>
                  <v-chip v-if="profile?.mobile" size="x-small" :color="profile.mobileVerified ? 'success' : 'warning'" variant="tonal">
                    {{ profile.mobileVerified ? t('已验证') : t('未验证') }}
                  </v-chip>
                </div>
              </v-col>
            </v-row>

            <v-divider class="my-4" />
            <div class="text-title-small mb-2">{{ t('验证 / 更换联系方式') }}</div>
            <v-row density="compact">
              <v-col cols="12" sm="2">
                <v-select v-model="contactForm.channel" :items="channelOptions" item-title="label" item-value="value" :label="t('渠道')" variant="outlined" density="comfortable" hide-details />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="contactForm.account" :label="t('新账号')" :placeholder="t('请输入邮箱或手机号')" variant="outlined" density="comfortable" hide-details />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="contactForm.code" :label="t('验证码')" :placeholder="t('验证码')" variant="outlined" density="comfortable" hide-details>
                  <template #append-inner>
                    <v-btn variant="text" size="small" :disabled="contactCountdown > 0" @click="sendContactCode">
                      {{ contactCountdown > 0 ? `${contactCountdown}s` : t('获取验证码') }}
                    </v-btn>
                  </template>
                </v-text-field>
              </v-col>
              <v-col cols="12" sm="2">
                <v-btn color="primary" block :loading="verifying" @click="verifyContact">{{ t('提交验证') }}</v-btn>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>{{ t('修改密码') }}</v-card-title>
          <v-card-text>
            <v-alert v-if="passwordError" type="error" variant="tonal" density="compact" class="mb-3">{{ passwordError }}</v-alert>
            <v-row density="compact">
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.oldPassword" :label="t('原密码')" :placeholder="t('SSO 登录可留空')" type="password" variant="outlined" density="comfortable" />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.newPassword" :label="t('新密码')" type="password" variant="outlined" density="comfortable" />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.newPassword2" :label="t('确认新密码')" type="password" variant="outlined" density="comfortable" />
              </v-col>
            </v-row>
            <div v-if="passwordForm.newPassword" class="password-strength mb-3">
              <span class="cube-caption">{{ t('密码强度') }}</span>
              <v-progress-linear :model-value="passwordStrength * 25" :color="passwordStrengthColor" height="6" rounded class="password-strength__bar" />
              <span class="cube-caption">{{ passwordStrengthLabel }}</span>
            </div>
            <v-btn color="primary" :loading="changing" @click="changePassword">{{ t('修改密码') }}</v-btn>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>{{ t('登录信息') }}</v-card-title>
          <v-card-text>
            <v-row density="compact">
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('在线状态') }}</div>
                <v-chip size="small" :color="profile?.online ? 'success' : 'default'" variant="tonal" class="mt-1">
                  {{ profile?.online ? t('在线') : t('离线') }}
                </v-chip>
              </v-col>
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('登录次数') }}</div>
                <div class="cube-tabular">{{ profile?.logins ?? '-' }}</div>
              </v-col>
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('上次登录') }}</div>
                <div>{{ formatDateTime(profile?.lastLogin, true) || '-' }}</div>
              </v-col>
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('登录地址') }}</div>
                <div class="cube-mono">{{ profile?.lastLoginIP || '-' }}</div>
              </v-col>
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('注册时间') }}</div>
                <div>{{ formatDateTime(profile?.registerTime, true) || '-' }}</div>
              </v-col>
              <v-col cols="6" sm="3">
                <div class="cube-caption">{{ t('注册IP') }}</div>
                <div class="cube-mono">{{ registerIp || '-' }}</div>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>{{ t('二步验证（MFA）') }}</v-card-title>
          <v-card-text>
            <v-alert v-if="!mfaAvailable" type="info" variant="tonal" density="compact">{{ t('站点未开放二步验证') }}</v-alert>
            <template v-else>
              <div class="d-flex align-center ga-2">
                <span>{{ t('状态：') }}</span>
                <v-chip size="small" :color="mfaEnabled ? 'success' : 'default'" variant="tonal">{{ mfaEnabled ? t('已开启') : t('未开启') }}</v-chip>
                <v-btn v-if="!mfaEnabled" color="primary" size="small" @click="startMfaSetup">{{ t('启用') }}</v-btn>
                <v-btn v-else color="error" size="small" variant="tonal" @click="mfaDisableVisible = true">{{ t('禁用') }}</v-btn>
              </div>
            </template>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>{{ t('第三方账号绑定') }}</v-card-title>
          <v-card-text>
            <v-empty-state v-if="!binds?.connects?.length" icon="mdi-link-variant" :title="t('暂无已绑定账号')" />
            <v-table v-else density="compact">
              <thead>
                <tr><th>{{ t('平台') }}</th><th>{{ t('昵称') }}</th><th>{{ t('绑定时间') }}</th><th>{{ t('操作') }}</th></tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in binds.connects" :key="index">
                  <td>{{ row.provider }}</td>
                  <td>{{ row.nickName }}</td>
                  <td>{{ row.createTime }}</td>
                  <td><v-btn size="small" variant="text" color="error" @click="unbind(row)">{{ t('解绑') }}</v-btn></td>
                </tr>
              </tbody>
            </v-table>
            <div v-if="binds?.oAuthItems?.length" class="mt-3">
              <div class="text-body-small text-medium-emphasis mb-2">{{ t('可绑定平台') }}</div>
              <div class="d-flex flex-wrap ga-2">
                <v-chip v-for="item in availableBinds" :key="item.name" size="small" variant="tonal" :prepend-icon="item.logo ? undefined : 'mdi-link-variant'">
                  {{ item.nickName || item.name }}
                  <v-btn size="x-small" variant="text" color="primary" class="ms-2" @click="bindProvider(item.name!)">{{ t('绑定') }}</v-btn>
                </v-chip>
              </div>
            </div>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card border color="error">
          <v-card-title>{{ t('注销账号') }}</v-card-title>
          <v-card-text>
            <v-alert type="error" variant="tonal" density="compact">{{ t('注销账号不可恢复：账号将被禁用，个性化数据将被清空') }}</v-alert>
            <v-btn color="error" class="mt-3" @click="closeDialog = true">{{ t('注销账号') }}</v-btn>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- MFA 启用 -->
    <v-dialog v-model="mfaSetupVisible" max-width="520" persistent>
      <v-card>
        <v-card-title>{{ t('启用二步验证') }}</v-card-title>
        <v-card-text>
          <v-alert type="info" variant="tonal" density="compact" class="mb-3">
            {{ t('使用 Authenticator App 扫描或手动录入密钥后，输入第一个验证码完成启用') }}
          </v-alert>
          <div class="text-body-medium mb-1">{{ t('密钥：') }}{{ mfaSecret }}</div>
          <div class="text-body-medium mb-3 text-break">{{ t('二维码 URI：') }}{{ mfaQrCodeUri }}</div>
          <v-text-field v-model="mfaCode" :label="t('验证码')" :placeholder="t('请输入 6 位验证码')" variant="outlined" density="comfortable" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaSetupVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="mfaActivating" @click="activateMfa">{{ t('确认启用') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- MFA 禁用 -->
    <v-dialog v-model="mfaDisableVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ t('禁用二步验证') }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="mfaCode" :label="t('验证码')" :placeholder="t('请输入当前验证码')" variant="outlined" density="comfortable" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaDisableVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" :loading="mfaDisabling" @click="disableMfa">{{ t('确认禁用') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 注销确认 -->
    <v-dialog v-model="closeDialog" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ t('注销账号') }}</v-card-title>
        <v-card-text>{{ t('注销后账号将被禁用且数据不可恢复，确认继续？') }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeDialog = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" @click="closeAccount">{{ t('确认注销') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { BindsResult, LoginConfig, UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { formatDateTime } from '@/utils/format';
import { computeSecurityScore, scorePasswordStrength } from '@/utils/securityPosture';
import { clearRefreshSession } from '@/utils/tokenRefreshState';
import { t } from '@/i18n';
import { toast } from '@/utils/toast';

const router = useRouter();
const profile = ref<UserInfo | null>(null);
const config = ref<LoginConfig | null>(null);

const channelOptions = [
  { label: t('邮箱'), value: 'mail' },
  { label: t('手机'), value: 'sms' },
];

// 联系方式验证
const contactForm = reactive({ channel: 'mail' as 'mail' | 'sms', account: '', code: '' });
const contactCountdown = ref(0);
const verifying = ref(false);
let contactTimer: ReturnType<typeof setInterval> | null = null;

// 修改密码
const passwordForm = reactive({ oldPassword: '', newPassword: '', newPassword2: '' });
const passwordError = ref('');
const changing = ref(false);

// MFA
const mfaAvailable = ref(false);
const mfaEnabled = ref(false);
const mfaSetupVisible = ref(false);
const mfaDisableVisible = ref(false);
const mfaSecret = ref('');
const mfaQrCodeUri = ref('');
const mfaCode = ref('');
const mfaActivating = ref(false);
const mfaDisabling = ref(false);

// 安全状态（v2.0）：评分只由真实保护状态派生；密码强度只做展示，不改变提交校验
const securityScore = computed(() =>
  computeSecurityScore({
    enable: profile.value?.enable === true,
    mailVerified: profile.value?.mailVerified === true,
    mobileVerified: profile.value?.mobileVerified === true,
    mfaEnabled: mfaEnabled.value,
    mfaAvailable: mfaAvailable.value,
  }),
);
const securitySummary = computed(() => {
  const current = profile.value;
  if (!current) return '';
  const items = [
    `${t('邮箱')}: ${current.mailVerified ? t('已验证') : t('未验证')}`,
    `${t('手机')}: ${current.mobileVerified ? t('已验证') : t('未验证')}`,
  ];
  if (mfaAvailable.value) items.push(`${t('二步验证（MFA）')}: ${mfaEnabled.value ? t('已开启') : t('未开启')}`);
  return items.join(' · ');
});
const passwordStrength = computed(() => scorePasswordStrength(passwordForm.newPassword));
const passwordStrengthLabel = computed(() => t(['', '弱', '一般', '强', '很强'][passwordStrength.value] || '弱'));
const passwordStrengthColor = computed(() => ['', 'error', 'warning', 'success', 'success'][passwordStrength.value] || 'error');
/** 注册 IP 不在共享 UserInfo 类型里；旧后端/部分账号未返回时显示占位符 */
const registerIp = computed(() => {
  const current = profile.value as (UserInfo & { registerIP?: string }) | null;
  return current?.registerIP || '';
});

// 第三方绑定
const binds = ref<BindsResult | null>(null);

// 注销
const closeDialog = ref(false);

async function load() {
  try {
    const [profileRes, configRes, bindsRes, statusRes] = await Promise.all([
      cubeApi.user.profile(),
      cubeApi.user.getLoginConfig().catch(() => null),
      cubeApi.user.binds().catch(() => null),
      cubeApi.user.mfaStatus().catch(() => null),
    ]);
    profile.value = profileRes.data;
    config.value = configRes?.data ?? null;
    binds.value = bindsRes?.data ?? null;
    mfaAvailable.value = statusRes?.data?.available ?? config.value?.security?.mfaAvailable ?? false;
    mfaEnabled.value = statusRes?.data?.enabled ?? false;
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('安全信息加载失败'));
  }
}

async function sendContactCode() {
  if (!contactForm.account) {
    toast.warning(t('请输入邮箱或手机号'));
    return;
  }
  try {
    const res = await cubeApi.user.sendCode({
      channel: contactForm.channel === 'mail' ? 'Mail' : 'Sms',
      username: contactForm.account,
      action: 'bind',
    });
    if (res.code !== 0) {
      toast.error(res.message || t('发送失败'));
      return;
    }
    toast.success(t('验证码已发送'));
    contactCountdown.value = 60;
    if (contactTimer) clearInterval(contactTimer);
    contactTimer = setInterval(() => {
      contactCountdown.value -= 1;
      if (contactCountdown.value <= 0 && contactTimer) {
        clearInterval(contactTimer);
        contactTimer = null;
      }
    }, 1000);
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('发送失败'));
  }
}

async function verifyContact() {
  if (!contactForm.account || !contactForm.code) {
    toast.warning(t('请填写新账号与验证码'));
    return;
  }
  verifying.value = true;
  try {
    const res = await cubeApi.user.verifyContact({
      channel: contactForm.channel,
      account: contactForm.account,
      code: contactForm.code,
    });
    if (res.code !== 0) {
      toast.error(res.message || t('验证失败'));
      return;
    }
    toast.success(t('联系方式已验证'));
    contactForm.code = '';
    await load();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('验证失败'));
  } finally {
    verifying.value = false;
  }
}

async function changePassword() {
  passwordError.value = '';
  const passwordRuleError = validatePassword(passwordForm.newPassword, config.value?.security);
  if (passwordRuleError) {
    passwordError.value = passwordRuleError;
    return;
  }
  const confirmError = validatePasswordConfirm(passwordForm.newPassword, passwordForm.newPassword2);
  if (confirmError) {
    passwordError.value = confirmError;
    return;
  }
  changing.value = true;
  try {
    const res = await cubeApi.user.changePassword({ ...passwordForm });
    if (res.code !== 0) {
      passwordError.value = res.message || t('修改失败');
      return;
    }
    toast.success(t('密码修改成功'));
    passwordForm.oldPassword = '';
    passwordForm.newPassword = '';
    passwordForm.newPassword2 = '';
  } catch (ex) {
    passwordError.value = ex instanceof Error ? ex.message : t('修改失败');
  } finally {
    changing.value = false;
  }
}

async function startMfaSetup() {
  try {
    const res = await cubeApi.user.mfaSetup();
    if (res.code !== 0 || !res.data) {
      toast.error(res.message || t('初始化失败'));
      return;
    }
    mfaSecret.value = res.data.secret;
    mfaQrCodeUri.value = res.data.qrCodeUri;
    mfaCode.value = '';
    mfaSetupVisible.value = true;
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('初始化失败'));
  }
}

async function activateMfa() {
  if (!mfaCode.value) {
    toast.warning(t('请输入验证码'));
    return;
  }
  mfaActivating.value = true;
  try {
    const res = await cubeApi.user.mfaActivate(mfaCode.value);
    if (res.code !== 0) {
      toast.error(res.message || t('启用失败'));
      return;
    }
    mfaSetupVisible.value = false;
    mfaEnabled.value = true;
    const codes = res.data?.backupCodes ?? [];
    toast.success(codes.length ? t('二步验证已启用，备用码：{0}', { 0: codes.join('、') }) : t('二步验证已启用'));
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('启用失败'));
  } finally {
    mfaActivating.value = false;
  }
}

async function disableMfa() {
  if (!mfaCode.value) {
    toast.warning(t('请输入验证码'));
    return;
  }
  mfaDisabling.value = true;
  try {
    const res = await cubeApi.user.mfaDisable(mfaCode.value);
    if (res.code !== 0) {
      toast.error(res.message || t('禁用失败'));
      return;
    }
    mfaEnabled.value = false;
    mfaCode.value = '';
    mfaDisableVisible.value = false;
    toast.success(t('二步验证已禁用'));
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('禁用失败'));
  } finally {
    mfaDisabling.value = false;
  }
}

async function unbind(record: Record<string, unknown>) {
  const provider = String(record.provider ?? '');
  if (!provider) return;
  try {
    const res = await cubeApi.user.unbind(provider);
    if (res.code !== 0) {
      toast.error(res.message || t('解绑失败'));
      return;
    }
    toast.success(t('已解绑'));
    await load();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('解绑失败'));
  }
}

/** 已绑定的平台集合（小写） */
const boundProviders = computed(() => new Set((binds.value?.connects ?? []).map((item) => String(item.provider ?? '').toLowerCase())));

/** 可绑定平台：排除已绑定项 */
const availableBinds = computed(() =>
  (binds.value?.oAuthItems ?? []).filter((item) => !!item.name && !boundProviders.value.has(item.name.toLowerCase())),
);

/**
 * 绑定第三方账号（A-07）：跳转后端 SSO 绑定入口，回跳后由后端写入绑定关系。
 * 只接受后端返回的平台标识，避免拼出任意地址。
 */
function bindProvider(name: string) {
  if (!name) return;
  const known = (binds.value?.oAuthItems ?? []).some((item) => item.name === name);
  if (!known) return;
  const redirect = window.location.origin + '/account/security';
  window.location.href = `/Sso/Bind/${encodeURIComponent(name)}?r=${encodeURIComponent(redirect)}`;
}

async function closeAccount() {
  try {
    const res = await cubeApi.user.closeAccount();
    if (res.code !== 0) {
      toast.error(res.message || t('注销失败'));
      return;
    }
    clearRefreshSession();
    cubeApi.tokenManager.clearToken();
    closeDialog.value = false;
    toast.success(t('账号已注销'));
    await router.push('/login');
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : t('注销失败'));
  }
}

onMounted(load);

onBeforeUnmount(() => {
  if (contactTimer) clearInterval(contactTimer);
});
</script>

<style scoped>
.security-page {
  padding-top: 8px;
  max-width: 1000px;
  margin: 0 auto;
}
.text-break {
  word-break: break-all;
}
.password-strength {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  flex-wrap: wrap;
}
.password-strength__bar {
  max-width: 200px;
  min-width: 120px;
  flex: 1 1 140px;
}
.min-width-0 {
  min-width: 0;
}
</style>
