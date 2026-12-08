// 小河狸的圍巾顏色(batch172):3 個棉花糖換一個顏色,換過的顏色之後可以隨時換回來
// 紅色是原本的圖(public/beaver/*.webp);其他顏色在 public/beaver/scarf-<顏色>/(用程式把圍巾換色,其他部分不變)
export const SCARVES = [
  { id: 'red', color: '#e8573f' },
  { id: 'blue', color: '#5fa8e0' },
  { id: 'purple', color: '#a57fdc' },
  { id: 'green', color: '#6cb85c' },
  { id: 'yellow', color: '#f2cc4b' },
];
export const SCARF_COST = 3;

export const beaverSrc = (frame, scarf) => (scarf && scarf !== 'red' ? `/beaver/scarf-${scarf}/${frame}.webp` : `/beaver/${frame}.webp`);

// 記在這台裝置,讓別的頁面(底部跑過去的小河狸)也戴同一條圍巾
const KEY = 'yy_scarf';
export function savedScarf() {
  try { const v = localStorage.getItem(KEY); return SCARVES.some((s) => s.id === v) ? v : 'red'; } catch { return 'red'; }
}
export function saveScarf(id) {
  try { localStorage.setItem(KEY, id || 'red'); } catch { /* ignore */ }
}
