<template>
  <div class="dynamic-page">
    <v-skeleton-loader v-if="initializing" type="article, table" />

    <!-- 元数据不可用：友好降级，避免白屏 -->
    <v-empty-state v-else-if="metaError" icon="mdi-alert-circle-outline" title="页面暂不支持" :text="metaError" />

    <template v-else>
      <!-- 配置页：ConfigController，无列表，仅字段表单 -->
      <v-card v-if="configMode">
        <v-card-title>{{ configTitle }}</v-card-title>
        <v-card-text>
          <v-alert v-if="configError" type="error" variant="tonal" density="compact" class="mb-3">{{ configError }}</v-alert>
          <v-form>
            <v-row dense>
              <v-col v-for="field in configFields" :key="field.name" :cols="12" :sm="isWideField(field) ? 12 : 6">
                <div class="field-label">{{ field.displayName || field.name }}</div>
                <FieldInput
                  :field="field"
                  :value="configData[formKeyOf(field, configData)]"
                  :disabled="!state.canEdit"
                  :upload-type="typePath"
                  @update:value="(v: any) => (configData[formKeyOf(field, configData)] = v)"
                />
                <div v-if="fieldHint(field)" class="field-description">{{ fieldHint(field) }}</div>
              </v-col>
          </v-row>
          </v-form>
          <div v-if="state.canEdit" class="d-flex ga-2 mt-4">
            <v-btn color="primary" :loading="configSaving" @click="saveConfig">保存</v-btn>
            <v-btn variant="outlined" :loading="configLoading" @click="loadConfigData">重置</v-btn>
          </div>
          <v-alert v-else type="info" variant="tonal" density="compact" class="mt-4">当前账号没有修改权限</v-alert>
        </v-card-text>
      </v-card>

      <template v-else>
        <!-- 搜索区 -->
        <SearchBar
          v-if="showSearch && searchFields.length"
          v-model="searchForm"
          :fields="searchFields"
          :loading="loading"
          @search="handleSearch"
          @reset="handleReset"
        />

        <v-alert v-if="dataError" type="error" variant="tonal" density="compact" class="mb-3">{{ dataError }}</v-alert>

        <!-- 图表视图 -->
        <v-card v-if="viewMode === 'chart'" class="mb-4">
          <v-card-text>
            <div v-if="chartList.length">
              <div
                v-for="(_, idx) in chartList"
                :key="idx"
                :ref="(el: any) => setChartRef(el as HTMLElement, idx)"
                class="chart-item"
              />
            </div>
            <v-empty-state v-else icon="mdi-chart-box-outline" title="暂无图表" />
          </v-card-text>
        </v-card>

        <!-- 工具栏 -->
        <div class="toolbar">
          <div class="d-flex flex-wrap align-center ga-2">
            <v-btn v-if="showAdd" color="primary" prepend-icon="mdi-plus" @click="openAdd">新增</v-btn>
            <v-btn
              v-if="showDelete && selectable"
              color="error"
              variant="tonal"
              prepend-icon="mdi-delete"
              :disabled="!selectedKeys.length"
              @click="handleBatchDelete"
            >
              批量删除
            </v-btn>
            <v-btn variant="outlined" prepend-icon="mdi-refresh" @click="refresh">刷新</v-btn>
            <v-btn variant="outlined" @click="toggleView">{{ viewMode === 'table' ? '图表' : '表格' }}</v-btn>
            <ColumnSetting
              v-if="allListFields.length"
              v-model="columnPrefs"
              :fields="allListFields"
              @change="onColumnPrefsChange"
            />
            <v-menu v-if="state.canDevelop" location="bottom start">
              <template #activator="{ props: menuProps }">
                <v-btn v-bind="menuProps" color="warning" variant="tonal" prepend-icon="mdi-flash" append-icon="mdi-chevron-down">高级</v-btn>
              </template>
              <v-list density="compact">
                <v-list-item v-for="act in developActions" :key="act.value" :title="act.label" @click="handleDevelop(act.value)" />
              </v-list>
            </v-menu>
          </div>
          <div class="d-flex flex-wrap align-center ga-2">
            <v-btn
              v-for="item in customToolbar"
              :key="item.name"
              :color="toolbarButtonColor(item)"
              variant="tonal"
              :disabled="item.requiresSelection && !selectedKeys.length"
              @click="runToolbarItem(item)"
            >
              {{ item.displayName || item.name }}
            </v-btn>
            <v-menu v-if="showExport" location="bottom end">
              <template #activator="{ props: menuProps }">
                <v-btn v-bind="menuProps" variant="outlined" prepend-icon="mdi-export" append-icon="mdi-chevron-down">导出</v-btn>
              </template>
              <v-list density="compact">
                <v-list-item v-for="format in exportFormats" :key="format.key" :title="format.label" @click="handleExport(format.key)" />
              </v-list>
            </v-menu>
            <v-btn v-if="showImport" variant="outlined" prepend-icon="mdi-upload" @click="chooseImport">导入</v-btn>
            <input ref="importInput" type="file" class="hidden-input" @change="onImportFile" />
            <input ref="actionInput" type="file" class="hidden-input" @change="onActionFile" />
          </div>
        </div>

        <!-- 数据表格 -->
        <v-data-table
          v-show="viewMode === 'table'"
          :headers="headers"
          :items="visibleRows"
          :loading="loading"
          :items-per-page="-1"
          item-value="__key"
          :show-select="selectable"
          v-model="selectedKeys"
          :sort-by="sortBy"
          hide-default-footer
          class="data-table"
          @update:sort-by="onSortBy"
          @dblclick:row="onRowDblclick"
        >
          <template v-for="field in displayFields" #[itemSlot(field.name)]="{ item }">
            <div class="cell-wrap">
              <span v-if="isFirstDisplayField(field)" :style="{ width: (item.__depth || 0) * 20 + 'px' }" class="tree-indent" />
              <v-btn
                v-if="isFirstDisplayField(field) && isTreeRow(item)"
                :icon="expanded.has(item.__key) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
                size="x-small"
                variant="text"
                class="tree-expand"
                title="展开/收起"
                @click.stop="toggleExpand(item)"
              />
              <CellValue :value="cellRender(field, item)" />
            </div>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex justify-end">
              <v-btn size="small" variant="text" @click="openDetail(item)">详情</v-btn>
              <v-btn v-if="showEdit" size="small" variant="text" class="action-edit" @click="openEdit(item)">编辑</v-btn>
              <v-btn v-if="showDelete && !isDeletedRow(item)" size="small" variant="text" color="error" @click="confirmDelete(item)">删除</v-btn>
              <v-btn v-else-if="isDeletedRow(item)" size="small" variant="text" @click="handleRestore(item)">恢复</v-btn>
            </div>
          </template>
          <template #bottom>
            <!-- 统计行 -->
            <div v-if="showFooter && statData" class="stat-row">
              <span class="stat-title">合计</span>
              <span v-for="field in displayFields" :key="field.name" class="stat-item">
                <template v-if="statValue(field) !== ''">{{ field.displayName || field.name }}：{{ statValue(field) }}</template>
              </span>
            </div>
            <!-- 分页：树形页面一次加载全部，不显示分页 -->
            <div v-if="!treeField" class="d-flex justify-end align-center pa-2 ga-3 flex-wrap">
              <span class="text-body-2">共 {{ pagination.total }} 条</span>
              <v-select
                v-model="pagination.pageSize"
                :items="pageSizeOptions"
                density="compact"
                variant="outlined"
                hide-details
                style="max-width: 110px"
                @update:model-value="onPageSizeChange"
              />
              <v-pagination
                v-model="pagination.current"
                :length="totalPages"
                density="compact"
                :total-visible="5"
                @update:model-value="onPageChange"
              />
            </div>
          </template>
        </v-data-table>
      </template>
    </template>

    <!-- 新增 / 编辑弹窗 -->
    <v-dialog v-model="formVisible" max-width="760" persistent scrollable>
      <v-card>
        <v-card-title>{{ isEdit ? '编辑' : '新增' }}</v-card-title>
        <v-card-text>
          <v-alert v-if="formError" type="error" variant="tonal" density="compact" class="mb-3">{{ formError }}</v-alert>
          <v-form>
            <template v-for="(group, index) in formGroups" :key="group.category">
              <v-divider v-if="formGroups.length > 1" class="my-3">
                <span class="text-body-2">{{ group.category }}</span>
              </v-divider>
              <v-row v-if="index >= 0" dense>
                <v-col v-for="field in group.fields" :key="field.name" :cols="12" :sm="isWideField(field) ? 12 : 6">
                  <div class="field-label">
                    {{ field.displayName || field.name }}
                    <span v-if="isRequired(field)" class="text-error">*</span>
                  </div>
                  <FieldInput
                    :field="field"
                    :value="formData[formKeyOf(field, formData)]"
                    :upload-type="typePath"
                    :record-id="isEdit ? formRecordId : undefined"
                    :parent-value="parentValueOf(field)"
                    @update:value="(v: any) => (formData[formKeyOf(field, formData)] = v)"
                  />
                  <div v-if="formErrors[field.name]" class="text-caption text-error mt-1">{{ formErrors[field.name] }}</div>
                  <div v-else-if="fieldHint(field)" class="field-description">{{ fieldHint(field) }}</div>
                </v-col>
              </v-row>
            </template>
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="formVisible = false">取消</v-btn>
          <v-btn color="primary" :loading="formLoading" class="form-submit" @click="submitForm">确定</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 详情弹窗 -->
    <v-dialog v-model="detailVisible" max-width="720" scrollable>
      <v-card>
        <v-card-title>详情</v-card-title>
        <v-card-text>
          <v-table density="compact">
            <tbody>
              <tr v-for="field in detailFields" :key="field.name">
                <td class="font-weight-bold detail-label">{{ field.displayName || field.name }}</td>
                <td>
                  <a
                    v-if="detailLink(field)"
                    :href="detailLink(field)!.href"
                    :target="detailLink(field)!.target"
                    rel="noopener noreferrer"
                  >{{ detailLink(field)!.text }}</a>
                  <span v-else class="detail-value">{{ formatFieldValue(field, rawFieldValue(detailData, field)) || '-' }}</span>
                </td>
              </tr>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="detailVisible = false">关闭</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 删除确认 -->
    <v-dialog v-model="deleteDialogVisible" max-width="380" persistent>
      <v-card>
        <v-card-title>确认删除</v-card-title>
        <v-card-text>确定要删除此记录吗？</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialogVisible = false">取消</v-btn>
          <v-btn color="error" @click="doDelete">删除</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 批量删除确认 -->
    <v-dialog v-model="batchDeleteVisible" max-width="380" persistent>
      <v-card>
        <v-card-title>批量删除</v-card-title>
        <v-card-text>确认删除选中的 {{ selectedKeys.length }} 条记录？</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="batchDeleteVisible = false">取消</v-btn>
          <v-btn color="error" @click="doBatchDelete">删除</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 通用操作确认（高级 / 自定义按钮） -->
    <v-dialog v-model="confirmVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ confirmTitle }}</v-card-title>
        <v-card-text>{{ confirmText }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmVisible = false">取消</v-btn>
          <v-btn :color="confirmDanger ? 'error' : 'primary'" :loading="confirmLoading" @click="runConfirm">确定</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, h, markRaw, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  EXPORT_FORMATS,
  getFieldValue,
  normalizeChartList,
  PageLogic,
  resolveColumnAlign,
  resolveColumnWidth,
  resolveModelKey,
  shouldDisposeCharts,
  toggleListView,
  type DataField,
  type PageState,
  type ToolbarItem,
} from '@newlifex/cube';
import * as echarts from 'echarts';
import cubeApi from '@/api';
import { useUserStore } from '@/stores/user';
import ColumnSetting from '@/components/ColumnSetting.vue';
import CellValue from '@/components/CellValue';
import FieldInput from '@/components/FieldInput.vue';
import SearchBar from '@/components/SearchBar.vue';
import { registerAiFillTarget } from '@/utils/aiFormBridge';
import { resetAiPageContext, setAiPageContext } from '@/utils/aiContext';
import {
  formatFieldValue,
  isColorField,
  isFileField,
  isIconField,
  isImageField,
  rawFieldValue,
  resolveFieldLink,
} from '@/utils/format';
import { buildSubmitData, formatFieldErrors, isFieldRequired, isFieldVisible, normalizeFieldValue, validateFields } from '@/utils/form';
import { resolveIconName } from '@/utils/icons';
import { readRowId } from '@/utils/modelField';
import { applyColumnPrefs, loadColumnPrefs, saveColumnPrefs, type ColumnPrefs } from '@/utils/prefs';
import { buildSearchParams } from '@/utils/search';
import { buildTreeRows, detectTreeField } from '@/utils/tree';
import { toast } from '@/utils/toast';

