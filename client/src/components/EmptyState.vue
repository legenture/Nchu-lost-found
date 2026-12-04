<script setup>
import { SearchX } from 'lucide-vue-next';

defineProps({
  title: { type: String, default: '暂无记录' },
  hint: { type: String, default: '' }
});
</script>

<template>
  <div class="flex flex-col items-center justify-center px-6 py-20 text-center">
    <div class="relative mb-5 h-24 w-24">
      <span class="absolute inset-0 rounded-full bg-[#EEF0F4]"></span>
      <span class="absolute left-2 top-3 h-4 w-4 rounded-full bg-primary-soft"></span>
      <span class="absolute bottom-2 right-1 h-3 w-3 rounded-full bg-[#E4E8EF]"></span>
      <span class="absolute inset-0 grid place-items-center text-[#B6BCC6]">
        <SearchX :size="34" :stroke-width="1.5" />
      </span>
    </div>
    <p class="text-body font-medium text-ink">{{ title }}</p>
    <p v-if="hint" class="mt-1 text-aux text-muted">{{ hint }}</p>
    <slot />
  </div>
</template>
