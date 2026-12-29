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
export const OUTFIT_FRAMES = new Set([
  // batch177~184:所有動作都有穿衣服的版本(wait-09~16 是 01~08 左右翻)
  'broom-01', 'broom-02', 'broom-03',
  'build-carry-01', 'build-carry-02',
  'build-done-01', 'build-done-02',
  'build-hammer-01', 'build-hammer-02',
  'build-plan-01',
  'build-put-01',
  'build-rest-01',
  'build-saw-01', 'build-saw-02',
  'coffee-01', 'coffee-02',
  'dance-01', 'dance-02', 'dance-03', 'dance-04',
  'eat-01-think',
  'eat-02-chew',
  'eat-03-open',
  'fall-01', 'fall-02',
  'joy-01', 'joy-02', 'joy-03', 'joy-04', 'joy-05', 'joy-06', 'joy-07', 'joy-08', 'joy-10',
  'look-01', 'look-02', 'look-03', 'look-04',
  'run-01', 'run-02',
  'sleep-01', 'sleep-02', 'sleep-03',
  'stand-01',
  'sweep-01', 'sweep-02', 'sweep-03',
  'wait-01', 'wait-02', 'wait-03', 'wait-04', 'wait-05', 'wait-06', 'wait-07', 'wait-08', 'wait-09', 'wait-10', 'wait-11', 'wait-12', 'wait-13', 'wait-14', 'wait-15', 'wait-16',
  'wake-01', 'wake-02', 'wake-03', 'wake-04', 'wake-05', 'wake-06', 'wake-07', 'wake-08', 'wake-09', 'wake-10',
  'walk-01', 'walk-02', 'walk-03', 'walk-04',
  'write-01', 'write-02', 'write-03',
]);
// 某件衣服還缺的圖(先用沒穿衣服的圖)
const OUTFIT_MISSING = {};

export function beaverSrc(frame, scarf, outfit) {
  const sc = scarf && scarf !== 'red' ? `scarf-${scarf}/` : '';
  if (outfit && OUTFITS.includes(outfit) && OUTFIT_FRAMES.has(frame) && !OUTFIT_MISSING[outfit]?.has(frame)) return `/beaver/outfit-${outfit}/${sc}${frame}.webp`;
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
