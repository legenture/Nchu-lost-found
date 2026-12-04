<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { Search, RefreshCw, Loader2, Flag, Check } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import ItemCard from '../components/ItemCard.vue';
import EmptyState from '../components/EmptyState.vue';
import FilterBar from '../components/FilterBar.vue';
import BaseSheet from '../components/BaseSheet.vue';
import { getTypeMeta, ICONS } from '../lib/types';
import { campusOptions } from '../lib/campuses';
import { get, qs } from '../lib/api';
import { formatTime, statusLabel } from '../lib/utils';
import { usePullToRefresh } from '../lib/pullToRefresh';
import { toast } from '../lib/toast';
import { useReport } from '../lib/useReport';

const route = useRoute();
const meta = computed(() => getTypeMeta(route.params.type));
const special = computed(() => meta.value.special || '');
const PAGE_SIZE = 10;
const { report, reasons, start: startReport, submit: submitReport } = useReport();

/* 通用列表 */
const keyword = ref('');
const campus = ref('全部');
const campuses = campusOptions();
const filters = reactive({});
const items = ref([]);
const total = ref(0);
const loading = ref(false);
const loadingMore = ref(false);
const loaded = ref(false);

/* 水卡 / 证件 */
const queryValue = ref('');
const results = ref([]);
const searched = ref(false);
const searching = ref(false);

let debounceTimer = null;
let cardTimer = null;
let requestId = 0;

function cleanFilters() {
  Object.keys(filters).forEach((key) => delete filters[key]);
}

async function fetchList(reset = true) {
  const current = ++requestId;
  if (reset) loading.value = true;
  else loadingMore.value = true;
  try {
    const offset = reset ? 0 : items.value.length;
    const params = {
      type: meta.value.name,
      q: keyword.value.trim(),
      campus: campus.value,
      ...filters,
      limit: PAGE_SIZE,
      offset
    };
    const data = await get(`/items${qs(params)}`);
    if (current !== requestId) return;
    items.value = reset ? data.items : [...items.value, ...data.items];
    total.value = typeof data.total === 'number' ? data.total : data.items.length;
    loaded.value = true;
  } catch (error) {
    if (current === requestId) toast(error.message);
  } finally {
    if (current === requestId) {
      loading.value = false;
      loadingMore.value = false;
    }
  }
}

function loadMore() {
  if (loading.value || loadingMore.value) return;
  if (items.value.length >= total.value) return;
  fetchList(false);
}

function scheduleFetch() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(fetchList, 220);
}

function onFiltersUpdate(next) {
  cleanFilters();
  Object.assign(filters, next);
}

async function runSpecialSearch() {
  const value = queryValue.value.trim();
  if (!value) {
    toast(special.value === 'card' ? '请输入完整水卡卡号' : '请输入身份证上的姓名');
    return;
  }
  searching.value = true;
  try {
    const path =
      special.value === 'card'
        ? `/items/search/card${qs({ card_no: value })}`
        : `/items/search/name${qs({ name: value })}`;
    const data = await get(path);
    results.value = data.items;
    searched.value = true;
  } catch (error) {
    toast(error.message);
  } finally {
    searching.value = false;
  }
}

function resetSpecial() {
  queryValue.value = '';
  results.value = [];
  searched.value = false;
  clearTimeout(cardTimer);
}

watch(
  () => route.params.type,
  () => {
    keyword.value = '';
    cleanFilters();
    items.value = [];
    loaded.value = false;
    resetSpecial();
    if (!special.value) fetchList();
  }
);

watch(keyword, () => {
  if (!special.value) scheduleFetch();
});

watch(filters, () => {
  if (!special.value) fetchList();
});

watch(campus, () => {
  if (!special.value) fetchList();
});

watch(queryValue, (value) => {
  if (special.value !== 'card') return;
  clearTimeout(cardTimer);
  const digits = value.replace(/\s/g, '');
  if (digits.length >= 10) {
    cardTimer = setTimeout(runSpecialSearch, 450);
  }
});

const { distance, refreshing } = usePullToRefresh(async () => {
  if (special.value) {
    if (searched.value) await runSpecialSearch();
  } else {
    await fetchList();
  }
});

