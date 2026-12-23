import { useEffect, useState } from 'react';

// batch182:表單草稿——切換分頁、離開再回來時保留已填的欄位(存在這個分頁的 sessionStorage,關掉分頁就清掉)
// 存檔成功後呼叫 clear()
export function useDraft(key, initial) {
  const k = `yy_draft_${key}`;
  const [value, setValue] = useState(() => {
    try {
      const raw = sessionStorage.getItem(k);
      if (raw) return { ...(typeof initial === 'function' ? initial() : initial), ...JSON.parse(raw) };
    } catch { /* 無痕模式 */ }
    return typeof initial === 'function' ? initial() : initial;
  });
  useEffect(() => {
    try { sessionStorage.setItem(k, JSON.stringify(value)); } catch { /* ignore */ }
  }, [k, value]);
  const clear = (next) => {
    try { sessionStorage.removeItem(k); } catch { /* ignore */ }
    setValue(next ?? (typeof initial === 'function' ? initial() : initial));
  };
  return [value, setValue, clear];
}

// 同一個表單同時用在新增和編輯時用這三個(只保留「新增」的草稿)
export function readDraft(key, fallback) {
  try { const raw = sessionStorage.getItem(`yy_draft_${key}`); return raw ? { ...fallback, ...JSON.parse(raw) } : fallback; } catch { return fallback; }
}
export function writeDraft(key, value) {
  try { sessionStorage.setItem(`yy_draft_${key}`, JSON.stringify(value)); } catch { /* ignore */ }
}
export function dropDraft(key) {
  try { sessionStorage.removeItem(`yy_draft_${key}`); } catch { /* ignore */ }
}
