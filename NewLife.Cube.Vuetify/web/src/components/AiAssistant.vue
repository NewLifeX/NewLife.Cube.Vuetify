<!--
  AI 助手悬浮窗（Vuetify 版）。

  协议与魔方 MVC `ai-assistant.js`、Cube.Vue `AiAssistant.vue` 保持一致：
  POST /Ai/AiChat（body 携带 area/controller 目标页面）→ SSE {type: content_delta|tool_call_start|tool_call_done|tool_call_error|run_js|error}
  run_js 结果回传 POST /Ai/OperationResult；fill_form 结果交给当前打开的表单。
-->
<template>
  <div v-if="enabled" class="ai-assistant" :class="{ 'panel-open': visible }" :style="aiStyle">
    <!-- 悬浮球 -->
    <button type="button" class="ai-fab" :title="t('AI 助手')" @click="visible = !visible">
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
        <g fill="#ffffff">
          <circle cx="12" cy="7" r="4.6" />
          <circle cx="17" cy="12" r="4.6" />
          <circle cx="12" cy="17" r="4.6" />
          <circle cx="7" cy="12" r="4.6" />
        </g>
        <circle cx="12" cy="12" r="2.6" :fill="primaryColor" />
      </svg>
    </button>

    <!-- 对话面板 -->
    <Transition name="ai-fade">
      <div v-if="visible" class="ai-panel" :class="{ maximized }">
        <div class="ai-panel-header">
          <span class="ai-title">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <g fill="#ffffff">
                <circle cx="12" cy="7" r="4.6" />
                <circle cx="17" cy="12" r="4.6" />
                <circle cx="12" cy="17" r="4.6" />
                <circle cx="7" cy="12" r="4.6" />
              </g>
            </svg>
            {{ t('AI 助手') }}
          </span>
          <div class="ai-actions">
            <v-btn
              :icon="maximized ? 'mdi-arrow-collapse' : 'mdi-arrow-expand'"
              size="x-small"
              variant="text"
              class="ai-header-btn"
              :title="maximized ? t('还原') : t('最大化')"
              @click="toggleMaximize"
            />
            <v-btn icon="mdi-delete-outline" size="x-small" variant="text" class="ai-header-btn" :title="t('清空会话')" @click="clear" />
            <v-btn icon="mdi-close" size="x-small" variant="text" class="ai-header-btn" :title="t('收起')" @click="visible = false" />
          </div>
        </div>

        <div ref="msgBox" class="ai-messages">
          <div v-if="messages.length === 0" class="ai-welcome">
            <p>{{ t('我是魔方 AI 助手 👋 可以分析当前数据、填写表单、检查系统状态。试试下面的快捷指令，或直接提问。') }}</p>
            <div class="ai-quick">
              <v-btn v-for="item in quickActions" :key="item.prompt" size="small" variant="tonal" class="ai-quick-btn" @click="quick(item.prompt)">
                {{ item.label }}
              </v-btn>
            </div>
          </div>

          <template v-for="m in messages" :key="m.id">
            <div v-if="m.type === 'user'" class="ai-msg ai-user">
              <div class="ai-bubble">{{ m.text }}</div>
            </div>
            <div v-else-if="m.type === 'assistant'" class="ai-msg ai-assistant-msg">
              <div class="ai-bubble" v-html="m.html" />
            </div>
          </template>

          <div
            v-for="card in toolCards"
            :key="card.id"
            class="ai-tool"
            :class="{ 'ai-tool-done': card.status === 'done', 'ai-tool-error': card.status === 'error' }"
          >
            <template v-if="card.status === 'start'">{{ t('🔧 正在调用') }} <b>{{ card.name }}</b>...</template>
            <template v-else-if="card.status === 'done'">✅ <b>{{ card.name }}</b> {{ t('完成') }}</template>
            <template v-else>❌ <b>{{ card.name }}</b> {{ t('失败') }}</template>
          </div>
        </div>

        <div class="ai-panel-footer">
          <v-checkbox v-model="think" :label="t('深度')" density="compact" hide-details class="ai-think" :title="t('深度推理更准确，但耗时更长')" />
          <v-textarea
            v-model="input"
            class="ai-input"
            :placeholder="streaming ? t('AI 正在回复...') : t('输入问题，Enter 发送')"
            :disabled="streaming"
            variant="outlined"
            density="compact"
            rows="1"
            auto-grow
            hide-details
            @keydown.enter.exact.prevent="send"
          />
          <v-btn
            color="primary"
            icon="mdi-send"
            variant="flat"
            size="small"
            class="ai-send"
            :title="t('发送')"
            :loading="streaming"
            @click="send"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n';
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAppStore } from '@/stores/app';
import cubeApi from '@/api';
import { aiPageContext } from '@/utils/aiContext';
import { encodeAiQuery, loadAiSessionId, parseAiTarget, parseSseChunk, resetAiSessionId, serializeAiResult, type AiSseEvent } from '@/utils/aiChat';
import { applyAiFillValues } from '@/utils/aiFormBridge';
import { renderAiMarkdown } from '@/utils/aiMarkdown';
import { renderMermaidBlocks } from '@/utils/mermaidRenderer';
import { languageHeaders } from '@/utils/language';
import { tenantHeaders } from '@/utils/tenant';
import { toast } from '@/utils/toast';

