<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  Users,
  Trash2,
  Eye,
  LogOut,
  RefreshCw,
  Flag,
  Check,
  X,
  Download
} from 'lucide-vue-next';
import BaseSheet from '../components/BaseSheet.vue';
import { useAuthStore } from '../stores/auth';
import { get, patch, del } from '../lib/api';
import { toast } from '../lib/toast';
import { confirmDialog } from '../lib/confirm';
import { formatDateTime, initial } from '../lib/utils';
import { getTypeMeta } from '../lib/types';
import { usePullToRefresh } from '../lib/pullToRefresh';

const auth = useAuthStore();
const router = useRouter();

const tabs = [
  { key: 'overview', label: '总览' },
  { key: 'posts', label: '帖子' },
  { key: 'users', label: '用户' },
  { key: 'reports', label: '举报' }
];

const tab = ref('overview');
const stats = ref({ total: 0, open: 0, claimed: 0, users: 0, pending_reports: 0 });
const items = ref([]);
const users = ref([]);
const reports = ref([]);
const loading = ref(true);
const detailOpen = ref(false);
const detail = ref(null);
const detailLoading = ref(false);
const exporting = ref(false);

async function exportCsv(scope) {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const res = await fetch(`/api/admin/export?scope=${scope}`, {
      headers: { Authorization: `Bearer ${auth.token}` }
    });
    if (!res.ok) throw new Error('导出失败，请重试');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scope === 'items' ? '帖子' : '用户'}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('已导出 CSV');
  } catch (error) {
    toast(error.message);
  } finally {
    exporting.value = false;
  }
}

const statCards = computed(() => [
  { label: '总帖子数', value: stats.value.total, icon: FileText, bg: '#EAF0FF', fg: '#3B6EF6' },
  { label: '待认领', value: stats.value.open, icon: Clock, bg: '#FBF3E2', fg: '#C79A3C' },
  { label: '已认领', value: stats.value.claimed, icon: CheckCircle2, bg: '#EAF3EA', fg: '#5E9260' },
  { label: '注册用户', value: stats.value.users, icon: Users, bg: '#F3ECF9', fg: '#8A62B8' },
  {
    label: '待处理举报',
    value: stats.value.pending_reports,
    icon: Flag,
    bg: '#FDF0F0',
    fg: '#E15B5B'
  }
]);

async function loadAll() {
  loading.value = true;
  try {
    const [statData, itemData, userData, reportData] = await Promise.all([
      get('/admin/stats'),
      get('/admin/items'),
      get('/admin/users'),
      get('/admin/reports')
    ]);
    stats.value = statData.stats;
    items.value = itemData.items;
    users.value = userData.users;
    reports.value = reportData.reports;
  } catch (error) {
    toast(error.message);
  } finally {
    loading.value = false;
  }
}

async function handleReport(report, status) {
  const isResolve = status === 'resolved';
  const ok = await confirmDialog({
    title: isResolve ? '标记已处理' : '忽略举报',
    message: isResolve
      ? '确认该举报已处理完毕？'
      : '确认忽略该举报？帖子将继续正常展示。',
    confirmText: isResolve ? '已处理' : '忽略',
    danger: !isResolve
  });
  if (!ok) return;
  try {
    await patch(`/admin/reports/${report.id}`, { status });
    report.status = status;
    const statData = await get('/admin/stats');
    stats.value = statData.stats;
    toast(isResolve ? '已标记为已处理' : '已忽略该举报');
  } catch (error) {
    toast(error.message);
  }
}

async function openDetail(item) {
  detailOpen.value = true;
  detailLoading.value = true;
  detail.value = null;
  try {
    const data = await get(`/admin/items/${item.id}`);
    detail.value = data.item;
  } catch (error) {
    toast(error.message);
  } finally {
    detailLoading.value = false;
  }
}

async function toggleStatus(item) {
  const next = item.status === 'open' ? 'claimed' : 'open';
  try {
    await patch(`/items/${item.id}/status`, { status: next });
    item.status = next;
    const target = items.value.find((i) => i.id === item.id);
    if (target) target.status = next;
    if (detail.value && detail.value.id === item.id) detail.value.status = next;
    const statData = await get('/admin/stats');
    stats.value = statData.stats;
    toast(next === 'claimed' ? '已标记为已认领' : '已恢复为待认领');
  } catch (error) {
    toast(error.message);
  }
}

