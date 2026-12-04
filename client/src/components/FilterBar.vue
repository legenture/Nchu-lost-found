<script setup>
import { ref } from 'vue';
import { ChevronDown, Check } from 'lucide-vue-next';
import BaseSheet from './BaseSheet.vue';

const props = defineProps({
  filters: { type: Array, default: () => [] },
  model: { type: Object, default: () => ({}) }
});
const emit = defineEmits(['update']);

const active = ref(null);
const textValue = ref('');

function openSheet(filter) {
  active.value = filter;
  textValue.value = props.model[filter.key] || '';
}

function closeSheet() {
  active.value = null;
}

function choose(option) {
  const filter = active.value;
  const next = { ...props.model };
  if (!option || option === '全部') delete next[filter.key];
  else next[filter.key] = option;
  emit('update', next);
  closeSheet();
}

function submitText() {
  const filter = active.value;
  const next = { ...props.model };
  const value = textValue.value.trim();
  if (value) next[filter.key] = value;
  else delete next[filter.key];
  emit('update', next);
  closeSheet();
}
</script>

<template>
  <div class="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
    <button
      v-for="filter in filters"
      :key="filter.key"
      class="chip transition-colors"
      :class="model[filter.key] ? 'chip-active' : ''"
      @click="openSheet(filter)"
    >
      <span>{{ filter.label }}</span>
      <span v-if="model[filter.key]" class="font-medium">· {{ model[filter.key] }}</span>
      <ChevronDown :size="14" :stroke-width="1.75" class="opacity-60" />
    </button>
  </div>

  <BaseSheet :open="!!active" :title="active ? `选择${active.label}` : ''" @close="closeSheet">
    <template v-if="active">
      <div v-if="active.kind === 'text'" class="flex gap-2 pt-2">
        <input
          v-model="textValue"
          class="field flex-1"
          :placeholder="active.placeholder || `请输入${active.label}`"
          @keyup.enter="submitText"
        />
        <button class="btn-primary px-5" @click="submitText">确定</button>
      </div>
      <template v-else>
        <button
          class="flex h-11 w-full items-center justify-between border-b border-line text-body"
          :class="!model[active.key] ? 'text-primary' : 'text-ink'"
          @click="choose('全部')"
        >
          <span>全部</span>
          <Check v-if="!model[active.key]" :size="18" :stroke-width="1.75" />
        </button>
        <button
          v-for="option in active.options"
          :key="option"
          class="flex h-11 w-full items-center justify-between border-b border-line text-body last:border-b-0"
          :class="model[active.key] === option ? 'text-primary' : 'text-ink'"
          @click="choose(option)"
        >
          <span>{{ option }}</span>
          <Check v-if="model[active.key] === option" :size="18" :stroke-width="1.75" />
        </button>
      </template>
    </template>
  </BaseSheet>
</template>
