<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from './stores/auth';
import BottomNav from './components/BottomNav.vue';
import Toast from './components/Toast.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const hiddenPaths = ['/login', '/register', '/admin'];
const showNav = computed(() => auth.isLoggedIn && !auth.isAdmin && !hiddenPaths.includes(route.path));

function onAuthExpired() {
  auth.logout();
  if (route.path !== '/login') router.replace('/login');
}

onMounted(() => window.addEventListener('auth-expired', onAuthExpired));
onUnmounted(() => window.removeEventListener('auth-expired', onAuthExpired));
</script>

<template>
  <div class="flex min-h-full justify-center bg-[#E9EBEF]">
    <div class="relative min-h-screen w-full max-w-[430px] overflow-x-hidden bg-page">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
      <BottomNav v-if="showNav" />
      <Toast />
      <ConfirmDialog />
    </div>
  </div>
</template>
