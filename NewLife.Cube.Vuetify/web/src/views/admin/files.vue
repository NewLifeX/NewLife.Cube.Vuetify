<template>
  <div class="cube-page">
    <v-card class="cube-card">
      <v-card-title class="d-flex flex-wrap align-center ga-3">
        <v-icon icon="mdi-folder-outline" />
        <span class="cube-card-title">{{ t('文件管理') }}</span>
        <v-spacer />
        <v-btn v-if="path" variant="text" prepend-icon="mdi-arrow-up" @click="goUp">{{ t('上一级') }}</v-btn>
        <v-btn v-if="clipCount > 0" variant="tonal" prepend-icon="mdi-content-paste" @click="paste('Paste')">{{ t('粘贴') }}</v-btn>
        <v-btn v-if="clipCount > 0" variant="tonal" prepend-icon="mdi-content-move" @click="paste('Move')">{{ t('移动') }}</v-btn>
        <v-btn v-if="clipCount > 0" variant="text" @click="clearClipboard">{{ t('清空') }}</v-btn>
        <v-btn color="primary" prepend-icon="mdi-upload" :loading="uploading" @click="chooseUpload">{{ t('上传') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-folder-plus-outline" @click="openMkdir">{{ t('新建文件夹') }}</v-btn>
        <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="load">{{ t('刷新') }}</v-btn>
        <input ref="uploadInput" type="file" class="hidden-input" @change="onUploadFile" />
      </v-card-title>
      <v-divider />
      <v-card-text>
        <div class="d-flex align-center flex-wrap ga-2">
          <v-breadcrumbs :items="crumbs" density="compact" class="px-0 flex-grow-1">
            <template #item="{ item }">
              <v-breadcrumbs-item :disabled="item.disabled" @click="item.to !== undefined && (path = String(item.to))">
                {{ item.title }}
              </v-breadcrumbs-item>
            </template>
          </v-breadcrumbs>
          <span class="cube-caption">{{ folderCount }} {{ t('个文件夹') }} · {{ fileCount }} {{ t('个文件') }}</span>
        </div>

        <v-alert v-if="error?.status === 403" type="warning" variant="tonal">
          <div class="font-weight-medium">{{ t('没有权限访问文件管理') }}</div>
          <div class="cube-caption mt-1">{{ t('文件管理仅对系统管理员或已授权角色开放（EnableFileManager）。') }}</div>
        </v-alert>
        <v-alert v-else-if="error" type="error" variant="tonal">
          {{ error.message }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ t('重试') }}</v-btn>
          </template>
        </v-alert>

        <v-data-table
          v-else
          :headers="headers"
          :items="items"
          :loading="loading"
          item-value="fullName"
          hide-default-footer
          class="cube-scroll"
          @dblclick:row="(_e: MouseEvent, ctx: { item: FileItem }) => (ctx.item.directory ? enterDir(ctx.item) : void download(ctx.item))"
        >
          <template #item.name="{ item }">
            <button type="button" class="file-name" @click="item.directory ? enterDir(item) : void download(item)">
              <v-icon :icon="itemIcon(item)" :color="item.directory ? 'warning' : 'primary'" size="18" />
              <span class="text-truncate">{{ item.name }}</span>
            </button>
          </template>
          <template #item.size="{ item }">
            <span class="cube-tabular">{{ item.size || '—' }}</span>
          </template>
          <template #item.lastWrite="{ item }">
            <span class="cube-tabular">{{ formatDateTime(item.lastWrite, true) || '—' }}</span>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex flex-wrap justify-end">
              <v-btn v-if="item.name === '../'" size="small" variant="text" @click="goUp">{{ t('上一级') }}</v-btn>
              <template v-else>
                <v-btn v-if="item.directory" size="small" variant="text" @click="enterDir(item)">{{ t('进入') }}</v-btn>
                <v-btn v-else size="small" variant="text" @click="download(item)">{{ t('下载') }}</v-btn>
                <v-btn size="small" variant="text" @click="copy(item)">{{ t('复制') }}</v-btn>
                <v-btn size="small" variant="text" @click="openRename(item)">{{ t('重命名') }}</v-btn>
                <v-btn v-if="isArchive(item)" size="small" variant="text" @click="act(item, 'Decompress')">{{ t('解压') }}</v-btn>
                <v-btn size="small" variant="text" @click="act(item, 'Compress')">{{ t('压缩') }}</v-btn>
                <v-btn size="small" variant="text" color="error" @click="act(item, 'Delete')">{{ t('删除') }}</v-btn>
              </template>
            </div>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-folder-open-outline" :title="t('当前目录为空')">
              <template #actions>
                <v-btn color="primary" prepend-icon="mdi-upload" @click="chooseUpload">{{ t('上传文件') }}</v-btn>
              </template>
            </v-empty-state>
          </template>
        </v-data-table>

        <div class="d-flex flex-wrap justify-between ga-2 mt-3 cube-caption">
          <span>{{ t('上传后缀白名单：{accept}', { accept: FILE_ACCEPT.replace('image/*', 'png/jpg/gif/webp') }) }}</span>
          <span>{{ t('大小上限 {size} MB（以服务端配置为准）', { size: DEFAULT_MAX_MB }) }}</span>
        </div>
      </v-card-text>
    </v-card>

    <v-dialog v-model="confirmVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ confirmTitle }}</v-card-title>
        <v-card-text>{{ confirmText }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" :loading="confirmLoading" @click="runConfirm">{{ t('确定') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="nameVisible" max-width="440" persistent>
      <v-card>
        <v-card-title>{{ nameMode === 'mkdir' ? t('新建文件夹') : t('重命名') }}</v-card-title>
        <v-card-text>
          <div class="cube-caption mb-2">
            {{ nameMode === 'mkdir' ? t('在当前目录下创建文件夹') : t('输入新的文件或文件夹名称') }}
          </div>
          <v-text-field
            v-model="nameValue"
            :label="t('名称')"
            :error-messages="nameError ? [nameError] : []"
            autofocus
            @keyup.enter="submitName"
            @update:model-value="nameError = ''"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="nameVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="nameBusy" @click="submitName">{{ t('确定') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import cubeApi from '@/api';
import { errorMessage, describeError } from '@/utils/errors';
import { validateEntryName } from '@/utils/fileEntry';
import { formatDateTime } from '@/utils/format';
import { DEFAULT_MAX_MB, FILE_ACCEPT, validateUpload } from '@/utils/upload';
import { toast } from '@/utils/toast';
import { t } from '@/i18n';

interface FileItem {
  name: string;
  fullName?: string;
  raw?: string;
  directory?: boolean;
  lastWrite?: string;
  size?: string;
}

const TYPE = '/Admin/File';

const path = ref('');
const sort = ref<string | undefined>(undefined);
const items = ref<FileItem[]>([]);
const loading = ref(false);
const uploading = ref(false);
const error = ref<{ status?: number; message: string } | null>(null);
const clipCount = ref(0);
const uploadInput = ref<HTMLInputElement | null>(null);

const confirmVisible = ref(false);
const confirmTitle = ref('');
const confirmText = ref('');
const confirmLoading = ref(false);
let confirmAction: (() => Promise<void>) | null = null;

const nameVisible = ref(false);
const nameMode = ref<'mkdir' | 'rename'>('mkdir');
const nameValue = ref('');
const nameError = ref('');
const nameBusy = ref(false);
const nameTarget = ref<FileItem | null>(null);

const headers = computed(() => [
  { title: t('名称'), key: 'name', sortable: false },
  { title: t('大小'), key: 'size', width: 110, align: 'end' as const, sortable: false },
  { title: t('修改时间'), key: 'lastWrite', width: 180, sortable: false },
  { title: t('操作'), key: 'actions', width: 320, align: 'end' as const, sortable: false },
]);

const folderCount = computed(() => items.value.filter((item) => item.directory && item.name !== '../').length);
const fileCount = computed(() => items.value.filter((item) => !item.directory).length);

const crumbs = computed(() => {
  const list: Array<{ title: string; to?: string; disabled?: boolean }> = [{ title: t('根目录'), to: '' }];
  const parts = path.value.split('/').filter(Boolean);
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    list.push({ title: part, to: acc });
  }
  list[list.length - 1].disabled = true;
  list[list.length - 1].to = undefined;
  return list;
});

function itemIcon(item: FileItem): string {
  if (item.directory) return 'mdi-folder';
  if (isArchive(item)) return 'mdi-folder-zip-outline';
  return 'mdi-file-outline';
}

function isArchive(item: FileItem): boolean {
  return !item.directory && /\.(zip|gz|7z|rar)$/i.test(item.name || '');
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const res = await cubeApi.client.get(TYPE, { params: { r: path.value || undefined, sort: sort.value } });
    const body = res.data as { code?: number; message?: string; data?: FileItem[] };
    if (typeof body?.code === 'number' && body.code !== 0) throw new Error(body.message || t('加载失败'));
    items.value = Array.isArray(body?.data) ? body.data : [];
  } catch (ex) {
    const info = describeError(ex, t('加载失败'));
    error.value = { status: info.status, message: info.detail };
    items.value = [];
  } finally {
    loading.value = false;
  }
}

