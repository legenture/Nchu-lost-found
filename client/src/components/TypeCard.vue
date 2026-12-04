<script setup>
import { ICONS } from '../lib/types';

defineProps({
  type: { type: Object, required: true }
});
</script>

<template>
  <router-link
    :to="`/type/${encodeURIComponent(type.name)}`"
    class="flex min-h-[76px] items-center gap-3 rounded-card bg-white px-3.5 py-3 shadow-card transition-transform active:scale-[0.985]"
  >
    <span
      class="grid h-11 w-11 shrink-0 place-items-center rounded-full"
      :style="{ backgroundColor: type.bg, color: type.fg }"
    >
      <component :is="ICONS[type.icon]" :size="20" :stroke-width="1.75" />
    </span>
    <span class="min-w-0 text-body font-medium leading-tight text-ink">{{ type.name }}</span>
  </router-link>
</template>
