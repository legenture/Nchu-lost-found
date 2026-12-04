<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Camera, Loader2 } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import { useAuthStore } from '../stores/auth';
import { post } from '../lib/api';
import { toast } from '../lib/toast';
import { initial, compressImage } from '../lib/utils';
import { CAMPUSES } from '../lib/campuses';

const auth = useAuthStore();
const router = useRouter();
const saving = ref(false);
const fileInput = ref(null);
const avatarUploading = ref(false);

const form = reactive({
  name: auth.user ? auth.user.name : '',
  phone: auth.user ? auth.user.phone : '',
  campus: (auth.user && auth.user.campus) || '',
  showPhone: !!(auth.user && auth.user.show_phone)
});

async function changeAvatar(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  avatarUploading.value = true;
  try {
    const dataUrl = await compressImage(file, 400);
    const data = await post('/auth/avatar', { image: dataUrl });
    auth.user = data.user;
    toast('头像已更新');
  } catch (err) {
    toast(err.message);
  } finally {
    avatarUploading.value = false;
    e.target.value = '';
  }
}

async function save() {
  if (saving.value) return;
  if (!form.name.trim() || !form.phone.trim()) {
    toast('姓名和手机号不能为空');
    return;
  }
  saving.value = true;
  try {
    await auth.updateProfile({
      name: form.name.trim(),
      phone: form.phone.trim(),
      campus: form.campus || null,
      show_phone: form.showPhone ? 1 : 0
    });
    toast('已保存');
    router.back();
  } catch (error) {
    toast(error.message);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-page pb-28">
    <AppHeader title="个人信息" />

    <div class="px-4 pt-6">
      <div class="flex flex-col items-center">
        <button type="button" class="relative" @click="fileInput.click()">
          <div class="grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-primary-soft text-[28px] font-semibold text-primary">
            <img v-if="auth.user && auth.user.avatar" :src="auth.user.avatar" alt="头像" class="h-full w-full object-cover" />
            <span v-else>{{ initial(form.name) }}</span>
          </div>
          <span class="absolute bottom-0 right-0 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-primary text-white">
            <Camera :size="12" :stroke-width="2" />
          </span>
        </button>
        <span class="mt-2 text-aux text-muted">{{ avatarUploading ? '上传中…' : '点击更换头像' }}</span>
        <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="changeAvatar" />
      </div>

      <form class="mt-7 space-y-4" @submit.prevent="save">
        <label class="block">
          <span class="mb-1.5 block text-body text-ink">学号</span>
          <input
            :value="auth.user ? auth.user.student_no : ''"
            class="field bg-[#F1F3F6] text-muted"
            disabled
          />
        </label>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">姓名</span>
          <input v-model="form.name" class="field" placeholder="请输入姓名" maxlength="12" />
        </label>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">手机号</span>
          <input v-model="form.phone" class="field" placeholder="请输入手机号" type="tel" maxlength="11" />
        </label>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">默认校区</span>
          <select v-model="form.campus" class="field">
            <option value="">不设置</option>
            <option v-for="c in CAMPUSES" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>

        <div class="rounded-card bg-white p-4 shadow-card">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-body font-medium text-ink">允许申请人查看手机号</p>
              <p class="mt-1 text-aux leading-relaxed text-muted">
                关闭后，对方只能通过站内聊天联系你；遇到紧急情况可随时开启。
              </p>
            </div>
            <button
              type="button"
              role="switch"
              :aria-checked="form.showPhone"
              class="relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors"
              :class="form.showPhone ? 'bg-primary' : 'bg-[#DDE1E8]'"
              @click="form.showPhone = !form.showPhone"
            >
              <span
                class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
                :class="form.showPhone ? 'left-[22px]' : 'left-0.5'"
              ></span>
            </button>
          </div>
        </div>

        <button type="submit" class="btn-primary mt-3 w-full gap-2" :disabled="saving">
          <Loader2 v-if="saving" :size="16" :stroke-width="1.75" class="animate-spin" />
          {{ saving ? '保存中…' : '保存' }}
        </button>
      </form>
    </div>
  </div>
</template>
