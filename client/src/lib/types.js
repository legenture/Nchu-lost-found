import {
  CreditCard,
  Smartphone,
  Pencil,
  KeyRound,
  Package,
  UtensilsCrossed,
  Shirt,
  BookOpen,
  Umbrella,
  Puzzle,
  Boxes,
  MoreHorizontal,
  Glasses,
  Headphones,
  Laptop
} from 'lucide-vue-next';
import CapIcon from '../components/icons/CapIcon.vue';
import WaterCardIcon from '../components/icons/WaterCardIcon.vue';

export const ICONS = {
  CreditCard,
  Smartphone,
  Pencil,
  KeyRound,
  Package,
  UtensilsCrossed,
  Shirt,
  BookOpen,
  Umbrella,
  Puzzle,
  Boxes,
  MoreHorizontal,
  Glasses,
  Headphones,
  Laptop,
  Cap: CapIcon,
  WaterCard: WaterCardIcon
};

export const COLORS = ['黑', '白', '灰', '红', '橙', '黄', '绿', '蓝', '紫', '粉', '棕', '透明', '多彩'];
export const PLACES = ['教学楼A', '教学楼B', '图书馆', '食堂', '宿舍区', '体育馆', '操场', '快递站', '其他'];
export const TIME_RANGES = ['今天', '近3天', '近一周', '近一月'];
export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

const colorFilter = { key: 'color', label: '颜色', options: COLORS };
const placeFilter = { key: 'place', label: '地点', options: PLACES };
const timeFilter = { key: 'time', label: '丢失时间', options: TIME_RANGES };

