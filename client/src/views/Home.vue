<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { Search, Sparkles, Flag, Check, ChevronRight } from 'lucide-vue-next';
import TypeCard from '../components/TypeCard.vue';
import ItemCard from '../components/ItemCard.vue';
import EmptyState from '../components/EmptyState.vue';
import BaseSheet from '../components/BaseSheet.vue';
import { TYPES, getTypeMeta, ICONS } from '../lib/types';
import { campusOptions } from '../lib/campuses';
import { useCustomTypes } from '../lib/customTypes';
import { get, qs } from '../lib/api';
import { toast } from '../lib/toast';
import { useReport } from '../lib/useReport';

const keyword = ref('');
const kind = ref('found');
const campus = ref('全部');
const campuses = campusOptions();
const { customTypes } = useCustomTypes();
const { report, reasons, start: startReport, submit: submitReport } = useReport();

const kindTabs = [
  { key: 'found', label: '招领' },
  { key: 'lost', label: '寻物' }
];

const allTypes = computed(() => {
  const list = [...TYPES, ...customTypes.value.map((name) => getTypeMeta(name))];
  return kind.value === 'lost' ? list.filter((type) => !type.special) : list;
});

const visibleTypes = computed(() => {
  const q = keyword.value.trim();
  if (!q) return allTypes.value;
  return allTypes.value.filter((type) => type.name.includes(q));
});

const searchItems = ref([]);
const searching = ref(false);
const searchTotal = ref(0);
let searchTimer = null;

const latest = ref([]);
const latestLoading = ref(false);
const sort = ref('latest');
const matches = ref([]);

async function fetchMatches() {
  try {
    const data = await get('/me/matches');
    matches.value = data.matches || [];
  } catch {
    /* 未登录或无匹配时静默 */
  }
}

async function fetchLatest() {
  latestLoading.value = true;
  try {
    const data = await get(
      `/items${qs({ kind: kind.value, limit: 5, sort: sort.value === 'hot' ? 'hot' : undefined, campus: campus.value })}`
    );
    latest.value = data.items;
  } catch (error) {
    toast(error.message);
  } finally {
    latestLoading.value = false;
  }
}

async function runSearch() {
  const q = keyword.value.trim();
  if (!q) {
    searchItems.value = [];
    searchTotal.value = 0;
    return;
  }
  searching.value = true;
  try {
    const data = await get(`/items${qs({ q, kind: kind.value, limit: 20, campus: campus.value })}`);
    searchItems.value = data.items;
    searchTotal.value = data.total ?? data.items.length;
  } catch (error) {
    toast(error.message);
  } finally {
    searching.value = false;
  }
}

watch(keyword, () => {
  clearTimeout(searchTimer);
  if (!keyword.value.trim()) {
    searchItems.value = [];
    searchTotal.value = 0;
    return;
  }
  searchTimer = setTimeout(runSearch, 250);
});

watch(kind, () => {
  fetchLatest();
  if (keyword.value.trim()) runSearch();
});

watch(sort, fetchLatest);

watch(campus, () => {
  fetchLatest();
  if (keyword.value.trim()) runSearch();
});

onMounted(() => {
  fetchLatest();
  fetchMatches();
});
</script>

