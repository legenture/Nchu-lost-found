<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  ChevronRight,
  FileText,
  Inbox,
  MessageCircle,
  LogOut,
  Pencil,
  Copy,
  Bell,
  Check,
  X,
  Heart,
  KeyRound,
  Moon,
  Sun
} from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import BaseSheet from '../components/BaseSheet.vue';
import { useAuthStore } from '../stores/auth';
import { get, patch } from '../lib/api';
import { initial, copyText, formatTime } from '../lib/utils';
import { toast } from '../lib/toast';
import { confirmDialog } from '../lib/confirm';
import { isDark, toggleTheme } from '../lib/theme';

const auth = useAuthStore();
const router = useRouter();

const stats = ref({
  posts: 0,
  open: 0,
  claimed: 0,
  pending_applications: 0,
  my_pending_claims: 0
});
const claimsOpen = ref(false);
const claims = ref([]);
const claimsLoading = ref(false);
const contactOpen = ref(false);

const applicationsOpen = ref(false);
const applications = ref([]);
const applicationsLoading = ref(false);

const CLAIM_STATUS = { pending: '待确认', accepted: '已通过', rejected: '未通过' };

const ADMIN_PHONE = '13800000000';

async function load() {
  try {
    const data = await get('/me');
    stats.value = data.stats;
    auth.user = data.user;
    auth.stats = data.stats;
  } catch (error) {
    toast(error.message);
  }
}

async function openClaims() {
  claimsOpen.value = true;
  claimsLoading.value = true;
  try {
    const data = await get('/me/claims');
    claims.value = data.claims;
  } catch (error) {
    toast(error.message);
  } finally {
    claimsLoading.value = false;
  }
}

async function openApplications() {
  applicationsOpen.value = true;
  applicationsLoading.value = true;
  try {
    const data = await get('/me/applications');
    applications.value = data.claims;
  } catch (error) {
    toast(error.message);
  } finally {
    applicationsLoading.value = false;
  }
}

async function decideApplication(claim, status) {
  const ok = await confirmDialog({
    title: status === 'accepted' ? '通过认领申请' : '拒绝认领申请',
    message:
      status === 'accepted'
        ? `确认把「${claim.item_title}」交给 ${claim.applicant_name || '该同学'}？帖子会自动标记为已认领。`
        : '确定拒绝该认领申请吗？',
    confirmText: status === 'accepted' ? '通过' : '拒绝',
    danger: status === 'rejected'
  });
  if (!ok) return;
  try {
    await patch(`/claims/${claim.id}`, { status });
    claim.status = status;
    if (status === 'accepted') {
      applications.value
        .filter((c) => c.item_id === claim.item_id && c.id !== claim.id && c.status === 'pending')
        .forEach((c) => {
          c.status = 'rejected';
        });
      await load();
    }
    toast(status === 'accepted' ? '已通过申请' : '已拒绝申请');
  } catch (error) {
    toast(error.message);
  }
}

async function copyAdminPhone() {
  const ok = await copyText(ADMIN_PHONE);
  toast(ok ? '联系方式已复制' : '复制失败，请手动复制');
}

