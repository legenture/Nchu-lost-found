<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Plus, X, ImagePlus, Loader2, Check, LocateFixed } from 'lucide-vue-next';
import AppHeader from '../components/AppHeader.vue';
import BaseSheet from '../components/BaseSheet.vue';
import SelectField from '../components/SelectField.vue';
import { TYPES, COLORS, PLACES, getTypeMeta, ICONS } from '../lib/types';
import { useCustomTypes } from '../lib/customTypes';
import { useAuthStore } from '../stores/auth';
import { get, post, patch } from '../lib/api';
import { toast } from '../lib/toast';
import { compressImage, toLocalInput } from '../lib/utils';
import { uploadImage } from '../lib/upload';
import { CAMPUSES } from '../lib/campuses';
import { getCurrentPosition, mapUrl } from '../lib/location';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { customTypes, addCustomType } = useCustomTypes();

const step = ref(1);
const kind = ref('found');
const selectedType = ref('');
const meta = computed(() => getTypeMeta(selectedType.value));
const allTypes = computed(() => {
  const list = [...TYPES, ...customTypes.value.map((name) => getTypeMeta(name))];
  return kind.value === 'lost' ? list.filter((type) => !type.special) : list;
});
const isCard = computed(() => selectedType.value === '水卡');
const isId = computed(() => selectedType.value === '身份证&社保卡');
const isLost = computed(() => kind.value === 'lost');
const placeLabel = computed(() => (isLost.value ? '丢失地点' : '拾取地点'));
const timeLabel = computed(() => (isLost.value ? '丢失时间' : '拾取时间'));

const editId = ref(null);
const isEditing = computed(() => editId.value != null);

const customOpen = ref(false);
const customName = ref('');

const form = reactive({
  title: '',
  description: '',
  place: '',
  lost_time: toLocalInput(),
  color: '',
  contact: auth.user ? auth.user.phone : '',
  campus: auth.user && auth.user.campus ? auth.user.campus : CAMPUSES[0],
  subtype: '',
  card_no: '',
  id_name: ''
});
const fieldModels = reactive({});
const images = ref([]);
const submitting = ref(false);
const dragOver = ref(false);
const fileInput = ref(null);

const coords = ref(null);
const locating = ref(false);
const customPlace = ref(false);
const placeMapUrl = computed(() => (coords.value ? mapUrl(coords.value, form.title || '失物位置') : ''));
const placeOptions = computed(() => (coords.value ? ['当前位置', ...PLACES] : PLACES));

async function locate() {
  if (locating.value) return;
  locating.value = true;
  try {
    coords.value = await getCurrentPosition();
    form.place = form.place || '当前位置';
    toast('已获取当前位置');
  } catch (error) {
    toast(error.message);
  } finally {
    locating.value = false;
  }
}

function toggleCustomPlace() {
  customPlace.value = !customPlace.value;
  if (customPlace.value && PLACES.includes(form.place)) form.place = '';
}

function switchKind(next) {
  if (isEditing.value || kind.value === next) return;
  kind.value = next;
  if (next === 'lost' && (selectedType.value === '水卡' || selectedType.value === '身份证&社保卡')) {
    selectedType.value = '';
    step.value = 1;
  }
}

function pickType(name) {
  selectedType.value = name;
  step.value = 2;
  form.title = '';
  form.description = '';
  form.place = '';
  form.lost_time = toLocalInput();
  form.color = '';
  form.subtype = '';
  form.card_no = '';
  form.id_name = '';
  coords.value = null;
  customPlace.value = false;
  images.value = [];
  Object.keys(fieldModels).forEach((key) => delete fieldModels[key]);
  (getTypeMeta(name).fields || []).forEach((field) => {
    fieldModels[field.key] = '';
  });
  window.scrollTo({ top: 0 });
}

function confirmCustomType() {
  const name = customName.value.trim();
  if (!name) {
    toast('请输入类型名称');
    return;
  }
  if (TYPES.some((t) => t.name === name)) {
    customOpen.value = false;
    pickType(name);
    return;
  }
  addCustomType(name);
  customOpen.value = false;
  customName.value = '';
  pickType(name);
}

