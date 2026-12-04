<script setup>
import { onMounted, ref } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import ItemCard from '../components/ItemCard.vue';
import EmptyState from '../components/EmptyState.vue';
import { get } from '../lib/api';
import { toast } from '../lib/toast';
import { useReport } from '../lib/useReport';
import BaseSheet from '../components/BaseSheet.vue';
import { Flag, Check } from 'lucide-vue-next';

const items = ref([]);
const loading = ref(true);
const { report, reasons, start: startReport, submit: submitReport } = useReport();

async function load() {
  loading.value = true;
  try {
    const data = await get('/me/favorites');
    items.value = data.items || [];
  } catch (e) {
    toast(e.message);
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-page pb-28">
    <AppHeader title="我的收藏" />
    <div class="px-4 pt-3">
      <div v-if="loading" class="mt-20 text-center text-aux text-muted">加载中…</div>
      <div v-else-if="items.length === 0" class="mt-20">
        <EmptyState text="还没有收藏任何帖子" />
      </div>
      <div v-else class="space-y-3">
        <ItemCard v-for="item in items" :key="item.id" :item="item" @report="startReport" />
      </div>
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
