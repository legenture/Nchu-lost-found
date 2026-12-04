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
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M12 7.5c-1.6 2-3.2 3.8-3.2 5.5a3.2 3.2 0 0 0 6.4 0c0-1.7-1.6-3.5-3.2-5.5Z" />
  </svg>
</template>
