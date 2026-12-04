<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { KeyRound } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import { post } from '../lib/api';
import { toast } from '../lib/toast';

const router = useRouter();
const form = reactive({ oldPassword: '', newPassword: '', confirm: '' });
const submitting = ref(false);

async function submit() {
  if (!form.oldPassword || !form.newPassword) {
    toast('请填写原密码和新密码');
    return;
  }
  if (form.newPassword.length < 6) {
    toast('新密码至少 6 位');
    return;
  }
  if (form.newPassword !== form.confirm) {
    toast('两次输入的新密码不一致');
    return;
  }
  submitting.value = true;
  try {
    await post('/auth/password', {
      oldPassword: form.oldPassword,
      newPassword: form.newPassword
    });
    toast('密码修改成功');
    router.back();
  } catch (e) {
    toast(e.message);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-page pb-28">
    <AppHeader title="修改密码" />
    <div class="px-4 pt-5">
      <div class="space-y-3">
        <div class="rounded-card bg-white p-4 shadow-card">
          <label class="text-aux text-muted">原密码</label>
          <input
            v-model="form.oldPassword"
            type="password"
            class="mt-1.5 h-10 w-full bg-transparent text-body text-ink outline-none"
            placeholder="请输入原密码"
          />
        </div>
        <div class="rounded-card bg-white p-4 shadow-card">
          <label class="text-aux text-muted">新密码</label>
          <input
            v-model="form.newPassword"
            type="password"
            class="mt-1.5 h-10 w-full bg-transparent text-body text-ink outline-none"
            placeholder="至少 6 位"
          />
        </div>
        <div class="rounded-card bg-white p-4 shadow-card">
          <label class="text-aux text-muted">确认新密码</label>
          <input
            v-model="form.confirm"
            type="password"
            class="mt-1.5 h-10 w-full bg-transparent text-body text-ink outline-none"
            placeholder="再次输入新密码"
          />
        </div>
      </div>
      <button class="btn-primary mt-5 w-full gap-2" :disabled="submitting" @click="submit">
        <KeyRound :size="16" :stroke-width="1.75" />
        {{ submitting ? '提交中…' : '确认修改' }}
      </button>
    </div>
  </div>
</template>
