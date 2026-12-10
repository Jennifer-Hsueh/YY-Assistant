import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { beaverSrc, savedScarf, savedOutfit } from '../lib/scarf';

// 小河狸偶爾從頁面底部跑過去(拿咖啡散步、跑步,跑步時可能跌倒)
// 圖檔:public/beaver/run-01~02、fall-01~02、coffee-01~02、stand-01(256×256,朝右,腳底在 90%)
const IMG = (n) => beaverSrc(n, savedScarf(), savedOutfit()); // batch177:也穿同一件衣服 // batch172:跟家裡的小河狸戴同一條圍巾
const FRAMES = ['run-01', 'run-02', 'fall-01', 'fall-02', 'coffee-01', 'coffee-02', 'stand-01'];
const CHANCE = 1 / 3; // 每次進頁面跑一次的機率
const COOLDOWN = 60 * 1000; // 兩次之間至少隔 1 分鐘
const SKIP = ['/room']; // 小河狸的家本來就有小河狸
let lastRun = 0;

const rand = (a, b) => a + Math.random() * (b - a);
const preload = () => Promise.all(FRAMES.map((n) => new Promise((ok) => {
  const im = new Image();
  im.onload = ok;
  im.onerror = ok;
  im.src = IMG(n);
})));

export default function RunningBeaver() {
  const { pathname } = useLocation();
  const boxRef = useRef(null);
  const wrapRef = useRef(null);
  const imgRef = useRef(null);

  useEffect(() => {
    if (SKIP.includes(pathname)) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (Date.now() - lastRun < COOLDOWN || Math.random() > CHANCE) return undefined;

    let raf = 0;
    let stopped = false;
    const timer = setTimeout(async () => {
      await preload();
      const box = boxRef.current;
      const wrap = wrapRef.current;
      const img = imgRef.current;
      if (stopped || !box || !wrap || !img || document.hidden) return;
      lastRun = Date.now();

      const size = img.offsetHeight || 72;
      const width = box.clientWidth;
      const coffee = Math.random() < 0.3;
      const speed = coffee ? 70 : 210; // px/秒
      const step = coffee ? 380 : 130; // 換腳的間隔(毫秒)
      const walk = coffee ? ['coffee-01', 'coffee-02'] : ['run-01', 'run-02'];
      const toLeft = Math.random() < 0.5;
      const fallAt = !coffee && Math.random() < 0.5 ? rand(0.25, 0.7) * width : null;
      // 跌倒:往前絆一下 → 趴著 → 站起來 → 繼續跑
      const FALL = [['fall-01', 260, 0.6], ['fall-02', 1400, 0], ['stand-01', 450, 0]];

      let x = -size;
      let fallen = false;
      let fallStep = -1;
      let fallUntil = 0;
      let last = performance.now();
      let frameAt = last;
      let frame = 0;
      const show = (n) => { if (!img.src.endsWith(IMG(n))) img.src = IMG(n); };
      const place = () => {
        const left = toLeft ? width - x - size : x;
        wrap.style.transform = `translateX(${left}px)`;
      };

      img.style.transform = `translateY(10%)${toLeft ? ' scaleX(-1)' : ''}`;
      show(walk[0]);
      place();
      wrap.style.visibility = 'visible';

      const tick = (now) => {
        if (stopped) return;
        const dt = Math.min(now - last, 50) / 1000;
        last = now;
        if (fallStep >= 0) {
          const [, , move] = FALL[fallStep];
          x += speed * move * dt;
          if (now >= fallUntil) {
            fallStep += 1;
            if (fallStep < FALL.length) {
              show(FALL[fallStep][0]);
              fallUntil = now + FALL[fallStep][1];
            } else {
              fallStep = -1;
              frameAt = now;
            }
          }
        } else {
          x += speed * dt;
          if (now - frameAt >= step) {
            frame = 1 - frame;
            frameAt = now;
          }
          show(walk[frame]);
          if (fallAt !== null && !fallen && x >= fallAt) {
            fallen = true;
            fallStep = 0;
            show(FALL[0][0]);
            fallUntil = now + FALL[0][1];
          }
        }
        place();
        if (x > width + size) {
          wrap.style.visibility = 'hidden';
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, rand(3000, 12000));

    return () => {
      stopped = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      if (wrapRef.current) wrapRef.current.style.visibility = 'hidden';
    };
  }, [pathname]);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="pointer-events-none fixed bottom-[calc(68px+env(safe-area-inset-bottom))] left-0 right-0 z-30 h-[72px] overflow-hidden md:bottom-0 md:left-56 md:h-[88px]"
    >
      <div ref={wrapRef} className="absolute bottom-0 left-0" style={{ visibility: 'hidden', willChange: 'transform' }}>
        {/* 圖的腳底在 90% 高度,往下移 10% 讓腳踩在底線上 */}
        <img ref={imgRef} alt="" draggable="false" className="block h-[72px] w-[72px] md:h-[88px] md:w-[88px]" style={{ transform: 'translateY(10%)' }} />
      </div>
    </div>
  );
}
