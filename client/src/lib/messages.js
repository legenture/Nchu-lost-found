// 消息类型的展示元数据
export const MESSAGE_META = {
  claim_received: { label: '认领申请', icon: 'UserPlus', color: '#3B6EF6', bg: '#EAF0FF' },
  claim_accepted: { label: '申请通过', icon: 'CheckCircle2', color: '#2EA043', bg: '#E6F6EA' },
  claim_rejected: { label: '申请被拒', icon: 'XCircle', color: '#E15B5B', bg: '#FDECEC' },
  report_resolved: { label: '举报反馈', icon: 'ShieldCheck', color: '#8A6AF6', bg: '#F0ECFE' },
  match_found: { label: '智能匹配', icon: 'Sparkles', color: '#F0A020', bg: '#FDF3E0' },
  chat: { label: '站内聊天', icon: 'MessageCircle', color: '#3B6EF6', bg: '#EAF0FF' }
};

export function messageMeta(type) {
  return MESSAGE_META[type] || { label: '通知', icon: 'Bell', color: '#8A8F99', bg: '#F1F2F4' };
}
