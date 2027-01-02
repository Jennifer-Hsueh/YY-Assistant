import { useEffect, useRef, useState } from 'react';
import { beaverSrc } from '../../lib/scarf';

// 小河狸養成的動畫(圖在 public/beaver,512×512 透明 webp,腳底在 y≈90.4%)
// 每個動作是一串圖:ms = 每張停留時間,loop = 一直重複;沒 loop 的播完呼叫 onDone
const r = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => `${p}-${String(a + i).padStart(2, '0')}`);
const times = (arr, n) => Array.from({ length: n }, () => arr).flat();
export const SEQ = {
  sleep: { f: ['sleep-01', 'sleep-02', 'sleep-03', 'sleep-02'], ms: 900, loop: true },
  wake: { f: r('wake', 1, 8), ms: 480 },
  think: { f: ['eat-01-think'], loop: true, bob: true },
  belly: { f: ['wake-09', 'wake-10'], ms: 800, loop: true },
  lying: { f: ['wake-01'], loop: true, bob: true },
  idle: { f: ['joy-01'], loop: true, bob: true },
  full: { f: ['broom-01', 'broom-02', 'broom-03', 'broom-02'], ms: 380, loop: true },
  eat: { f: times(['eat-02-chew', 'eat-03-open'], 4), ms: 280 },
  joy: { f: [...r('joy', 1, 8), 'dance-03', 'joy-10'], ms: 260 },
  joyShort: { f: ['joy-05', 'joy-06', 'joy-07', 'joy-08', 'dance-03', 'joy-10'], ms: 260 },
  dance: { f: times(r('dance', 1, 4), 3), ms: 320 },
  sweep: { f: ['sweep-01', 'sweep-02', 'sweep-03', 'sweep-02', 'sweep-01', 'sweep-02', 'sweep-03'], ms: 260 },
  wait: { f: r('wait', 1, 16), ms: 280, loop: true },
  // 走路(batch155 使用者 12-04 給的 4 張:右腳前→經過→左腳前→經過);往左用同一組左右翻轉
  walkR: { f: r('walk', 1, 4), ms: 180, loop: true },
  walkL: { f: r('walk', 1, 4), ms: 180, loop: true, flip: true },
  // 來回走等你時,走到一頭停下來:停住、抬頭、望遠、轉身(舊的「等你」05–08,縮放對齊新走路圖)
  lookR: { f: r('look', 1, 4), ms: 650 },
  lookL: { f: r('look', 1, 4), ms: 650, flip: true },
  // batch174/175:在書桌後面低頭拿筆寫字,寫一陣子抬頭笑一下
  write: { f: [...times(['write-01', 'write-02'], 6), 'write-03', 'write-03', 'write-03', 'write-03'], ms: 450, loop: true },
  // batch173:蓋房(戴黃色安全帽):扛樹枝走進來 → 放下 → 敲槌子、鋸木頭輪流;點牠看設計圖;好幾天沒拿到樹枝或睡覺時間坐著擦汗;蓋好時歡呼
  carry: { f: ['build-carry-01', 'build-carry-02'], ms: 260, loop: true },
  put: { f: ['build-put-01', 'build-put-01'], ms: 550 },
  work: { f: [...times(['build-hammer-01', 'build-hammer-02'], 4), ...times(['build-saw-01', 'build-saw-02'], 4)], ms: 420, loop: true },
  plan: { f: ['build-plan-01', 'build-plan-01', 'build-plan-01'], ms: 700 },
  rest: { f: ['build-rest-01'], loop: true, bob: true },
  done: { f: times(['build-done-01', 'build-done-02'], 4), ms: 320 },
};
// batch189:吃飽(7 隻)就開心站著;每天 22:00~23:00 睡前(tidy)才拿掃把掃地
export const BASE = { sleep: 'sleep', think: 'think', belly: 'belly', lying: 'lying', ok: 'idle', full: 'idle', tidy: 'full' };
// 有些圖的小河狸畫得比較高或低,往下(+)/往上(-)移,讓腳底對齊
const DY = { sleep: 8.9, eat: -6, think: -6 };
// 走路的圖小河狸不在正中間,左右移一點讓身體跟站著時對齊(佔圖寬的比例)
const DX = { walkR: 0.011, walkL: -0.135, lookR: 0.011, lookL: -0.135 };
const src = (f, scarf, outfit) => beaverSrc(f, scarf, outfit); // batch172 圍巾顏色、batch177 吊帶衣

