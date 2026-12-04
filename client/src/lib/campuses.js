// 校区列表，发布时选择、列表页筛选、个人默认校区
export const CAMPUSES = ['前湖校区', '上海路校区', '景德镇教学点', '联合校区'];

// 筛选选项：全部 + 各校区
export function campusOptions() {
  return ['全部', ...CAMPUSES];
}
