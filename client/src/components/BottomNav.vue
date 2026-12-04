<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { Home, User, Plus } from 'lucide-vue-next';
import { useAuthStore } from '../stores/auth';

const route = useRoute();
const auth = useAuthStore();

const homeActive = computed(() => route.path === '/' || route.path.startsWith('/type'));
const mineActive = computed(() => route.path.startsWith('/mine'));
const badge = computed(() => {
  const s = auth.stats;
  if (!s) return 0;
  return (s.unread_messages || 0) + (s.pending_applications || 0);
});
</script>

<template>
  <nav class="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2">
    <div
      class="relative grid h-14 grid-cols-3 items-center border-t border-line bg-white shadow-nav"
      style="padding-bottom: env(safe-area-inset-bottom)"
    >
      <router-link
        to="/"
        class="flex h-full flex-col items-center justify-center gap-0.5"
        :class="homeActive ? 'text-primary' : 'text-muted'"
      >
        <Home :size="20" :stroke-width="1.75" />
        <span class="text-[11px] leading-none">首页</span>
      </router-link>

      <span></span>

      <router-link
        to="/mine"
        class="relative flex h-full flex-col items-center justify-center gap-0.5"
        :class="mineActive ? 'text-primary' : 'text-muted'"
      >
        <span class="relative">
          <User :size="20" :stroke-width="1.75" />
          <span
            v-if="badge > 0"
            class="absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E15B5B] px-1 text-[10px] font-medium leading-none text-white"
          >
            {{ badge > 99 ? '99+' : badge }}
          </span>
        </span>
        <span class="text-[11px] leading-none">我的</span>
      </router-link>

      <router-link
        to="/publish"
        class="absolute left-1/2 top-0 flex h-12 w-12 -translate-x-1/2 -translate-y-2 items-center justify-center rounded-full text-white shadow-card"
        style="background: linear-gradient(135deg, #5a86f8 0%, #3b6ef6 100%)"
        aria-label="发布"
      >
        <Plus :size="24" :stroke-width="2" />
      </router-link>
    </div>
  </nav>
</template>