export const TYPES = [
  {
    name: '水卡',
    icon: 'WaterCard',
    bg: '#EAF0FF',
    fg: '#3B6EF6',
    special: 'card',
    filters: []
  },
  {
    name: '身份证&社保卡',
    icon: 'CreditCard',
    bg: '#E6F4F1',
    fg: '#2F9E8A',
    special: 'name',
    filters: []
  },
  {
    name: '手机',
    icon: 'Smartphone',
    bg: '#EEEDFB',
    fg: '#6C63D8',
    filters: [colorFilter, timeFilter, placeFilter]
  },
  {
    name: '耳机',
    icon: 'Headphones',
    bg: '#EAF3FB',
    fg: '#4A86C8',
    filters: [
      { key: 'subtype', label: '类别', options: ['无线耳机', '有线耳机', '头戴式', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'subtype', label: '类别', kind: 'select', options: ['无线耳机', '有线耳机', '头戴式', '其他'] }
    ]
  },
  {
    name: '电子产品',
    icon: 'Laptop',
    bg: '#EEEDFB',
    fg: '#6C63D8',
    filters: [
      { key: 'subtype', label: '物品类别', options: ['充电宝', 'U盘', '电脑配件', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'subtype', label: '物品类别', kind: 'select', options: ['充电宝', 'U盘', '电脑配件', '其他'] }
    ]
  },
  {
    name: '文具',
    icon: 'Pencil',
    bg: '#FBF3E2',
    fg: '#C79A3C',
    filters: [
      { key: 'subtype', label: '类别', options: ['笔', '本子', '尺规', '计算器', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [{ key: 'subtype', label: '类别', kind: 'select', options: ['笔', '本子', '尺规', '计算器', '其他'] }]
  },
  {
    name: '钥匙',
    icon: 'KeyRound',
    bg: '#FBEEE6',
    fg: '#C97A45',
    filters: [
      { key: 'attr_count', label: '钥匙数量', options: ['1把', '多把'] },
      { key: 'attr_pendant', label: '有无挂件', options: ['有挂件', '无挂件'] },
      { key: 'attr_pendantColor', label: '挂件颜色', options: COLORS },
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'extra:count', label: '钥匙数量', kind: 'select', options: ['1把', '多把'] },
      { key: 'extra:pendant', label: '有无挂件', kind: 'select', options: ['有挂件', '无挂件'] },
      { key: 'extra:pendantColor', label: '挂件颜色', kind: 'select', options: COLORS }
    ]
  },
  {
    name: '快递',
    icon: 'Package',
    bg: '#E6F2F7',
    fg: '#4A93AD',
    filters: [
      {
        key: 'subtype',
        label: '快递公司',
        options: ['顺丰', '京东', '中通', '圆通', '申通', '韵达', '邮政', '其他']
      },
      { key: 'attr_size', label: '包裹大小', options: ['小', '中', '大'] },
      timeFilter,
      { key: 'place', label: '取件点', options: PLACES }
    ],
    fields: [
      {
        key: 'subtype',
        label: '快递公司',
        kind: 'select',
        options: ['顺丰', '京东', '中通', '圆通', '申通', '韵达', '邮政', '其他']
      },
      { key: 'extra:size', label: '包裹大小', kind: 'select', options: ['小', '中', '大'] }
    ]
  },
  {
    name: '外卖',
    icon: 'UtensilsCrossed',
    bg: '#F9EAEA',
    fg: '#C4635F',
    filters: [
      { key: 'attr_merchant', label: '商家名称', kind: 'text' },
      { key: 'attr_meal', label: '餐品类型', options: ['米饭', '面食', '汉堡', '饮品', '小吃', '其他'] },
      { key: 'attr_package', label: '包装类型', options: ['纸袋', '塑料袋'] },
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'extra:merchant', label: '商家名称', kind: 'text', placeholder: '如：麦当劳' },
      { key: 'extra:meal', label: '餐品类型', kind: 'select', options: ['米饭', '面食', '汉堡', '饮品', '小吃', '其他'] },
      { key: 'extra:package', label: '包装类型', kind: 'select', options: ['纸袋', '塑料袋'] }
    ]
  },
  {
    name: '衣服',
    icon: 'Shirt',
    bg: '#F8ECEF',
    fg: '#B96A82',
    filters: [
      { key: 'subtype', label: '类别', options: ['外套', '卫衣', 'T恤', '裤子', '其他'] },
      colorFilter,
      { key: 'attr_size', label: '尺码', options: SIZES },
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'subtype', label: '类别', kind: 'select', options: ['外套', '卫衣', 'T恤', '裤子', '其他'] },
      { key: 'extra:size', label: '尺码', kind: 'select', options: SIZES }
    ]
  },
  {
    name: '书',
    icon: 'BookOpen',
    bg: '#EAF3EA',
    fg: '#5E9260',
    filters: [
      { key: 'subtype', label: '类别', options: ['教材', '小说', '笔记本', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [{ key: 'subtype', label: '类别', kind: 'select', options: ['教材', '小说', '笔记本', '其他'] }]
  },
  {
    name: '帽子',
    icon: 'Cap',
    bg: '#F4EFE7',
    fg: '#9A7A52',
    filters: [
      { key: 'subtype', label: '款式', options: ['棒球帽', '渔夫帽', '毛线帽', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [{ key: 'subtype', label: '款式', kind: 'select', options: ['棒球帽', '渔夫帽', '毛线帽', '其他'] }]
  },
  {
    name: '雨伞',
    icon: 'Umbrella',
    bg: '#E7F1F6',
    fg: '#4C8DA8',
    filters: [
      { key: 'subtype', label: '伞型', options: ['折叠伞', '长柄伞'] },
      colorFilter,
      { key: 'attr_mode', label: '开合', options: ['自动', '手动'] },
      timeFilter,
      placeFilter
    ],
    fields: [
      { key: 'subtype', label: '伞型', kind: 'select', options: ['折叠伞', '长柄伞'] },
      { key: 'extra:mode', label: '开合方式', kind: 'select', options: ['自动', '手动'] }
    ]
  },
  {
    name: '趣玩',
    icon: 'Puzzle',
    bg: '#F3ECF9',
    fg: '#8A62B8',
    filters: [
      { key: 'subtype', label: '类别', options: ['挂件', '盲盒', '玩偶', '其他'] },
      colorFilter,
      timeFilter,
      placeFilter
    ],
    fields: [{ key: 'subtype', label: '类别', kind: 'select', options: ['挂件', '盲盒', '玩偶', '其他'] }]
  },
  {
    name: '其他',
    icon: 'MoreHorizontal',
    bg: '#EFF1F4',
    fg: '#6B7280',
    filters: [{ key: 'subtype', label: '物品类别', kind: 'text' }, colorFilter, timeFilter, placeFilter],
    fields: [{ key: 'subtype', label: '物品类别', kind: 'text', placeholder: '如：水杯' }]
  }
];

const CUSTOM_META = {
  icon: 'Boxes',
  bg: '#EDF0F7',
  fg: '#5F7089'
};

// 常见自定义类型的专用图标与配色
const CUSTOM_TYPE_META = {
  眼镜: { icon: 'Glasses', bg: '#EAF1F8', fg: '#4A7CA5' }
};

export function getTypeMeta(name) {
  const found = TYPES.find((t) => t.name === name);
  if (!found) {
    return {
      name,
      ...CUSTOM_META,
      ...(CUSTOM_TYPE_META[name] || {}),
      filters: [{ key: 'subtype', label: '物品类别', kind: 'text' }, colorFilter, timeFilter, placeFilter],
      fields: [{ key: 'subtype', label: '物品类别', kind: 'text', placeholder: '如：水杯' }]
    };
  }
  return found;
}