async function loadForEdit(id) {
  try {
    const data = await get(`/items/${id}`);
    const item = data.item;
    editId.value = item.id;
    kind.value = item.kind === 'lost' ? 'lost' : 'found';
    selectedType.value = item.type;
    step.value = 2;
    form.title = item.title || '';
    form.description = item.description || '';
    form.place = item.place || '';
    const loc = item.extra && item.extra.location;
    coords.value = loc && typeof loc === 'object' ? { lat: loc.lat, lng: loc.lng } : null;
    customPlace.value = !!item.place && !PLACES.includes(item.place);
    form.lost_time = toLocalInput(item.lost_time ? new Date(item.lost_time) : new Date());
    form.color = item.color || '';
    form.subtype = item.subtype || '';
    form.card_no = item.card_no || '';
    form.id_name = item.id_name || '';
    form.contact = item.contact || (auth.user ? auth.user.phone : '');
    form.campus = item.campus || (auth.user && auth.user.campus) || CAMPUSES[0];
    images.value = Array.isArray(item.images) ? [...item.images] : [];
    Object.keys(fieldModels).forEach((key) => delete fieldModels[key]);
    (getTypeMeta(item.type).fields || []).forEach((field) => {
      if (field.key.startsWith('extra:')) {
        fieldModels[field.key] = (item.extra && item.extra[field.key.slice(6)]) || '';
      } else {
        fieldModels[field.key] = item[field.key] || '';
      }
    });
  } catch (error) {
    toast(error.message);
    router.replace('/mine/posts');
  }
}

async function addFiles(files) {
  const list = Array.from(files || []);
  for (const file of list) {
    if (images.value.length >= 3) {
      toast('最多上传 3 张图片');
      break;
    }
    try {
      images.value.push('uploading');
      const url = await uploadImage(file, 800);
      const idx = images.value.indexOf('uploading');
      if (idx >= 0) images.value.splice(idx, 1, url);
    } catch (error) {
      const idx = images.value.indexOf('uploading');
      if (idx >= 0) images.value.splice(idx, 1);
      toast(error.message);
    }
  }
}

function onFileChange(event) {
  addFiles(event.target.files);
  event.target.value = '';
}

function onDrop(event) {
  dragOver.value = false;
  addFiles(event.dataTransfer.files);
}

function removeImage(index) {
  images.value.splice(index, 1);
}

async function submit() {
  if (submitting.value) return;
  if (images.value.includes('uploading')) {
    toast('图片上传中，请稍候');
    return;
  }

  if (isCard.value && !form.card_no.replace(/\s/g, '')) {
    toast('请输入完整水卡卡号');
    return;
  }
  if (isId.value && !form.id_name.trim()) {
    toast('请输入身份证上的姓名');
    return;
  }
  if (!isCard.value && !isId.value) {
    if (!form.title.trim()) {
      toast('请填写物品名称');
      return;
    }
    if (!form.description.trim()) {
      toast('请填写物品描述');
      return;
    }
  }
  if (!form.place) {
    toast(`请选择${placeLabel.value}`);
    return;
  }
  if (!form.lost_time) {
    toast(`请选择${timeLabel.value}`);
    return;
  }

  const extra = {};
  Object.entries(fieldModels).forEach(([key, value]) => {
    if (!value) return;
    if (key.startsWith('extra:')) extra[key.slice(6)] = value;
  });
  if (coords.value) {
    extra.location = { lat: coords.value.lat, lng: coords.value.lng };
  }

  const payload = {
    kind: kind.value,
    type: selectedType.value,
    title: isId.value ? '身份证/社保卡' : form.title.trim(),
    description: form.description.trim(),
    place: form.place,
    lost_time: new Date(form.lost_time).toISOString(),
    color: form.color || null,
    campus: form.campus || null,
    subtype: fieldModels.subtype || null,
    contact: form.contact.trim() || (auth.user ? auth.user.phone : ''),
    card_no: isCard.value ? form.card_no.replace(/\s/g, '') : null,
    id_name: isId.value ? form.id_name.trim() : null,
    images: isCard.value || isId.value ? [] : images.value,
    extra
  };

  submitting.value = true;
  try {
    if (isEditing.value) {
      await patch(`/items/${editId.value}`, payload);
      toast('已保存修改');
      router.replace('/mine/posts');
    } else {
      const data = await post('/items', payload);
      toast('发布成功');
      if (data.matches && data.matches.length > 0) {
        toast(`为你匹配到 ${data.matches.length} 条相关信息`);
        router.replace(`/item/${data.item.id}`);
      } else {
        router.replace(`/type/${encodeURIComponent(selectedType.value)}`);
      }
    }
  } catch (error) {
    toast(error.message);
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  if (route.query.edit) loadForEdit(route.query.edit);
});
</script>

