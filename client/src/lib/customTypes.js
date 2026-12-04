import { ref, computed } from 'vue';

const KEY = 'custom_types';
const stored = ref(JSON.parse(localStorage.getItem(KEY) || '[]'));

function persist() {
  localStorage.setItem(KEY, JSON.stringify(stored.value));
}

export function useCustomTypes() {
  const customTypes = computed(() => stored.value);

  function addCustomType(name) {
    const clean = String(name || '').trim();
    if (!clean) return false;
    if (!stored.value.includes(clean)) {
      stored.value = [...stored.value, clean];
      persist();
    }
    return true;
  }

  return { customTypes, addCustomType };
}
