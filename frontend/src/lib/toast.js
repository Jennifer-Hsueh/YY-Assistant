// batch182:儲存成功等提示統一用同一個樣式(畫面上方的小膠囊),任何地方呼叫 showToast('已新增')
export function showToast(msg, kind = 'ok') {
  if (!msg) return;
  window.dispatchEvent(new CustomEvent('yy:toast', { detail: { msg, kind } }));
}