interface Msg {
  id: number;
  type: 'user' | 'assistant';
  text?: string;
  html: string;
}

interface ToolCard {
  id: string;
  name: string;
  status: 'start' | 'done' | 'error';
}

const route = useRoute();
const appStore = useAppStore();

/** AI 能力配置（/Cube/Site → features.ai），关闭时不渲染悬浮球 */
const aiFeature = computed(() => appStore.siteConfig?.features?.ai);
const enabled = computed(() => !!aiFeature.value?.enabled);
const primaryColor = computed(() => aiFeature.value?.primaryColor || '#2ecc71');
const secondaryColor = computed(() => aiFeature.value?.secondaryColor || '#1e8e3e');
const mermaidUrl = computed(() => aiFeature.value?.mermaidUrl || '');

/** 根元素 CSS 变量，驱动浮窗配色 */
const aiStyle = computed(() => ({
  '--ai-primary': primaryColor.value,
  '--ai-secondary': secondaryColor.value,
}));

const visible = ref(false);
const input = ref('');
const streaming = ref(false);
const think = ref(false);
const messages = ref<Msg[]>([]);
const toolCards = ref<ToolCard[]>([]);
const msgBox = ref<HTMLElement>();
/** 全屏放大状态，localStorage 持久化，重开面板自动恢复 */
const maximized = ref(localStorage.getItem('cube-ai-maximized') === '1');

let seq = 0;
let pageKey = route.path || '/';
let sessionId = loadAiSessionId(pageKey);

/** 快捷指令按页面类型适配 */
const quickActions = computed(() => {
  if (aiPageContext.page === 'form') {
    return [
      { label: t('📝 帮我填表'), prompt: t('帮我填写当前表单') },
      ...(aiPageContext.mode === 'edit' ? [{ label: t('🔍 分析当前记录'), prompt: t('分析当前记录') }] : []),
      { label: t('🩺 系统诊断'), prompt: t('检查系统运行状态') },
    ];
  }
  if (aiPageContext.page === 'detail') {
    return [
      { label: t('🔍 分析当前记录'), prompt: t('分析当前记录') },
      { label: t('🩺 系统诊断'), prompt: t('检查系统运行状态') },
    ];
  }
  return [
    { label: t('📊 分析当前数据'), prompt: t('分析当前列表数据') },
    { label: t('🩺 系统诊断'), prompt: t('检查系统运行状态') },
  ];
});

watch(
  () => route.path,
  (path) => {
    if (!path || path === pageKey) return;
    pageKey = path;
    sessionId = loadAiSessionId(pageKey);
  },
);