const route = useRoute();
const userStore = useUserStore();
const typePath = computed(() => '/' + ((route.params.type as string[]) || []).join('/'));

// ── 页面状态（PageLogic 驱动） ──
const state = reactive<PageState>({
  listFields: [],
  searchFields: [],
  addFields: [],
  editFields: [],
  detailFields: [],
  pkField: 'id',
  tableData: [],
  statData: null,
  pagination: { pageIndex: 1, pageSize: 20, totalCount: 0 },
  chartList: [],
  loading: false,
  formLoading: false,
  pageSetting: null,
  entity: null,
  toolbar: [],
  ui: {},
  preset: null,
  canAdd: true,
  canEdit: true,
  canDelete: true,
  canExport: true,
  canImport: true,
  canDevelop: false,
});

const logic = new PageLogic({
  api: cubeApi,
  update: (partial) => Object.assign(state, partial),
  menuPermissions: () => userStore.getMenuPermission(typePath.value),
  userPermission: () => userStore.userInfo?.permission,
  isSystemAdmin: () => !!userStore.userInfo?.isSystemAdmin,
});

// ── 元数据 ──
const initializing = ref(true);
const metaError = ref('');
const allListFields = ref<DataField[]>([]);
const columnPrefs = ref<ColumnPrefs>({ hidden: [], order: [] });
const treeField = ref<string | undefined>();

