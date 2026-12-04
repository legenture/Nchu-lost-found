<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  MapPin,
  Clock,
  Copy,
  MessageCircle,
  UserRound,
  Shapes,
  Flag,
  Check,
  X,
  Loader2,
  Pencil,
  ChevronRight,
  Inbox,
  Eye,
  Heart,
  Share2,
  Sparkles
} from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import BaseSheet from '../components/BaseSheet.vue';
import { ICONS, getTypeMeta } from '../lib/types';
import { get, post, patch, del, qs } from '../lib/api';
import { formatDateTime, copyText, statusLabel } from '../lib/utils';
import { mapUrl } from '../lib/location';
import { toast } from '../lib/toast';
import { confirmDialog } from '../lib/confirm';

const route = useRoute();
const router = useRouter();

const item = ref(null);
const related = ref([]);
const matches = ref([]);
const applications = ref([]);
const claimsLoading = ref(false);
const loading = ref(true);

const contactOpen = ref(false);
const contactLoading = ref(false);
const publisher = ref(null);
const claimMessage = ref('');
const claimSubmitting = ref(false);

const reportOpen = ref(false);
const reportSubmitting = ref(false);
const reportReason = ref('');
const reportReasons = ['虚假信息', '涉嫌诈骗', '违规内容', '侵犯隐私', '其他'];

const previewIndex = ref(-1);

const meta = computed(() => (item.value ? getTypeMeta(item.value.type) : null));
const hasImages = computed(() => !!(item.value && item.value.images && item.value.images.length));
const isOwner = computed(() => !!(item.value && item.value.is_owner));
const myClaim = computed(() => (item.value ? item.value.my_claim : null));
const isClaimed = computed(() => !!(item.value && item.value.status === 'claimed'));

const placeLabel = computed(() => (item.value && item.value.kind === 'lost' ? '丢失地点' : '拾取地点'));
const location = computed(() => {
  const loc = item.value && item.value.extra && item.value.extra.location;
  return loc && typeof loc.lat === 'number' && typeof loc.lng === 'number' ? loc : null;
});
const locationUrl = computed(() =>
  location.value ? mapUrl(location.value, item.value.title || '失物位置') : ''
);
const timeLabel = computed(() => (item.value && item.value.kind === 'lost' ? '丢失时间' : '拾取时间'));

const CLAIM_STATUS = { pending: '待发布者确认', accepted: '已被接受', rejected: '未通过' };
const claimStatusText = computed(() =>
  myClaim.value ? CLAIM_STATUS[myClaim.value.status] || '待发布者确认' : ''
);

const infoRows = computed(() => {
  if (!item.value) return [];
  const rows = [];
  if (item.value.card_no_masked) rows.push({ label: '卡号', value: item.value.card_no_masked });
  if (item.value.id_name_masked) rows.push({ label: '姓名', value: item.value.id_name_masked });
  rows.push({ label: '类型', value: item.value.type });
  rows.push({ label: placeLabel.value, value: item.value.place || '—' });
  rows.push({ label: timeLabel.value, value: formatDateTime(item.value.lost_time) });
  if (item.value.color) rows.push({ label: '颜色', value: item.value.color });
  if (item.value.subtype) rows.push({ label: '子类型', value: item.value.subtype });
  Object.entries(item.value.extra || {}).forEach(([key, value]) => {
    if (!value || key === 'location') return;
    const labels = {
      mode: '开合方式',
      size: '规格 / 尺码',
      count: '钥匙数量',
      pendant: '挂件',
      pendantColor: '挂件颜色',
      merchant: '商家名称',
      meal: '餐品类型'
    };
    rows.push({ label: labels[key] || key, value });
  });
  return rows;
});

async function loadRelated() {
  try {
    const data = await get(
      `/items${qs({ type: item.value.type, exclude_id: item.value.id, limit: 3 })}`
    );
    related.value = data.items;
  } catch {
    related.value = [];
  }
}

async function loadMatches() {
  try {
    const data = await get(`/items/${item.value.id}/match`);
    matches.value = data.matches || [];
  } catch {
    matches.value = [];
  }
}

async function loadApplications() {
  claimsLoading.value = true;
  try {
    const data = await get(`/items/${item.value.id}/claims`);
    applications.value = data.claims;
  } catch (error) {
    toast(error.message);
  } finally {
    claimsLoading.value = false;
  }
}