function enterDir(item: FileItem) {
  if (!item.directory) return;
  if (item.name === '../') {
    goUp();
    return;
  }
  path.value = item.fullName || item.name;
  void load();
}

function goUp() {
  const parts = path.value.split('/').filter(Boolean);
  parts.pop();
  path.value = parts.join('/');
  void load();
}

async function download(item: FileItem) {
  try {
    const res = await cubeApi.client.post(
      `${TYPE}/Download`,
      new URLSearchParams({ r: item.fullName || item.name }),
      { responseType: 'blob' },
    );
    const blob = res.data as Blob;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = item.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (ex) {
    toast.error(errorMessage(ex, t('下载失败')).detail);
  }
}

async function postForm(action: string, extra?: Record<string, string>) {
  const form = new URLSearchParams({ r: path.value || '', ...(extra ?? {}) });
  return cubeApi.client.post(`${TYPE}/${action}`, form);
}

async function postItem(action: string, item: FileItem) {
  return cubeApi.client.post(`${TYPE}/${action}`, new URLSearchParams({ r: item.fullName || item.name }));
}

function act(item: FileItem, action: string) {
  const run = async () => {
    try {
      await postItem(action, item);
      toast.success(t('操作成功'));
      await load();
    } catch (ex) {
      toast.error(errorMessage(ex, t('操作失败')).detail);
    }
  };
  if (action !== 'Delete') {
    void run();
    return;
  }
  confirmTitle.value = t('确认删除');
  confirmText.value = item.name;
  confirmAction = run;
  confirmVisible.value = true;
}

async function copy(item: FileItem) {
  try {
    await postForm('Copy', { f: item.fullName || item.name });
    clipCount.value += 1;
    toast.success(t('已复制到剪切板'));
    await load();
  } catch (ex) {
    toast.error(errorMessage(ex, t('操作失败')).detail);
  }
}

async function paste(mode: 'Paste' | 'Move') {
  try {
    await postForm(mode);
    clipCount.value = 0;
    toast.success(t('操作成功'));
    await load();
  } catch (ex) {
    toast.error(errorMessage(ex, t('操作失败')).detail);
  }
}

async function clearClipboard() {
  try {
    await postForm('ClearClipboard');
    clipCount.value = 0;
  } catch {
    /* 静默 */
  }
}

function openMkdir() {
  nameMode.value = 'mkdir';
  nameTarget.value = null;
  nameValue.value = '';
  nameError.value = '';
  nameVisible.value = true;
}

function openRename(item: FileItem) {
  if (item.name === '../') return;
  nameMode.value = 'rename';
  nameTarget.value = item;
  nameValue.value = item.name;
  nameError.value = '';
  nameVisible.value = true;
}

function checkName() {
  const code = validateEntryName(nameValue.value);
  nameError.value = code === 'empty' ? t('名称不能为空') : code === 'invalid' ? t('名称不能包含 / \\ 或 ..') : '';
  return !code;
}

async function submitName() {
  if (!checkName()) return;

  nameBusy.value = true;
  try {
    const form = new FormData();
    const parent = nameMode.value === 'mkdir' ? path.value || '' : nameTarget.value?.fullName || nameTarget.value?.name || '';
    form.append('r', parent);
    form.append('name', nameValue.value.trim());
    await cubeApi.client.post(`${TYPE}/${nameMode.value === 'mkdir' ? 'Mkdir' : 'Rename'}`, form, {
      params: { r: parent, name: nameValue.value.trim() },
    });
    toast.success(t('操作成功'));
    nameVisible.value = false;
    await load();
  } catch (ex) {
    nameError.value = errorMessage(ex, t('操作失败')).detail;
  } finally {
    nameBusy.value = false;
  }
}

async function runConfirm() {
  if (!confirmAction) return;
  confirmLoading.value = true;
  try {
    await confirmAction();
    confirmVisible.value = false;
  } finally {
    confirmLoading.value = false;
  }
}

function chooseUpload() {
  uploadInput.value?.click();
}

async function onUploadFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const check = validateUpload(file, { maxMb: DEFAULT_MAX_MB });
  if (!check.ok) {
    toast.warning(check.message ?? t('上传失败'));
    return;
  }
  uploading.value = true;
  try {
    const form = new FormData();
    form.append('r', path.value || '');
    form.append('file', file);
    await cubeApi.client.post(`${TYPE}/Upload`, form);
    toast.success(t('上传成功'));
    await load();
  } catch (ex) {
    toast.error(errorMessage(ex, t('上传失败')).detail);
  } finally {
    uploading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.hidden-input {
  display: none;
}
.file-name {
  display: inline-flex;
  align-items: center;
  gap: var(--cube-sp-1);
  max-width: 100%;
  color: inherit;
  cursor: pointer;
  text-align: start;
}
.file-name:hover {
  color: rgb(var(--v-theme-primary));
}
</style>