// ── 配置页 ──
const configMode = ref(false);
const configFields = ref<DataField[]>([]);
const configTitle = ref('');
const configData = reactive<Record<string, unknown>>({});
const configLoading = ref(false);
const configSaving = ref(false);
const configError = ref('');

// ── 表格 ──
const loading = computed(() => state.loading);
const dataError = ref('');
const selectedKeys = ref<(string | number)[]>([]);
const pagination = reactive({ current: 1, pageSize: 20, total: 0 });
const pageSizeOptions = [10, 20, 50, 100];
const viewMode = ref<'table' | 'chart'>('table');
const expanded = ref<Set<string>>(new Set());
const sortBy = ref<{ key: string; order: 'asc' | 'desc' }[]>([]);

// ── 搜索 ──
const searchForm = reactive<Record<string, unknown>>({});
const searchFields = computed<DataField[]>(() => state.searchFields.map((item) => item.field));
const showSearch = computed(() => state.pageSetting?.enableNavbar !== false);

// ── 表单 ──
const formVisible = ref(false);
const isEdit = ref(false);
const formLoading = computed(() => state.formLoading);
const formError = ref('');
const formData = reactive<Record<string, unknown>>({});
const formErrors = reactive<Record<string, string>>({});
const formRecordId = ref<string | number | undefined>();

const formFields = computed<DataField[]>(() => {
  const mappings = isEdit.value ? state.editFields : state.addFields;
  const fields = mappings.map((item) => item.field);
  return fields.length ? fields : [...state.addFields, ...state.editFields].map((item) => item.field);
});

const formGroups = computed(() => {
  const map = new Map<string, DataField[]>();
  for (const field of formFields.value) {
    if (!isFieldVisible(field, formData)) continue;
    const category = field.category || '基本信息';
    if (!map.has(category)) map.set(category, []);
    map.get(category)!.push(field);
  }
  return Array.from(map.entries()).map(([category, fields]) => ({ category, fields }));
});

// ── 详情 ──
const detailVisible = ref(false);
const detailData = reactive<Record<string, unknown>>({});
const detailFields = computed<DataField[]>(() => {
  const fields = state.detailFields.map((item) => item.field);
  return fields.length ? fields : allListFields.value;
});

// ── 图表 ──
const chartList = ref<unknown[]>([]);
const chartInstances = ref<any[]>([]);
let chartTimer: ReturnType<typeof setTimeout> | null = null;

