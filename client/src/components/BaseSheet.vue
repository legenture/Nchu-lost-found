<script setup>
import { X } from 'lucide-vue-next';

defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' }
});
defineEmits(['close']);
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end justify-center bg-[#17181A]/30"
        @click.self="$emit('close')"
      >
        <div
          class="sheet-panel flex max-h-[82vh] w-full max-w-[430px] flex-col rounded-t-[18px] bg-white pb-[env(safe-area-inset-bottom)]"
        >
          <div class="flex items-center justify-between px-4 pb-1 pt-4">
            <h3 class="text-card-title font-medium text-ink">{{ title }}</h3>
            <button
              class="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors active:bg-page"
              aria-label="关闭"
              @click="$emit('close')"
            >
              <X :size="20" :stroke-width="1.75" />
            </button>
          </div>
          <div class="flex-1 overflow-y-auto px-4 pb-5">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