async function removeItem(item) {
  const ok = await confirmDialog({
    title: '删除帖子',
    message: `确定删除「${item.title}」？删除后无法恢复。`,
    confirmText: '删除',
    danger: true
  });
  if (!ok) return;
  try {
    await del(`/items/${item.id}`);
    items.value = items.value.filter((i) => i.id !== item.id);
    reports.value.forEach((report) => {
      if (report.item_id === item.id) {
        report.item_title = null;
        report.item_status = null;
      }
    });
    const statData = await get('/admin/stats');
    stats.value = statData.stats;
    if (detail.value && detail.value.id === item.id) detailOpen.value = false;
    toast('已删除');
  } catch (error) {
    toast(error.message);
  }
}

async function removeUser(user) {
  const ok = await confirmDialog({
    title: '删除用户',
    message: `确定删除「${user.name}」及其发布内容？`,
    confirmText: '删除',
    danger: true
  });
  if (!ok) return;
  try {
    await del(`/admin/users/${user.id}`);
    users.value = users.value.filter((u) => u.id !== user.id);
    const [statData, itemData] = await Promise.all([get('/admin/stats'), get('/admin/items')]);
    stats.value = statData.stats;
    items.value = itemData.items;
    toast('用户已删除');
  } catch (error) {
    toast(error.message);
  }
}

async function logout() {
  const ok = await confirmDialog({
    title: '退出登录',
    message: '确定要退出管理后台吗？',
    confirmText: '退出',
    danger: true
  });
  if (!ok) return;
  auth.logout();
  router.replace('/login');
}

onMounted(loadAll);

const { distance, refreshing } = usePullToRefresh(loadAll);
</script>

