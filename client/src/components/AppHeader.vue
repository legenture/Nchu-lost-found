<script setup>
import { useRouter } from 'vue-router';
import { ChevronLeft } from 'lucide-vue-next';

defineProps({
  title: { type: String, default: '' }
});

const router = useRouter();

function back() {
  if (window.history.length > 1) router.back();
  else router.push('/');
}
</script>

<template>
  <header class="sticky top-0 z-30 flex h-14 items-center border-b border-line bg-page px-1">
    <button
      class="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink transition-colors active:bg-white"
      aria-label="返回"
      @click="back"
    >
      <ChevronLeft :size="24" :stroke-width="1.75" />
    </button>
    <h1 class="min-w-0 flex-1 truncate pr-2 text-[16px] font-medium text-ink">{{ title }}</h1>
    <div class="flex shrink-0 items-center pr-2">
      <slot name="right" />
    </div>
  </header>
</template>
