<template>
  <v-navigation-drawer v-model="model" location="right" temporary :width="drawerWidth" class="ai-diagnose">
    <div class="diagnose-head">
      <v-icon icon="mdi-stethoscope" />
      <span class="font-weight-medium">{{ t('AI 系统诊断') }}</span>
      <v-chip v-if="modelName" size="x-small" variant="tonal">{{ modelName }}</v-chip>
      <v-chip v-if="running" size="x-small" color="primary" variant="tonal">{{ t('生成中') }}</v-chip>
      <v-spacer />
      <v-btn icon="mdi-close" variant="text" size="small" :title="t('关闭')" @click="model = false" />
    </div>
    <v-divider />

    <div class="diagnose-body cube-scroll">
      <v-alert v-if="error" type="error" variant="tonal" density="compact">
        <div class="font-weight-medium">{{ t('诊断失败') }}</div>
        <div class="cube-caption mt-1">{{ error }}</div>
        <v-btn size="small" variant="text" class="mt-2" @click="start">{{ t('重试') }}</v-btn>
      </v-alert>

      <!-- eslint-disable-next-line vue/no-v-html -->
      <div v-else-if="html" class="cube-ai-markdown diagnose-md" v-html="html" />

      <div v-else-if="running" class="diagnose-loading">
        <v-progress-circular indeterminate color="primary" />
        <div class="cube-caption mt-3">{{ t('正在分析服务器运行指标…') }}</div>
      </div>

      <v-empty-state v-else icon="mdi-chart-box-outline" :title="t('暂无诊断结果')" />
    </div>

    <v-divider />
    <div class="diagnose-foot">
      <v-btn variant="text" prepend-icon="mdi-refresh" :loading="running" @click="start">{{ t('重新诊断') }}</v-btn>
      <v-spacer />
      <v-btn variant="text" @click="model = false">{{ t('关闭') }}</v-btn>
    </div>
  </v-navigation-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { marked } from 'marked';
import { getServiceBaseUrl, resolveRequestUrl } from '@newlifex/cube';
import cubeApi from '@/api';
import { sanitizeMarkdownHtml } from '@/utils/sanitize';
import { describeError } from '@/utils/errors';
import { languageHeaders } from '@/utils/language';
import { t } from '@/i18n';

interface DiagnoseEvent {
  type: 'meta' | 'text' | 'done';
  model?: string;
  content?: string;
}

const model = defineModel<boolean>({ default: false });

const text = ref('');
const modelName = ref('');
const running = ref(false);
const error = ref('');
let controller: AbortController | null = null;

const drawerWidth = computed(() => (typeof window !== 'undefined' && window.innerWidth < 720 ? window.innerWidth : 620));

const html = computed(() => {
  if (!text.value) return '';
  try {
    return sanitizeMarkdownHtml(marked.parse(text.value, { async: false }) as string);
  } catch {
    return '';
  }
});

function stop() {
  controller?.abort();
  controller = null;
  running.value = false;
}

async function start() {
  stop();
  text.value = '';
  error.value = '';
  modelName.value = '';
  running.value = true;

  const abort = new AbortController();
  controller = abort;
  try {
    const token = cubeApi.tokenManager.getToken();
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      ...languageHeaders(),
    };
    // 令牌只走 Authorization 头，绝不放进 URL（J-03）
    if (token) headers.Authorization = token;

    const base = getServiceBaseUrl(cubeApi.client.defaults.baseURL ?? '');
    const url = resolveRequestUrl(base, '/Admin/Index/AiDiagnose');
    const res = await fetch(url, { headers, signal: abort.signal });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

    // AISwitch 关闭时后端返回 JSON 业务错误而不是 SSE
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = (await res.json()) as { code?: number; message?: string };
      throw new Error(body?.message || t('AI 诊断不可用'));
    }
    if (!res.body) throw new Error(t('当前浏览器不支持流式响应'));

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let acc = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const part of parts) {
        const line = part
          .split('\n')
          .filter((item) => item.startsWith('data:'))
          .map((item) => item.slice(5).trim())
          .join('');
        if (!line) continue;
        try {
          const event = JSON.parse(line) as DiagnoseEvent;
          if (event.type === 'meta') modelName.value = event.model ?? '';
          else if (event.type === 'text' && event.content) {
            acc += event.content;
            text.value = acc;
          }
        } catch {
          /* 非 JSON 数据块忽略 */
        }
      }
    }
  } catch (ex) {
    if ((ex as Error)?.name === 'AbortError') return;
    error.value = describeError(ex, t('诊断失败')).detail;
  } finally {
    controller = null;
    running.value = false;
  }
}

watch(
  model,
  (open) => {
    if (open) void start();
    else stop();
  },
  { immediate: false },
);
</script>

<style scoped>
.diagnose-head {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-3) var(--cube-sp-4);
}
.diagnose-body {
  padding: var(--cube-sp-4);
  overflow-y: auto;
  height: calc(100vh - 130px);
}
.diagnose-foot {
  display: flex;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-3);
}
.diagnose-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--cube-sp-6) 0;
}
.diagnose-md {
  font-size: var(--cube-fs-body);
  line-height: 1.6;
  word-break: break-word;
}
.diagnose-md :deep(pre) {
  padding: var(--cube-sp-3);
  background: var(--cube-surface-variant, rgba(0, 0, 0, 0.04));
  border-radius: var(--cube-radius);
  overflow: auto;
}
.diagnose-md :deep(table) {
  border-collapse: collapse;
  width: 100%;
}
.diagnose-md :deep(th),
.diagnose-md :deep(td) {
  border: 1px solid var(--cube-outline-variant, rgba(0, 0, 0, 0.12));
  padding: 4px 8px;
  text-align: start;
}
</style>
