import { ref } from 'vue';

const STORAGE_KEY = 'lf-theme';

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export const isDark = ref(false);

export function applyTheme() {
  document.documentElement.classList.toggle('dark', isDark.value);
  try {
    localStorage.setItem(STORAGE_KEY, isDark.value ? 'dark' : 'light');
  } catch {
    /* ignore */
  }
}

export function toggleTheme() {
  isDark.value = !isDark.value;
  applyTheme();
}

// 模块加载即应用，避免闪烁
isDark.value = readStored() === 'dark';
applyTheme();