// ── 权限 / 工具栏可见性 ──
const isReadOnly = computed(() => state.pageSetting?.isReadOnly === true);
const canAdd = computed(() => state.canAdd && !isReadOnly.value);
const canEdit = computed(() => state.canEdit && !isReadOnly.value);
const showAdd = computed(() => canAdd.value && state.pageSetting?.enableAdd !== false);
const showEdit = computed(() => canEdit.value);
const showDelete = computed(() => state.canDelete && !isReadOnly.value);
const showExport = computed(() => state.canExport && state.pageSetting?.enableToolbar !== false);
const showImport = computed(() => state.canImport && state.pageSetting?.enableToolbar !== false);
const showFooter = computed(() => state.pageSetting?.enableFooter !== false);
const selectable = computed(() => state.pageSetting?.enableSelect !== false);
const customToolbar = computed(() => (state.toolbar ?? []).filter((item) => item.kind !== 'custom'));
const exportFormats = EXPORT_FORMATS;
const developActions = [
  { label: '备份数据', value: 'Backup' },
  { label: '备份并导出', value: 'BackupAndExport' },
  { label: '还原备份', value: 'Restore' },
  { label: '清空数据表', value: 'Clear' },
];

/** 字段在模型里的读写键：映射字段落到关联键，并兼容 camelCase/PascalCase */
function formKeyOf(field: DataField, model: Record<string, unknown>): string {
  return resolveModelKey(field, model);
}

/** 宽字段（长文本、富文本、JSON 等）占满整行 */
function isWideField(field: DataField): boolean {
  const itemType = (field.itemType ?? '').toLowerCase();
  const widget = field.typeName ?? '';
  return (
    ['textarea', 'html', 'markdown', 'json', 'richtext', 'code'].includes(itemType) ||
    (widget === 'String' && (field.length ?? 0) >= 300)
  );
}

function isRequired(field: DataField): boolean {
  return isFieldRequired(field, formData);
}

/** 字段提示：后端把字段说明默认填成字段名，与上方标签重复时不再展示 */
function fieldHint(field: DataField): string {
  const text = (field.description ?? '').trim();
  if (!text) return '';
  const label = (field.displayName || field.name || '').trim();
  return text === label || text === (field.name ?? '').trim() ? '' : text;
}

function parentValueOf(field: DataField): unknown {
  if (!field.parentField) return undefined;
  const key = resolveModelKey({ name: field.parentField }, formData);
  return formData[key] ?? formData[field.parentField];
}

function columnPrefsPath(): string {
  const uid = userStore.userInfo?.id;
  return uid ? `${uid}:${typePath.value}` : typePath.value;
}

function installColumnPrefs() {
  columnPrefs.value = loadColumnPrefs(columnPrefsPath());
  allListFields.value = state.listFields.map((item) => item.field);
  const setting = state.pageSetting as { tree?: boolean } | null;
  treeField.value = setting?.tree ? detectTreeField(allListFields.value, state.pkField) : undefined;
  if (treeField.value) {
    pagination.current = 1;
    pagination.pageSize = 1000;
  }
}

const displayFields = computed(() => applyColumnPrefs(allListFields.value, columnPrefs.value).filter((field) => field.visible !== false));

function onColumnPrefsChange(prefs: ColumnPrefs) {
  columnPrefs.value = prefs;
  saveColumnPrefs(columnPrefsPath(), prefs);
}

// ── 表格列 ──
/** Vuetify 3 的列对齐取 start/center/end，与统一规范的 left/center/right 互转 */
function vuetifyAlign(align: 'left' | 'center' | 'right'): 'start' | 'center' | 'end' {
  if (align === 'right') return 'end';
  if (align === 'center') return 'center';
  return 'start';
}

const headers = computed(() => {
  const cols = displayFields.value.map((field) => ({
    title: field.header || field.displayName || field.name,
    key: field.name,
    sortable: !treeField.value,
    width: resolveColumnWidth(field),
    align: vuetifyAlign(resolveColumnAlign(field)),
    nowrap: true,
  }));
  cols.push({ title: '操作', key: 'actions', sortable: false, width: 200, align: 'end', nowrap: true } as any);
  return cols;
});

const tableItems = computed(() =>
  (state.tableData ?? []).map((row: Record<string, unknown>) => {
    const id = readRowId(row);
    const out: Record<string, unknown> = { ...row, __key: id == null ? JSON.stringify(row) : String(id), id };
    // 字段名大小写兼容：补齐 PascalCase 键，供表格排序与默认单元格渲染取值
    for (const field of allListFields.value) {
      if (!(field.name in out)) out[field.name] = getFieldValue(row, field.name);
    }
    return out;
  }),
);

/** 树形行（含层级缩进），无树字段时直接使用扁平行 */
const treeRows = computed(() => {
  if (!treeField.value) return tableItems.value;
  const roots = buildTreeRows(tableItems.value, state.pkField, treeField.value);
  const out: Record<string, any>[] = [];
  const walk = (nodes: Record<string, any>[], depth: number) => {
    for (const node of nodes) {
      out.push({ ...node, __depth: depth });
      const key = String(node.__key ?? '');
      const children = (node as { children?: Record<string, any>[] }).children;
      if (children?.length && expanded.value.has(key)) walk(children, depth + 1);
    }
  };
  walk(roots, 0);
  return out;
});

const visibleRows = computed(() => treeRows.value);

const totalPages = computed(() => Math.ceil(pagination.total / pagination.pageSize) || 1);
const statData = computed(() => state.statData);

