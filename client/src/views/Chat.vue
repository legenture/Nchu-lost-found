<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Send, Phone, Copy, ChevronRight, Loader2 } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import { useAuthStore } from '../stores/auth';
import { get, post, qs } from '../lib/api';
import { formatTime, copyText } from '../lib/utils';
import { toast } from '../lib/toast';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const messages = ref([]);
const counterpart = ref(null);
const item = ref(null);
const content = ref('');
const loading = ref(true);
const sending = ref(false);
let timer = null;

const myId = computed(() => (auth.user ? auth.user.id : 0));
const peerQuery = computed(() => route.query.with || '');

async function scrollToBottom() {
  await nextTick();
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'auto' });
}

async function load(silent = false) {
  if (!silent) loading.value = true;
  try {
    const data = await get(`/items/${route.params.id}/chat${qs({ with: peerQuery.value })}`);
    const changed = data.messages.length !== messages.value.length;
    messages.value = data.messages;
    counterpart.value = data.counterpart;
    item.value = data.item;
    if (changed) await scrollToBottom();
  } catch (e) {
    if (!silent) {
      toast(e.message);
      router.back();
    }
  } finally {
    loading.value = false;
  }
}

async function send() {
  const text = content.value.trim();
  if (!text || sending.value) return;
  sending.value = true;
  try {
    await post(`/items/${route.params.id}/chat`, {
      content: text,
      with: peerQuery.value || undefined
    });
    content.value = '';
    await load(true);
    await scrollToBottom();
    if (auth.refreshUnread) auth.refreshUnread();
  } catch (e) {
    toast(e.message);
  } finally {
    sending.value = false;
  }
}

async function copyPeerPhone() {
  if (!counterpart.value || !counterpart.value.phone) return;
  const ok = await copyText(counterpart.value.phone);
  toast(ok ? '手机号已复制' : '复制失败，请手动复制');
}

function goItem() {
  if (item.value) router.push(`/item/${item.value.id}`);
}

onMounted(async () => {
  await load();
  timer = setInterval(() => load(true), 6000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="min-h-screen bg-page pb-[130px]">
    <AppHeader :title="counterpart ? counterpart.name : '站内聊天'" />

    <button
      v-if="item"
      type="button"
      class="flex w-full items-center gap-2 border-b border-line bg-white px-4 py-2.5 text-left"
      @click="goItem"
    >
      <span class="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] text-primary">
        {{ item.kind === 'lost' ? '寻物' : '招领' }}
      </span>
      <span class="min-w-0 flex-1 truncate text-aux text-ink">{{ item.title }}</span>
      <ChevronRight :size="15" :stroke-width="1.75" class="shrink-0 text-placeholder" />
    </button>

    <div v-if="counterpart && counterpart.show_phone" class="flex items-center gap-2 bg-white px-4 py-2">
      <Phone :size="14" :stroke-width="1.75" class="shrink-0 text-primary" />
      <span class="flex-1 text-aux text-muted">对方已公开手机号 {{ counterpart.phone }}</span>
      <button class="flex items-center gap-1 text-aux text-primary" @click="copyPeerPhone">
        <Copy :size="13" :stroke-width="1.75" /> 复制
      </button>
    </div>

    <div class="px-4 py-4">
      <div v-if="loading" class="flex justify-center py-16 text-muted">
        <Loader2 :size="20" class="animate-spin" />
      </div>

      <div v-else-if="!messages.length" class="mt-24 text-center">
        <p class="text-body text-muted">还没有消息，先打个招呼吧</p>
        <p class="mt-1 text-aux text-placeholder">描述物品细节，方便对方确认</p>
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="m in messages"
          :key="m.id"
          class="flex"
          :class="m.from_user_id === myId ? 'justify-end' : 'justify-start'"
        >
          <div class="max-w-[78%]">
            <div
              class="whitespace-pre-wrap break-words rounded-[14px] px-3.5 py-2.5 text-body leading-relaxed"
              :class="
                m.from_user_id === myId
                  ? 'rounded-br-[5px] bg-primary text-white'
                  : 'rounded-bl-[5px] border border-line bg-white text-ink'
              "
            >
              {{ m.content }}
            </div>
            <p
              class="mt-1 text-[11px] text-placeholder"
              :class="m.from_user_id === myId ? 'text-right' : ''"
            >
              {{ formatTime(m.created_at) }}
            </p>
          </div>
        </div>
      </div>

      <p v-if="messages.length" class="mt-6 text-center text-[11px] text-placeholder">
        请勿在聊天中透露验证码、银行卡等敏感信息
      </p>
    </div>

    <div
      class="fixed bottom-14 left-1/2 z-30 w-full max-w-[430px] -translate-x-1/2 border-t border-line bg-white px-3 py-2.5"
      style="padding-bottom: calc(10px + env(safe-area-inset-bottom))"
    >
      <div class="flex items-end gap-2">
        <textarea
          v-model="content"
          rows="1"
          maxlength="500"
          class="field-textarea max-h-24 min-h-[42px] flex-1 resize-none py-2.5"
          placeholder="输入消息…"
          @keydown.enter.exact.prevent="send"
        ></textarea>
        <button
          class="btn-primary h-[42px] shrink-0 px-4"
          :disabled="sending || !content.trim()"
          @click="send"
        >
          <Loader2 v-if="sending" :size="17" class="animate-spin" />
          <Send v-else :size="17" :stroke-width="1.75" />
        </button>
      </div>
    </div>
  </div>
</template>
