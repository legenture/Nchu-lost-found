import { reactive } from 'vue';

export const toastState = reactive({
  items: []
});

export function toast(message) {
  const id = `${Date.now()}-${Math.random()}`;
  toastState.items.push({ id, message });
  setTimeout(() => {
    const index = toastState.items.findIndex((t) => t.id === id);
    if (index > -1) toastState.items.splice(index, 1);
  }, 2000);
}