function isFirstDisplayField(field: DataField): boolean {
  return displayFields.value.length > 0 && displayFields.value[0].name === field.name;
}

/** Vuetify 单元格插槽名：item.{header.key} */
function itemSlot(name: string): string {
  return `item.${name}`;
}

function isTreeRow(item: Record<string, any>): boolean {
  return !!treeField.value && Array.isArray(item.children) && item.children.length > 0;
}

function toggleExpand(item: Record<string, any>) {
  const key = String(item.__key ?? '');
  const next = new Set(expanded.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expanded.value = next;
}

// ── 单元格渲染 ──
function cellRender(field: DataField, record: Record<string, unknown>) {
  const value = rawFieldValue(record, field);
  const link = resolveFieldLink(field, record);
  if (link) {
    if (field.dataAction) {
      return h(
        'a',
        {
          class: 'cell-link',
          href: link.href,
          onClick: (event: Event) => {
            event.preventDefault();
            void runDataAction(field, record);
          },
        },
        link.text || link.href,
      );
    }
    return h(
      'a',
      { class: 'cell-link', href: link.href, target: link.target, rel: link.target === '_blank' ? 'noopener noreferrer' : undefined },
      link.text || link.href,
    );
  }

  if (isImageField(field) && value) {
    return h('img', { class: 'cell-image', src: String(value), alt: '' });
  }
  if (isFileField(field) && value) {
    return h('a', { class: 'cell-link', href: String(value), target: '_blank', rel: 'noopener noreferrer' }, '下载');
  }
  if (isColorField(field) && value) {
    return h('span', { class: 'cell-color-wrap' }, [
      h('span', { class: 'cell-color', style: { background: String(value) } }),
      h('span', String(value)),
    ]);
  }
  if (isIconField(field) && value) {
    const name = resolveIconName(String(value));
    return h('span', { class: 'cell-icon' }, [h('i', { class: ['mdi', name] }), h('span', String(value))]);
  }
  const text = formatFieldValue(field, value);
  return h('span', text);
}

// ── 数据加载 ──
async function loadMeta() {
  initializing.value = true;
  metaError.value = '';
  configMode.value = false;
  try {
    const page = await cubeApi.page.getPage(typePath.value);
    const meta = (page.data ?? {}) as Record<string, any>;
    const rawAdd = meta.addForm ?? meta.fields?.form?.addForm;
    const rawEdit = meta.editForm ?? meta.fields?.form?.editForm;
    const isConfig = !Array.isArray(meta.list) && !!(rawEdit?.length || rawAdd?.length);

    if (isConfig) {
      configMode.value = true;
      configFields.value = rawEdit?.length ? rawEdit : rawAdd ?? [];
      configTitle.value = meta.entity?.displayName || meta.entity?.name || '系统配置';
      // 配置页没有 pageSetting，用菜单权限位判断是否可编辑（无任何权限配置时默认允许）
      const perms = userStore.getMenuPermission(typePath.value);
      const isSystem = !!userStore.userInfo?.isSystemAdmin;
      state.canEdit = isSystem || Object.keys(perms).length === 0 || '4' in perms;
      setAiPageContext({ page: 'form', mode: 'edit', id: 0, query: {} });
      await loadConfigData();
      return;
    }
    if (!Array.isArray(meta.list)) {
      metaError.value = '页面元数据不完整，当前皮肤暂不支持该页面';
      return;
    }

    // 权限位依赖用户信息（isSystemAdmin / permission），先确保已加载，避免首次进入页面时按钮被误隐藏
    if (!userStore.userInfo) {
      try {
        await userStore.fetchUserInfo();
      } catch {
        /* 未登录时由路由守卫处理 */
      }
    }

    await logic.loadFields(typePath.value);
    installColumnPrefs();
    await loadChartData();
    await loadData();
  } catch (ex) {
    metaError.value = ex instanceof Error ? `页面元数据加载失败：${ex.message}` : '页面元数据加载失败，当前皮肤可能暂不支持该页面';
  } finally {
    initializing.value = false;
  }
}

async function loadData() {
  dataError.value = '';
  selectedKeys.value = [];
  try {
    logic.setPagination(pagination.current, pagination.pageSize);
    const params = buildSearchParams(searchFields.value, searchForm);
    // 排序字段不属于搜索项元数据，需单独透传
    if (searchForm.sort) params.sort = searchForm.sort;
    if (typeof searchForm.desc === 'boolean') params.desc = searchForm.desc;
    await logic.loadData(typePath.value, params);
    pagination.total = state.pagination.totalCount;
    // 树形页面保留层级展开状态；非树形页面数据变化后收起无关键
  } catch (ex: any) {
    state.tableData = [];
    state.statData = null;
    const status = ex?.response?.status;
    dataError.value = status === 403 ? '没有查看权限' : ex?.message || '数据加载失败';
  } finally {
    // 查询条件随数据刷新同步给 AI 助手，发送对话时编码为后端 _query
    setAiPageContext({ query: currentQuery() });
  }
}

async function loadChartData() {
  try {
    chartList.value = normalizeChartList(await logic.loadChart(typePath.value));
  } catch {
    chartList.value = [];
  }
}

// ── 配置页 ──
async function loadConfigData() {
  configLoading.value = true;
  configError.value = '';
  try {
    const res = await cubeApi.page.getList(typePath.value, {});
    const data = (res.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : {}) as Record<string, unknown>;
    Object.keys(configData).forEach((key) => delete configData[key]);
    for (const field of configFields.value) {
      const sourceKey = resolveModelKey(field, data);
      if (sourceKey in data) configData[formKeyOf(field, configData)] = data[sourceKey];
    }
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : '配置加载失败';
  } finally {
    configLoading.value = false;
  }
}

async function saveConfig() {
  configSaving.value = true;
  configError.value = '';
  try {
    // 配置页保存同样按映射键提交
    const data: Record<string, unknown> = {};
    for (const field of configFields.value) {
      const key = formKeyOf(field, configData);
      if (key in configData) data[field.mapField || field.name] = normalizeFieldValue(field, configData[key]);
    }
    await cubeApi.client.put(typePath.value, data);
    toast.success('保存成功');
    await loadConfigData();
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : '保存失败';
  } finally {
    configSaving.value = false;
  }
}

// ── 搜索 / 分页 ──
function handleSearch() {
  pagination.current = 1;
  void loadData();
}

function handleReset() {
  Object.keys(searchForm).forEach((key) => delete searchForm[key]);
  sortBy.value = [];
  pagination.current = 1;
  void loadData();
}

/** 服务端排序：表头点击后回写 sort/desc 并重新查询 */
function onSortBy(value: { key: string; order: 'asc' | 'desc' }[]) {
  sortBy.value = value ?? [];
  const first = sortBy.value[0];
  delete searchForm.sort;
  delete searchForm.desc;
  if (first?.key) {
    searchForm.sort = first.key;
    searchForm.desc = first.order === 'desc';
  }
  pagination.current = 1;
  void loadData();
}

function onPageChange(page: number) {
  pagination.current = page;
  void loadData();
}

function onPageSizeChange(size: number) {
  pagination.pageSize = Number(size) || 20;
  pagination.current = 1;
  void loadData();
}

function refresh() {
  void loadData();
}

function toggleView() {
  viewMode.value = toggleListView(viewMode.value);
}

watch(viewMode, (mode) => {
  if (!shouldDisposeCharts(mode)) return;
  for (const instance of chartInstances.value) instance?.dispose();
  chartInstances.value = [];
});

function setChartRef(el: HTMLElement | null, idx: number) {
  if (!el) return;
  if (chartTimer) clearTimeout(chartTimer);
  chartTimer = setTimeout(() => {
    if (chartInstances.value[idx]) chartInstances.value[idx].dispose();
    const instance = markRaw(echarts.init(el));
    const option = chartList.value[idx] as { option?: unknown } | undefined;
    instance.setOption((option?.option ?? option ?? {}) as any);
    chartInstances.value[idx] = instance;
    chartTimer = null;
  }, 0);
}

function onChartResize() {
  for (const instance of chartInstances.value) instance?.resize();
}

// ── 新增 / 编辑 ──
function clearForm() {
  Object.keys(formData).forEach((key) => delete formData[key]);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  formError.value = '';
  formRecordId.value = undefined;
}

function toFormValue(field: DataField, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  const type = (field.typeName ?? '').toLowerCase();
  if (type === 'datetime' || type === 'datetimeoffset') return formatDateTimeValue(value, true);
  if (type === 'date') return formatDateTimeValue(value, false);
  return value;
}

function formatDateTimeValue(value: unknown, withTime: boolean): string {
  const text = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (!match) return text;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  return withTime ? `${date} ${match[4] ?? '00'}:${match[5] ?? '00'}:${match[6] ?? '00'}` : date;
}

function openAdd() {
  isEdit.value = false;
  clearForm();
  formVisible.value = true;
  setAiPageContext({ page: 'form', mode: 'add', id: 0, query: currentQuery() });
}

function openEdit(row: Record<string, unknown>) {
  isEdit.value = true;
  clearForm();
  const id = readRowId(row);
  formRecordId.value = id;
  for (const field of formFields.value) {
    const sourceKey = resolveModelKey(field, row);
    const value = field.mapField ? row[sourceKey] ?? row[field.name] : row[sourceKey];
    if (value !== undefined) formData[formKeyOf(field, formData)] = toFormValue(field, value);
  }
  if (id != null) {
    const pkKey = resolveModelKey({ name: state.pkField }, formData);
    formData[pkKey] = id;
  }
  formVisible.value = true;
  setAiPageContext({ page: 'form', mode: 'edit', id: id ?? 0, query: currentQuery() });
}

/** AI 填表：把 fill_form 生成的字段值写入当前表单；列表页收到时自动打开新增弹窗 */
function applyAiValues(values: Record<string, unknown>): boolean {
  if (configMode.value) {
    for (const [name, value] of Object.entries(values)) {
      const field = configFields.value.find((item) => item.name.toLowerCase() === name.toLowerCase());
      if (field) configData[formKeyOf(field, configData)] = value;
    }
    return true;
  }

  // 列表页直接触发填表时，先打开新增弹窗再回填
  if (!formVisible.value) {
    if (!showAdd.value) return false;
    openAdd();
  }

  for (const [name, value] of Object.entries(values)) {
    const field = formFields.value.find(
      (item) => item.name.toLowerCase() === name.toLowerCase() || (item.mapField || '').toLowerCase() === name.toLowerCase(),
    );
    if (field) formData[formKeyOf(field, formData)] = toFormValue(field, value);
    else formData[name] = value;
  }
  return true;
}

async function submitForm() {
  formError.value = '';
  const errors = validateFields(formFields.value, formData);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  if (errors.length) {
    for (const item of errors) formErrors[item.field] = item.message;
    formError.value = formatFieldErrors(errors);
    toast.warning(formError.value);
    return;
  }

  try {
    const data = buildSubmitData(formFields.value, formData, state.pkField, isEdit.value);
    if (isEdit.value) await logic.update_(typePath.value, data);
    else await logic.add(typePath.value, data);
    toast.success(isEdit.value ? '编辑成功' : '新增成功');
    formVisible.value = false;
    await loadData();
  } catch (ex: any) {
    const fieldErrors = ex?.fieldErrors as Array<{ field: string; message: string }> | undefined;
    if (Array.isArray(fieldErrors)) for (const item of fieldErrors) formErrors[item.field] = item.message;
    formError.value = ex instanceof Error ? ex.message : '操作失败';
    toast.error(formError.value);
  }
}

// ── 详情 ──
async function openDetail(row: Record<string, unknown>) {
  Object.keys(detailData).forEach((key) => delete detailData[key]);
  Object.assign(detailData, row);
  detailVisible.value = true;
  const id = readRowId(row);
  setAiPageContext({ page: 'detail', mode: 'edit', id: id ?? 0, query: currentQuery() });
  if (id == null) return;
  try {
    const detail = await logic.getDetail<Record<string, unknown>>(typePath.value, id);
    if (detail && typeof detail === 'object') Object.assign(detailData, detail);
  } catch {
    // 详情接口失败时保留行数据
  }
}

function detailLink(field: DataField) {
  return resolveFieldLink(field, detailData);
}

// ── 删除 / 恢复 ──
const softDeleteField = computed(() =>
  allListFields.value.find((field) => ['deleted', 'isdeleted'].includes((field.name ?? '').toLowerCase()))?.name,
);

function isDeletedRow(row: Record<string, unknown>): boolean {
  const name = softDeleteField.value;
  if (!name) return false;
  const value = rawFieldValue(row, { name } as DataField);
  return value === true || value === 1 || value === '1' || value === 'True' || value === 'true';
}

const deleteDialogVisible = ref(false);
const deleteTarget = ref<Record<string, unknown> | null>(null);

function confirmDelete(row: Record<string, unknown>) {
  deleteTarget.value = row;
  deleteDialogVisible.value = true;
}

async function doDelete() {
  const id = deleteTarget.value ? readRowId(deleteTarget.value) : undefined;
  if (id == null) return;
  try {
    await logic.remove(typePath.value, id);
    toast.success('删除成功');
    deleteDialogVisible.value = false;
    deleteTarget.value = null;
    await loadData();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '删除失败');
  }
}