<template>
  <div class="min-h-screen bg-page pb-10">
    <header class="sticky top-0 z-30 bg-page px-4 pb-3 pt-3">
      <div class="flex h-11 items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="grid h-8 w-8 place-items-center rounded-full bg-primary-soft text-primary">
            <ShieldCheck :size="18" :stroke-width="1.75" />
          </span>
          <h1 class="text-[17px] font-semibold text-ink">管理后台</h1>
        </div>
        <button class="flex items-center gap-1 text-aux text-muted" @click="logout">
          <LogOut :size="14" :stroke-width="1.75" />
          退出登录
        </button>
      </div>

      <div class="mt-3 grid grid-cols-4 rounded-field bg-white p-1 shadow-card">
        <button
          v-for="item in tabs"
          :key="item.key"
          class="h-8 rounded-[8px] text-aux transition-colors"
          :class="tab === item.key ? 'bg-primary-soft font-medium text-primary' : 'text-muted'"
          @click="tab = item.key"
        >
          {{ item.label }}
        </button>
      </div>
    </header>

    <div
      class="flex items-center justify-center overflow-hidden text-aux text-muted transition-all"
      :style="{ height: distance > 0 ? `${Math.max(distance, 28)}px` : '0px', opacity: distance > 0 ? 1 : 0 }"
    >
      <RefreshCw :size="15" :stroke-width="1.75" :class="refreshing ? 'animate-spin' : ''" />
      <span class="ml-1">{{ refreshing ? '刷新中…' : '下拉刷新' }}</span>
    </div>

    <div class="px-4 pt-4">
      <div v-if="loading" class="flex items-center justify-center gap-2 py-16 text-aux text-muted">
        <RefreshCw :size="16" :stroke-width="1.75" class="animate-spin" />
        加载中…
      </div>

      <!-- 数据总览 -->
      <template v-else-if="tab === 'overview'">
        <div class="grid grid-cols-2 gap-3">
          <div v-for="card in statCards" :key="card.label" class="rounded-card bg-white p-4 shadow-card">
            <span
              class="grid h-9 w-9 place-items-center rounded-full"
              :style="{ backgroundColor: card.bg, color: card.fg }"
            >
              <component :is="card.icon" :size="18" :stroke-width="1.75" />
            </span>
            <p class="mt-3 text-[24px] font-semibold leading-none text-ink">{{ card.value }}</p>
            <p class="mt-1.5 text-aux text-muted">{{ card.label }}</p>
          </div>
        </div>

        <div class="mt-4 rounded-card bg-white p-4 shadow-card">
          <h2 class="text-card-title text-ink">运营提示</h2>
          <p class="mt-2 text-body leading-relaxed text-muted">
            在帖子管理中可以查看水卡完整卡号与证件姓名、删除违规内容或调整认领状态；在用户管理中可清理异常账号。
          </p>
        </div>
      </template>

      <!-- 帖子管理 -->
      <template v-else-if="tab === 'posts'">
        <div class="mb-3 flex items-center justify-between">
          <p class="text-aux text-muted">共 {{ items.length }} 条帖子</p>
          <button
            class="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-aux text-primary shadow-card active:scale-95"
            :disabled="exporting"
            @click="exportCsv('items')"
          >
            <Download :size="13" :stroke-width="1.75" />
            {{ exporting ? '导出中…' : '导出 CSV' }}
          </button>
        </div>

        <div class="space-y-3">
          <div v-for="item in items" :key="item.id" class="rounded-card bg-white p-3 shadow-card">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span
                    class="shrink-0 rounded-full px-1.5 py-0.5 text-[11px]"
                    :style="{
                      backgroundColor: getTypeMeta(item.type).bg,
                      color: getTypeMeta(item.type).fg
                    }"
                  >
                    {{ item.type }}
                  </span>
                  <span
                    v-if="item.kind === 'lost'"
                    class="shrink-0 rounded bg-[#FBF3E2] px-1 py-0.5 text-[10px] leading-none text-[#C79A3C]"
                  >
                    寻物
                  </span>
                  <span class="truncate text-body font-medium text-ink">{{ item.title }}</span>
                </div>
                <p class="mt-1.5 truncate text-aux text-muted">
                  {{ item.publisher_name || '未知用户' }} · {{ formatDateTime(item.created_at) }}
                </p>
              </div>
              <span
                class="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px]"
                :class="item.status === 'claimed' ? 'bg-[#F1F2F4] text-muted' : 'bg-primary-soft text-primary'"
              >
                {{ item.kind === 'lost' ? (item.status === 'claimed' ? '已找回' : '寻找中') : item.status === 'claimed' ? '已认领' : '待认领' }}
              </span>
            </div>

            <div class="mt-3 flex gap-2">
              <button
                class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-page text-aux text-primary"
                @click="openDetail(item)"
              >
                <Eye :size="14" :stroke-width="1.75" />
                完整信息
              </button>
              <button
                class="flex h-9 flex-1 items-center justify-center rounded-field bg-page text-aux text-ink"
                @click="toggleStatus(item)"
              >
                {{ item.status === 'open' ? '标记已认领' : '恢复待认领' }}
              </button>
              <button
                class="flex h-9 w-10 items-center justify-center rounded-field bg-[#FDF0F0] text-[#E15B5B]"
                aria-label="删除帖子"
                @click="removeItem(item)"
              >
                <Trash2 :size="15" :stroke-width="1.75" />
              </button>
            </div>
          </div>
        </div>

        <p v-if="!items.length" class="py-16 text-center text-body text-muted">暂无帖子</p>
      </template>

      <!-- 用户管理 -->
      <template v-else-if="tab === 'users'">
        <div class="mb-3 flex items-center justify-between">
          <p class="text-aux text-muted">共 {{ users.length }} 个账号</p>
          <button
            class="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-aux text-primary shadow-card active:scale-95"
            :disabled="exporting"
            @click="exportCsv('users')"
          >
            <Download :size="13" :stroke-width="1.75" />
            {{ exporting ? '导出中…' : '导出 CSV' }}
          </button>
        </div>

        <div class="space-y-3">
          <div v-for="user in users" :key="user.id" class="flex items-center gap-3 rounded-card bg-white p-3 shadow-card">
            <span
              class="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[15px] font-medium"
              :class="user.role === 'admin' ? 'bg-[#FBF3E2] text-[#C79A3C]' : 'bg-primary-soft text-primary'"
            >
              {{ initial(user.name) }}
            </span>
            <div class="min-w-0 flex-1">
              <p class="flex items-center gap-1.5 truncate text-body font-medium text-ink">
                {{ user.name }}
                <span v-if="user.role === 'admin'" class="rounded-full bg-[#FBF3E2] px-1.5 text-[10px] text-[#C79A3C]">
                  管理员
                </span>
              </p>
              <p class="mt-0.5 truncate text-aux text-muted">
                {{ user.student_no }} · {{ user.phone }}
              </p>
            </div>
            <div class="shrink-0 text-right">
              <p class="text-body font-medium text-ink">{{ user.post_count }}</p>
              <p class="text-[11px] text-muted">发布</p>
            </div>
            <button
              v-if="user.role !== 'admin'"
              class="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FDF0F0] text-[#E15B5B]"
              aria-label="删除用户"
              @click="removeUser(user)"
            >
              <Trash2 :size="14" :stroke-width="1.75" />
            </button>
          </div>
        </div>
      </template>

      <!-- 举报处理 -->
      <template v-else>
        <p class="mb-3 text-aux text-muted">
          共 {{ reports.length }} 条举报 · 待处理
          {{ reports.filter((r) => r.status === 'pending').length }} 条
        </p>

        <div v-if="reports.length" class="space-y-3">
          <div v-for="report in reports" :key="report.id" class="rounded-card bg-white p-3 shadow-card">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-1.5">
                  <span
                    v-if="report.item_kind === 'lost'"
                    class="shrink-0 rounded bg-[#FBF3E2] px-1 py-0.5 text-[10px] leading-none text-[#C79A3C]"
                  >
                    寻物
                  </span>
                  <span class="truncate text-body font-medium text-ink">
                    {{ report.item_title || '帖子已删除' }}
                  </span>
                </p>
                <p class="mt-1 text-aux text-muted">
                  {{ report.reporter_name || '未知用户' }}（{{ report.reporter_no || '—' }}）·
                  {{ formatDateTime(report.created_at) }}
                </p>
                <p class="mt-1 text-aux text-ink">举报原因：{{ report.reason }}</p>
              </div>
              <span
                class="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px]"
                :class="
                  report.status === 'pending'
                    ? 'bg-[#FDF0F0] text-[#E15B5B]'
                    : 'bg-[#F1F2F4] text-muted'
                "
              >
                {{ report.status === 'pending' ? '待处理' : report.status === 'resolved' ? '已处理' : '已忽略' }}
              </span>
            </div>

            <div v-if="report.status === 'pending'" class="mt-3 flex gap-2">
              <button
                class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-page text-aux text-[#5E9260]"
                @click="handleReport(report, 'resolved')"
              >
                <Check :size="14" :stroke-width="1.75" />
                已处理
              </button>
              <button
                class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-page text-aux text-muted"
                @click="handleReport(report, 'dismissed')"
              >
                <X :size="14" :stroke-width="1.75" />
                忽略
              </button>
              <button
                v-if="report.item_title"
                class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-[#FDF0F0] text-aux text-[#E15B5B]"
                @click="removeItem({ id: report.item_id, title: report.item_title })"
              >
                <Trash2 :size="14" :stroke-width="1.75" />
                删除帖子
              </button>
            </div>
          </div>
        </div>

        <p v-else class="py-16 text-center text-body text-muted">暂无举报记录</p>
      </template>
    </div>

    <BaseSheet :open="detailOpen" title="帖子完整信息" @close="detailOpen = false">
      <div v-if="detailLoading" class="py-10 text-center text-aux text-muted">加载中…</div>
      <div v-else-if="detail" class="space-y-3 pt-1">
        <div class="rounded-card bg-page p-4">
          <div class="flex items-center justify-between">
            <span class="text-body text-muted">类型</span>
            <span class="text-body font-medium text-ink">{{ detail.type }}</span>
          </div>
          <div class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">标题</span>
            <span class="text-body font-medium text-ink">{{ detail.title }}</span>
          </div>
          <div v-if="detail.card_no" class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">完整卡号</span>
            <span class="text-body font-medium tracking-wide text-ink">{{ detail.card_no }}</span>
          </div>
          <div v-if="detail.card_no_masked" class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">脱敏卡号</span>
            <span class="text-body text-ink">{{ detail.card_no_masked }}</span>
          </div>
          <div v-if="detail.id_name" class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">证件姓名</span>
            <span class="text-body font-medium text-ink">{{ detail.id_name }}</span>
          </div>
          <div class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">发布者</span>
            <span class="text-body font-medium text-ink">{{ detail.publisher_name }}</span>
          </div>
          <div class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">联系方式</span>
            <span class="text-body font-medium text-ink">{{ detail.contact }}</span>
          </div>
          <div class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">地点 / 时间</span>
            <span class="text-body text-ink">{{ detail.place }} · {{ formatDateTime(detail.lost_time) }}</span>
          </div>
          <div class="mt-2.5 flex items-center justify-between">
            <span class="text-body text-muted">状态</span>
            <span class="text-body text-ink">{{ detail.status === 'claimed' ? '已认领' : '待认领' }}</span>
          </div>
        </div>

        <div v-if="detail.description" class="rounded-card bg-page p-4">
          <p class="text-aux text-muted">描述</p>
          <p class="mt-1.5 whitespace-pre-line text-body text-ink">{{ detail.description }}</p>
        </div>

        <div v-if="detail.images && detail.images.length" class="grid grid-cols-3 gap-2">
          <img
            v-for="(image, index) in detail.images"
            :key="index"
            :src="image"
            alt="帖子图片"
            class="aspect-square w-full rounded-field object-cover"
          />
        </div>

        <div class="flex gap-2 pt-1">
          <button class="btn-ghost flex-1" @click="toggleStatus(detail)">
            {{ detail.status === 'open' ? '标记已认领' : '恢复待认领' }}
          </button>
          <button
            class="flex-1 rounded-field bg-[#FDF0F0] text-body font-medium text-[#E15B5B]"
            @click="removeItem(detail)"
          >
            删除帖子
          </button>
        </div>
      </div>
    </BaseSheet>
  </div>
</template>