<template>
  <div class="min-h-screen bg-page px-4 pb-28 pt-6">
    <div class="flex items-end justify-between">
      <div>
        <h1 class="text-title text-ink">失物招领</h1>
        <p class="mt-1 text-aux text-muted">
          {{ kind === 'lost' ? '发布寻物信息，让大家帮你留意' : '选择类型，看看有没有你丢失的物品' }}
        </p>
      </div>
    </div>

    <div class="mt-4 grid grid-cols-2 gap-1 rounded-field bg-white p-1 shadow-card">
      <button
        v-for="tab in kindTabs"
        :key="tab.key"
        class="h-8 rounded-[8px] text-aux transition-colors"
        :class="kind === tab.key ? 'bg-primary-soft font-medium text-primary' : 'text-muted'"
        @click="kind = tab.key"
      >
        {{ tab.label }}
      </button>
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

    <div class="relative mt-3">
      <Search
        :size="18"
        :stroke-width="1.75"
        class="absolute left-3.5 top-1/2 -translate-y-1/2 text-placeholder"
      />
      <input
        v-model="keyword"
        type="search"
        class="field pl-10"
        placeholder="搜索类型 / 物品名称"
        autocomplete="off"
      />
    </div>

    <!-- 搜索结果 -->
    <template v-if="keyword.trim()">
      <div v-if="visibleTypes.length" class="mt-5">
        <p class="mb-3 text-aux text-muted">相关类型</p>
        <div class="grid grid-cols-2 gap-3">
          <TypeCard v-for="type in visibleTypes" :key="type.name" :type="type" />
        </div>
      </div>

      <div class="mt-6">
        <div class="mb-3 flex items-center justify-between">
          <p class="text-aux text-muted">相关物品</p>
          <span class="text-aux text-placeholder">共 {{ searchTotal }} 条</span>
        </div>

        <div v-if="searching && !searchItems.length" class="space-y-3">
          <div v-for="i in 2" :key="i" class="h-[96px] animate-pulse rounded-card bg-white/70"></div>
        </div>

        <div v-else-if="searchItems.length" class="space-y-3">
          <ItemCard v-for="item in searchItems" :key="item.id" :item="item" @report="startReport" />
        </div>

        <EmptyState
          v-else
          title="没有找到相关物品"
          hint="换个关键词，或直接进入对应类型看看"
        />
      </div>
    </template>

    <!-- 默认：类型 + 最新动态 -->
    <template v-else>
      <div class="mt-5 grid grid-cols-2 gap-3">
        <TypeCard v-for="type in visibleTypes" :key="type.name" :type="type" />
      </div>

      <!-- 智能匹配：根据我的帖子推荐 -->
      <div v-if="matches.length" class="mt-6 rounded-card bg-white p-4 shadow-card">
        <div class="mb-1 flex items-center gap-1.5">
          <Sparkles :size="16" :stroke-width="1.75" class="text-[#F0A020]" />
          <h2 class="text-card-title text-ink">智能匹配</h2>
        </div>
        <p class="mb-3 text-aux text-muted">根据你发布的帖子，找到这些可能相关的信息</p>
        <div class="space-y-2">
          <router-link
            v-for="m in matches"
            :key="m.id"
            :to="`/item/${m.id}`"
            class="flex items-center gap-3 rounded-field bg-page p-2.5 active:scale-[0.99]"
          >
            <div
              class="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-field"
              :style="{ backgroundColor: getTypeMeta(m.type).bg, color: getTypeMeta(m.type).fg }"
            >
              <component :is="ICONS[getTypeMeta(m.type).icon]" :size="18" :stroke-width="1.75" />
            </div>
            <div class="min-w-0 flex-1">
              <p class="truncate text-body text-ink">{{ m.title }}</p>
              <p class="mt-0.5 truncate text-aux text-muted">
                匹配你的{{ m.matched_item_kind === 'lost' ? '寻物' : '招领' }}「{{ m.matched_item_title }}」
              </p>
            </div>
            <ChevronRight :size="14" :stroke-width="1.75" class="text-placeholder" />
          </router-link>
        </div>
      </div>

      <div class="mt-8">
        <div class="mb-3 flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <Sparkles :size="15" :stroke-width="1.75" class="text-primary" />
            <h2 class="text-card-title text-ink">{{ sort === 'hot' ? '热门动态' : '最新动态' }}</h2>
          </div>
          <div class="flex rounded-full bg-white p-0.5 shadow-card">
            <button
              class="rounded-full px-3 py-1 text-[12px] transition"
              :class="sort === 'latest' ? 'bg-primary-soft text-primary' : 'text-muted'"
              @click="sort = 'latest'"
            >
              最新
            </button>
            <button
              class="rounded-full px-3 py-1 text-[12px] transition"
              :class="sort === 'hot' ? 'bg-primary-soft text-primary' : 'text-muted'"
              @click="sort = 'hot'"
            >
              热门
            </button>
          </div>
        </div>

        <div v-if="latestLoading && !latest.length" class="space-y-3">
          <div v-for="i in 2" :key="i" class="h-[96px] animate-pulse rounded-card bg-white/70"></div>
        </div>

        <div v-else-if="latest.length" class="space-y-3">
          <ItemCard v-for="item in latest" :key="item.id" :item="item" @report="startReport" />
        </div>

        <p v-else class="py-8 text-center text-aux text-muted">还没有{{ kind === 'lost' ? '寻物' : '招领' }}信息</p>
      </div>

      <p class="mt-8 text-center text-aux text-placeholder">
        {{ kind === 'lost' ? '丢了东西？点击底部 + 发布寻物' : '捡到物品？点击底部 + 发布招领' }}
      </p>
    </template>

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
