<template>
  <div class="dynamic-page">
    <v-skeleton-loader v-if="initializing" type="article, table" />

    <!-- 成员页路由租户与请求头冲突：失败关闭，不发请求、不展示任何旧数据 -->
    <v-empty-state
      v-else-if="scopeConflict"
      icon="mdi-shield-alert-outline"
      :title="t('租户上下文冲突')"
      :text="scopeConflict"
    >
      <template #actions>
        <v-btn variant="outlined" prepend-icon="mdi-refresh" @click="retryAfterScopeConflict">{{ t('刷新') }}</v-btn>
      </template>
    </v-empty-state>

    <!-- 元数据不可用：友好降级，避免白屏 -->
    <v-empty-state v-else-if="metaError" icon="mdi-alert-circle-outline" :title="t('页面暂不支持')" :text="metaError" />

    <template v-else>
      <!-- 配置页：ConfigController，无列表，仅字段表单 -->
      <v-card v-if="configMode">
        <v-card-title>{{ configTitle }}</v-card-title>
        <v-card-subtitle v-if="isConfigCenterPath">
          <ConfigNav />
        </v-card-subtitle>
        <v-card-text>
          <v-alert v-if="configError" type="error" variant="tonal" density="compact" class="mb-3">{{ configError }}</v-alert>
          <v-form>
            <v-row density="compact">
              <v-col v-for="field in configFields" :key="field.name" :cols="12" :sm="isWideField(field) ? 12 : 6">
                <div class="field-label">{{ field.displayName || field.name }}</div>
                <FieldInput
                  :field="field"
                  :value="configData[formKeyOf(field, configData)]"
                  :initial-value="configBaseline[formKeyOf(field, configData)]"
                  :initial-label="configLabels[field.name]"
                  :disabled="!state.canEdit"
                  :upload-type="typePath"
                  @update:value="(v: any) => (configData[formKeyOf(field, configData)] = v)"
                />
                <div v-if="fieldHint(field)" class="field-description">{{ fieldHint(field) }}</div>
              </v-col>
          </v-row>
          </v-form>
          <div v-if="state.canEdit" class="d-flex ga-2 mt-4">
            <v-btn color="primary" :loading="configSaving" @click="saveConfig">{{ t('保存') }}</v-btn>
            <v-btn variant="outlined" :loading="configLoading" @click="loadConfigData">{{ t('重置') }}</v-btn>
          </div>
          <v-alert v-else type="info" variant="tonal" density="compact" class="mt-4">{{ t('当前账号没有修改权限') }}</v-alert>
        </v-card-text>
      </v-card>

      <!-- 自定义页面渲染器（C-13）：后端 ui.view 命中已注册组件时整页替换 -->
      <component v-else-if="pageRenderer" :is="pageRenderer" :page="typePath" :props="state.ui?.props ?? {}" />

      <template v-else>
        <!-- 列表页头（C-01）：左侧当前菜单名，右侧菜单描述（/Cube/MenuTree 的 remark） -->
        <header v-if="pageHeader" class="page-head">
          <h1 class="cube-page-title page-head__title" :title="pageHeader.title">{{ pageHeader.title }}</h1>
          <p v-if="pageHeader.remark" class="cube-caption page-head__remark" :title="pageHeader.remark">{{ pageHeader.remark }}</p>
        </header>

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
            <div v-if="chartList.length && !chartLoading">
              <div
                v-for="(_, idx) in chartList"
                :key="idx"
                :ref="(el: any) => setChartRef(el as HTMLElement, idx)"
                class="chart-item"
              />
            </div>
            <div v-else-if="chartLoading" class="chart-loading">
              <v-progress-circular indeterminate color="primary" />
              <span>{{ t('图表加载中…') }}</span>
            </div>
            <v-empty-state v-else icon="mdi-chart-box-outline" :title="t('暂无图表')" />
          </v-card-text>
        </v-card>

        <!-- 工具栏 -->
        <div class="toolbar">
          <div class="d-flex flex-wrap align-center ga-2">
            <v-btn v-if="showAdd" color="primary" prepend-icon="mdi-plus" @click="openAdd">{{ t('新增') }}</v-btn>
            <v-btn
              v-if="showDelete && selectable"
              color="error"
              variant="tonal"
              prepend-icon="mdi-delete"
              :disabled="!selectedKeys.length"
              @click="handleBatchDelete"
            >
              {{ t('批量删除') }}
            </v-btn>
            <v-btn
              v-if="showDelete"
              color="error"
              variant="text"
              prepend-icon="mdi-delete-sweep"
              :disabled="!canDeleteAll"
              :title="canDeleteAll ? '' : t('请先设置至少一个查询条件')"
              @click="handleDeleteAll"
            >
              <span class="d-none d-sm-inline">{{ t('删除全部') }}</span>
            </v-btn>
            <v-btn variant="outlined" prepend-icon="mdi-refresh" @click="refresh">{{ t('刷新') }}</v-btn>
            <v-btn v-if="chartAvailable" variant="outlined" prepend-icon="mdi-chart-box-outline" @click="toggleView">
              {{ viewMode === 'table' ? t('图表') : t('表格') }}
            </v-btn>
            <v-chip v-if="auditMode" size="small" variant="tonal" prepend-icon="mdi-clipboard-text-clock-outline">
              {{ t('审计视图') }}
            </v-chip>
            <ColumnSetting
              v-if="allListFields.length"
              v-model="columnPrefs"
              :fields="allListFields"
              @change="onColumnPrefsChange"
            />
            <v-menu v-if="hasAdvancedActions" location="bottom start">
              <template #activator="{ props: menuProps }">
                <v-btn v-bind="menuProps" color="warning" variant="tonal" prepend-icon="mdi-flash" append-icon="mdi-chevron-down">{{ t('高级') }}</v-btn>
              </template>
              <v-list density="compact" min-width="200" class="advanced-list">
                <template v-if="showExport">
                  <v-list-subheader>{{ t('导出') }}</v-list-subheader>
                  <v-list-item
                    v-for="format in exportFormats"
                    :key="format.key"
                    :title="format.label"
                    prepend-icon="mdi-download"
                    @click="handleExport(format.key)"
                  />
                </template>
                <template v-if="showImport">
                  <v-divider v-if="showExport" class="my-1" />
                  <v-list-item prepend-icon="mdi-upload" :title="t('导入')" @click="chooseImport" />
                </template>
                <template v-if="state.canDevelop">
                  <v-divider v-if="showExport || showImport" class="my-1" />
                  <v-list-subheader>{{ t('开发工具') }}</v-list-subheader>
                  <v-list-item
                    v-for="act in developActions"
                    :key="act.value"
                    :title="act.label"
                    prepend-icon="mdi-flash-outline"
                    @click="handleDevelop(act.value)"
                  />
                </template>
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
            <input ref="importInput" type="file" class="hidden-input" @change="onImportFile" />
            <input ref="actionInput" type="file" class="hidden-input" @change="onActionFile" />
          </div>
        </div>

        <!-- 批量操作条（C-10） -->
        <div v-if="selectedKeys.length" class="batch-bar">
          <v-chip color="primary" variant="tonal" size="small">{{ t('已选择 {count} 项', { count: selectedKeys.length }) }}</v-chip>
          <v-btn size="small" color="error" variant="tonal" prepend-icon="mdi-delete" @click="handleBatchDelete">{{ t('批量删除') }}</v-btn>
          <template v-if="enableField && showEdit">
            <v-btn size="small" variant="tonal" color="success" prepend-icon="mdi-toggle-switch" :loading="batchPending === 'enable'" :disabled="batchPending !== null" @click="batchSetEnable(true)">
              {{ t('批量启用') }}
            </v-btn>
            <v-btn size="small" variant="tonal" prepend-icon="mdi-toggle-switch-off" :loading="batchPending === 'disable'" :disabled="batchPending !== null" @click="batchSetEnable(false)">
              {{ t('批量停用') }}
            </v-btn>
          </template>
          <v-btn
            v-for="item in batchToolbar"
            :key="item.name"
            size="small"
            variant="tonal"
            :color="toolbarButtonColor(item)"
            @click="runToolbarItem(item)"
          >
            {{ item.displayName || item.name }}
          </v-btn>
          <v-btn size="small" variant="text" @click="selectedKeys = []">{{ t('取消选择') }}</v-btn>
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
          :row-props="rowProps"
          hide-default-footer
          class="data-table cube-scroll"
          @update:sort-by="onSortBy"
          @dblclick:row="onRowDblclick"
        >
          <template v-for="field in displayFields" #[itemSlot(field.name)]="{ item }">
            <div class="cell-wrap" :class="cellClass(field, item)">
              <span v-if="isFirstDisplayField(field)" :style="{ width: (item.__depth || 0) * 20 + 'px' }" class="tree-indent" />
              <v-btn
                v-if="isFirstDisplayField(field) && isTreeRow(item)"
                :icon="expanded.has(item.__key) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
                size="x-small"
                variant="text"
                class="tree-expand"
                :title="t('展开/收起')"
                @click.stop="toggleExpand(item)"
              />
              <span
                class="cell-content"
                :class="truncateClass(field)"
                :style="cellClamp(field)"
                :title="cellTitle(field, item)"
              >
                <CellValue :value="cellRender(field, item)" />
              </span>
            </div>
          </template>
          <template #item.actions="{ item }">
            <div class="d-flex justify-end">
              <v-btn
                v-if="isUserList"
                size="small"
                variant="text"
                class="action-user-detail"
                :to="userDetailPath(item)"
                @click.stop
              >
                {{ t('用户详情') }}
              </v-btn>
              <v-btn size="small" variant="text" @click="openDetail(item)">{{ t('详情') }}</v-btn>
              <v-btn v-if="showEdit" size="small" variant="text" class="action-edit" @click="openEdit(item)">{{ t('编辑') }}</v-btn>
              <v-btn v-if="showDelete && !isDeletedRow(item)" size="small" variant="text" color="error" @click="confirmDelete(item)">{{ t('删除') }}</v-btn>
              <v-btn v-else-if="isDeletedRow(item)" size="small" variant="text" @click="handleRestore(item)">{{ t('恢复') }}</v-btn>
            </div>
          </template>
          <template #no-data>
            <v-empty-state icon="mdi-table-off" :title="t('暂无数据')" :text="dataError || ''">
              <template #actions>
                <v-btn variant="tonal" prepend-icon="mdi-refresh" :loading="loading" @click="refresh">{{ t('刷新') }}</v-btn>
              </template>
            </v-empty-state>
          </template>
          <template #bottom>
            <!-- 统计行（C-11）：与列同序，数值列右对齐并沿用列格式化 -->            <div v-if="showFooter && statData" class="stat-row">
              <span class="stat-title">{{ t('合计') }}</span>
              <span
                v-for="(field, index) in orderedDisplayFields"
                :key="field.name"
                class="stat-item"
                :class="{ 'stat-item--num': isNumericField(field), 'stat-item--first': index === 0 }"
              >
                <template v-if="statValue(field) !== ''">
                  <span v-if="index === 0" class="stat-total">{{ statValue(field) }}</span>
                  <template v-else>{{ field.displayName || field.name }}：{{ statValue(field) }}</template>
                </template>
              </span>
            </div>
            <!-- 分页：树形页面一次加载全部，不显示分页 -->
            <div v-if="!treeField" class="d-flex justify-end align-center pa-2 ga-3 flex-wrap">
              <span class="text-body-medium">{{ t('共 {n} 条', { n: pagination.total }) }}</span>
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

    <!-- 新增 / 编辑弹窗：宽屏三列栅格 + 底部固定操作栏（D-01） -->
    <v-dialog v-model="formVisible" content-class="form-dialog" persistent scrollable>
      <v-card class="form-dialog-card">
        <v-card-title>{{ isEdit ? t('编辑') : t('新增') }}</v-card-title>
        <v-card-text class="form-dialog-body">
          <v-alert v-if="formError" type="error" variant="tonal" density="compact" class="mb-3">{{ formError }}</v-alert>
          <v-form>
            <section v-for="group in formGroups" :key="group.key" class="form-section">
              <h3 v-if="formGroups.length > 1" class="form-section-title">{{ group.category }}</h3>
              <div class="form-grid">
                <div v-for="field in group.fields" :key="field.name" class="form-field" :class="{ 'form-field--wide': isWideField(field) }">
                  <div class="field-label">
                    {{ field.displayName || field.name }}
                    <span v-if="isRequired(field)" class="text-error">*</span>
                  </div>
                  <FieldInput
                    :field="field"
                    :value="formData[formKeyOf(field, formData)]"
                    :initial-value="formBaseline[formKeyOf(field, formData)]"
                    :initial-label="formLabels[field.name]"
                    :upload-type="typePath"
                    :record-id="isEdit ? formRecordId : undefined"
                    :parent-value="parentValueOf(field)"
                    :disabled="!!field.readOnly && !field.mapField"
                    @update:value="(v: any) => (formData[formKeyOf(field, formData)] = v)"
                  />
                  <div v-if="formErrors[field.name]" class="text-body-small text-error mt-1">{{ formErrors[field.name] }}</div>
                  <div v-else-if="fieldHint(field)" class="field-description">{{ fieldHint(field) }}</div>
                </div>
              </div>
            </section>
          </v-form>
        </v-card-text>
        <v-card-actions class="form-actions">
          <span class="form-required-hint">* {{ t('为必填') }}</span>
          <v-spacer />
          <v-btn variant="text" @click="requestCloseForm">{{ t('取消') }}</v-btn>
          <v-btn color="primary" :loading="formLoading" class="form-submit" @click="submitForm">{{ t('确定') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 详情弹窗 -->
    <v-dialog v-model="detailVisible" max-width="720" scrollable>
      <v-card>
        <v-card-title>{{ t('详情') }}</v-card-title>
        <v-card-text>
          <v-table density="compact">
            <tbody>
              <template v-for="group in detailGroups" :key="group.key">
                <tr v-if="detailGroups.length > 1">
                  <td colspan="2" class="detail-group-title">{{ group.category }}</td>
                </tr>
                <tr v-for="field in group.fields" :key="field.name">
                  <td class="font-weight-bold detail-label">{{ field.displayName || field.name }}</td>
                  <td>
                    <a
                      v-if="detailLink(field)"
                      :href="detailLink(field)!.href"
                      :target="detailLink(field)!.target"
                      rel="noopener noreferrer"
                    >{{ detailLink(field)!.text }}</a>
                    <span v-else class="detail-value">
                      <CellValue v-if="formatFieldValue(field, rawFieldValue(detailData, field))" :value="cellRender(field, detailData, true)" />
                      <template v-else>-</template>
                    </span>
                  </td>
                </tr>
              </template>
            </tbody>
          </v-table>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="detailVisible = false">{{ t('关闭') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 删除确认 -->
    <v-dialog v-model="deleteDialogVisible" max-width="380" persistent>
      <v-card>
        <v-card-title>{{ t('确认删除') }}</v-card-title>
        <v-card-text>{{ t('确定要删除此记录吗？') }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialogVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" @click="doDelete">{{ t('删除') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 批量删除确认 -->
    <v-dialog v-model="batchDeleteVisible" max-width="380" persistent>
      <v-card>
        <v-card-title>{{ t('批量删除') }}</v-card-title>
        <v-card-text>{{ t('确定删除选中的 {count} 条记录？', { count: selectedKeys.length }) }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="batchDeleteVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" @click="doBatchDelete">{{ t('删除') }}</v-btn>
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
          <v-btn variant="text" @click="confirmVisible = false">{{ t('取消') }}</v-btn>
          <v-btn :color="confirmDanger ? 'error' : 'primary'" :loading="confirmLoading" @click="runConfirm">{{ t('确定') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 删除全部确认（C-08）：展示当前查询条件，避免误删 -->
    <v-dialog v-model="deleteAllVisible" max-width="520" persistent>
      <v-card>
        <v-card-title>{{ t('删除全部') }}</v-card-title>
        <v-card-text>
          <v-alert type="error" variant="tonal" density="compact" class="mb-3">
            {{ t('按当前查询条件删除全部匹配数据，且不可恢复，确认继续？') }}
          </v-alert>
          <div class="cube-caption mb-1">{{ t('当前查询条件') }}</div>
          <pre class="condition-pre cube-scroll">{{ conditionText }}</pre>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteAllVisible = false">{{ t('取消') }}</v-btn>
          <v-btn color="error" :loading="deleteAllLoading" @click="doDeleteAll">{{ t('删除全部') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 导入结果（C-07）：汇总 + 可滚动失败明细 + 失败行 CSV -->
    <v-dialog v-model="importResultVisible" max-width="720" scrollable>
      <v-card>
        <v-card-title>{{ t('导入结果') }}</v-card-title>
        <v-card-text>
          <v-alert
            :type="importResult.ok ? (importResult.report && importResult.report.failed > 0 ? 'warning' : 'success') : 'error'"
            variant="tonal"
            density="compact"
            class="mb-3"
          >
            {{ importResult.message }}
          </v-alert>

          <template v-if="importResult.report">
            <div class="import-summary mb-3">
              <div class="summary-item">
                <span class="cube-caption">{{ t('总计') }}</span>
                <b>{{ importResult.report.total }}</b>
              </div>
              <div class="summary-item success">
                <span class="cube-caption">{{ t('成功') }}</span>
                <b>{{ importResult.report.success }}</b>
              </div>
              <div class="summary-item warning">
                <span class="cube-caption">{{ t('无效') }}</span>
                <b>{{ importResult.report.invalid }}</b>
              </div>
              <div class="summary-item error">
                <span class="cube-caption">{{ t('失败') }}</span>
                <b>{{ importResult.report.failed }}</b>
              </div>
            </div>

            <template v-if="importResult.report.errors.length">
              <div class="d-flex align-center ga-2 mb-2">
                <span class="cube-caption">{{ t('失败明细') }}</span>
                <v-spacer />
                <v-btn size="small" variant="tonal" prepend-icon="mdi-download" @click="downloadFailedRows">
                  {{ t('下载失败行 CSV') }}
                </v-btn>
              </div>
              <div class="import-error-scroll cube-scroll">
                <v-table density="compact">
                  <thead>
                    <tr>
                      <th style="width: 80px">{{ t('行号') }}</th>
                      <th style="width: 160px">{{ t('来源') }}</th>
                      <th>{{ t('原因') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(item, index) in importResult.report.errors" :key="`${item.row}-${index}`">
                      <td class="cube-tabular">{{ item.row > 0 ? item.row : t('批次') }}</td>
                      <td>{{ item.sheet || '—' }}</td>
                      <td class="reason-cell">{{ item.message || '—' }}</td>
                    </tr>
                  </tbody>
                </v-table>
              </div>
            </template>
            <v-alert v-else type="success" variant="tonal" density="compact">{{ t('没有失败行') }}</v-alert>
          </template>

          <div class="cube-caption mt-3">{{ t('支持 Excel / Csv / Json / Zip，一次一个文件') }}</div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn color="primary" variant="text" @click="importResultVisible = false">{{ t('关闭') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 未保存确认（D-04） -->
    <v-dialog v-model="dirtyVisible" max-width="420" persistent>
      <v-card>
        <v-card-title>{{ t('有未保存的修改') }}</v-card-title>
        <v-card-text>{{ t('未保存的修改将丢失，确认关闭？') }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dirtyVisible = false">{{ t('留在本页') }}</v-btn>
          <v-btn color="error" @click="discardAndClose">{{ t('继续离开') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, h, markRaw, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { VSwitch } from 'vuetify/components';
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
import { resolveListPageHeader } from '@/utils/menu';
import ColumnSetting from '@/components/ColumnSetting.vue';
import CellValue from '@/components/CellValue';
import FieldInput from '@/components/FieldInput.vue';
import SearchBar from '@/components/SearchBar.vue';
import ConfigNav from '@/components/ConfigNav.vue';
import { registerAiFillTarget } from '@/utils/aiFormBridge';
import { resetAiPageContext, setAiPageContext } from '@/utils/aiContext';
import {
  formatFieldValue,
  formatJsonText,
  isColorField,
  isFileField,
  isIconField,
  isImageField,
  isJsonField,
  jsonPreview,
  rawFieldValue,
  resolveFieldLink,
} from '@/utils/format';
import { buildConfigSubmitData, buildSubmitData, formatFieldErrors, isFieldRequired, isFieldVisible, validateFields } from '@/utils/form';
import { resolveIconName } from '@/utils/icons';
import { readRowId } from '@/utils/modelField';
import { joinKeys, normalizeBool, readKey, resolveEnableField } from '@/utils/enableToggle';
import { applyColumnPrefs, loadColumnPrefs, saveColumnPrefs, type ColumnPrefs } from '@/utils/prefs';
import { getPagePreset } from '@newlifex/cube';
import { getPageRenderer, renderFieldCell } from '@/utils/renderers';
import { buildSearchParams } from '@/utils/search';
import { CHINA_MAP_NAME, loadChinaGeoJson } from '@/utils/chinaMap';
import { chartsNeedMap, prepareChartOption, type ChartOption } from '@/utils/listChart';
import { createChartRenderer, type ChartInstanceLike } from '@/utils/chartRender';
import { buildQueryDefaults } from '@/utils/queryDefaults';
import { resolveUserListQuery } from '@/utils/userNav';
import { cellClampStyle, resolveFixedColumnWidth, shouldClampColumn, usesFluidColumn } from '@/utils/columnWidth';
import { auditColumnWidth, auditFieldOrder, isAuditList, isAuditResultField } from '@/utils/pagePurpose';
import { buildTreeRows, detectTreeField } from '@/utils/tree';
import { downloadImportErrorCsv, readApiEnvelope, readImportReport, type ImportReport } from '@/utils/importReport';
import { toast } from '@/utils/toast';
import { describeError, errorMessage } from '@/utils/errors';
import { t } from '@/i18n';
import {
  clearPageRequestScope,
  clearTenantIdentityLookup,
  hasMemberBusinessCondition,
  isTenantUserPath,
  normalizeTenantId,
  PageScopeGuard,
  pickMemberBusinessParams,
  scopeRequestConfig as withRequestScope,
  setPageRequestScope,
  setTenantIdentityLookup,
  TenantScopeConflictError,
  withMemberTenant,
  type PageScopeSnapshot,
} from '@/utils/tenantScope';

const route = useRoute();
const userStore = useUserStore();
const typePath = computed(() => '/' + ((route.params.type as string[]) || []).join('/'));
/** 用户列表额外提供「用户详情」入口，便于进入带 UserNav 的目标用户上下文。 */
const isUserList = computed(() => typePath.value.toLowerCase() === '/admin/user');

function userDetailPath(item: Record<string, unknown>): string {
  const id = readRowId(item);
  return id == null ? '/Admin/User' : `/Admin/User/Detail?Id=${encodeURIComponent(String(id))}`;
}
/** 列表页头：当前菜单名 + 菜单描述（空描述隐藏） */
const pageHeader = computed(() => resolveListPageHeader(userStore.menus ?? [], route.path));

// ── 页面作用域（成员页路由租户、换租户与旧请求作废） ──
const scopeOwner = {};
const scopeGuard = new PageScopeGuard();
const isTenantMemberPage = computed(() => isTenantUserPath(typePath.value));
const currentRouteTenantId = computed(() => normalizeTenantId(route.query.tenantId));

/** 当前用户已知的租户标识：用于核对 X-Tenant 头是否指向成员页路由租户 */
function tenantIdentityLookup(id: number): string[] {
  const info = userStore.userInfo;
  if (!info) return [];
  const values: string[] = [];
  const add = (value: unknown) => {
    const text = String(value ?? '').trim();
    if (text && !values.includes(text)) values.push(text);
  };
  if (Number(info.tenantId ?? 0) === id) {
    add(info.tenantCode);
    add(info.tenantName);
  }
  const tenants = (info.tenants ?? []) as Array<{ id?: number; code?: string; name?: string }>;
  for (const item of tenants) {
    if (Number(item.id ?? 0) !== id) continue;
    add(item.code);
    add(item.name);
  }
  return values;
}

/** 把当前路由同步为请求作用域；返回路径或成员页租户是否确实变化 */
function syncScopeFromRoute(): boolean {
  const changed = scopeGuard.sync(typePath.value, route.query.tenantId);
  setPageRequestScope(scopeGuard.requestScope(), scopeOwner);
  return changed;
}

syncScopeFromRoute();
setTenantIdentityLookup(tenantIdentityLookup, scopeOwner);

function captureScope(): PageScopeSnapshot {
  return scopeGuard.snapshot();
}

function isCurrentScope(token: PageScopeSnapshot | null | undefined): boolean {
  return scopeGuard.isCurrent(token);
}

function scopeRequestConfig<T extends object>(config: T, scope?: PageScopeSnapshot | null): T {
  return withRequestScope(config, scope ?? null);
}

function isScopeConflictError(ex: unknown): ex is TenantScopeConflictError {
  return ex instanceof TenantScopeConflictError || (ex instanceof Error && ex.name === 'TenantScopeConflictError');
}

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
  cards: [],
  charts: [],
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

/** 按当前实体路径创建页面编排（preset 在构造时解析，切换实体时需要重建） */
function createLogic(): PageLogic {
  return new PageLogic({
    api: cubeApi,
    update: (partial) => Object.assign(state, partial),
    menuPermissions: () => userStore.getMenuPermission(typePath.value),
    userPermission: () => userStore.userInfo?.permission,
    isSystemAdmin: () => !!userStore.userInfo?.isSystemAdmin,
    // 页面呈现配置：按实体路径从注册表查找（C-13），未注册时为 null 走默认
    preset: getPagePreset(typePath.value),
  });
}

let logic = createLogic();

/** 自定义整页渲染器（后端 ui.view + 注册表） */
const pageRenderer = computed(() => getPageRenderer(String(state.ui?.view ?? '') || null));

// ── 元数据 ──
const initializing = ref(true);
const metaError = ref('');
const scopeConflict = ref('');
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
/** 配置加载基线：区分初始空值与用户实际清空 */
const configBaseline = ref<Record<string, unknown>>({});
/** 映射字段的既有显示名（来自配置数据），用于回显优先于编号 */
const configLabels = ref<Record<string, string>>({});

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
const searchFields = computed<DataField[]>(() =>
  state.searchFields
    .map((item) => item.field)
    .filter((field) => !(isTenantMemberPage.value && (field.name ?? '').toLowerCase() === 'tenantid')),
);
const showSearch = computed(() => state.pageSetting?.enableNavbar !== false);

// ── 表单 ──
const formVisible = ref(false);
const isEdit = ref(false);
const formLoading = computed(() => state.formLoading);
const formError = ref('');
const formData = reactive<Record<string, unknown>>({});
const formErrors = reactive<Record<string, string>>({});
const formRecordId = ref<string | number | undefined>();
/** 表单初始值基线：区分初始空值与用户实际清空 */
const formBaseline = ref<Record<string, unknown>>({});
/** 映射字段的既有显示名（来自编辑行），用于回显优先于编号 */
const formLabels = ref<Record<string, string>>({});

const formFields = computed<DataField[]>(() => {
  const mappings = isEdit.value ? state.editFields : state.addFields;
  const fields = mappings.map((item) => item.field);
  return fields.length ? fields : [...state.addFields, ...state.editFields].map((item) => item.field);
});

/** 按 Category 分组：未分类字段归入默认组并置首，默认组键为空串，避免与同名分类合并 */
function groupByCategory(fields: DataField[], filter?: (field: DataField) => boolean) {
  const map = new Map<string, DataField[]>([['', []]]);
  for (const field of fields) {
    if (filter && !filter(field)) continue;
    const key = field.category?.trim() || '';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(field);
  }
  if (!map.get('')!.length) map.delete('');
  return Array.from(map.entries()).map(([key, groupFields]) => ({ key, category: key || t('基本信息'), fields: groupFields }));
}

const formGroups = computed(() => groupByCategory(formFields.value, (field) => isFieldVisible(field, formData)));

// ── 详情 ──
const detailVisible = ref(false);
const detailData = reactive<Record<string, unknown>>({});
const detailFields = computed<DataField[]>(() => {
  const fields = state.detailFields.map((item) => item.field);
  return fields.length ? fields : allListFields.value;
});
const detailGroups = computed(() => groupByCategory(detailFields.value));

// ── 图表（SPA-30r）：挂载时探测 /charts，无数据不显示入口 ──
const chartList = ref<unknown[]>([]);
/** 本页确实有图表数据时才显示入口，避免每个列表多一个空按钮 */
const chartAvailable = ref(false);
const chartLoading = ref(false);
/** 地图注册状态：charts 里出现 map 系列时才加载离线 GeoJSON */
let chartMapReady = false;

/** 取第 idx 张图的 ECharts option（兼容后端直接给 option 或再包一层 `{ option }`） */
function chartOptionAt(idx: number): ChartOption | null {
  const item = chartList.value[idx] as { option?: ChartOption } | ChartOption | undefined;
  const option = (item as { option?: ChartOption } | null | undefined)?.option ?? (item as ChartOption | null | undefined);
  if (!option || typeof option !== 'object') return null;
  // 地图还没注册时先不画这张（否则 ECharts 按未注册地图渲染空白），就绪后由 updateOptions 补画
  if (chartsNeedMap([option]) && !chartMapReady) return null;
  // 地图 option 渲染前归一：省份简称对齐 GeoJSON，补 geo 让经纬度散点有坐标系可落点
  return prepareChartOption(option);
}

/**
 * 渲染协调器（`utils/chartRender.ts`）——按索引管理实例。
 *
 * 地图就绪只调用 `updateOptions()`（逐索引重写 option，不释放实例），
 * 同页的柱状图/饼图不会被清空（SPA-30r 曾经的空图缺陷）。
 */
const chartRenderer = createChartRenderer({
  optionAt: (idx) => chartOptionAt(idx),
  // echarts.init 返回带 setOption/resize/dispose 的实例，正好满足 ChartInstanceLike
  init: (el) => markRaw(echarts.init(el)) as unknown as ChartInstanceLike,
});

/** 待渲染容器：模板会在同一轮连续回调多个索引，合并成一次 flush */
const chartPending = new Map<number, HTMLElement>();
let chartTimer: ReturnType<typeof setTimeout> | null = null;

function setChartRef(el: HTMLElement | null, idx: number) {
  if (!el) return;
  chartPending.set(idx, el);
  if (chartTimer) clearTimeout(chartTimer);
  chartTimer = setTimeout(() => {
    chartTimer = null;
    for (const [index, element] of chartPending) chartRenderer.mount(index, element);
    chartPending.clear();
  }, 0);
}

// ── 权限 / 工具栏可见性 ──
const isReadOnly = computed(() => state.pageSetting?.isReadOnly === true);
const canAdd = computed(() => state.canAdd && !isReadOnly.value);
const canEdit = computed(() => state.canEdit && !isReadOnly.value);
const showAdd = computed(() => canAdd.value && state.pageSetting?.enableAdd !== false);
const showEdit = computed(() => canEdit.value);
const showDelete = computed(() => state.canDelete && !isReadOnly.value);
const showExport = computed(() => state.canExport && state.pageSetting?.enableToolbar !== false);
const showImport = computed(() => state.canImport && !isReadOnly.value && state.pageSetting?.enableToolbar !== false);
const hasAdvancedActions = computed(() => showExport.value || showImport.value || state.canDevelop);
const showFooter = computed(() => state.pageSetting?.enableFooter !== false);
const selectable = computed(() => state.pageSetting?.enableSelect !== false);
const customToolbar = computed(() => (state.toolbar ?? []).filter((item) => item.kind !== 'custom'));
/** 需要选中的自定义动作在批量条里执行（C-10） */
const batchToolbar = computed(() => customToolbar.value.filter((item) => item.requiresSelection));
/** 配置中心（H-04）：配置页顶部展示 10 个配置入口 */
const isConfigCenterPath = computed(() => /^\/Admin\/(Core|Sys|Star|XCode|Cube|Vuetify|SmsConfig|MailConfig|OAuthConfig|AccessRule)$/i.test(typePath.value));
const exportFormats = EXPORT_FORMATS;
const developActions = [
  { label: t('备份数据'), value: 'Backup' },
  { label: t('备份并导出'), value: 'BackupAndExport' },
  { label: t('还原备份'), value: 'Restore' },
  { label: t('清空数据表'), value: 'Clear' },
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

/**
 * 审计排版（SPA-66r）：结论列前移。
 *
 * 只看列本身（不写死实体名），命中结论列就按审计场景排：先看成功/失败，再看详细信息。
 */
const auditMode = computed(() => isAuditList(displayFields.value));
const orderedDisplayFields = computed(() => auditFieldOrder(displayFields.value));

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
  const cols = orderedDisplayFields.value.map((field) => ({
    title: field.header || field.displayName || field.name,
    key: field.name,
    sortable: !treeField.value,
    // SPA-21s：声明了 minWidth/maxWidth 的列交给内容自适应，未声明的保持原有列宽规范
    // SPA-66r：审计页的详细信息列给足宽度
    width: resolveDeclaredColumnWidth(field),
    align: vuetifyAlign(resolveColumnAlign(field)),
    nowrap: true,
    // 固定列（C-04）：Vuetify 用 start/end 表达左右固定
    fixed: (field.fixed === 'left' ? 'start' : field.fixed === 'right' ? 'end' : undefined) as
      | 'start'
      | 'end'
      | undefined,
    headerTitle: field.headerTitle,
  }));
  cols.push({ title: t('操作'), key: 'actions', sortable: false, width: 200, align: 'end', nowrap: true } as any);
  return cols;
});

/**
 * 列宽：声明区间的列交给表格自适应（不设定宽），其余沿用共享包的列宽规范。
 *
 * 不用 `minmax()`：它不是合法的列宽值，Vuetify 会让整表退回 fixed 布局、列被压扁丢下限。
 * 区间由单元格的 min-width/max-width 落实（见 {@link cellClamp}）。
 *
 * @param field 列表字段元数据
 * @returns 列宽；undefined 表示自适应
 */
function resolveDeclaredColumnWidth(field: DataField): number | string | undefined {
  if (usesFluidColumn(field)) return undefined;
  const fixed = resolveFixedColumnWidth(field);
  if (fixed !== undefined) return fixed;
  // 审计页的详细信息列没有声明区间时，同样交给内容自适应（单元格限制上下限）
  if (auditColumnWidth(field, auditMode.value)) return undefined;
  return resolveColumnWidth(field);
}

/** 单元格截断样式：声明上限的列限制最大宽度并省略，悬浮看全文（SPA-21s） */
function cellClamp(field: DataField): Record<string, string> {
  const style = cellClampStyle(field);
  if (Object.keys(style).length) return style;
  const audit = auditColumnWidth(field, auditMode.value);
  return audit ? { maxWidth: `${audit.max}px` } : {};
}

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
  // 审计页的结论列会被提到最前，缩进与树形展开按钮要跟着实际第一列走
  return orderedDisplayFields.value.length > 0 && orderedDisplayFields.value[0].name === field.name;
}

/** 数值/金额/百分比列：统计行与内容右对齐 */
function isNumericField(field: DataField): boolean {
  const type = (field.typeName ?? '').toLowerCase();
  const itemType = (field.itemType ?? '').toLowerCase();
  return (
    ['int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte', 'single', 'double', 'decimal', 'float'].includes(type) ||
    ['money', 'amount', 'percent', 'percentage', 'gmk'].includes(itemType)
  );
}

/** 单元格样式：沿用元数据 class（彩色文字/行底色）与对齐 */
function cellClass(field: DataField, record: Record<string, unknown>): string {
  const classes = [field.class ?? ''];
  if (isNumericField(field)) classes.push('cell-num');
  const align = resolveColumnAlign(field);
  if (align === 'right') classes.push('cell-end');
  else if (align === 'center') classes.push('cell-center');
  if (Number(record.__depth ?? 0) > 0) classes.push('cell-child');
  return classes.filter(Boolean).join(' ');
}

/** 超长文本按 maxWidth 截断并悬浮完整值（C-03）；声明列宽上限的列同样省略（SPA-21s） */
function truncateClass(field: DataField): string {
  return Number(field.maxWidth ?? 0) > 0 || shouldClampColumn(field) ? 'cell-truncate' : '';
}

function cellTitle(field: DataField, record: Record<string, unknown>): string {
  // 开关单元格不挂悬浮提示：提示层会挡住点击
  if (isEnableCell(field)) return '';
  const raw = rawFieldValue(record, field);
  const text = formatFieldValue(field, raw);
  // 声明列宽上限的列一律给出全文，凭截断后的内容猜不出完整值
  if (Number(field.maxWidth ?? 0) > 0 || shouldClampColumn(field)) return text || field.title || '';
  return field.title || '';
}

/** 是否为行内启用/停用开关列（只有布尔 `Enable` 列渲染开关） */
function isEnableCell(field: DataField): boolean {
  return !!enableField.value && field.name === enableField.value.name;
}

/** 行级底色：字段 class 以 bg-/row- 开头时提升为行样式 */
function rowProps(ctx: { item: Record<string, unknown> }): Record<string, unknown> {
  for (const field of displayFields.value) {
    const cls = field.class ?? '';
    if (/^(bg|row)-/.test(cls)) {
      const raw = rawFieldValue(ctx.item, field);
      const text = formatFieldValue(field, raw);
      if (text) return { class: cls };
    }
  }
  return {};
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
function cellRender(field: DataField, record: Record<string, unknown>, full = false) {
  // 自定义字段渲染器优先（C-13：meta.list[].view）
  const custom = renderFieldCell(field, record);
  if (custom !== null) return custom;

  const value = rawFieldValue(record, field);
  if (auditMode.value && isAuditResultField(field)) {
    const ok = value === true || value === 1 || value === '1' || value === 'true' || value === 'True';
    return h('span', { class: ['audit-result-badge', ok ? 'audit-result-badge--success' : 'audit-result-badge--fail'] }, [
      h('span', { class: 'audit-result-badge__icon', 'aria-hidden': 'true' }, ok ? '✓' : '✕'),
      h('span', t(ok ? '成功' : '失败')),
    ]);
  }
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
    return h('a', { class: 'cell-link', href: String(value), target: '_blank', rel: 'noopener noreferrer' }, t('下载'));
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
  if (isJsonField(field) && value) {
    return full
      ? h('pre', { class: 'cell-json' }, formatJsonText(value))
      : h('span', { class: 'cell-json-preview' }, jsonPreview(value, 80));
  }
  // 启用/停用字段：只有布尔 `Enable` 列渲染为开关，其它布尔列保持原文本展示
  if (!full && isEnableCell(field)) return renderEnableSwitch(field, record);
  const text = formatFieldValue(field, value);
  return h('span', text);
}

/** 行内启用/停用开关：页面只读或无修改权限时禁用，不用当前值反向覆盖服务端 */
function renderEnableSwitch(field: DataField, record: Record<string, unknown>) {
  const key = String(readKey(record, state.pkField) ?? '');
  const enabled = normalizeBool(rawFieldValue(record, field));
  return h(VSwitch, {
    modelValue: enabled,
    density: 'compact',
    hideDetails: true,
    color: 'primary',
    disabled: !inlineEnableEditable.value || !key || togglingKeys.value.has(key),
    class: 'cell-switch',
    onClick: (event: Event) => event.stopPropagation(),
    'onUpdate:modelValue': (next: unknown) => void toggleRowEnable(record, field, normalizeBool(next)),
  });
}

// ── 数据加载 ──
let listRequestSeq = 0;

async function loadMeta() {
  const token = captureScope();
  initializing.value = true;
  metaError.value = '';
  scopeConflict.value = '';
  configMode.value = false;
  try {
    // 租户头冲突核对依赖当前用户已知的租户标识，必须先于成员页元数据请求加载
    if (!userStore.userInfo) {
      try {
        await userStore.fetchUserInfo();
      } catch {
        /* 未登录时由路由守卫处理 */
      }
      if (!isCurrentScope(token)) return;
    }

    const page = await cubeApi.page.getPage(typePath.value);
    if (!isCurrentScope(token)) return;
    const meta = (page.data ?? {}) as Record<string, any>;
    const rawAdd = meta.addForm ?? meta.fields?.form?.addForm;
    const rawEdit = meta.editForm ?? meta.fields?.form?.editForm;
    const isConfig = !Array.isArray(meta.list) && !!(rawEdit?.length || rawAdd?.length);

    if (isConfig) {
      configMode.value = true;
      configFields.value = rawEdit?.length ? rawEdit : rawAdd ?? [];
      configTitle.value = meta.entity?.displayName || meta.entity?.name || t('系统配置');
      // 配置页没有 pageSetting，用菜单权限位判断是否可编辑（无任何权限配置时默认允许）
      const perms = userStore.getMenuPermission(typePath.value);
      const isSystem = !!userStore.userInfo?.isSystemAdmin;
      state.canEdit = isSystem || Object.keys(perms).length === 0 || '4' in perms;
      setAiPageContext({ page: 'form', mode: 'edit', id: 0, query: {} });
      await loadConfigData();
      return;
    }
    if (!Array.isArray(meta.list)) {
      metaError.value = t('页面元数据不完整，当前皮肤暂不支持该页面');
      return;
    }

    await logic.loadFields(typePath.value);
    if (!isCurrentScope(token)) return;
    applySearchQueryDefaults();
    installColumnPrefs();
    await loadChartData();
    if (!isCurrentScope(token)) return;
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    if (isScopeConflictError(ex)) {
      scopeConflict.value = ex.message;
      state.tableData = [];
      state.statData = null;
      pagination.total = 0;
      return;
    }
    metaError.value = ex instanceof Error ? t('页面元数据加载失败：{0}', { 0: ex.message }) : t('页面元数据加载失败，当前皮肤可能暂不支持该页面');
  } finally {
    if (isCurrentScope(token)) initializing.value = false;
  }
}

async function loadData() {
  const token = captureScope();
  const seq = ++listRequestSeq;
  dataError.value = '';
  scopeConflict.value = '';
  selectedKeys.value = [];
  state.loading = true;
  try {
    const pageIndex = pagination.current;
    const pageSize = pagination.pageSize;
    const params: Record<string, unknown> = {
      ...(pageIndex > 1 ? { pageIndex } : {}),
      ...(pageSize > 0 && pageSize !== 20 ? { pageSize } : {}),
      ...buildSearchParams(searchFields.value, searchForm),
    };
    // 排序字段不属于搜索项元数据，需单独透传
    if (searchForm.sort) params.sort = searchForm.sort;
    if (typeof searchForm.desc === 'boolean') params.desc = searchForm.desc;
    const res = await cubeApi.page.getList<Record<string, unknown>>(typePath.value, params);
    if (!isCurrentScope(token) || seq !== listRequestSeq) return;
    const nextData = Array.isArray(res.data) ? res.data : [];
    const total = res.page?.totalCount ?? state.pagination.totalCount ?? 0;
    state.tableData = nextData;
    state.statData = res.stat ?? null;
    state.pagination = {
      ...state.pagination,
      pageIndex: res.page?.pageIndex ?? pageIndex,
      pageSize: res.page?.pageSize ?? pageSize,
      totalCount: total,
    };
    pagination.total = total;
    // 树形页面保留层级展开状态；非树形页面数据变化后收起无关键
  } catch (ex: any) {
    if (!isCurrentScope(token) || seq !== listRequestSeq) return;
    state.tableData = [];
    state.statData = null;
    state.pagination = { ...state.pagination, totalCount: 0 };
    pagination.total = 0;
    if (isScopeConflictError(ex)) {
      scopeConflict.value = ex.message;
      dataError.value = '';
      return;
    }
    const status = ex?.response?.status ?? ex?.status;
    dataError.value = status === 403 ? t('没有查看权限') : ex?.message || t('数据加载失败');
  } finally {
    // 查询条件随数据刷新同步给 AI 助手，发送对话时编码为后端 _query
    if (isCurrentScope(token) && seq === listRequestSeq) state.loading = false;
    if (isCurrentScope(token)) setAiPageContext({ query: currentQuery() });
  }
}

async function loadChartData() {
  const token = captureScope();
  chartLoading.value = true;
  try {
    const charts = normalizeChartList(await logic.loadChart(typePath.value));
    if (!isCurrentScope(token)) return;
    chartList.value = charts;
    chartAvailable.value = charts.length > 0;
    // 地图就绪后只重算 option（updateOptions 内部按索引重写，不释放实例）
    if (charts.length && chartsNeedMap(charts as ChartOption[])) await ensureChartMap();
  } catch {
    if (!isCurrentScope(token)) return;
    chartList.value = [];
    chartAvailable.value = false;
  } finally {
    if (!isCurrentScope(token)) return;
    chartLoading.value = false;
    // 图表视图已打开时，数据/地图就绪后立即补画（模板回调可能早于数据到达）
    if (viewMode.value === 'chart') {
      void nextTick(() => chartRenderer.updateOptions());
    }
  }
}

/** 注册离线中国地图：GeoJSON 随包发布，不引用任何在线地图服务 */
async function ensureChartMap(): Promise<void> {
  if (chartMapReady) return;
  try {
    const geo = await loadChinaGeoJson();
    echarts.registerMap(CHINA_MAP_NAME, geo as Parameters<typeof echarts.registerMap>[1]);
    chartMapReady = true;
    // 关键：只逐索引重写 option。绝不能 dispose 全部实例再只重建地图——那会清空同页的柱状/饼图
    chartRenderer.updateOptions();
  } catch {
    chartMapReady = false;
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
    configLabels.value = {};
    for (const field of configFields.value) {
      const sourceKey = resolveModelKey(field, data);
      if (sourceKey in data) configData[formKeyOf(field, configData)] = data[sourceKey];
      // 映射字段的既有显示名（如 OwnerName）优先用于回显
      if (field.mapField) {
        const labelKey = resolveModelKey({ name: field.name }, data);
        const label = data[labelKey];
        const text = typeof label === 'string' ? label.trim() : '';
        if (text && text !== String(data[sourceKey] ?? '')) configLabels.value[field.name] = text;
      }
    }
    configBaseline.value = { ...configData };
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : t('配置加载失败');
  } finally {
    configLoading.value = false;
  }
}

async function saveConfig() {
  configSaving.value = true;
  configError.value = '';
  try {
    // 配置整对象保存：原始未关联值精确恢复；原有效关联被清空时明确报错并阻止
    const result = buildConfigSubmitData(configFields.value, configData, configBaseline.value);
    if (result.errors.length || !result.data) {
      const message = result.errors.length ? formatFieldErrors(result.errors) : t('保存失败');
      configError.value = message;
      toast.warning(message);
      return;
    }
    await cubeApi.client.put(typePath.value, result.data);
    toast.success(t('保存成功'));
    await loadConfigData();
  } catch (ex) {
    configError.value = ex instanceof Error ? ex.message : t('保存失败');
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
  // 切到图表视图后本帧容器才出现：下一帧重算一次 option，补画已存在的实例
  if (viewMode.value === 'chart') {
    void nextTick(() => chartRenderer.updateOptions());
  }
}

watch(viewMode, (mode) => {
  if (!shouldDisposeCharts(mode)) return;
  chartRenderer.disposeAll();
});

function onChartResize() {
  chartRenderer.resizeAll();
}

// ── 新增 / 编辑 ──
function clearForm() {
  Object.keys(formData).forEach((key) => delete formData[key]);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  formError.value = '';
  formRecordId.value = undefined;
  formBaseline.value = {};
  formLabels.value = {};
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
  // SPA-63r：新增表单按查询参数预填（如从租户列表带 tenantId 进入租户关系新增）
  applyAddQueryDefaults();
  formVisible.value = true;
  snapshotForm();
  setAiPageContext({ page: 'form', mode: 'add', id: 0, query: currentQuery() });
}

/**
 * 新增表单查询参数预填：只取当前表单真实存在的字段，编辑表单不参与。
 *
 * 预填值必须在拍快照之前写入，否则会被当成用户修改。
 */
function applyAddQueryDefaults() {
  const patch = buildQueryDefaults(
    formFields.value.map((field) => formKeyOf(field, formData)),
    route.query as Record<string, unknown>,
  );
  for (const [key, value] of Object.entries(patch)) formData[key] = value;
}

/**
 * 用户上下文深链（?userId=…&channel=InApp）预填搜索条件。
 *
 * 只允许用户相关列表页消费；字段名按 /meta 返回的实际名字大小写不敏感对齐。
 * 例如 /Admin/UserConnect?userId=5 会预填 UserId 并随列表请求发送。
 */
function applySearchQueryDefaults() {
  const params = resolveUserListQuery(typePath.value, route.query as Record<string, unknown>);
  if (!Object.keys(params).length) return;
  const patch = buildQueryDefaults(
    state.searchFields.map((mapping) => mapping.field?.name ?? ''),
    params,
  );
  for (const [key, value] of Object.entries(patch)) searchForm[key] = value;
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
    // 映射字段的既有显示名（如 OwnerName）优先用于回显；仅有编号时不伪造名称
    if (field.mapField) {
      const labelKey = resolveModelKey({ name: field.name }, row);
      const label = row[labelKey];
      const text = typeof label === 'string' ? label.trim() : '';
      if (text && text !== String(value ?? '')) formLabels.value[field.name] = text;
    }
  }
  if (id != null) {
    const pkKey = resolveModelKey({ name: state.pkField }, formData);
    formData[pkKey] = id;
  }
  formVisible.value = true;
  snapshotForm();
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
  const token = captureScope();
  const path = typePath.value;
  const editing = isEdit.value;
  formError.value = '';
  const errors = validateFields(formFields.value, formData, formBaseline.value);
  Object.keys(formErrors).forEach((key) => delete formErrors[key]);
  if (errors.length) {
    for (const item of errors) formErrors[item.field] = item.message;
    formError.value = formatFieldErrors(errors);
    toast.warning(formError.value);
    return;
  }

  try {
    const data = buildSubmitData(formFields.value, formData, state.pkField, editing, formBaseline.value);
    if (editing) await logic.update_(path, data);
    else await logic.add(path, data);
    if (!isCurrentScope(token)) return;
    toast.success(editing ? t('编辑成功') : t('新增成功'));
    formVisible.value = false;
    await loadData();
  } catch (ex: any) {
    if (!isCurrentScope(token)) return;
    const fieldErrors = ex?.fieldErrors as Array<{ field: string; message: string }> | undefined;
    if (Array.isArray(fieldErrors)) for (const item of fieldErrors) formErrors[item.field] = item.message;
    formError.value = ex instanceof Error ? ex.message : t('操作失败');
    toast.error(formError.value);
  }
}

// ── 详情 ──
async function openDetail(row: Record<string, unknown>) {
  const token = captureScope();
  const path = typePath.value;
  Object.keys(detailData).forEach((key) => delete detailData[key]);
  Object.assign(detailData, row);
  detailVisible.value = true;
  const id = readRowId(row);
  setAiPageContext({ page: 'detail', mode: 'edit', id: id ?? 0, query: currentQuery() });
  if (id == null) return;
  try {
    const detail = await logic.getDetail<Record<string, unknown>>(path, id);
    if (!isCurrentScope(token)) return;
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

// ── 启用/停用（C-10）：行内开关与批量启停只在存在布尔 `Enable` 字段时出现 ──
const batchBusy = ref(false);
/** 批量启停进行中为 'enable'/'disable'：只让当前按钮保持 loading，另一个禁用防重复提交 */
const batchPending = ref<'enable' | 'disable' | null>(null);
const enableField = computed(() => resolveEnableField(allListFields.value));

/** 行内开关是否可点：页面可写（非只读且有修改权限）且该行有主键 */
const inlineEnableEditable = computed(() => canEdit.value);
/** 正在提交的行主键：只禁用被点的那一行，其它行的开关不受影响 */
const togglingKeys = ref<Set<string>>(new Set());

/** 批量启停：POST {type}/enableSelect|disableSelect，主键以逗号串放在 keys */
function batchSetEnable(value: boolean) {
  const field = enableField.value;
  if (!field || !selectedKeys.value.length || batchPending.value) return;
  const keys = joinKeys(selectedKeys.value);
  if (!keys) return;
  const label = value ? t('批量启用') : t('批量停用');
  askConfirm(
    label,
    t('将{action}选中的 {count} 项，确认继续？', { action: label, count: selectedKeys.value.length }),
    () => doBatchSetEnable(value, keys),
  );
}

async function doBatchSetEnable(value: boolean, keys: string) {
  const token = captureScope();
  const path = typePath.value;
  batchPending.value = value ? 'enable' : 'disable';
  batchBusy.value = true;
  try {
    const res = await cubeApi.client.request<{ message?: string }>(
      scopeRequestConfig(
        { url: `${path}/${value ? 'enableSelect' : 'disableSelect'}`, method: 'POST', data: { keys, reason: '' } },
        token,
      ),
    );
    if (!isCurrentScope(token)) return;
    // 后端 message 含实际改动条数，优先展示；兼容信封被 axios 包一层的情况
    const body = (res as { message?: string; data?: { message?: string } } | undefined) ?? {};
    toast.success(String(body.message ?? body.data?.message ?? '').trim() || t('批量设置成功'));
    selectedKeys.value = [];
    await loadData();
  } finally {
    // 失败由确认框统一的 catch 提示（err.message 已含后端拒绝原因），这里只收尾状态
    if (isCurrentScope(token)) {
      batchBusy.value = false;
      batchPending.value = null;
    }
  }
}

/** 行内启用/停用：只 PUT 主键 + Enable（后端 Update 为部分更新，其余字段保持原值） */
async function toggleRowEnable(row: Record<string, unknown>, field: DataField, next: boolean) {
  const key = readKey(row, state.pkField);
  const keyText = String(key ?? '');
  if (keyText === '' || togglingKeys.value.has(keyText)) return;
  const token = captureScope();
  const path = typePath.value;
  togglingKeys.value = new Set(togglingKeys.value).add(keyText);
  try {
    // 路径带主键，请求体同时回传主键字段，与 E2E 约定的 { Id, Enable } 一致
    await cubeApi.client.request(
      scopeRequestConfig(
        {
          url: `${path}/${encodeURIComponent(keyText)}`,
          method: 'put',
          data: { [state.pkField]: key, [field.name]: next },
        },
        token,
      ),
    );
    if (!isCurrentScope(token)) return;
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    // 失败时开关回落到列表原值
    toast.error(ex instanceof Error ? ex.message : t('操作失败'));
  } finally {
    const rest = new Set(togglingKeys.value);
    rest.delete(keyText);
    togglingKeys.value = rest;
  }
}

// ── 删除全部（C-08）：条件直接取当前查询参数 ──
const deleteAllVisible = ref(false);
const deleteAllLoading = ref(false);

/** 当前查询条件（删除全部与导出/自定义动作共用同一口径） */
const conditionText = computed(() => {
  const params = currentQuery();
  return Object.keys(params).length ? JSON.stringify(params, null, 2) : t('当前没有查询条件，无法执行删除全部');
});

/** 至少一个业务条件才允许删除全部，避免一键清库；成员页只认后端识别的业务条件 */
const canDeleteAll = computed(() =>
  isTenantMemberPage.value ? hasMemberBusinessCondition(currentQuery()) : Object.keys(currentQuery()).length > 0,
);

function handleDeleteAll() {
  if (!canDeleteAll.value) {
    toast.warning(t('请先设置至少一个查询条件'));
    return;
  }
  deleteAllVisible.value = true;
}

async function doDeleteAll() {
  const token = captureScope();
  const path = typePath.value;
  deleteAllLoading.value = true;
  try {
    await logic.deleteAll(path, currentQuery());
    if (!isCurrentScope(token)) return;
    toast.success(t('删除成功'));
    deleteAllVisible.value = false;
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(errorMessage(ex, t('删除失败')).detail);
  } finally {
    if (isCurrentScope(token)) deleteAllLoading.value = false;
  }
}

// ── 导入结果（C-07） ──
const importResultVisible = ref(false);
const importResult = reactive<{ ok: boolean; message: string; report: ImportReport | null }>({
  ok: true,
  message: '',
  report: null,
});

// ── 未保存确认（D-04） ──
const dirtyVisible = ref(false);
const initialSnapshot = ref('');

function snapshotForm() {
  initialSnapshot.value = JSON.stringify(formData);
  formBaseline.value = JSON.parse(initialSnapshot.value) as Record<string, unknown>;
}

const formDirty = computed(() => formVisible.value && JSON.stringify(formData) !== initialSnapshot.value);

function requestCloseForm() {
  if (!formDirty.value) {
    formVisible.value = false;
    return;
  }
  dirtyVisible.value = true;
}

function discardAndClose() {
  dirtyVisible.value = false;
  formVisible.value = false;
}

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
  const token = captureScope();
  const path = typePath.value;
  const id = deleteTarget.value ? readRowId(deleteTarget.value) : undefined;
  if (id == null) return;
  try {
    await logic.remove(path, id);
    if (!isCurrentScope(token)) return;
    toast.success(t('删除成功'));
    deleteDialogVisible.value = false;
    deleteTarget.value = null;
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(ex instanceof Error ? ex.message : t('删除失败'));
  }
}

async function handleRestore(row: Record<string, unknown>) {
  const token = captureScope();
  const path = typePath.value;
  const id = readRowId(row);
  if (id == null) return;
  try {
    await logic.restore(path, id);
    if (!isCurrentScope(token)) return;
    toast.success(t('恢复成功'));
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(ex instanceof Error ? ex.message : t('恢复失败'));
  }
}

const batchDeleteVisible = ref(false);

function handleBatchDelete() {
  if (!selectedKeys.value.length) return;
  batchDeleteVisible.value = true;
}

async function doBatchDelete() {
  const token = captureScope();
  const path = typePath.value;
  const keys = [...selectedKeys.value];
  try {
    await logic.deleteSelect(path, keys);
    if (!isCurrentScope(token)) return;
    toast.success(t('批量删除成功'));
    batchDeleteVisible.value = false;
    selectedKeys.value = [];
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(ex instanceof Error ? ex.message : t('批量删除失败'));
  }
}

// ── 导出 / 导入 ──
/**
 * 导出：走实体客户端下载文件流，失败时弹出具体原因（不再是 window.open 静默失败）。
 * 格式由后端 EXPORT_FORMATS 决定：Excel/Csv/Json/Xml/Zip。
 */
async function handleExport(format: string) {
  if (!format) return;
  const token = captureScope();
  const path = typePath.value;
  // 共享包对带前导斜杠的实体路径会拼出 //Admin/User/export（协议相对地址），折叠成单斜杠
  const base = logic.getExportUrl(path, format).replace(/^\/\//, '/');
  // 导出必须携带当前查询条件，保证导出内容与列表一致
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(currentQuery())) {
    if (value === null || value === undefined || value === '') continue;
    params.set(key, String(value));
  }
  if (searchForm.sort) params.set('sort', String(searchForm.sort));
  if (typeof searchForm.desc === 'boolean') params.set('desc', String(searchForm.desc));
  const query = params.toString();
  const url = query ? `${base}${base.includes('?') ? '&' : '?'}${query}` : base;
  const fallbackName = `${(path.split('/').filter(Boolean).pop() || 'export')}.${format.toLowerCase()}`;
  try {
    const res = await cubeApi.client.get(url, scopeRequestConfig({ responseType: 'blob' as const }, token));
    if (!isCurrentScope(token)) return;
    const blob = res.data as Blob;
    if (!blob || blob.size === 0) throw new Error(t('导出失败'));
    const disposition = String((res.headers as Record<string, unknown> | undefined)?.['content-disposition'] ?? '');
    const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
    const fileName = match ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackName;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
    toast.success(t('导出成功'));
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    const info = describeError(ex, t('导出失败'));
    toast.error(info.detail || info.title);
  }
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
  const token = captureScope();
  const path = typePath.value;
  try {
    // 一个入口自动识别 Excel/Csv/Json/Zip，由后端按扩展名与内容判定（C-07）
    const res = await logic.importFile(path, file);
    if (!isCurrentScope(token)) return;
    const envelope = readApiEnvelope(res);
    importResult.ok = true;
    importResult.message = envelope?.message || res.message || t('导入成功');
    importResult.report = readImportReport(res);
    importResultVisible.value = true;
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    const short = errorMessage(ex, t('导入失败'));
    const response = (ex as { response?: unknown })?.response;
    const envelope = readApiEnvelope(response) ?? readApiEnvelope(ex);
    importResult.ok = false;
    importResult.message = envelope?.message || short.detail || short.title || t('导入失败');
    importResult.report = readImportReport(response);
    importResultVisible.value = true;
  }
}

function downloadFailedRows() {
  const errors = importResult.report?.errors;
  if (!errors?.length) return;
  downloadImportErrorCsv(errors, [t('行号'), t('来源'), t('原因')], t('批次'));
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
  const params = buildSearchParams(searchFields.value, searchForm);
  if (!isTenantMemberPage.value) return params;
  return withMemberTenant(pickMemberBusinessParams(params), currentRouteTenantId.value);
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
  const token = captureScope();
  const path = typePath.value;
  const id = readRowId(record);
  const action = field.dataAction ?? '';
  if (!action) return;
  const params = id == null ? {} : { id };
  return cubeApi.client
    .request(scopeRequestConfig({ url: `${path}/${action}`, method: 'POST', params }, token))
    .then(() => {
      if (!isCurrentScope(token)) return;
      toast.success(t('操作成功'));
      return loadData();
    })
    .catch((ex) => {
      if (!isCurrentScope(token)) return;
      toast.error(ex instanceof Error ? ex.message : t('操作失败'));
    });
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
  const token = captureScope();
  confirmLoading.value = true;
  try {
    await confirmAction();
    if (!isCurrentScope(token)) return;
    confirmVisible.value = false;
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(ex instanceof Error ? ex.message : t('操作失败'));
  } finally {
    if (isCurrentScope(token)) confirmLoading.value = false;
  }
}

const pendingAction = ref<ToolbarItem | null>(null);

function runToolbarItem(item: ToolbarItem) {
  if (item.requiresSelection && !selectedKeys.value.length) {
    toast.warning(t('请先选择数据'));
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
    const token = captureScope();
    const path = typePath.value;
    const params = withSelectedParams(item);
    const method = (item.method || 'GET').toUpperCase();
    await cubeApi.client.request(
      scopeRequestConfig(
        {
          url: `${path}/${item.action}`,
          method,
          params: method === 'GET' ? params : undefined,
          data: method === 'GET' ? undefined : params,
        },
        token,
      ),
    );
    if (!isCurrentScope(token)) return;
    toast.success(t('操作成功'));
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
  const token = captureScope();
  const path = typePath.value;
  const form = new FormData();
  form.append('file', file);
  try {
    await cubeApi.client.request(
      scopeRequestConfig(
        {
          url: `${path}/${item.action}`,
          method: 'POST',
          data: form,
          headers: { 'Content-Type': 'multipart/form-data' },
        },
        token,
      ),
    );
    if (!isCurrentScope(token)) return;
    toast.success(t('上传成功'));
    await loadData();
  } catch (ex) {
    if (!isCurrentScope(token)) return;
    toast.error(ex instanceof Error ? ex.message : t('上传失败'));
  }
}

// ── 高级（开发模式 + 系统管理员） ──
function handleDevelop(action: string) {
  const labels: Record<string, string> = {
    Backup: t('备份数据'),
    BackupAndExport: t('备份并导出'),
    Restore: t('还原备份'),
    Clear: t('清空数据表'),
  };
  const label = labels[action] ?? action;
  const text = action === 'Clear' ? t('将清空当前实体全部数据，且不可恢复，确认继续？') : t('确认执行「{0}」？', { 0: label });
  askConfirm(
    label,
    text,
    async () => {
      const token = captureScope();
      const path = typePath.value;
      const res = await cubeApi.client.get(
        `${path}/Develop`,
        scopeRequestConfig({ params: { act: action } }, token),
      );
      if (!isCurrentScope(token)) return;
      toast.success((res.data as { message?: string } | null)?.message || t('操作成功'));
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
function retryAfterScopeConflict() {
  if (allListFields.value.length) void loadData();
  else void loadMeta();
}

function clearTransientPanels() {
  formVisible.value = false;
  detailVisible.value = false;
  deleteDialogVisible.value = false;
  batchDeleteVisible.value = false;
  confirmVisible.value = false;
  deleteAllVisible.value = false;
  importResultVisible.value = false;
  dirtyVisible.value = false;
  confirmAction = null;
  pendingAction.value = null;
  deleteTarget.value = null;
  confirmLoading.value = false;
  batchBusy.value = false;
  batchPending.value = null;
  deleteAllLoading.value = false;
  togglingKeys.value = new Set();
}

function clearSearchState() {
  Object.keys(searchForm).forEach((key) => delete searchForm[key]);
  sortBy.value = [];
  expanded.value = new Set();
  selectedKeys.value = [];
  pagination.current = 1;
  pagination.total = 0;
}

/** 成员页同路由换租户：保留元数据，清空旧查询/选择/弹窗，只重拉列表 */
function resetMemberTenantView() {
  listRequestSeq += 1;
  clearSearchState();
  clearTransientPanels();
  clearForm();
  Object.keys(detailData).forEach((key) => delete detailData[key]);
  state.tableData = [];
  state.statData = null;
  state.loading = false;
  initializing.value = false;
  state.pagination = { ...state.pagination, pageIndex: 1, totalCount: 0 };
  dataError.value = '';
  scopeConflict.value = '';
  metaError.value = '';
  resetAiPageContext();
  void loadData();
}

/** 切换到其他实体：清空旧配置与元数据，重新加载页面 */
function resetEntityView() {
  listRequestSeq += 1;
  pagination.current = 1;
  pagination.total = 0;
  logic = createLogic();
  clearSearchState();
  clearTransientPanels();
  state.listFields = [];
  state.searchFields = [];
  state.addFields = [];
  state.editFields = [];
  state.detailFields = [];
  state.tableData = [];
  state.statData = null;
  state.loading = false;
  state.formLoading = false;
  state.pagination = { ...state.pagination, pageIndex: 1, totalCount: 0 };
  allListFields.value = [];
  configMode.value = false;
  configFields.value = [];
  configTitle.value = '';
  configError.value = '';
  Object.keys(configData).forEach((key) => delete configData[key]);
  configBaseline.value = {};
  configLabels.value = {};
  dataError.value = '';
  scopeConflict.value = '';
  metaError.value = '';
  viewMode.value = 'table';
  resetAiPageContext();
  void loadMeta();
}

watch(
  () => route.fullPath,
  () => {
    const before = scopeGuard.snapshot();
    if (!syncScopeFromRoute()) return;
    if (before.path === scopeGuard.path && scopeGuard.isMember) {
      resetMemberTenantView();
      return;
    }
    resetEntityView();
  },
);

onMounted(() => {
  unregisterAiFill = registerAiFillTarget(applyAiValues);
  void loadMeta();
  window.addEventListener('resize', onChartResize);
});

onBeforeUnmount(() => {
  listRequestSeq += 1;
  scopeGuard.invalidate();
  clearPageRequestScope(scopeOwner);
  clearTenantIdentityLookup(scopeOwner);
  unregisterAiFill?.();
  resetAiPageContext();
  window.removeEventListener('resize', onChartResize);
  if (chartTimer) clearTimeout(chartTimer);
  chartPending.clear();
  chartRenderer.disposeAll();
});
</script>

<style scoped>
.dynamic-page {
  padding-bottom: 16px;
}
.page-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--cube-sp-3);
  min-width: 0;
  margin-bottom: var(--cube-sp-4);
}
.page-head__title,
.page-head__remark {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.page-head__title {
  flex: 1 1 auto;
}
.page-head__remark {
  flex: 0 1 auto;
  max-width: 50%;
  text-align: end;
}
@media (max-width: 599px) {
  .page-head {
    flex-direction: column;
    align-items: stretch;
    gap: var(--cube-sp-1);
  }
  .page-head__remark {
    max-width: 100%;
    text-align: start;
  }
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
.chart-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--cube-sp-2);
  min-height: 200px;
  color: rgb(var(--v-theme-on-surface-variant));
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
  margin-inline-end: 8px;
}
.stat-item {
  margin-inline-end: 16px;
  font-size: var(--cube-fs-table);
}
.stat-item--num {
  font-variant-numeric: tabular-nums;
}
.stat-total {
  font-weight: 600;
}
.batch-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--cube-sp-2);
  padding: var(--cube-sp-2) var(--cube-sp-3);
  margin-bottom: var(--cube-sp-3);
  border: 1px solid rgba(var(--v-theme-primary), 0.24);
  background: rgba(var(--v-theme-primary), 0.06);
  border-radius: var(--cube-radius);
}
.condition-pre {
  margin: 0;
  padding: var(--cube-sp-2);
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-radius: var(--cube-radius);
  font-family: var(--cube-font-mono, monospace);
  font-size: var(--cube-fs-table);
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}
.import-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--cube-sp-2);
}
.summary-item {
  padding: var(--cube-sp-2);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: var(--cube-radius);
}
.summary-item b {
  display: block;
  font-size: 18px;
  line-height: 1.2;
}
.summary-item.success b {
  color: rgb(var(--v-theme-success));
}
.summary-item.warning b {
  color: rgb(var(--v-theme-warning));
}
.summary-item.error b {
  color: rgb(var(--v-theme-error));
}
.import-error-scroll {
  max-height: 260px;
  overflow: auto;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: var(--cube-radius);
}
.reason-cell {
  white-space: pre-wrap;
  word-break: break-word;
}
@media (max-width: 600px) {
  .import-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.cell-wrap {
  display: flex;
  align-items: center;
  min-width: 0;
}
.cell-content {
  min-width: 0;
}
.cell-truncate {
  display: inline-block;
  max-width: 16rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
/* SPA-21s：声明列宽区间的列，下限与上限都由单元格内联样式给出（min-width/max-width），
   这里只保证内容参与布局，不写死像素 */
.cell-content[style*='max-width'] {
  display: inline-block;
}
.cell-num {
  justify-content: flex-end;
  font-variant-numeric: tabular-nums;
}
.cell-end {
  justify-content: flex-end;
}
.cell-center {
  justify-content: center;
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
/* 表单弹窗：宽屏三列、中屏两列、窄屏单列（D-01） */
.form-dialog-body {
  overflow-y: auto;
}
.form-section + .form-section {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.form-section-title {
  margin-bottom: 12px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 20px;
  align-items: start;
}
.form-field {
  min-width: 0;
}
.form-field--wide {
  grid-column: 1 / -1;
}
.form-actions {
  position: sticky;
  bottom: 0;
  z-index: 2;
  gap: 8px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgb(var(--v-theme-surface));
}
.form-required-hint {
  font-size: 12px;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
@media (max-width: 1199.98px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 959.98px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .form-dialog-card {
    border-radius: 0;
  }
}
.detail-label {
  width: 180px;
}
.detail-group-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: rgba(var(--v-theme-on-surface), 0.6);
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
/* 长文本（如带参数的网址）截断显示，避免整张表格被单列撑破；
   声明了列宽区间的列（内联 maxWidth）以自己的上限为准（SPA-21s） */
.cell-wrap > :deep(a),
.cell-wrap > :deep(span) {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cell-wrap > .cell-content[style*='max-width'],
.cell-wrap > .cell-content.cell-truncate {
  max-width: unset;
  overflow: visible;
  text-overflow: clip;
  white-space: normal;
}
/* 省略展示由 .cell-truncate 自己负责（上限来自内联 maxWidth） */
.cell-wrap > .cell-content.cell-truncate.cell-truncate {
  display: inline-block;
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
/* 行内启用/停用开关：紧凑显示，不抢占列宽 */
.cell-switch {
  flex: 0 0 auto;
  margin: -8px 0;
}
.cell-json {
  max-height: 320px;
  overflow: auto;
  margin: 0;
  padding: 8px;
  border: 1px solid rgba(128, 128, 128, 0.24);
  border-radius: 4px;
  background: rgba(128, 128, 128, 0.06);
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}
.cell-json-preview {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
}
.audit-result-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 11px 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
  white-space: nowrap;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
}
.audit-result-badge__icon {
  font-size: 11px;
  line-height: 1;
}
.audit-result-badge--success {
  color: #047857;
  border-color: #a7f3d0;
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
}
.audit-result-badge--fail {
  color: #b91c1c;
  border-color: #fecaca;
  background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
}
:deep(.v-data-table__td) {
  white-space: nowrap;
}
</style>
