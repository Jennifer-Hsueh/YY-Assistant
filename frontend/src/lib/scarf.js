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

// batch177:吊帶衣(5 個棉花糖買一件)。圖在 public/beaver/outfit-<衣服>/(紅圍巾)和 outfit-<衣服>/scarf-<顏色>/
export const OUTFITS = ['flower', 'tools', 'cottoncandy', 'lollipop', 'sneaker', 'crab', 'taiwan'];
export const OUTFIT_COST = 5;
// 已經畫好穿衣服版本的動作圖;還沒畫的先用沒穿衣服的圖。新的圖到了加在這裡
export const OUTFIT_FRAMES = new Set([
  'walk-01', 'walk-02', 'walk-03', 'walk-04', // batch177
  'run-01', 'run-02', 'coffee-01', 'coffee-02', 'fall-01', 'fall-02', 'stand-01', // batch178:頁面底部跑過去(256px)
]);

export function beaverSrc(frame, scarf, outfit) {
  const sc = scarf && scarf !== 'red' ? `scarf-${scarf}/` : '';
  if (outfit && OUTFITS.includes(outfit) && OUTFIT_FRAMES.has(frame)) return `/beaver/outfit-${outfit}/${sc}${frame}.webp`;
  return `/beaver/${sc}${frame}.webp`;
}
export const outfitThumb = (o) => `/beaver/outfit-${o}/thumb.webp`;

// 記在這台裝置,讓別的頁面(底部跑過去的小河狸)也戴同一條圍巾
const KEY = 'yy_scarf';
export function savedScarf() {
  try { const v = localStorage.getItem(KEY); return SCARVES.some((s) => s.id === v) ? v : 'red'; } catch { return 'red'; }
}
export function saveScarf(id) {
  try { localStorage.setItem(KEY, id || 'red'); } catch { /* ignore */ }
}
const OKEY = 'yy_outfit';
export function savedOutfit() {
  try { const v = localStorage.getItem(OKEY); return OUTFITS.includes(v) ? v : null; } catch { return null; }
}
export function saveOutfit(id) {
  try { if (id) localStorage.setItem(OKEY, id); else localStorage.removeItem(OKEY); } catch { /* ignore */ }
}
