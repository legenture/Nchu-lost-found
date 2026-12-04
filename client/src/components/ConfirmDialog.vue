<script setup>
import { confirmState, settleConfirm } from '../lib/confirm';
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="confirmState.open"
        class="fixed inset-0 z-[70] flex items-center justify-center bg-[#17181A]/30 px-8"
      >
        <div class="w-full max-w-[300px] rounded-card bg-white p-5 text-center">
          <h3 class="text-[16px] font-medium text-ink">{{ confirmState.title }}</h3>
          <p v-if="confirmState.message" class="mt-2 text-body text-muted">{{ confirmState.message }}</p>
          <div class="mt-5 flex gap-2">
            <button class="btn-ghost flex-1" @click="settleConfirm(false)">
              {{ confirmState.cancelText }}
            </button>
            <button
              class="flex-1 rounded-field text-body font-medium text-white"
              :class="confirmState.danger ? 'bg-[#E15B5B]' : 'bg-primary'"
              @click="settleConfirm(true)"
            >
              {{ confirmState.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
