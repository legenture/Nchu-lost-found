import { ref } from 'vue';
import { post } from './api';
import { toast } from './toast';

export function useReport() {
  // 整个 state 包在一个顶层 ref 里，模板写 report.open / report.reason 会自动解包成布尔/字符串
  const report = ref({
    open: false,
    submitting: false,
    reason: ''
  });
  const reasons = ['虚假信息', '涉嫌诈骗', '违规内容', '侵犯隐私', '其他'];
  let currentItem = null;

  function start(item) {
    currentItem = item;
    report.value.reason = '';
    report.value.open = true;
  }

  async function submit() {
    if (!currentItem || report.value.submitting) return;
    if (!report.value.reason) {
      toast('请选择举报原因');
      return;
    }
    report.value.submitting = true;
    try {
      await post(`/items/${currentItem.id}/report`, { reason: report.value.reason });
      report.value.open = false;
      toast('举报已提交，管理员会尽快处理');
    } catch (error) {
      toast(error.message);
    } finally {
      report.value.submitting = false;
    }
  }

  return { report, reasons, start, submit };
}
