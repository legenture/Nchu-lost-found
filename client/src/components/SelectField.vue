<script setup>
import { ChevronDown } from 'lucide-vue-next';

defineProps({
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择' }
});

const model = defineModel({ type: String, default: '' });
</script>

<template>
  <div class="relative">
    <select v-model="model" class="field appearance-none pr-9">
      <option value="">{{ placeholder }}</option>
      <option v-for="option in options" :key="option" :value="option">{{ option }}</option>
    </select>
    <ChevronDown
      :size="16"
      :stroke-width="1.75"
      class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
    />
  </div>
</template>