async function handleRestore(row: Record<string, unknown>) {
  const id = readRowId(row);
  if (id == null) return;
  try {
    await logic.restore(typePath.value, id);
    toast.success('恢复成功');
    await loadData();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '恢复失败');
  }
}

const batchDeleteVisible = ref(false);

function handleBatchDelete() {
  if (!selectedKeys.value.length) return;
  batchDeleteVisible.value = true;
}

async function doBatchDelete() {
  try {
    await logic.deleteSelect(typePath.value, selectedKeys.value);
    toast.success('批量删除成功');
    batchDeleteVisible.value = false;
    selectedKeys.value = [];
    await loadData();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '批量删除失败');
  }
}

// ── 导出 / 导入 ──
function handleExport(format: string) {
  if (!format) return;
  window.open(logic.getExportUrl(typePath.value, format), '_blank');
}

const importInput = ref<HTMLInputElement | null>(null);
const actionInput = ref<HTMLInputElement | null>(null);

function chooseImport() {
  importInput.value?.click();
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const res = await logic.importFile(typePath.value, file);
    toast.success(res.message || '导入成功');
    await loadData();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '导入失败');
  }
}

// ── 自定义工具栏 ──
function toolbarButtonColor(item: ToolbarItem): string | undefined {
  const type = (item.type ?? '').toLowerCase();
  if (type === 'primary') return 'primary';
  if (type === 'success') return 'success';
  if (type === 'warning') return 'warning';
  if (type === 'danger') return 'error';
  return undefined;
}