const loaded = new Set();
export function preload(names, scarf, outfit) {
  for (const n of names) for (const f of SEQ[n]?.f || []) {
    const u = src(f, scarf, outfit);
    if (loaded.has(u)) continue;
    loaded.add(u);
    const img = new Image();
    img.src = u;
  }
}

// anchor: { cx: 中心 x%, feet: 腳底 y%, h: 圖高佔房間高度%, ratio: 房間寬÷高 }
export default function BeaverPet({ anchor, anim, onDone, onTap, bubble, onBubble, growl, label, moveMs = 0, z = 5, scarf, outfit }) {
  const seq = SEQ[anim] || SEQ.idle;
  const [i, setI] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    setI(0);
    if (seq.f.length === 1) return undefined;
    let k = 0;
    const id = setInterval(() => {
      k += 1;
      if (k >= seq.f.length) {
        if (seq.loop) k = 0;
        else { clearInterval(id); doneRef.current?.(anim); return; }
      }
      setI(k);
    }, seq.ms);
    return () => clearInterval(id);
  }, [anim, seq]);

  const frame = seq.f[Math.min(i, seq.f.length - 1)];
  const h = anchor.h; // 佔房間高度的 %
  const wPct = h / anchor.ratio; // 正方形圖:寬(佔房間寬 %)= 高% ÷ 房間寬高比
  const key = anim === 'sleep' ? 'sleep' : frame.startsWith('eat') ? (frame === 'eat-01-think' ? 'think' : 'eat') : null;
  const top = anchor.feet - h * 0.904 + (key ? (DY[key] * h) / 100 : 0);
  const left = anchor.cx - wPct / 2 + (DX[anim] || 0) * wPct;
  const move = moveMs ? { transition: `left ${moveMs}ms linear, top ${moveMs}ms linear, width ${moveMs}ms linear, height ${moveMs}ms linear` } : null;

  return (
    <>
      <button type="button" aria-label={label} onClick={onTap}
        className={`room-hot absolute ${seq.bob ? 'pet-bob' : ''}`}
        style={{ left: `${left}%`, top: `${top}%`, width: `${wPct}%`, height: `${h}%`, padding: 0, zIndex: z, pointerEvents: 'none', ...move }}>
        <img src={src(frame, scarf, outfit)} alt="" draggable="false" className="pointer-events-none h-full w-full" style={seq.flip ? { transform: 'scaleX(-1)' } : undefined} />
        {/* batch176:只有小河狸的身體能點(圖四周透明的地方不擋住後面的書桌、To Do) */}
        <span className="absolute" style={{ left: '24%', right: '24%', top: '14%', bottom: '8%', pointerEvents: 'auto' }} />
      </button>
      {/* 想著小魚的泡泡:點小魚就能餵食 */}
      {bubble && (
        <button type="button" onClick={onBubble} aria-label={bubble.label}
          className="pet-thought room-hot absolute z-[6] flex items-center justify-center rounded-full shadow-md"
          style={{ left: `${anchor.cx + wPct * (anim === 'lying' ? 0.12 : 0.18)}%`, top: `${anchor.feet - h * (anim === 'lying' ? 0.78 : 0.98)}%`, width: `${wPct * 0.36}%`, aspectRatio: '1' }}>
          <img src={bubble.img} alt="" className="pointer-events-none w-[68%]" draggable="false" />
          <i className="pet-thought-dot" />
        </button>
      )}
      {growl && (
        <span className="pet-growl pointer-events-none absolute z-[6] font-semibold"
          style={anim === 'lying' ? { left: `${anchor.cx - wPct * 0.12}%`, top: `${anchor.feet - h * 0.62}%`, fontSize: `${wPct * 0.09}cqw` } : { left: `${anchor.cx + wPct * 0.2}%`, top: `${anchor.feet - h * 0.42}%`, fontSize: `${wPct * 0.09}cqw` }}>{growl}</span>
      )}
    </>
  );
}

// 吃東西時:小魚/棉花糖從泡泡飛進嘴裡
export function FlyingFood({ anchor, img }) {
  const wPct = anchor.h / anchor.ratio;
  return (
    <img src={img} alt="" className="pet-fly pointer-events-none absolute z-[7]"
      style={{ left: `${anchor.cx + wPct * 0.2}%`, top: `${anchor.feet - anchor.h * 0.95}%`, width: `${wPct * 0.25}%`, '--fx': `${-wPct * 0.2}cqw`, '--fy': `${wPct * 0.32}cqw` }} />
  );
}
