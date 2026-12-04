<script setup>
import { toastState } from '../lib/toast';
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 top-20 z-[60] flex flex-col items-center gap-2">
    <TransitionGroup name="toast">
      <div
        v-for="item in toastState.items"
        :key="item.id"
        class="rounded-full bg-[#17181A]/85 px-4 py-2 text-body text-white"
      >
        {{ item.message }}
      </div>
    </TransitionGroup>
  </div>
</template>
