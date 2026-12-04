<script setup>
defineProps({
  size: { type: [Number, String], default: 24 },
  strokeWidth: { type: [Number, String], default: 2 }
});
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M8 14V10a4 4 0 0 1 8 0v4" />
    <path d="M12 14c5.5 0 10 .9 10 2s-4.5 2-10 2-10-.9-10-2 4.5-2 10-2Z" />
  </svg>
</template>
