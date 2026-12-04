<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  UserPlus,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Sparkles,
  Bell,
  CheckCheck,
  MessageCircle
} from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import EmptyState from '../components/EmptyState.vue';
import { get, patch } from '../lib/api';
import { formatTime, initial } from '../lib/utils';
import { messageMeta } from '../lib/messages';
import { toast } from '../lib/toast';

const router = useRouter();
const messages = ref([]);
const conversations = ref([]);
const unread = ref(0);
const loading = ref(true);

const ICONS = { UserPlus, CheckCircle2, XCircle, ShieldCheck, Sparkles, Bell, MessageCircle };

async function load() {
  loading.value = true;
  try {
    const [data, conv] = await Promise.all([
      get('/messages?limit=50'),
      get('/chat/conversations').catch(() => ({ conversations: [] }))
    ]);
    messages.value = data.messages || [];
    conversations.value = conv.conversations || [];
    const c = await get('/messages/unread-count');
    unread.value = c.count;
  } catch (e) {
    toast(e.message);
  } finally {
    loading.value = false;
  }
}

function openConversation(conv) {
  if (!conv.peer) return;
  router.push(`/chat/${conv.item_id}?with=${conv.peer.id}`);
}

async function markReadAll() {
  try {
    await patch('/messages/read-all');
    messages.value.forEach((m) => (m.is_read = 1));
    unread.value = 0;
    toast('已全部标为已读');
  } catch (e) {
    toast(e.message);
  }
}

async function openMsg(m) {
  if (!m.is_read) {
    try {
      await patch(`/messages/${m.id}/read`);
      m.is_read = 1;
      unread.value = Math.max(0, unread.value - 1);
    } catch {}
  }
  if (m.item_id) {
    if (m.type === 'chat' && m.ref_id) router.push(`/chat/${m.item_id}?with=${m.ref_id}`);
    else router.push(`/item/${m.item_id}`);
  }
}

onMounted(load);
</script>

<template>
  <div class="min-h-screen bg-page pb-20">
    <AppHeader title="消息">
      <template #right>
        <button
          v-if="unread > 0"
          class="flex items-center gap-1 text-aux text-primary"
          @click="markReadAll"
        >
          <CheckCheck :size="15" :stroke-width="1.75" /> 全部已读
        </button>
      </template>
    </AppHeader>

    <div class="px-4 pt-3">
      <div v-if="!loading && !messages.length && !conversations.length" class="mt-24">
        <EmptyState text="暂无消息" />
      </div>

      <template v-if="conversations.length">
        <p class="mb-2 text-aux font-medium text-muted">聊天</p>
        <div class="mb-4 space-y-2">
          <button
            v-for="c in conversations"
            :key="`${c.item_id}-${c.peer ? c.peer.id : 0}`"
            type="button"
            class="flex w-full items-center gap-3 rounded-card bg-white p-3.5 text-left shadow-card transition active:scale-[0.99]"
            @click="openConversation(c)"
          >
            <span
              class="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-body font-semibold text-primary"
            >
              <img v-if="c.peer && c.peer.avatar" :src="c.peer.avatar" alt="" class="h-full w-full object-cover" />
              <span v-else>{{ c.peer ? initial(c.peer.name) : '?' }}</span>
              <span
                v-if="c.unread > 0"
                class="absolute -right-0.5 -top-0.5 grid h-3.5 min-w-[14px] place-items-center rounded-full border-2 border-white bg-[#E15B5B] px-0.5 text-[9px] font-medium leading-none text-white"
              >
                {{ c.unread > 9 ? '9+' : c.unread }}
              </span>
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <span class="truncate text-body font-medium text-ink">
                  {{ c.peer ? c.peer.name : '对方' }}
                </span>
                <span class="shrink-0 text-[11px] text-placeholder">{{ formatTime(c.created_at) }}</span>
              </div>
              <p class="mt-0.5 truncate text-aux text-muted">
                {{ c.item_title }}
              </p>
              <p class="mt-0.5 truncate text-[12px] text-placeholder">
                {{ c.from_me ? '我：' : '' }}{{ c.last_content }}
              </p>
            </div>
          </button>
        </div>
      </template>

      <template v-if="messages.length">
        <p v-if="conversations.length" class="mb-2 text-aux font-medium text-muted">通知</p>
        <div class="space-y-2">
        <button
          v-for="m in messages"
          :key="m.id"
          type="button"
          class="flex w-full gap-3 rounded-card bg-white p-3.5 text-left shadow-card transition active:scale-[0.99]"
          @click="openMsg(m)"
        >
          <span
            class="relative grid h-10 w-10 shrink-0 place-items-center rounded-full"
            :style="{ backgroundColor: messageMeta(m.type).bg, color: messageMeta(m.type).color }"
          >
            <component :is="ICONS[messageMeta(m.type).icon] || Bell" :size="18" :stroke-width="1.75" />
            <span
              v-if="!m.is_read"
              class="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#E15B5B]"
            />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-body font-medium text-ink">{{ messageMeta(m.type).label }}</span>
              <span class="shrink-0 text-[11px] text-placeholder">{{ formatTime(m.created_at) }}</span>
            </div>
            <p class="mt-1 text-[13px] leading-relaxed text-muted">{{ m.title }}</p>
            <p v-if="m.content" class="mt-0.5 text-[12px] leading-relaxed text-placeholder">{{ m.content }}</p>
          </div>
        </button>
        </div>
      </template>
    </div>
  </div>
</template>
