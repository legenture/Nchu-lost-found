<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Compass, User, Lock, Phone } from 'lucide-vue-next';
import { post } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { toast } from '../lib/toast';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const tab = ref('user');
const loading = ref(false);
const form = reactive({ account: '', password: '' });

function switchTab(next) {
  tab.value = next;
  form.account = '';
  form.password = '';
}

async function submit() {
  if (loading.value) return;
  if (!form.account.trim() || !form.password) {
    toast('请输入完整的登录信息');
    return;
  }
  loading.value = true;
  try {
    const data =
      tab.value === 'user'
        ? await post('/auth/login', { account: form.account.trim(), password: form.password })
        : await post('/auth/admin-login', { phone: form.account.trim(), password: form.password });

    auth.setAuth(data.token, data.user);
    toast('登录成功');
    if (data.user.role === 'admin') {
      router.replace('/admin');
    } else {
      router.replace(route.query.redirect || '/');
    }
  } catch (error) {
    toast(error.message);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-page px-6 pb-12 pt-14">
    <div class="flex flex-col items-center">
      <div class="grid h-14 w-14 place-items-center rounded-[18px] bg-primary-soft text-primary">
        <Compass :size="28" :stroke-width="1.75" />
      </div>
      <h1 class="mt-4 text-title text-ink">校园失物招领</h1>
      <p class="mt-1 text-aux text-muted">让每一件丢失的物品都能回家</p>
    </div>

    <div class="mt-8 rounded-card bg-white p-4 shadow-card">
      <div class="grid grid-cols-2 rounded-field bg-page p-1">
        <button
          v-for="item in [
            { key: 'user', label: '用户登录' },
            { key: 'admin', label: '管理员登录' }
          ]"
          :key="item.key"
          type="button"
          class="h-9 rounded-[8px] text-body transition-colors"
          :class="tab === item.key ? 'bg-white font-medium text-ink shadow-card' : 'text-muted'"
          @click="switchTab(item.key)"
        >
          {{ item.label }}
        </button>
      </div>

      <form class="mt-5 space-y-3" @submit.prevent="submit">
        <div class="relative">
          <User
            v-if="tab === 'user'"
            :size="18"
            :stroke-width="1.75"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-placeholder"
          />
          <Phone
            v-else
            :size="18"
            :stroke-width="1.75"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-placeholder"
          />
          <input
            v-model="form.account"
            class="field pl-10"
            :placeholder="tab === 'user' ? '学号或手机号' : '管理员手机号'"
            :type="tab === 'user' ? 'text' : 'tel'"
          />
        </div>

        <div class="relative">
          <Lock
            :size="18"
            :stroke-width="1.75"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-placeholder"
          />
          <input v-model="form.password" type="password" class="field pl-10" placeholder="密码" />
        </div>

        <button type="submit" class="btn-primary mt-2 w-full" :disabled="loading">
          {{ loading ? '登录中…' : '登录' }}
        </button>
      </form>

      <p v-if="tab === 'admin'" class="mt-3 text-center text-aux text-muted">
        演示账号：13800000000 / admin123
      </p>
    </div>

    <p v-if="tab === 'user'" class="mt-6 text-center text-aux text-muted">
      还没有账号？
      <router-link to="/register" class="ml-1 font-medium text-primary">立即注册</router-link>
    </p>

    <p class="mt-10 text-center text-aux text-placeholder">仅限校园内部使用</p>
  </div>
</template>