function currentQuery(): Record<string, unknown> {
  return buildSearchParams(searchFields.value, searchForm);
}

function withSelectedParams(item: ToolbarItem): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const name of item.include ?? []) {
    if (name.toLowerCase() === 'keys') {
      // 后端约定：keys 为选中行主键的逗号串
      params.keys = selectedKeys.value.join(',');
    } else {
      params[name] = (searchForm as Record<string, unknown>)[name] ?? currentQuery()[name];
    }
  }
  return params;
}

function runDataAction(field: DataField, record: Record<string, unknown>) {
  const id = readRowId(record);
  const action = field.dataAction ?? '';
  if (!action) return;
  const params = id == null ? {} : { id };
  return cubeApi.client
    .request({ url: `${typePath.value}/${action}`, method: 'POST', params })
    .then(() => {
      toast.success('操作成功');
      return loadData();
    })
    .catch((ex) => toast.error(ex instanceof Error ? ex.message : '操作失败'));
}

// ── 通用确认 ──
const confirmVisible = ref(false);
const confirmTitle = ref('');
const confirmText = ref('');
const confirmDanger = ref(false);
const confirmLoading = ref(false);
let confirmAction: (() => unknown) | null = null;

function askConfirm(title: string, text: string, action: () => unknown, danger = false) {
  confirmTitle.value = title;
  confirmText.value = text;
  confirmAction = action;
  confirmDanger.value = danger;
  confirmVisible.value = true;
}

async function runConfirm() {
  if (!confirmAction) return;
  confirmLoading.value = true;
  try {
    await confirmAction();
    confirmVisible.value = false;
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '操作失败');
  } finally {
    confirmLoading.value = false;
  }
}