async function load() {
  loading.value = true;
  try {
    const data = await get(`/items/${route.params.id}`);
    item.value = data.item;
    claimMessage.value = data.item.my_claim ? data.item.my_claim.message || '' : '';
    await Promise.all([loadRelated(), loadMatches()]);
    if (data.item.is_owner) await loadApplications();
  } catch (error) {
    toast(error.message);
  } finally {
    loading.value = false;
  }
}

async function contactPublisher() {
  if (!item.value || contactLoading.value) return;
  contactLoading.value = true;
  try {
    const data = await post(`/items/${item.value.id}/claim`, { message: claimMessage.value.trim() });
    publisher.value = data.publisher;
    item.value.my_claim = data.claim;
    if (!claimMessage.value) claimMessage.value = data.claim.message || '';
    contactOpen.value = true;
  } catch (error) {
    toast(error.message);
  } finally {
    contactLoading.value = false;
  }
}

async function submitClaimMessage() {
  if (!item.value || claimSubmitting.value) return;
  claimSubmitting.value = true;
  try {
    const data = await post(`/items/${item.value.id}/claim`, { message: claimMessage.value.trim() });
    publisher.value = data.publisher;
    item.value.my_claim = data.claim;
    toast('认领申请已提交');
  } catch (error) {
    toast(error.message);
  } finally {
    claimSubmitting.value = false;
  }
}

async function decide(claim, status) {
  const ok = await confirmDialog({
    title: status === 'accepted' ? '通过认领申请' : '拒绝认领申请',
    message:
      status === 'accepted'
        ? `确认将「${item.value.title}」交给 ${claim.applicant_name || '该同学'}？帖子会自动标记为已${item.value.kind === 'lost' ? '找回' : '认领'}。`
        : '确定拒绝该认领申请吗？',
    confirmText: status === 'accepted' ? '通过' : '拒绝',
    danger: status === 'rejected'
  });
  if (!ok) return;
  try {
    const data = await patch(`/claims/${claim.id}`, { status });
    claim.status = status;
    if (data.item_status === 'claimed') item.value.status = 'claimed';
    toast(status === 'accepted' ? '已通过申请' : '已拒绝申请');
  } catch (error) {
    toast(error.message);
  }
}

async function copyPhone() {
  if (!publisher.value || !publisher.value.phone) return;
  const ok = await copyText(publisher.value.phone);
  toast(ok ? '联系方式已复制' : '复制失败，请手动复制');
}

function goChat(peerId) {
  if (!item.value) return;
  contactOpen.value = false;
  router.push(`/chat/${item.value.id}${peerId ? `?with=${peerId}` : ''}`);
}

async function submitReport() {
  if (!item.value || reportSubmitting.value) return;
  if (!reportReason.value) {
    toast('请选择举报原因');
    return;
  }
  reportSubmitting.value = true;
  try {
    await post(`/items/${item.value.id}/report`, { reason: reportReason.value });
    reportOpen.value = false;
    toast('举报已提交，管理员会尽快处理');
  } catch (error) {
    toast(error.message);
  } finally {
    reportSubmitting.value = false;
  }
}

function openReport() {
  reportReason.value = '';
  reportOpen.value = true;
}

function openPreview(index) {
  previewIndex.value = index;
}

function closePreview() {
  previewIndex.value = -1;
}

function goEdit() {
  router.push(`/publish?edit=${item.value.id}`);
}

async function toggleFavorite() {
  if (!item.value) return;
  const next = !item.value.is_favorited;
  try {
    if (next) {
      await post(`/items/${item.value.id}/favorite`);
    } else {
      await del(`/items/${item.value.id}/favorite`);
    }
    item.value.is_favorited = next;
    toast(next ? '已收藏' : '已取消收藏');
  } catch (e) {
    toast(e.message);
  }
}

async function shareItem() {
  const ok = await copyText(window.location.href);
  toast(ok ? '链接已复制，分享给同学吧' : '复制失败');
}

