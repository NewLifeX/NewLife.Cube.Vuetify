<template>
  <v-container class="security-page">
    <v-row dense>
      <v-col cols="12">
        <v-card>
          <v-card-title>账号安全</v-card-title>
          <v-card-text>
            <v-row dense>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">用户名</div>
                <div>{{ profile?.name || '-' }}</div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">角色</div>
                <div>{{ profile?.roleName || '-' }}</div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">邮箱</div>
                <div class="d-flex align-center ga-2">
                  <span>{{ profile?.mail || '未绑定' }}</span>
                  <v-chip v-if="profile?.mail" size="x-small" :color="profile.mailVerified ? 'success' : 'warning'" variant="tonal">
                    {{ profile.mailVerified ? '已验证' : '未验证' }}
                  </v-chip>
                </div>
              </v-col>
              <v-col cols="12" sm="6">
                <div class="text-caption text-medium-emphasis">手机</div>
                <div class="d-flex align-center ga-2">
                  <span>{{ profile?.mobile || '未绑定' }}</span>
                  <v-chip v-if="profile?.mobile" size="x-small" :color="profile.mobileVerified ? 'success' : 'warning'" variant="tonal">
                    {{ profile.mobileVerified ? '已验证' : '未验证' }}
                  </v-chip>
                </div>
              </v-col>
            </v-row>

            <v-divider class="my-4" />
            <div class="text-subtitle-2 mb-2">验证 / 更换联系方式</div>
            <v-row dense>
              <v-col cols="12" sm="2">
                <v-select v-model="contactForm.channel" :items="channelOptions" item-title="label" item-value="value" label="渠道" variant="outlined" density="comfortable" hide-details />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="contactForm.account" label="新账号" placeholder="请输入邮箱或手机号" variant="outlined" density="comfortable" hide-details />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="contactForm.code" label="验证码" placeholder="验证码" variant="outlined" density="comfortable" hide-details>
                  <template #append-inner>
                    <v-btn variant="text" size="small" :disabled="contactCountdown > 0" @click="sendContactCode">
                      {{ contactCountdown > 0 ? `${contactCountdown}s` : '获取验证码' }}
                    </v-btn>
                  </template>
                </v-text-field>
              </v-col>
              <v-col cols="12" sm="2">
                <v-btn color="primary" block :loading="verifying" @click="verifyContact">提交验证</v-btn>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>修改密码</v-card-title>
          <v-card-text>
            <v-alert v-if="passwordError" type="error" variant="tonal" density="compact" class="mb-3">{{ passwordError }}</v-alert>
            <v-row dense>
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.oldPassword" label="原密码" placeholder="SSO 登录可留空" type="password" variant="outlined" density="comfortable" />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.newPassword" label="新密码" type="password" variant="outlined" density="comfortable" />
              </v-col>
              <v-col cols="12" sm="4">
                <v-text-field v-model="passwordForm.newPassword2" label="确认新密码" type="password" variant="outlined" density="comfortable" />
              </v-col>
            </v-row>
            <v-btn color="primary" :loading="changing" @click="changePassword">修改密码</v-btn>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>二步验证（MFA）</v-card-title>
          <v-card-text>
            <v-alert v-if="!mfaAvailable" type="info" variant="tonal" density="compact">站点未开放二步验证</v-alert>
            <template v-else>
              <div class="d-flex align-center ga-2">
                <span>状态：</span>
                <v-chip size="small" :color="mfaEnabled ? 'success' : 'default'" variant="tonal">{{ mfaEnabled ? '已开启' : '未开启' }}</v-chip>
                <v-btn v-if="!mfaEnabled" color="primary" size="small" @click="startMfaSetup">启用</v-btn>
                <v-btn v-else color="error" size="small" variant="tonal" @click="mfaDisableVisible = true">禁用</v-btn>
              </div>
            </template>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card>
          <v-card-title>第三方账号绑定</v-card-title>
          <v-card-text>
            <v-empty-state v-if="!binds?.connects?.length" icon="mdi-link-variant" title="暂无已绑定账号" />
            <v-table v-else density="compact">
              <thead>
                <tr><th>平台</th><th>昵称</th><th>绑定时间</th><th>操作</th></tr>
              </thead>
              <tbody>
                <tr v-for="(row, index) in binds.connects" :key="index">
                  <td>{{ row.provider }}</td>
                  <td>{{ row.nickName }}</td>
                  <td>{{ row.createTime }}</td>
                  <td><v-btn size="small" variant="text" color="error" @click="unbind(row)">解绑</v-btn></td>
                </tr>
              </tbody>
            </v-table>
            <div v-if="binds?.oAuthItems?.length" class="d-flex align-center ga-2 mt-3 flex-wrap">
              <span class="text-caption text-medium-emphasis">可绑定平台：</span>
              <v-chip v-for="item in binds.oAuthItems" :key="item.name" size="small" variant="tonal">{{ item.nickName || item.name }}</v-chip>
            </div>
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12">
        <v-card border color="error">
          <v-card-title>注销账号</v-card-title>
          <v-card-text>
            <v-alert type="error" variant="tonal" density="compact">注销账号不可恢复：账号将被禁用，个性化数据将被清空</v-alert>
            <v-btn color="error" class="mt-3" @click="closeDialog = true">注销账号</v-btn>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <!-- MFA 启用 -->
    <v-dialog v-model="mfaSetupVisible" max-width="520" persistent>
      <v-card>
        <v-card-title>启用二步验证</v-card-title>
        <v-card-text>
          <v-alert type="info" variant="tonal" density="compact" class="mb-3">
            使用 Authenticator App 扫描或手动录入密钥后，输入第一个验证码完成启用
          </v-alert>
          <div class="text-body-2 mb-1">密钥：{{ mfaSecret }}</div>
          <div class="text-body-2 mb-3 text-break">二维码 URI：{{ mfaQrCodeUri }}</div>
          <v-text-field v-model="mfaCode" label="验证码" placeholder="请输入 6 位验证码" variant="outlined" density="comfortable" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaSetupVisible = false">取消</v-btn>
          <v-btn color="primary" :loading="mfaActivating" @click="activateMfa">确认启用</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- MFA 禁用 -->
    <v-dialog v-model="mfaDisableVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>禁用二步验证</v-card-title>
        <v-card-text>
          <v-text-field v-model="mfaCode" label="验证码" placeholder="请输入当前验证码" variant="outlined" density="comfortable" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="mfaDisableVisible = false">取消</v-btn>
          <v-btn color="error" :loading="mfaDisabling" @click="disableMfa">确认禁用</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 注销确认 -->
    <v-dialog v-model="closeDialog" max-width="420" persistent>
      <v-card>
        <v-card-title>注销账号</v-card-title>
        <v-card-text>注销后账号将被禁用且数据不可恢复，确认继续？</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeDialog = false">取消</v-btn>
          <v-btn color="error" @click="closeAccount">确认注销</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { BindsResult, LoginConfig, UserInfo } from '@newlifex/cube';