async function logout() {
  const ok = await confirmDialog({
    title: '退出登录',
    message: '确定要退出当前账号吗？',
    confirmText: '退出',
    danger: true
  });
  if (!ok) return;
  auth.logout();
  router.replace('/login');
}

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-page pb-28 pt-6">
    <div class="px-4">
      <h1 class="text-title text-ink">我的</h1>

      <div class="mt-4 flex items-center gap-3 rounded-card bg-white p-4 shadow-card">
        <div class="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-[20px] font-semibold text-primary">
          <img v-if="auth.user && auth.user.avatar" :src="auth.user.avatar" alt="头像" class="h-full w-full object-cover" />
          <span v-else>{{ initial(auth.user ? auth.user.name : '') }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-[16px] font-medium text-ink">{{ auth.user ? auth.user.name : '' }}</p>
          <p class="mt-0.5 text-aux text-muted">学号 {{ auth.user ? auth.user.student_no : '' }}</p>
          <p class="text-aux text-muted">手机号 {{ auth.user ? auth.user.phone_masked : '' }}</p>
        </div>
        <router-link
          to="/mine/profile"
          class="flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary-soft px-3 text-aux text-primary"
        >
          <Pencil :size="13" :stroke-width="1.75" />
          编辑
        </router-link>
      </div>

      <div class="mt-3 grid grid-cols-3 rounded-card bg-white py-4 shadow-card">
        <router-link to="/mine/posts" class="flex flex-col items-center gap-0.5">
          <span class="text-[18px] font-semibold text-ink">{{ stats.posts }}</span>
          <span class="text-aux text-muted">我发布的</span>
        </router-link>
        <router-link to="/mine/posts" class="flex flex-col items-center gap-0.5">
          <span class="text-[18px] font-semibold text-ink">{{ stats.claimed }}</span>
          <span class="text-aux text-muted">已认领</span>
        </router-link>
        <router-link to="/mine/posts" class="flex flex-col items-center gap-0.5">
          <span class="text-[18px] font-semibold text-ink">{{ stats.open }}</span>
          <span class="text-aux text-muted">待认领</span>
        </router-link>
      </div>

      <div class="mt-5 overflow-hidden rounded-card bg-white shadow-card">
        <router-link
          to="/mine/posts"
          class="flex h-14 items-center gap-3 border-b border-line px-4 text-body text-ink active:bg-page"
        >
          <FileText :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">我的发布</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </router-link>

        <button
          class="flex h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-body text-ink active:bg-page"
          @click="openApplications"
        >
          <Bell :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">收到的申请</span>
          <span
            v-if="stats.pending_applications"
            class="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#E15B5B] px-1 text-[10px] leading-none text-white"
          >
            {{ stats.pending_applications }}
          </span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </button>

        <button
          class="flex h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-body text-ink active:bg-page"
          @click="openClaims"
        >
          <Inbox :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">我的认领</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </button>

        <router-link
          to="/mine/messages"
          class="flex h-14 items-center gap-3 border-b border-line px-4 text-body text-ink active:bg-page"
        >
          <Bell :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">我的消息</span>
          <span
            v-if="stats.unread_messages"
            class="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#E15B5B] px-1 text-[10px] leading-none text-white"
          >
            {{ stats.unread_messages }}
          </span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </router-link>

        <router-link
          to="/mine/favorites"
          class="flex h-14 items-center gap-3 border-b border-line px-4 text-body text-ink active:bg-page"
        >
          <Heart :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">我的收藏</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </router-link>

        <router-link
          to="/mine/password"
          class="flex h-14 items-center gap-3 border-b border-line px-4 text-body text-ink active:bg-page"
        >
          <KeyRound :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">修改密码</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </router-link>

        <button
          class="flex h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-body text-ink active:bg-page"
          @click="toggleTheme"
        >
          <component :is="isDark ? Sun : Moon" :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">夜间模式</span>
          <span
            class="relative h-6 w-10 rounded-full transition-colors"
            :class="isDark ? 'bg-primary' : 'bg-[#D6DAE1]'"
          >
            <span
              class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
              :class="isDark ? 'translate-x-[18px]' : 'translate-x-0.5'"
            ></span>
          </span>
        </button>

        <button
          class="flex h-14 w-full items-center gap-3 border-b border-line px-4 text-left text-body text-ink active:bg-page"
          @click="contactOpen = true"
        >
          <MessageCircle :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">联系管理员</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </button>

        <button
          class="flex h-14 w-full items-center gap-3 px-4 text-left text-body text-ink active:bg-page"
          @click="logout"
        >
          <LogOut :size="20" :stroke-width="1.75" class="text-muted" />
          <span class="flex-1">退出登录</span>
          <ChevronRight :size="18" :stroke-width="1.75" class="text-placeholder" />
        </button>
      </div>

      <p class="mt-8 text-center text-aux text-placeholder">校园失物招领 · 让物品回家</p>
    </div>

    <BaseSheet :open="claimsOpen" title="我的认领" @close="claimsOpen = false">
      <div v-if="claimsLoading" class="py-8 text-center text-aux text-muted">加载中…</div>
      <div v-else-if="claims.length" class="space-y-2 pt-2">
        <button
          v-for="claim in claims"
          :key="claim.id"
          class="flex w-full items-center gap-3 rounded-field border border-line p-3 text-left"
          @click="
            claimsOpen = false;
            router.push(`/item/${claim.item_id}`);
          "
        >
          <div class="min-w-0 flex-1">
            <p class="truncate text-body text-ink">{{ claim.item_title || '帖子已删除' }}</p>
            <p class="mt-0.5 text-aux text-muted">{{ claim.item_type }} · {{ formatTime(claim.created_at) }}</p>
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
        </button>
      </div>
      <p v-else class="py-10 text-center text-body text-muted">还没有发起过认领</p>
    </BaseSheet>

    <BaseSheet :open="applicationsOpen" title="收到的认领申请" @close="applicationsOpen = false">
      <div v-if="applicationsLoading" class="py-8 text-center text-aux text-muted">加载中…</div>
      <div v-else-if="applications.length" class="space-y-2 pt-2">
        <div
          v-for="claim in applications"
          :key="claim.id"
          class="rounded-field border border-line p-3"
        >
          <button
            class="flex w-full items-start gap-2 text-left"
            @click="
              applicationsOpen = false;
              router.push(`/item/${claim.item_id}`);
            "
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-body font-medium text-ink">{{ claim.item_title }}</p>
              <p class="mt-0.5 text-aux text-muted">
                {{ claim.applicant_name || '同学' }} · {{ claim.applicant_phone || '未填写' }}
                <span v-if="!claim.applicant_show_phone">（未公开手机号）</span>
                · {{ formatTime(claim.created_at) }}
              </p>
              <p v-if="claim.message" class="mt-1 line-clamp-2 text-aux text-muted">
                “{{ claim.message }}”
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
          </button>
          <div v-if="claim.status === 'pending'" class="mt-2 flex gap-2">
            <button
              class="flex h-8 flex-1 items-center justify-center gap-1 rounded-field bg-primary text-aux text-white"
              @click="decideApplication(claim, 'accepted')"
            >
              <Check :size="13" :stroke-width="2" />
              通过
            </button>
            <button
              class="flex h-8 flex-1 items-center justify-center gap-1 rounded-field bg-page text-aux text-muted"
              @click="decideApplication(claim, 'rejected')"
            >
              <X :size="13" :stroke-width="2" />
              拒绝
            </button>
          </div>
        </div>
      </div>
      <p v-else class="py-10 text-center text-body text-muted">还没有收到认领申请</p>
    </BaseSheet>

    <BaseSheet :open="contactOpen" title="联系管理员" @close="contactOpen = false">
      <div class="pt-1">
        <div class="rounded-card bg-page p-4">
          <div class="flex items-center justify-between">
            <span class="text-body text-muted">管理员电话</span>
            <span class="text-body font-medium text-ink">{{ ADMIN_PHONE }}</span>
          </div>
          <p class="mt-3 text-aux text-muted">遇到违规帖子、隐私问题，请联系管理员处理。</p>
        </div>
        <button class="btn-primary mt-4 w-full gap-2" @click="copyAdminPhone">
          <Copy :size="16" :stroke-width="1.75" />
          复制联系方式
        </button>
      </div>
    </BaseSheet>
  </div>
</template>