async function markLifecycle(action) {
  if (!item.value) return;
  const labels = { found: '标记已找到', returned: '标记已归还' };
  const ok = await confirmDialog({
    title: labels[action],
    message: action === 'found' ? '确认已经找到该物品？帖子将标记为已找回并归档。' : '确认物品已归还失主？帖子将标记为已认领并归档。',
    confirmText: labels[action],
    danger: true
  });
  if (!ok) return;
  try {
    await patch(`/items/${item.value.id}/lifecycle`, { action });
    item.value.status = 'claimed';
    item.value.archived = true;
    toast(action === 'found' ? '已标记为已找到' : '已标记为已归还');
  } catch (e) {
    toast(e.message);
  }
}

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-page pb-40">
    <AppHeader title="失物详情" />

    <div v-if="loading" class="px-4 pt-4">
      <div class="h-56 animate-pulse rounded-card bg-white/70"></div>
      <div class="mt-3 h-40 animate-pulse rounded-card bg-white/70"></div>
    </div>

    <template v-else-if="item">
      <div class="px-4 pt-3">
        <div v-if="hasImages" class="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto">
          <button
            v-for="(image, index) in item.images"
            :key="index"
            class="h-[240px] w-full shrink-0 snap-center overflow-hidden rounded-card bg-white"
            type="button"
            @click="openPreview(index)"
          >
            <img
              :src="image"
              :alt="`${item.title} 图片${index + 1}`"
              loading="lazy"
              class="h-full w-full object-cover"
            />
          </button>
        </div>
        <div
          v-else
          class="grid h-[200px] w-full place-items-center rounded-card"
          :style="{ backgroundColor: meta.bg }"
        >
          <div class="flex flex-col items-center" :style="{ color: meta.fg }">
            <component :is="ICONS[meta.icon]" :size="56" :stroke-width="1.25" />
            <span class="mt-3 text-aux opacity-80">{{ item.type }}</span>
          </div>
        </div>
      </div>

      <div class="mt-3 px-4">
        <div class="rounded-card bg-white p-4 shadow-card">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <span
                v-if="item.kind === 'lost'"
                class="mb-1.5 inline-block rounded bg-[#FBF3E2] px-1.5 py-0.5 text-[10px] leading-none text-[#C79A3C]"
              >
                寻物
              </span>
              <h1 class="text-title text-ink">{{ item.title }}</h1>
            </div>
            <div class="flex shrink-0 flex-col items-end gap-1.5">
              <div v-if="!isOwner" class="flex items-center gap-1">
                <button
                  type="button"
                  class="grid h-7 w-7 place-items-center rounded-full bg-page text-muted transition active:text-[#E15B5B]"
                  :class="item.is_favorited ? 'text-[#E15B5B]' : ''"
                  @click="toggleFavorite"
                >
                  <Heart :size="15" :stroke-width="1.75" :fill="item.is_favorited ? 'currentColor' : 'none'" />
                </button>
                <button
                  type="button"
                  class="grid h-7 w-7 place-items-center rounded-full bg-page text-muted transition active:text-primary"
                  @click="shareItem"
                >
                  <Share2 :size="15" :stroke-width="1.75" />
                </button>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] leading-4"
                :class="isClaimed ? 'bg-[#F1F2F4] text-muted' : 'bg-primary-soft text-primary'"
              >
                {{ statusLabel(item) }}
              </span>
            </div>
          </div>

          <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-aux text-muted">
            <span class="flex items-center gap-1">
              <MapPin :size="13" :stroke-width="1.75" />{{ item.place || '地点待补充' }}
            </span>
            <span class="flex items-center gap-1">
              <Clock :size="13" :stroke-width="1.75" />{{ formatDateTime(item.lost_time) }}
            </span>
            <span class="flex items-center gap-1">
              <Eye :size="13" :stroke-width="1.75" />{{ item.view_count }} 浏览
            </span>
          </div>

          <div class="my-4 h-px bg-line"></div>

          <dl class="space-y-2.5">
            <div v-for="row in infoRows" :key="row.label" class="flex items-start justify-between gap-4">
              <dt class="shrink-0 text-body text-muted">{{ row.label }}</dt>
              <dd class="text-right text-body text-ink">{{ row.value }}</dd>
            </div>
          </dl>

          <a
            v-if="location"
            :href="locationUrl"
            target="_blank"
            rel="noopener"
            class="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-aux text-primary"
          >
            <MapPin :size="14" :stroke-width="1.75" />
            查看地图位置
          </a>

          <div v-if="item.card_no_masked || item.id_name_masked" class="mt-4 rounded-field bg-page px-3 py-2">
            <p class="text-aux text-muted">
              为保护隐私，卡号与姓名仅展示脱敏信息，完整信息仅发布者与管理员可见。
            </p>
          </div>

          <div class="my-4 h-px bg-line"></div>

          <div>
            <div class="flex items-center gap-1.5 text-muted">
              <Shapes :size="15" :stroke-width="1.75" />
              <span class="text-aux">物品描述</span>
            </div>
            <p class="mt-2 whitespace-pre-line text-body leading-relaxed text-ink">
              {{ item.description || '发布者没有留下更多描述。' }}
            </p>
          </div>

          <button
            v-if="!isOwner"
            type="button"
            class="mt-4 flex h-9 w-full items-center justify-center gap-1.5 rounded-field border border-line bg-page text-aux text-muted active:bg-white"
            @click="openReport"
          >
            <Flag :size="14" :stroke-width="1.75" class="text-[#E15B5B]" />
            举报该帖子
          </button>
        </div>

        <!-- 我的认领状态 -->
        <div
          v-if="!isOwner && myClaim"
          class="mt-3 flex items-center justify-between rounded-card bg-white px-4 py-3 shadow-card"
        >
          <span class="flex items-center gap-1.5 text-body text-muted">
            <Inbox :size="16" :stroke-width="1.75" />
            我的认领申请
          </span>
          <span
            class="rounded-full px-2 py-0.5 text-[11px]"
            :class="
              myClaim.status === 'accepted'
                ? 'bg-[#EAF3EA] text-[#5E9260]'
                : myClaim.status === 'rejected'
                  ? 'bg-[#F1F2F4] text-muted'
                  : 'bg-primary-soft text-primary'
            "
          >
            {{ claimStatusText }}
          </span>
        </div>

        <!-- 发布者：收到的认领申请 -->
        <div v-if="isOwner" class="mt-3 rounded-card bg-white p-4 shadow-card">
          <div class="flex items-center justify-between">
            <h2 class="text-card-title text-ink">收到的认领申请</h2>
            <span class="text-aux text-muted">{{ applications.length }} 条</span>
          </div>

          <div v-if="claimsLoading" class="py-4 text-center text-aux text-muted">加载中…</div>
          <p v-else-if="!applications.length" class="py-4 text-center text-aux text-muted">
            还没有人申请认领
          </p>
          <div v-else class="mt-2 space-y-3">
            <div
              v-for="claim in applications"
              :key="claim.id"
              class="rounded-field border border-line p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="truncate text-body font-medium text-ink">
                    {{ claim.applicant_name || '同学' }}
                  </p>
                  <p class="mt-0.5 text-aux text-muted">
                    {{ claim.applicant_phone || '未填写' }}
                    <span v-if="!claim.applicant_show_phone" class="text-placeholder">
                      · 未公开手机号
                    </span>
                  </p>
                </div>
                <span
                  class="shrink-0 rounded-full px-2 py-0.5 text-[11px]"
                  :class="
                    claim.status === 'accepted'
                      ? 'bg-[#EAF3EA] text-[#5E9260]'
                      : claim.status === 'rejected'
                        ? 'bg-[#F1F2F4] text-muted'
                        : 'bg-primary-soft text-primary'
                  "
                >
                  {{ CLAIM_STATUS[claim.status] || '待确认' }}
                </span>
              </div>
              <p v-if="claim.message" class="mt-2 text-aux leading-relaxed text-muted">
                “{{ claim.message }}”
              </p>
              <button
                class="mt-3 flex h-9 w-full items-center justify-center gap-1 rounded-field bg-page text-aux text-muted"
                @click="goChat(claim.user_id)"
              >
                <MessageCircle :size="14" :stroke-width="1.75" />
                发消息
              </button>
              <div v-if="claim.status === 'pending'" class="mt-2 flex gap-2">
                <button
                  class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-primary text-aux text-white"
                  @click="decide(claim, 'accepted')"
                >
                  <Check :size="14" :stroke-width="2" />
                  通过
                </button>
                <button
                  class="flex h-9 flex-1 items-center justify-center gap-1 rounded-field bg-page text-aux text-muted"
                  @click="decide(claim, 'rejected')"
                >
                  <X :size="14" :stroke-width="2" />
                  拒绝
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="mt-3 flex items-center gap-2 rounded-card bg-white px-4 py-3 shadow-card">
          <span class="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-primary">
            <UserRound :size="18" :stroke-width="1.75" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate text-body text-ink">{{ item.publisher_name || '匿名同学' }}</p>
            <p class="text-aux text-muted">发布者 · {{ formatDateTime(item.created_at) }}</p>
          </div>
        </div>

        <!-- 智能匹配 -->
        <div v-if="matches.length" class="mt-5 rounded-card bg-white p-4 shadow-card">
          <div class="mb-1 flex items-center gap-1.5">
            <Sparkles :size="16" :stroke-width="1.75" class="text-[#F0A020]" />
            <h2 class="text-card-title text-ink">智能匹配</h2>
          </div>
          <p class="mb-3 text-aux text-muted">
            {{ item.kind === 'lost' ? '为你找到以下招领信息，快去确认是不是你的' : '以下寻物信息可能与你捡到的物品相关' }}
          </p>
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
                  {{ m.place || '—' }}<template v-if="m.color"> · {{ m.color }}</template>
                </p>
              </div>
              <ChevronRight :size="14" :stroke-width="1.75" class="text-placeholder" />
            </router-link>
          </div>
        </div>

        <!-- 同类推荐 -->
        <div v-if="related.length" class="mt-5">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="text-card-title text-ink">同类{{ item.kind === 'lost' ? '寻物' : '招领' }}</h2>
            <router-link
              :to="`/type/${encodeURIComponent(item.type)}`"
              class="flex items-center gap-0.5 text-aux text-muted"
            >
              更多
              <ChevronRight :size="14" :stroke-width="1.75" />
            </router-link>
          </div>
          <div class="space-y-2">
            <router-link
              v-for="entry in related"
              :key="entry.id"
              :to="`/item/${entry.id}`"
              class="flex items-center gap-3 rounded-card bg-white p-3 shadow-card"
            >
              <div class="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-field">
                <img
                  v-if="entry.images && entry.images.length"
                  :src="entry.images[0]"
                  :alt="entry.title"
                  loading="lazy"
                  class="h-full w-full object-cover"
                />
                <div
                  v-else
                  class="grid h-full w-full place-items-center"
                  :style="{ backgroundColor: getTypeMeta(entry.type).bg, color: getTypeMeta(entry.type).fg }"
                >
                  <component :is="ICONS[getTypeMeta(entry.type).icon]" :size="18" :stroke-width="1.75" />
                </div>
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-body text-ink">{{ entry.title }}</p>
                <p class="mt-0.5 truncate text-aux text-muted">
                  {{ entry.place || '地点待补充' }} · {{ statusLabel(entry) }}
                </p>
              </div>
            </router-link>
          </div>
        </div>
      </div>

      <div
        class="fixed bottom-14 left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-white px-4 py-3"
        style="padding-bottom: calc(12px + env(safe-area-inset-bottom))"
      >
        <template v-if="isOwner">
          <div class="flex gap-2">
            <button class="btn-ghost flex-1 gap-2" @click="goEdit">
              <Pencil :size="17" :stroke-width="1.75" />
              编辑
            </button>
            <button
              v-if="!isClaimed"
              class="btn-primary flex-1 gap-2"
              @click="markLifecycle(item.kind === 'lost' ? 'found' : 'returned')"
            >
              <Check :size="17" :stroke-width="1.75" />
              {{ item.kind === 'lost' ? '我已找到' : '已归还' }}
            </button>
          </div>
        </template>
        <button v-else-if="isClaimed" class="btn-ghost w-full" disabled>
          {{ item.kind === 'lost' ? '该物品已找回' : '该物品已被认领' }}
        </button>
        <button v-else class="btn-primary w-full gap-2" :disabled="contactLoading" @click="contactPublisher">
          <MessageCircle :size="18" :stroke-width="1.75" />
          {{ contactLoading ? '获取中…' : '这是我的，联系 TA' }}
        </button>
      </div>
    </template>

    <div v-else class="px-4 pt-16 text-center text-body text-muted">帖子不存在或已被删除</div>

    <BaseSheet :open="contactOpen" title="联系发布者" @close="contactOpen = false">
      <div v-if="publisher" class="pt-1">
        <div class="rounded-card bg-page p-4">
          <div class="flex items-center justify-between">
            <span class="text-body text-muted">发布者</span>
            <span class="text-body font-medium text-ink">{{ publisher.name }}</span>
          </div>
          <div class="mt-3 flex items-center justify-between">
            <span class="text-body text-muted">手机号</span>
            <span v-if="publisher.show_phone" class="text-body font-medium tracking-wide text-ink">
              {{ publisher.phone }}
            </span>
            <span v-else class="text-aux text-muted">对方未公开</span>
          </div>
          <p v-if="!publisher.show_phone" class="mt-1.5 text-aux leading-relaxed text-placeholder">
            对方选择不直接公开手机号，可通过站内聊天联系 TA；如遇紧急情况，可在聊天中说明。
          </p>
          <div v-if="myClaim" class="mt-3 flex items-center justify-between border-t border-line pt-3">
            <span class="text-body text-muted">认领申请</span>
            <span
              class="rounded-full px-2 py-0.5 text-[11px]"
              :class="
                myClaim.status === 'accepted'
                  ? 'bg-[#EAF3EA] text-[#5E9260]'
                  : myClaim.status === 'rejected'
                    ? 'bg-[#F1F2F4] text-muted'
                    : 'bg-primary-soft text-primary'
              "
            >
              {{ claimStatusText }}
            </span>
          </div>
        </div>

        <button class="btn-primary mt-4 w-full gap-2" @click="goChat()">
          <MessageCircle :size="16" :stroke-width="1.75" />
          发消息给 TA
        </button>
        <button
          v-if="publisher.show_phone"
          class="btn-ghost mt-2 w-full gap-2"
          @click="copyPhone"
        >
          <Copy :size="16" :stroke-width="1.75" />
          复制手机号
        </button>

        <div class="mt-4">
          <p class="mb-1.5 text-body text-ink">认领留言</p>
          <textarea
            v-model="claimMessage"
            class="field-textarea h-20 resize-none"
            maxlength="200"
            placeholder="说明物品特征，方便发布者确认"
          ></textarea>
          <button
            class="btn-ghost mt-2 w-full gap-2"
            :disabled="claimSubmitting"
            @click="submitClaimMessage"
          >
            <Loader2 v-if="claimSubmitting" :size="15" :stroke-width="1.75" class="animate-spin" />
            {{ claimSubmitting ? '提交中…' : myClaim ? '更新认领申请' : '提交认领申请' }}
          </button>
        </div>
        <p class="mt-3 text-center text-aux text-muted">请说明物品特征，文明沟通</p>
      </div>
    </BaseSheet>

    <BaseSheet :open="reportOpen" title="举报帖子" @close="reportOpen = false">
      <div class="pt-1">
        <p class="text-aux text-muted">请选择举报原因，管理员会尽快核实处理。</p>
        <div class="mt-3 space-y-2">
          <button
            v-for="reason in reportReasons"
            :key="reason"
            class="flex h-11 w-full items-center justify-between rounded-field border px-3 text-body"
            :class="reportReason === reason ? 'border-primary/30 bg-primary-soft text-primary' : 'border-line text-ink'"
            @click="reportReason = reason"
          >
            {{ reason }}
            <Check v-if="reportReason === reason" :size="16" :stroke-width="1.75" />
          </button>
        </div>
        <button class="btn-primary mt-4 w-full" :disabled="reportSubmitting" @click="submitReport">
          {{ reportSubmitting ? '提交中…' : '提交举报' }}
        </button>
      </div>
    </BaseSheet>

    <Teleport to="body">
      <div
        v-if="previewIndex >= 0"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-[#0E0F11]/95 px-3"
        @click.self="closePreview"
      >
        <button
          class="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white"
          aria-label="关闭"
          @click="closePreview"
        >
          <X :size="20" :stroke-width="1.75" />
        </button>
        <img
          :src="item.images[previewIndex]"
          alt="大图预览"
          class="max-h-[78vh] w-auto max-w-full rounded-field object-contain"
        />
        <p class="absolute bottom-8 text-aux text-white/70">
          {{ previewIndex + 1 }} / {{ item.images.length }}
        </p>
      </div>
    </Teleport>
  </div>
</template>