/** 统一请求头：令牌 + 语言 + 租户 */
function aiHeaders(json = false): Record<string, string> {
  const headers: Record<string, string> = { ...languageHeaders(), ...tenantHeaders() };
  const token = cubeApi.tokenManager.getToken();
  if (token) headers.Authorization = `bearer ${token}`;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

function scrollBottom() {
  nextTick(() => {
    if (msgBox.value) msgBox.value.scrollTop = msgBox.value.scrollHeight;
  });
}

/** 切换全屏放大，状态持久化 */
function toggleMaximize() {
  maximized.value = !maximized.value;
  localStorage.setItem('cube-ai-maximized', maximized.value ? '1' : '0');
  scrollBottom();
}

function appendUser(text: string) {
  messages.value.push({ id: ++seq, type: 'user', text, html: '' });
  scrollBottom();
}

function appendAssistant(): Msg {
  messages.value.push({ id: ++seq, type: 'assistant', html: '' });
  scrollBottom();
  // 必须返回数组里的响应式代理，直接返回 push 的原始对象不会触发视图更新
  return messages.value[messages.value.length - 1];
}

/** 处理工具事件（tool_call_start / tool_call_done / tool_call_error） */
function handleTool(status: 'start' | 'done' | 'error', json: AiSseEvent) {
  const id = String(json.toolCallId || '');
  const name = String(json.name || t('工具'));
  let card = toolCards.value.find((item) => item.id === id);
  if (!card) {
    card = { id, name, status: 'start' };
    toolCards.value.push(card);
  }
  if (status === 'start') {
    card.name = name || card.name;
    card.status = 'start';
  } else if (status === 'done') {
    card.status = 'done';
    // fill_form 完成 → 交给当前打开的表单
    if (name === 'fill_form' && json.result) {
      try {
        const data = JSON.parse(String(json.result)) as { kind?: string; values?: Record<string, unknown> };
        if (data?.kind === 'fill_form' && data.values) {
          if (applyAiFillValues(data.values)) {
            const names = Object.keys(data.values).join(', ');
            toast.success(t('AI 已预填 {0} 个字段：{1}', { 0: Object.keys(data.values).length, 1: names }));
          }
        }
      } catch {
        /* 解析失败忽略 */
      }
    }
  } else {
    card.status = 'error';
  }
  scrollBottom();
}

/** 回传浏览器操作结果到全局 AI 控制器，完成等待中的工具调用 */
async function postOperationResult(checkpointId: string, result: string) {
  try {
    await fetch('/Ai/OperationResult', {
      method: 'POST',
      headers: aiHeaders(true),
      body: JSON.stringify({ checkpointId, result }),
    });
  } catch {
    // 回传失败忽略，后端会超时自动失败
  }
}

/** 处理后端下发的 run_js 事件：执行脚本并回传结果 */
function handleRunJs(json: AiSseEvent) {
  const checkpointId = String(json.checkpointId || '');
  const script = String(json.script || '');
  let result: string;
  try {
    const fn = new Function(script);
    result = JSON.stringify({ ok: true, value: serializeAiResult(fn()) });
  } catch (e) {
    result = JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
  // 结果过大时截断，避免请求体膨胀
  if (result.length > 8192) result = result.substring(0, 8192);
  void postOperationResult(checkpointId, result);
}

/** 发送消息 */
async function send() {
  if (streaming.value) return;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  streaming.value = true;

  appendUser(text);
  const assistant = appendAssistant();
  let full = '';

  const target = parseAiTarget(route.path);
  try {
    const resp = await fetch('/Ai/AiChat', {
      method: 'POST',
      headers: aiHeaders(true),
      body: JSON.stringify({
        sessionId,
        message: text,
        page: aiPageContext.page,
        mode: aiPageContext.mode,
        id: aiPageContext.id || 0,
        query: encodeAiQuery(aiPageContext.query),
        area: target.area,
        controller: target.controller,
        url: location.pathname,
        think: think.value,
      }),
    });

    // 非 2xx：读取 JSON 或纯文本错误
    if (!resp.ok) {
      let message = `HTTP ${resp.status}`;
      try {
        const body = await resp.text();
        const data = body ? (JSON.parse(body) as { message?: string }) : null;
        if (data?.message) message = data.message;
      } catch {
        /* 非 JSON 响应体 */
      }
      throw new Error(message);
    }

    // 区分 SSE 与 JSON 错误：后端失败时返回 application/json
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const body = await resp.text();
      let message = t('AI 请求失败');
      try {
        const data = body ? (JSON.parse(body) as { message?: string }) : null;
        if (data?.message) message = data.message;
      } catch {
        /* 非 JSON 响应体 */
      }
      throw new Error(message);
    }

    const reader = resp.body?.getReader();
    if (!reader) throw new Error(t('AI 响应流不可用'));

    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const parsed = parseSseChunk(buffer, decoder.decode(value, { stream: true }));
      buffer = parsed.buffer;
      for (const json of parsed.events) {
        if (json.type === 'content_delta') {
          full += String(json.content || '');
          assistant.html = renderAiMarkdown(full);
          scrollBottom();
        } else if (json.type === 'tool_call_start') {
          handleTool('start', json);
        } else if (json.type === 'tool_call_done') {
          handleTool('done', json);
        } else if (json.type === 'tool_call_error') {
          handleTool('error', json);
        } else if (json.type === 'run_js') {
          handleRunJs(json);
        } else if (json.type === 'error') {
          assistant.html = `<span style="color:#c62828">⚠️ ${String(json.message || t('AI 调用失败'))}</span>`;
          scrollBottom();
        }
        // message_start / message_done / thinking_delta / heartbeat 无需处理
      }
    }
  } catch (err) {
    assistant.html = `<span style="color:#c62828">⚠️ ${
      err instanceof Error ? err.message : t('请求失败')
    }</span><br><small>${t('请确认 AI 服务已启用（系统设置中开启 AISwitch）')}</small>`;
  } finally {
    // 标记遗留“正在调用”的工具卡片为中断
    for (const card of toolCards.value) {
      if (card.status === 'start') {
        card.status = 'error';
        card.name += t('（中断）');
      }
    }
    streaming.value = false;
    // 流结束后再渲染 Mermaid，避免流式期间逐字重渲染
    nextTick(() => renderMermaidBlocks(msgBox.value, mermaidUrl.value));
  }
}

