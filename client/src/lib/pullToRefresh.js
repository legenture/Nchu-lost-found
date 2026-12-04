import { ref, onMounted, onUnmounted } from 'vue';

/**
 * 轻量下拉刷新：在页面滚动到顶部时下拉，超过阈值后触发 onRefresh。
 */
export function usePullToRefresh(onRefresh, threshold = 60) {
  const distance = ref(0);
  const refreshing = ref(false);
  let startY = 0;
  let tracking = false;

  function onTouchStart(e) {
    if (refreshing.value) return;
    if (window.scrollY <= 0 && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      tracking = true;
    }
  }

  function onTouchMove(e) {
    if (!tracking || refreshing.value) return;
    const delta = e.touches[0].clientY - startY;
    if (delta <= 0 || window.scrollY > 0) {
      tracking = false;
      distance.value = 0;
      return;
    }
    e.preventDefault();
    distance.value = Math.min(90, delta * 0.55);
  }

  async function onTouchEnd() {
    if (!tracking) return;
    tracking = false;
    if (distance.value >= threshold * 0.55) {
      refreshing.value = true;
      distance.value = threshold;
      try {
        await onRefresh();
      } finally {
        setTimeout(() => {
          refreshing.value = false;
          distance.value = 0;
        }, 320);
      }
    } else {
      distance.value = 0;
    }
  }

  onMounted(() => {
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  });

  onUnmounted(() => {
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
  });

  return { distance, refreshing };
}
