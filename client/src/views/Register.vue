<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronLeft, User, Lock, Phone, Hash } from 'lucide-vue-next';
import { post } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { toast } from '../lib/toast';

const auth = useAuthStore();
const router = useRouter();
const loading = ref(false);

const form = reactive({
  student_no: '',
  name: '',
  phone: '',
  password: ''
});

const fields = [
  { key: 'student_no', placeholder: '学号', icon: Hash, type: 'text' },
  { key: 'name', placeholder: '姓名', icon: User, type: 'text' },
  { key: 'phone', placeholder: '手机号', icon: Phone, type: 'tel' },
  { key: 'password', placeholder: '密码', icon: Lock, type: 'password' }
];

async function submit() {
  if (loading.value) return;
  const empty = fields.find((f) => !String(form[f.key]).trim());
  if (empty) {
    toast(`请填写${empty.placeholder}`);
    return;
  }
  loading.value = true;
  try {
    const data = await post('/auth/register', {
      student_no: form.student_no.trim(),
      name: form.name.trim(),
      phone: form.phone.trim(),
      password: form.password
    });
    auth.setAuth(data.token, data.user);
    toast('注册成功');
    router.replace('/');
  } catch (error) {
    toast(error.message);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-page px-6 pb-12 pt-4">
    <button
      class="grid h-10 w-10 place-items-center rounded-full text-ink active:bg-white"
      aria-label="返回"
      @click="router.back()"
    >
      <ChevronLeft :size="24" :stroke-width="1.75" />
    </button>

    <div class="mt-4">
      <h1 class="text-title text-ink">创建账号</h1>
      <p class="mt-1 text-aux text-muted">使用校园信息注册，方便失主联系你</p>
    </div>

    <form class="mt-6 space-y-3" @submit.prevent="submit">
      <div v-for="field in fields" :key="field.key" class="relative">
        <component
          :is="field.icon"
          :size="18"
          :stroke-width="1.75"
          class="absolute left-3 top-1/2 -translate-y-1/2 text-placeholder"
        />
        <input
          v-model="form[field.key]"
          :type="field.type"
          :placeholder="field.placeholder"
          class="field pl-10"
        />
      </div>

      <button type="submit" class="btn-primary mt-3 w-full" :disabled="loading">
        {{ loading ? '注册中…' : '注册并登录' }}
      </button>
    </form>

    <p class="mt-6 text-center text-aux text-muted">
      已有账号？
      <router-link to="/login" class="ml-1 font-medium text-primary">返回登录</router-link>
    </p>
  </div>
</template>