const resultFields = computed(() => {
  if (special.value === 'card') {
    return [
      { label: '卡号', get: (item) => item.card_no_masked },
      { label: '拾取地点', get: (item) => item.place || '—' },
      { label: '拾取时间', get: (item) => formatTime(item.lost_time) }
    ];
  }
  return [
    { label: '姓名', get: (item) => item.id_name_masked },
    { label: '拾取地点', get: (item) => item.place || '—' },
    { label: '拾取时间', get: (item) => formatTime(item.lost_time) }
  ];
});

onMounted(() => {
  if (!special.value) fetchList();
});
</script>

<template>
  <div class="min-h-screen bg-page pb-24">
    <AppHeader :title="meta.name" />

    <div
      class="flex items-center justify-center overflow-hidden text-aux text-muted transition-all"
      :style="{ height: distance > 0 ? `${Math.max(distance, 28)}px` : '0px', opacity: distance > 0 ? 1 : 0 }"
    >
      <RefreshCw :size="15" :stroke-width="1.75" :class="refreshing ? 'animate-spin' : ''" />
      <span class="ml-1">{{ refreshing ? '刷新中…' : '下拉刷新' }}</span>
    </div>

    <!-- 水卡：卡号查询 -->
    <div v-if="special === 'card'" class="px-4 pt-5">
      <div class="rounded-card bg-white p-4 shadow-card">
        <div class="flex items-center gap-2 text-muted">
          <component :is="ICONS[meta.icon]" :size="18" :stroke-width="1.75" />
          <span class="text-aux">输入完整卡号查询，避免误领</span>
        </div>
        <div class="relative mt-3">
          <input
            v-model="queryValue"
            class="field"
            placeholder="请输入你完整水卡卡号"
            inputmode="numeric"
            autocomplete="off"
            @keyup.enter="runSpecialSearch"
          />
        </div>
        <button class="btn-primary mt-3 w-full" :disabled="searching" @click="runSpecialSearch">
          {{ searching ? '查询中…' : '查询' }}
        </button>
      </div>
    </div>

    <!-- 身份证&社保卡：姓名查询 -->
    <div v-else-if="special === 'name'" class="px-4 pt-5">
      <div class="rounded-card bg-white p-4 shadow-card">
        <div class="flex items-center gap-2 text-muted">
          <component :is="ICONS[meta.icon]" :size="18" :stroke-width="1.75" />
          <span class="text-aux">仅展示脱敏姓名，保护个人隐私</span>
        </div>
        <div class="relative mt-3">
          <input
            v-model="queryValue"
            class="field"
            placeholder="请输入身份证上的名字"
            autocomplete="off"
            @keyup.enter="runSpecialSearch"
          />
        </div>
        <button class="btn-primary mt-3 w-full" :disabled="searching" @click="runSpecialSearch">
          {{ searching ? '查询中…' : '查询' }}
        </button>
      </div>
    </div>

    <!-- 通用列表 -->
    <template v-else>
      <div class="px-4 pt-4">
        <div class="relative">
          <Search
            :size="18"
            :stroke-width="1.75"
            class="absolute left-3.5 top-1/2 -translate-y-1/2 text-placeholder"
          />
          <input
            v-model="keyword"
            type="search"
            class="field pl-10"
            placeholder="搜索物品描述"
            autocomplete="off"
          />
        </div>
        <div class="mt-3 flex gap-2 overflow-x-auto pb-1">
          <button
            v-for="c in campuses"
            :key="c"
            class="shrink-0 rounded-full px-3 py-1.5 text-aux transition active:scale-95"
            :class="campus === c ? 'bg-primary text-white' : 'bg-white text-muted shadow-card'"
            @click="campus = c"
          >
            {{ c }}
          </button>
        </div>
        <div class="mt-3">
          <FilterBar :filters="meta.filters" :model="filters" @update="onFiltersUpdate" />
        </div>
      </div>
    </template>

    <div class="px-4 pt-4">
      <!-- 特殊类型结果 -->
      <template v-if="special">
        <div v-if="results.length" class="space-y-3">
          <div v-for="item in results" :key="item.id" class="rounded-card bg-white p-4 shadow-card">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span
                  class="grid h-8 w-8 place-items-center rounded-full"
                  :style="{ backgroundColor: meta.bg, color: meta.fg }"
                >
                  <component :is="ICONS[meta.icon]" :size="16" :stroke-width="1.75" />
                </span>
                <span class="text-card-title text-ink">{{ item.title }}</span>
              </div>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] leading-4"
                :class="
                  item.status === 'claimed' ? 'bg-[#F1F2F4] text-muted' : 'bg-primary-soft text-primary'
                "
              >
                {{ statusLabel(item) }}
              </span>
            </div>

            <dl class="mt-3 space-y-2">
              <div v-for="field in resultFields" :key="field.label" class="flex items-center justify-between">
                <dt class="text-body text-muted">{{ field.label }}</dt>
                <dd class="text-body font-medium text-ink">{{ field.get(item) }}</dd>
              </div>
              <div class="flex items-center justify-between">
                <dt class="text-body text-muted">发布者</dt>
                <dd class="text-body font-medium text-ink">{{ item.publisher_name }}</dd>
              </div>
            </dl>

            <p v-if="item.description" class="mt-3 line-clamp-2 text-aux leading-relaxed text-muted">
              {{ item.description }}
            </p>

            <router-link
              :to="`/item/${item.id}`"
              class="mt-4 flex h-10 items-center justify-center rounded-field bg-page text-body text-primary"
            >
              查看详情
            </router-link>
          </div>
        </div>

        <EmptyState
          v-else-if="searched"
          title="暂无匹配记录"
          :hint="special === 'card' ? '确认卡号是否完整无误' : '换个姓名再试一次'"
        />

        <div v-else class="flex flex-col items-center justify-center py-16 text-center">
          <component
            :is="ICONS[meta.icon]"
            :size="40"
            :stroke-width="1.25"
            class="text-[#C9CED6]"
          />
          <p class="mt-4 text-body text-muted">
            {{ special === 'card' ? '输入完整卡号后开始查询' : '输入姓名后开始查询' }}
          </p>
        </div>
      </template>

      <!-- 通用列表结果 -->
      <template v-else>
        <p v-if="loaded && items.length" class="mb-3 text-aux text-muted">
          共 {{ total }} 条 · 按发布时间排序
        </p>

        <div v-if="loading && !items.length" class="space-y-3">
          <div v-for="i in 3" :key="i" class="h-[96px] animate-pulse rounded-card bg-white/70"></div>
        </div>

        <div v-else-if="items.length" class="space-y-3">
          <ItemCard v-for="item in items" :key="item.id" :item="item" @report="startReport" />
        </div>

        <EmptyState
          v-else-if="loaded"
          title="暂时没有找到相关物品"
          hint="换个筛选条件试试"
        />

        <div v-if="items.length" class="pt-4">
          <button
            v-if="items.length < total"
            class="btn-ghost w-full gap-2"
            :disabled="loadingMore"
            @click="loadMore"
          >
            <Loader2 v-if="loadingMore" :size="16" :stroke-width="1.75" class="animate-spin" />
            {{ loadingMore ? '加载中…' : '加载更多' }}
          </button>
          <p v-else class="text-center text-aux text-placeholder">没有更多了</p>
        </div>
      </template>
    </div>

    <BaseSheet :open="report.open" title="举报帖子" @close="report.open = false">
      <div class="pt-1">
        <p class="text-aux text-muted">请选择举报原因，管理员会尽快核实处理。</p>
        <div class="mt-3 space-y-2">
          <button
            v-for="reason in reasons"
            :key="reason"
            type="button"
            class="flex h-11 w-full items-center justify-between rounded-field border px-3 text-body"
            :class="report.reason === reason ? 'border-primary/30 bg-primary-soft text-primary' : 'border-line text-ink'"
            @click="report.reason = reason"
          >
            {{ reason }}
            <Check v-if="report.reason === reason" :size="16" :stroke-width="1.75" />
          </button>
        </div>
        <button class="btn-primary mt-4 w-full gap-2" :disabled="report.submitting" @click="submitReport">
          <Flag :size="15" :stroke-width="1.75" />
          {{ report.submitting ? '提交中…' : '提交举报' }}
        </button>
      </div>
    </BaseSheet>
  </div>
</template>