const pendingAction = ref<ToolbarItem | null>(null);

function runToolbarItem(item: ToolbarItem) {
  if (item.requiresSelection && !selectedKeys.value.length) {
    toast.warning('请先选择数据');
    return;
  }
  const exec = async () => {
    if (item.kind === 'link') {
      const url = item.url ?? '';
      const query = item.appendQuery ? new URLSearchParams(currentQuery() as any).toString() : '';
      const target = url + (query ? (url.includes('?') ? '&' : '?') + query : '');
      window.open(target, item.target || '_self');
      return;
    }
    if (item.kind === 'upload') {
      pendingAction.value = item;
      actionInput.value?.click();
      return;
    }
    const params = withSelectedParams(item);
    const method = (item.method || 'GET').toUpperCase();
    await cubeApi.client.request({
      url: `${typePath.value}/${item.action}`,
      method,
      params: method === 'GET' ? params : undefined,
      data: method === 'GET' ? undefined : params,
    });
    toast.success('操作成功');
    await loadData();
  };

  if (item.confirm) askConfirm(item.displayName || item.name, item.confirm, exec);
  else void exec();
}

async function onActionFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  const item = pendingAction.value;
  pendingAction.value = null;
  if (!file || !item) return;
  const form = new FormData();
  form.append('file', file);
  try {
    await cubeApi.client.request({
      url: `${typePath.value}/${item.action}`,
      method: 'POST',
      data: form,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    toast.success('上传成功');
    await loadData();
  } catch (ex) {
    toast.error(ex instanceof Error ? ex.message : '上传失败');
  }
}

// ── 高级（开发模式 + 系统管理员） ──
function handleDevelop(action: string) {
  const labels: Record<string, string> = {
    Backup: '备份数据',
    BackupAndExport: '备份并导出',
    Restore: '还原备份',
    Clear: '清空数据表',
  };
  const label = labels[action] ?? action;
  const text = action === 'Clear' ? '将清空当前实体全部数据，且不可恢复，确认继续？' : `确认执行「${label}」？`;
  askConfirm(
    label,
    text,
    async () => {
      const res = await cubeApi.client.get(`${typePath.value}/Develop`, { params: { act: action } });
      toast.success((res.data as { message?: string } | null)?.message || '操作成功');
      if (action !== 'Backup') await loadData();
    },
    action === 'Clear',
  );
}

function onRowDblclick(_event: MouseEvent, ctx: { item: Record<string, unknown> }) {
  if (state.pageSetting?.enableTableDoubleClick === false) return;
  if (canEdit.value) openEdit(ctx.item);
  else void openDetail(ctx.item);
}

function statValue(field: DataField): string {
  if (!statData.value) return '';
  const value = rawFieldValue(statData.value, field);
  if (value === null || value === undefined || value === '') return '';
  return formatFieldValue(field, value);
}

// ── AI 助手上下文与填表桥接 ──
let unregisterAiFill: (() => void) | null = null;

// AI 填表目标常驻注册：表单弹窗打开时直接回填；列表页收到时自动打开新增弹窗
watch([formVisible, detailVisible], ([form, detail]) => {
  if (!form && !detail && !configMode.value) setAiPageContext({ page: 'list', mode: 'add', id: 0, query: currentQuery() });
});

// ── 生命周期 ──
watch(typePath, () => {
  pagination.current = 1;
  Object.keys(searchForm).forEach((key) => delete searchForm[key]);
  state.listFields = [];
  state.searchFields = [];
  state.addFields = [];
  state.editFields = [];
  state.detailFields = [];
  state.tableData = [];
  allListFields.value = [];
  expanded.value = new Set();
  sortBy.value = [];
  selectedKeys.value = [];
  viewMode.value = 'table';
  resetAiPageContext();
  void loadMeta();
});

onMounted(() => {
  unregisterAiFill = registerAiFillTarget(applyAiValues);
  void loadMeta();
  window.addEventListener('resize', onChartResize);
});

onBeforeUnmount(() => {
  unregisterAiFill?.();
  resetAiPageContext();
  window.removeEventListener('resize', onChartResize);
  if (chartTimer) clearTimeout(chartTimer);
  for (const instance of chartInstances.value) instance?.dispose();
});
</script>

<style scoped>
.dynamic-page {
  padding-bottom: 16px;
}
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.chart-item {
  width: 100%;
  height: 400px;
}
.stat-row {
  padding: 8px 16px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}
.stat-title {
  font-weight: 600;
  margin-right: 8px;
}
.stat-item {
  margin-right: 16px;
  font-size: 13px;
}
.field-label {
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), 0.7);
  margin-bottom: 4px;
}
.field-description {
  margin-top: 2px;
  font-size: 12px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  line-height: 1.4;
}
.detail-label {
  width: 180px;
}
.detail-value {
  white-space: pre-wrap;
  word-break: break-all;
}
.hidden-input {
  display: none;
}
.cell-wrap {
  display: flex;
  align-items: center;
  min-height: 32px;
  gap: 4px;
}
/* 长文本（如带参数的网址）截断显示，避免整张表格被单列撑破 */
.cell-wrap > :deep(a),
.cell-wrap > :deep(span) {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tree-indent {
  flex: 0 0 auto;
  display: inline-block;
}
.cell-image {
  max-width: 64px;
  max-height: 40px;
  border-radius: 4px;
}
.cell-color-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.cell-color {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  border: 1px solid rgba(0, 0, 0, 0.24);
}
.cell-icon {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
:deep(.v-data-table__td) {
  white-space: nowrap;
}
</style>