<template>
  <div class="min-h-screen bg-page pb-28">
    <AppHeader :title="isEditing ? '编辑发布' : step === 1 ? (isLost ? '发布寻物' : '发布招领') : selectedType">
      <template #right>
        <span v-if="!isEditing" class="text-aux text-muted">{{ step }}/2</span>
      </template>
    </AppHeader>

    <!-- 第 1 步：选择类型 -->
    <div v-if="step === 1" class="px-4 pt-5">
      <div class="grid grid-cols-2 gap-1 rounded-field bg-white p-1 shadow-card">
        <button
          type="button"
          class="h-9 rounded-[8px] text-body transition-colors"
          :class="kind === 'found' ? 'bg-primary-soft font-medium text-primary' : 'text-muted'"
          @click="switchKind('found')"
        >
          我捡到了
        </button>
        <button
          type="button"
          class="h-9 rounded-[8px] text-body transition-colors"
          :class="kind === 'lost' ? 'bg-primary-soft font-medium text-primary' : 'text-muted'"
          @click="switchKind('lost')"
        >
          我丢了
        </button>
      </div>

      <h2 class="mt-5 text-title text-ink">你要发布哪一类？</h2>
      <p class="mt-1 text-aux text-muted">
        {{ isLost ? '填写丢失物品信息，让同学帮你留意' : '选择物品类型，下一步填写详细信息' }}
      </p>

      <div class="mt-5 grid grid-cols-2 gap-3">
        <button
          v-for="type in allTypes"
          :key="type.name"
          class="flex min-h-[76px] items-center gap-3 rounded-card bg-white px-3.5 py-3 text-left shadow-card active:scale-[0.985]"
          @click="pickType(type.name)"
        >
          <span
            class="grid h-11 w-11 shrink-0 place-items-center rounded-full"
            :style="{ backgroundColor: type.bg, color: type.fg }"
          >
            <component :is="ICONS[type.icon]" :size="20" :stroke-width="1.75" />
          </span>
          <span class="min-w-0 text-body font-medium leading-tight text-ink">{{ type.name }}</span>
        </button>

        <button
          class="flex min-h-[76px] items-center gap-3 rounded-card border border-dashed border-[#D6DAE1] px-3.5 py-3 text-left active:bg-white/60"
          @click="customOpen = true"
        >
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-muted">
            <Plus :size="20" :stroke-width="1.75" />
          </span>
          <span class="text-body text-muted">自定义类型</span>
        </button>
      </div>
    </div>

    <!-- 第 2 步：填写信息 -->
    <div v-else class="px-4 pt-4">
      <div class="flex items-center justify-between rounded-card bg-white px-3.5 py-3 shadow-card">
        <div class="flex min-w-0 items-center gap-2.5">
          <span
            class="grid h-8 w-8 shrink-0 place-items-center rounded-full"
            :style="{ backgroundColor: meta.bg, color: meta.fg }"
          >
            <component :is="ICONS[meta.icon]" :size="16" :stroke-width="1.75" />
          </span>
          <span class="truncate text-body font-medium text-ink">{{ selectedType }}</span>
          <span
            v-if="isLost"
            class="shrink-0 rounded bg-[#FBF3E2] px-1.5 py-0.5 text-[10px] leading-none text-[#C79A3C]"
          >
            寻物
          </span>
        </div>
        <button v-if="!isEditing" class="text-aux text-primary" @click="step = 1">更换</button>
      </div>

      <form class="mt-5 space-y-4" @submit.prevent="submit">
        <!-- 水卡 -->
        <template v-if="isCard">
          <label class="block">
            <span class="mb-1.5 block text-body text-ink">完整水卡卡号 <em class="text-[#E15B5B]">*</em></span>
            <input
              v-model="form.card_no"
              class="field"
              placeholder="请输入完整水卡卡号"
              inputmode="numeric"
              autocomplete="off"
            />
            <span class="mt-1.5 block text-aux text-muted">对外仅展示后四位，完整卡号仅你与管理员可见</span>
          </label>
        </template>

        <!-- 身份证&社保卡 -->
        <template v-else-if="isId">
          <label class="block">
            <span class="mb-1.5 block text-body text-ink">身份证上的姓名 <em class="text-[#E15B5B]">*</em></span>
            <input v-model="form.id_name" class="field" placeholder="请输入证件上的姓名" autocomplete="off" />
            <span class="mt-1.5 block text-aux text-muted">对外展示将自动脱敏，如「张*三」</span>
          </label>
        </template>

        <!-- 通用物品信息 -->
        <template v-else>
          <label class="block">
            <span class="mb-1.5 block text-body text-ink">物品名称 <em class="text-[#E15B5B]">*</em></span>
            <input v-model="form.title" class="field" placeholder="如：深蓝色折叠伞" maxlength="30" />
          </label>

          <label class="block">
            <span class="mb-1.5 block text-body text-ink">物品描述 <em class="text-[#E15B5B]">*</em></span>
            <textarea
              v-model="form.description"
              class="field-textarea h-24 resize-none"
              maxlength="200"
              placeholder="描述物品特征、丢失/拾取经过，方便确认"
            ></textarea>
            <span class="mt-1 block text-right text-aux text-muted">{{ form.description.length }}/200</span>
          </label>

          <div class="block">
            <span class="mb-1.5 block text-body text-ink">物品图片</span>
            <div
              class="grid grid-cols-3 gap-2 rounded-card transition-colors"
              :class="dragOver ? 'bg-primary-soft p-1' : ''"
              @dragover.prevent="dragOver = true"
              @dragleave.prevent="dragOver = false"
              @drop.prevent="onDrop"
            >
              <div
                v-for="(image, index) in images"
                :key="index"
                class="relative aspect-square overflow-hidden rounded-field bg-white"
              >
                <img
                  v-if="image !== 'uploading'"
                  :src="image"
                  alt="预览图"
                  class="h-full w-full object-cover"
                />
                <div v-else class="grid h-full w-full place-items-center bg-page text-muted">
                  <Loader2 :size="18" :stroke-width="1.75" class="animate-spin" />
                </div>
                <button
                  type="button"
                  class="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#17181A]/60 text-white"
                  aria-label="删除图片"
                  @click="removeImage(index)"
                >
                  <X :size="12" :stroke-width="2" />
                </button>
              </div>

              <button
                v-if="images.length < 3"
                type="button"
                class="flex aspect-square flex-col items-center justify-center gap-1 rounded-field border border-dashed border-[#D6DAE1] bg-white/60 text-muted"
                @click="fileInput.click()"
              >
                <ImagePlus :size="20" :stroke-width="1.75" />
                <span class="text-[11px]">上传图片</span>
              </button>
            </div>
            <span class="mt-1.5 block text-aux text-muted">最多 3 张，自动压缩至 800px 宽</span>
            <input
              ref="fileInput"
              type="file"
              accept="image/*"
              multiple
              class="hidden"
              @change="onFileChange"
            />
          </div>
        </template>

        <div class="block">
          <span class="mb-1.5 block text-body text-ink">{{ placeLabel }} <em class="text-[#E15B5B]">*</em></span>
          <SelectField
            v-if="!customPlace"
            v-model="form.place"
            :options="placeOptions"
            placeholder="请选择地点"
          />
          <input
            v-else
            v-model="form.place"
            class="field"
            maxlength="20"
            placeholder="如：三食堂门口、B 栋宿舍楼下"
          />
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="chip gap-1"
              :class="coords ? 'chip-active' : ''"
              :disabled="locating"
              @click="locate"
            >
              <Loader2 v-if="locating" :size="13" :stroke-width="1.75" class="animate-spin" />
              <LocateFixed v-else :size="14" :stroke-width="1.75" />
              {{ locating ? '定位中…' : coords ? '重新定位' : '使用当前位置' }}
            </button>
            <button
              type="button"
              class="chip gap-1"
              :class="customPlace ? 'chip-active' : ''"
              @click="toggleCustomPlace"
            >
              {{ customPlace ? '从常用地点选' : '手动输入地点' }}
            </button>
          </div>
          <div
            v-if="coords"
            class="mt-2 flex items-center justify-between gap-2 rounded-field bg-primary-soft px-3 py-2"
          >
            <span class="min-w-0 truncate text-aux text-primary">
              已定位 {{ coords.lat.toFixed(5) }}, {{ coords.lng.toFixed(5) }}
              <span v-if="coords.accuracy">· 约 {{ coords.accuracy }}m</span>
            </span>
            <a
              :href="placeMapUrl"
              target="_blank"
              rel="noopener"
              class="shrink-0 text-aux font-medium text-primary"
            >
              地图查看
            </a>
          </div>
          <p v-if="coords" class="mt-1 text-[11px] leading-relaxed text-placeholder">
            仅记录物品附近的大致坐标，不会持续获取你的实时位置。
          </p>
        </div>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">校区</span>
          <SelectField v-model="form.campus" :options="CAMPUSES" placeholder="请选择校区" />
        </label>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">{{ timeLabel }} <em class="text-[#E15B5B]">*</em></span>
          <input v-model="form.lost_time" type="datetime-local" class="field" />
        </label>

        <label v-if="!isCard && !isId" class="block">
          <span class="mb-1.5 block text-body text-ink">颜色</span>
          <SelectField v-model="form.color" :options="COLORS" placeholder="请选择颜色" />
        </label>

        <!-- 类型附加字段 -->
        <template v-for="field in meta.fields" :key="field.key">
          <label class="block">
            <span class="mb-1.5 block text-body text-ink">{{ field.label }}</span>
            <SelectField
              v-if="field.kind !== 'text'"
              v-model="fieldModels[field.key]"
              :options="field.options"
              :placeholder="`请选择${field.label}`"
            />
            <input
              v-else
              v-model="fieldModels[field.key]"
              class="field"
              :placeholder="field.placeholder || `请输入${field.label}`"
            />
          </label>
        </template>

        <label class="block">
          <span class="mb-1.5 block text-body text-ink">联系方式</span>
          <input v-model="form.contact" class="field" placeholder="手机号" type="tel" />
          <span class="mt-1.5 block text-aux text-muted">仅在你被联系时展示给对方</span>
        </label>

        <label v-if="isCard || isId" class="block">
          <span class="mb-1.5 block text-body text-ink">备注</span>
          <textarea
            v-model="form.description"
            class="field-textarea h-20 resize-none"
            maxlength="200"
            placeholder="可填写物品细节、保管方式等"
          ></textarea>
        </label>

        <button type="submit" class="btn-primary mt-2 w-full gap-2" :disabled="submitting">
          <Loader2 v-if="submitting" :size="16" :stroke-width="1.75" class="animate-spin" />
          {{ submitting ? '提交中…' : isEditing ? '保存修改' : '发布' }}
        </button>
      </form>
    </div>

    <BaseSheet :open="customOpen" title="自定义类型" @close="customOpen = false">
      <div class="pt-1">
        <input
          v-model="customName"
          class="field"
          maxlength="8"
          placeholder="请输入类型名称，如：水杯"
          @keyup.enter="confirmCustomType"
        />
        <p class="mt-2 text-aux text-muted">自定义类型会出现在首页与发布页的类型列表中</p>
        <button class="btn-primary mt-4 w-full gap-2" @click="confirmCustomType">
          <Check :size="16" :stroke-width="1.75" />
          创建并继续
        </button>
      </div>
    </BaseSheet>
  </div>
</template>