import cubeApi from '@/api';
import { validatePassword, validatePasswordConfirm } from '@/utils/password';
import { toast } from '@/utils/toast';

const router = useRouter();
const profile = ref<UserInfo | null>(null);
const config = ref<LoginConfig | null>(null);

const channelOptions = [
  { label: '邮箱', value: 'mail' },
  { label: '手机', value: 'sms' },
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
    toast.error(ex instanceof Error ? ex.message : '安全信息加载失败');
  }
}

async function sendContactCode() {
  if (!contactForm.account) {
    toast.warning('请输入邮箱或手机号');
    return;
  }
  try {
    const res = await cubeApi.user.sendCode({
      channel: contactForm.channel === 'mail' ? 'Mail' : 'Sms',
      username: contactForm.account,
      action: 'bind',
    });
    if (res.code !== 0) {
      toast.error(res.message || '发送失败');
      return;
    }
    toast.success('验证码已发送');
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
    toast.error(ex instanceof Error ? ex.message : '发送失败');
  }
}

async function verifyContact() {
  if (!contactForm.account || !contactForm.code) {
    toast.warning('请填写新账号与验证码');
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
      toast.error(res.message || '验证失败');
      return;
    }
    toast.success('联系方式已验证');
    contactForm.code = '';
    await load();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '验证失败');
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
      passwordError.value = res.message || '修改失败';
      return;
    }
    toast.success('密码修改成功');
    passwordForm.oldPassword = '';
    passwordForm.newPassword = '';
    passwordForm.newPassword2 = '';
  } catch (ex) {
    passwordError.value = ex instanceof Error ? ex.message : '修改失败';
  } finally {
    changing.value = false;
  }
}

async function startMfaSetup() {
  try {
    const res = await cubeApi.user.mfaSetup();
    if (res.code !== 0 || !res.data) {
      toast.error(res.message || '初始化失败');
      return;
    }
    mfaSecret.value = res.data.secret;
    mfaQrCodeUri.value = res.data.qrCodeUri;
    mfaCode.value = '';
    mfaSetupVisible.value = true;
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '初始化失败');
  }
}

async function activateMfa() {
  if (!mfaCode.value) {
    toast.warning('请输入验证码');
    return;
  }
  mfaActivating.value = true;
  try {
    const res = await cubeApi.user.mfaActivate(mfaCode.value);
    if (res.code !== 0) {
      toast.error(res.message || '启用失败');
      return;
    }
    mfaSetupVisible.value = false;
    mfaEnabled.value = true;
    const codes = res.data?.backupCodes ?? [];
    toast.success(codes.length ? `二步验证已启用，备用码：${codes.join('、')}` : '二步验证已启用');
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '启用失败');
  } finally {
    mfaActivating.value = false;
  }
}

async function disableMfa() {
  if (!mfaCode.value) {
    toast.warning('请输入验证码');
    return;
  }
  mfaDisabling.value = true;
  try {
    const res = await cubeApi.user.mfaDisable(mfaCode.value);
    if (res.code !== 0) {
      toast.error(res.message || '禁用失败');
      return;
    }
    mfaEnabled.value = false;
    mfaCode.value = '';
    mfaDisableVisible.value = false;
    toast.success('二步验证已禁用');
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '禁用失败');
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
      toast.error(res.message || '解绑失败');
      return;
    }
    toast.success('已解绑');
    await load();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '解绑失败');
  }
}

async function closeAccount() {
  try {
    const res = await cubeApi.user.closeAccount();
    if (res.code !== 0) {
      toast.error(res.message || '注销失败');
      return;
    }
    cubeApi.tokenManager.clearToken();
    closeDialog.value = false;
    toast.success('账号已注销');
    await router.push('/login');
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '注销失败');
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
</style>
