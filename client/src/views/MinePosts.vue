<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { RefreshCw, Check, Trash2, Pencil } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import ItemCard from '../components/ItemCard.vue';
import EmptyState from '../components/EmptyState.vue';
import { get, patch, del } from '../lib/api';
import { confirmDialog } from '../lib/confirm';
import { toast } from '../lib/toast';
import { usePullToRefresh } from '../lib/pullToRefresh';

const router = useRouter();
const items = ref([]);
const loading = ref(true);
const loaded = ref(false);
const archived = ref(0);

async function load() {
  try {
    const data = await get(`/me/posts?archived=${archived.value}`);
    items.value = data.items;
    loaded.value = true;
  } catch (error) {
    toast(error.message);
  } finally {
    loading.value = false;
  }
}

function switchTab(val) {
  if (archived.value === val) return;
  archived.value = val;
  loading.value = true;
  load();
}

const { distance, refreshing } = usePullToRefresh(load);

async function markClaimed(item) {
  const ok = await confirmDialog({
    title: '标记已认领',
    message: `确认「${item.title}」已被失主认领？`,
    confirmText: '确认标记'
  });
  if (!ok) return;
  try {
    await patch(`/items/${item.id}/status`, { status: 'claimed' });
    item.status = 'claimed';
    toast('已标记为已认领');
  } catch (error) {
    toast(error.message);
  }
}

async function removeItem(item) {
  const ok = await confirmDialog({
    title: '删除帖子',
    message: '删除后无法恢复，确定要删除吗？',
    confirmText: '删除',
    danger: true
  });
  if (!ok) return;
  try {
    await del(`/items/${item.id}`);
    items.value = items.value.filter((i) => i.id !== item.id);
    toast('已删除');
  } catch (error) {
    toast(error.message);
  }
}

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-page pb-24">
    <AppHeader title="我的发布" />

    <div
      class="flex items-center justify-center overflow-hidden text-aux text-muted transition-all"
      :style="{ height: distance > 0 ? `${Math.max(distance, 28)}px` : '0px', opacity: distance > 0 ? 1 : 0 }"
    >
      <RefreshCw :size="15" :stroke-width="1.75" :class="refreshing ? 'animate-spin' : ''" />
      <span class="ml-1">{{ refreshing ? '刷新中…' : '下拉刷新' }}</span>
    </div>

    <div class="px-4 pt-3">
      <div class="mb-3 flex rounded-full bg-white p-1 shadow-card">
        <button
          class="flex-1 rounded-full py-1.5 text-body transition"
          :class="archived === 0 ? 'bg-primary text-white' : 'text-muted'"
          @click="switchTab(0)"
        >
          进行中
        </button>
        <button
          class="flex-1 rounded-full py-1.5 text-body transition"
          :class="archived === 1 ? 'bg-primary text-white' : 'text-muted'"
          @click="switchTab(1)"
        >
          已归档
        </button>
      </div>

      <div v-if="loading" class="space-y-3">
        <div v-for="i in 3" :key="i" class="h-[96px] animate-pulse rounded-card bg-white/70"></div>
      </div>

      <div v-else-if="items.length" class="space-y-3">
        <ItemCard v-for="item in items" :key="item.id" :item="item" :show-report="false">
          <template #actions>
            <button
              class="flex h-11 flex-1 items-center justify-center gap-1.5 border-r border-line text-aux text-ink active:bg-page"
              @click="router.push(`/publish?edit=${item.id}`)"
            >
              <Pencil :size="15" :stroke-width="1.75" />
              编辑
            </button>
            <button
              v-if="!archived && item.status === 'open'"
              class="flex h-11 flex-1 items-center justify-center gap-1.5 border-r border-line text-aux text-primary active:bg-page"
              @click="markClaimed(item)"
            >
              <Check :size="15" :stroke-width="1.75" />
              标记已认领
            </button>
            <span
              v-else
              class="flex h-11 flex-1 items-center justify-center border-r border-line text-aux text-muted"
            >
              已认领
            </span>
            <button
              class="flex h-11 flex-1 items-center justify-center gap-1.5 text-aux text-[#E15B5B] active:bg-page"
              @click="removeItem(item)"
            >
              <Trash2 :size="15" :stroke-width="1.75" />
              删除
            </button>
          </template>
        </ItemCard>
      </div>

      <EmptyState
        v-else-if="loaded"
        :title="archived ? '暂无归档帖子' : '还没有发布记录'"
        :hint="archived ? '帖子超过 30 天或手动标记后会归档到这里' : '点击底部 + 发布第一条招领信息'"
      >
        <template #default>
          <button v-if="!archived" class="btn-primary mt-5 px-6" @click="router.push('/publish')">去发布</button>
        </template>
      </EmptyState>
    </div>
  </div>
</template>