/** 快捷指令 */
function quick(prompt: string) {
  input.value = prompt;
  void send();
}

/** 清空当前页面会话，不影响其他页面 */
function clear() {
  messages.value = [];
  toolCards.value = [];
  sessionId = resetAiSessionId(pageKey);
}
</script>

<style scoped>
.ai-assistant {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2000;
}
.ai-assistant.panel-open .ai-fab {
  display: none;
}
.ai-fab {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: none;
  background: linear-gradient(135deg, var(--ai-primary) 0%, var(--ai-secondary) 100%);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.2s;
}
.ai-fab:hover {
  transform: scale(1.08);
}
.ai-panel {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 460px;
  height: 70vh;
  min-height: 400px;
  max-width: calc(100vw - 24px);
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.ai-panel.maximized {
  position: fixed;
  left: 20px;
  top: 20px;
  right: 20px;
  bottom: 20px;
  width: auto;
  height: auto;
}
.ai-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: linear-gradient(135deg, var(--ai-primary) 0%, var(--ai-secondary) 100%);
  color: #fff;
  font-weight: 600;
}
.ai-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.ai-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.ai-header-btn {
  color: #fff;
}
.ai-messages {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
}
.ai-welcome {
  color: rgb(var(--v-theme-on-surface));
  opacity: 0.8;
  font-size: 13px;
}
.ai-welcome p {
  margin: 0 0 10px;
  line-height: 1.6;
}
.ai-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ai-msg {
  margin-bottom: 10px;
  display: flex;
}
.ai-msg .ai-bubble {
  width: 100%;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.ai-user .ai-bubble {
  background: rgba(var(--v-theme-primary), 0.12);
}
.ai-assistant-msg .ai-bubble {
  background: rgba(var(--v-theme-on-surface), 0.06);
}
.ai-assistant-msg .ai-bubble :deep(p) {
  margin: 0 0 8px;
}
.ai-assistant-msg .ai-bubble :deep(h1),
.ai-assistant-msg .ai-bubble :deep(h2),
.ai-assistant-msg .ai-bubble :deep(h3) {
  font-size: 15px;
  margin: 8px 0 6px;
}
.ai-assistant-msg .ai-bubble :deep(pre) {
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 8px 10px;
  border-radius: 6px;
  overflow-x: auto;
  position: relative;
}
.ai-assistant-msg .ai-bubble :deep(code) {
  font-family: Consolas, monospace;
  font-size: 12px;
}
.ai-assistant-msg .ai-bubble :deep(.ai-code-lang) {
  position: absolute;
  right: 8px;
  top: 4px;
  font-size: 11px;
  opacity: 0.7;
}
.ai-assistant-msg .ai-bubble :deep(table) {
  border-collapse: collapse;
}
.ai-assistant-msg .ai-bubble :deep(th),
.ai-assistant-msg .ai-bubble :deep(td) {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding: 3px 6px;
}
.ai-tool {
  font-size: 12px;
  padding: 4px 8px;
  margin-bottom: 6px;
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.ai-tool-done {
  color: #2e7d32;
}
.ai-tool-error {
  color: #c62828;
}
.ai-panel-footer {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 8px 12px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.ai-think {
  flex: 0 0 auto;
  margin-bottom: 6px;
}
.ai-input {
  flex: 1;
}
.ai-send {
  margin-bottom: 4px;
}
.ai-fade-enter-active,
.ai-fade-leave-active {
  transition: opacity 0.16s ease;
}
.ai-fade-enter-from,
.ai-fade-leave-to {
  opacity: 0;
}
</style>
