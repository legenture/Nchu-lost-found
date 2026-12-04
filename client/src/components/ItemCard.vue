<script setup>
import { computed } from 'vue';
import { MapPin, Clock, TriangleAlert } from 'lucide-vue-next';
import { ICONS, getTypeMeta } from '../lib/types';
import { formatTime, statusLabel } from '../lib/utils';

const props = defineProps({
  item: { type: Object, required: true },
  showReport: { type: Boolean, default: true }
});
const emit = defineEmits(['report']);

const meta = computed(() => getTypeMeta(props.item.type));
const cover = computed(() => (props.item.images && props.item.images.length ? props.item.images[0] : ''));
const claimed = computed(() => props.item.status === 'claimed');
const isLost = computed(() => props.item.kind === 'lost');
const label = computed(() => statusLabel(props.item));
</script>

<template>
  <div class="overflow-hidden rounded-card bg-white shadow-card">
    <div class="relative">
      <router-link :to="`/item/${item.id}`" class="flex gap-3 p-3">
        <div class="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-field">
          <img
            v-if="cover"
            :src="cover"
            :alt="item.title"
            loading="lazy"
            class="h-full w-full object-cover"
          />
          <div
            v-else
            class="grid h-full w-full place-items-center"
            :style="{ backgroundColor: meta.bg, color: meta.fg }"
          >
            <component :is="ICONS[meta.icon]" :size="24" :stroke-width="1.75" />
          </div>
        </div>

        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <h3 class="min-w-0 truncate text-card-title text-ink">{{ item.title }}</h3>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px] leading-4"
              :class="claimed ? 'bg-[#F1F2F4] text-muted' : 'bg-primary-soft text-primary'"
            >
              {{ label }}
            </span>
          </div>
          <p class="mt-1.5 flex items-center gap-1 truncate text-aux text-muted">
            <span
              v-if="isLost"
              class="shrink-0 rounded bg-[#FBF3E2] px-1 py-0.5 text-[10px] leading-none text-[#C79A3C]"
            >
              寻物
            </span>
            <MapPin :size="13" :stroke-width="1.75" class="shrink-0" />
            <span class="truncate">{{ item.place || '地点待补充' }}</span>
          </p>
          <p class="mt-1 flex items-center gap-1 text-aux text-muted">
            <Clock :size="13" :stroke-width="1.75" class="shrink-0" />
            <span>{{ formatTime(item.lost_time) }}</span>
          </p>
        </div>
      </router-link>

      <button
        v-if="showReport"
        type="button"
        class="absolute right-2 bottom-2 grid h-7 w-7 place-items-center rounded-full bg-white/70 text-[#C4C8CE] backdrop-blur-sm transition-colors hover:text-[#E15B5B] active:text-[#E15B5B]"
        aria-label="举报"
        @click.stop.prevent="emit('report', item)"
      >
        <TriangleAlert :size="14" :stroke-width="1.75" />
      </button>
    </div>

    <div v-if="$slots.actions" class="flex border-t border-line">
      <slot name="actions" />
    </div>
  </div>
</template>
