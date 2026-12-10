import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useLanguage } from '../context/LanguageContext';
import { useIsDesktop } from '../lib/useIsDesktop';
import { moodEmoji } from '../lib/moods';
import { ymd } from '../lib/recurrence';
import { Card, CardContent } from '../components/ui/card';
import BeaverPet, { BASE, FlyingFood, preload } from '../components/room/BeaverPet';
import { SCARVES, SCARF_COST, saveScarf, savedScarf, OUTFITS, OUTFIT_COST, saveOutfit, savedOutfit, outfitThumb } from '../lib/scarf';

// 小河狸的家:房間圖(public/room)上的東西都可以點——月曆=今天行程、To Do=待辦、窗戶=今天心情的天氣、
// 相框=日常時光的照片、書櫃=月刊書櫃、檯燈=開關燈、小河狸=說一句話。座標是圖片寬高的百分比 [左, 上, 右, 下]
const SCENES = {
  // batch157:手機版的單間樹屋(使用者 12-04 用 ChatGPT 畫的,沒有小河狸、書桌畫在圖裡)
  single: {
    src: '/room/room-single.webp', mask: '/room/room-single-win.png', w: 1024, h: 1024,
    calendar: [13.3, 34, 24.3, 45], todo: [26.3, 35.5, 35.8, 47], windows: [[62.6, 35.7, 75.9, 56]], frame: [83.2, 43.5, 90.3, 52.7],
    chest: [7.5, 71, 21, 82], shelves: [[7.5, 46, 23.3, 70]], lamps: [[45, 17, 55, 30.5]], hall: [40.5, 38, 57, 72.5],
    table: [23.5, 58.5, 39.5, 77], tableImg: false, behind: 0,
    // batch174:書桌從房間圖剪下來(public/room/table-single*.webp,整張大小、只有書桌)疊在上面,小河狸才能走到書桌後面
    tableCut: true, behindZone: [18, 55, 47, 77.6],
    // 書桌:從右邊走到書桌旁邊 → 往後 → 走到書桌後面寫字;avoid = 走路不能穿過書桌(改走書桌前面)
    // batch176:小河狸在書桌左邊時從左邊繞進去,在右邊時從右邊
    desk: { viaR: [[46, 81], [46, 76.5]], viaL: [[22, 81], [22, 76.5]], spot: [31.5, 76.5], scale: 0.98 }, avoid: [[22, 70, 41, 79.5]],
    pet: { cx: 69.5, feet: 84, h: 38.5 },
    floor: [[22, 78, 88, 87], [40, 75, 88, 78]],
    go: {
      calendar: [24, 82], todo: [32, 82], window0: [69.5, 84], frame: [84, 82], chest: [25, 84.5],
      shelf0: [24, 82], table: [43, 78.5], lamp0: [50, 84], hall: [49, 77.5],
      web0: [78, 82], web1: [26, 82], web2: [55, 80],
    },
    patrol: [[30, 82], [69.5, 84]],
    webs: [{ l: 74, t: 23.5, w: 11 }, { l: 15.5, t: 23.5, w: 11, flip: true }, { l: 55.5, t: 34, w: 6 }],
  },
  wide: {
    src: '/room/room-wide.webp', mask: '/room/room-wide-win.png', w: 1600, h: 795,
    calendar: [11.7, 31.4, 16.1, 39.0], todo: [19.7, 35.2, 24.9, 47.5], windows: [[26.0, 28.0, 40.0, 51.5], [73.5, 30.5, 86.5, 54.2]], frame: [90.2, 37.5, 94.25, 46.3],
    chest: [7, 69, 17.2, 82.5], shelves: [[6.5, 41, 23, 68], [61, 34, 71, 78]], beaver: [76.5, 56, 87, 83], lamps: [[22.5, 17, 28.5, 30], [70.5, 17, 76.5, 30]], hall: [47, 36, 58, 78],
    // batch153:房間圖裡沒有小河狸了,改成會動的小河狸(站在右邊窗戶前);左邊房間地毯上放書桌,點書看微光拾憶
    // batch176:書桌原本太高、像浮在地上 → 放低縮小,桌腳踩在地毯上
    pet: { cx: 80, feet: 81, h: 37 }, table: [25, 65.8, 37, 82],
    desk: { viaR: [[41.5, 83], [41.5, 80.8]], viaL: [[22.5, 83], [22.5, 80.8]], spot: [31, 80.8], scale: 0.8 }, avoid: [[23.5, 74, 39, 82.6]],
    behindZone: [21, 50, 40.5, 81.6], frontY: 83,
    // batch154:點地板小河狸會走過去(點東西照舊打開,走廊是「更多房間」所以不能走進去)。floor = 腳可以站的範圍 [左, 上, 右, 下](%):左房間、前面地板、右房間
    floor: [[21.5, 76, 44, 84], [44, 79, 60, 84], [60, 76, 92, 84]],
    // batch156:點東西時小河狸走到旁邊站的位置 [x, 腳 y](%);patrol = 好幾天沒來時來回走的兩端
    go: {
      calendar: [23, 80], todo: [22.5, 78], window0: [41.5, 80], window1: [80, 81], frame: [89, 80], chest: [22, 81.5],
      shelf0: [22.5, 78], shelf1: [66, 80], table: [40, 81], lamp0: [22, 83], lamp1: [73.5, 81], hall: [52, 82],
      web0: [86, 80], web1: [22.5, 80], web2: [54, 82],
    },
    patrol: [[30, 81.5], [80, 81]],
    // 蜘蛛網:1 階段只有第一個,2 階段全部;flip = 左右翻轉(網的角在左上)
    webs: [{ l: 85, t: 23, w: 8 }, { l: 16.5, t: 19.5, w: 8, flip: true }, { l: 52.5, t: 27.5, w: 4.5 }],
  },
};

// batch173:蓋房與走廊另一頭的房間。累計存到 99 枝樹枝蓋好一間,依序是櫻花、海邊、楓葉、星空
// (格局跟原本的樹屋一樣,能點的地方、窗戶遮罩都沿用);還沒蓋完的那間是工地
const STYLES = ['spring', 'seaside', 'autumn', 'night'];
const ROOM_KEY = 'yy_room'; // 上次在哪一間(記在這台裝置)
const SEEN_KEY = 'yy_houses_seen'; // 看過幾間蓋好的房間(新房間第一次進去小河狸會歡呼)
const STAGE_AT = [33, 55, 88]; // 0~32 空地、33~54 地基、55~87 蓋牆、88~98 屋頂
const stageOf = (n) => STAGE_AT.filter((x) => n >= x).length;
const REST_DAYS = 3; // 超過 3 天沒拿到樹枝,小河狸在工地坐著休息
const SITE = {
  single: { w: 1024, h: 1024, img: (k) => `/room/build-${k}.webp`, pet: { cx: 36, feet: 84, h: 38.5 }, feet0: 93, start: 6 },
  wide: { w: 1600, h: 795, img: (k) => `/room/build-wide-${k}.webp`, pet: { cx: 30, feet: 81, h: 37 }, feet0: 94, start: 4 },
};
const readNum = (k, d) => { try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && localStorage.getItem(k) !== null ? v : d; } catch { return d; } };

const WEATHER = { sunny: 'sun', flower: 'sun', love: 'sun', exclaim: 'sun', cloudy: 'cloud', question: 'cloud', rainy: 'rain', angry: 'storm', storm: 'storm' };

const box = ([l, t, r, b]) => ({ left: `${l}%`, top: `${t}%`, width: `${r - l}%`, height: `${b - t}%` });
// 手機版的房間圖還有舊的小河狸,沒有小河狸的手機圖到了之前,手機也先用電腦版的房間
const PET_POS_KEY = 'yy_pet_pos'; // 加上房間名稱:手機與電腦的房間不同,各記各的
const PET_STAY_MS = 60 * 60e3; // 停在別處 1 小時後走回窗戶前
const PET_SPEED = 11; // 每秒走房間寬度的 11%
const inFloor = (floor, x, y) => !!floor && floor.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b);
// 越往房間後面越小
const depth = (feet, base) => Math.min(1.1, Math.max(0.45, 1 + (feet - base) * 0.03));
// 直線走得過去就直接走;中間會經過牆或家具時,先走到前面的地板(y 81)再過去
function route(floor, from, to, ratio, avoid, frontY = 81) {
  // batch174:經過書桌那一段不能從書桌裡穿過去(例如從右邊走到 To Do),改走書桌前面
  const hit = (x, y) => !!avoid && avoid.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b);
  const ok = (a, b) => Array.from({ length: 13 }, (_, i) => i / 12).every((k) => {
    const x = a.cx + (b.cx - a.cx) * k;
    const y = a.feet + (b.feet - a.feet) * k;
    return inFloor(floor, x, y) && !hit(x, y);
  });
  if (ok(from, to)) return [to];
  const front = (p) => ({ cx: Math.min(91, Math.max(22, p.cx)), feet: frontY });
  return [front(from), front(to), to].filter((p, i, arr) => i === 0 || p.cx !== arr[i - 1].cx || p.feet !== arr[i - 1].feet);
}

export default function Room() {
  const { t, language } = useLanguage();
  const isDesktop = useIsDesktop();
  // 手機版:每次打開隨機一個場景(小河狸坐著喝咖啡/走來走去)
  const sceneName = isDesktop ? 'wide' : 'single';
  const [bv, setBv] = useState(null); // 伺服器上的小河狸狀態
  // batch173:現在在哪一間:home=原本的樹屋、STYLES 裡的=蓋好的房間、site=工地
  const [roomId, setRoomId] = useState(() => { try { return localStorage.getItem(ROOM_KEY) || 'home'; } catch { return 'home'; } });
  const houses = Math.min(bv?.houses ?? 0, STYLES.length);
  const rooms = ['home', ...STYLES.slice(0, houses), ...(houses < STYLES.length ? ['site'] : [])];
  const room = !bv || rooms.includes(roomId) ? roomId : 'home';
  const isSite = room === 'site';
  const stage = stageOf(bv?.house_twigs ?? 0);
  const roomRef = useRef(room);
  roomRef.current = room;
  const scene = useMemo(() => {
    const base = SCENES[sceneName];
    if (room === 'site') {
      const st = SITE[sceneName];
      return { w: st.w, h: st.h, src: st.img(stage), pet: { ...st.pet, feet: stage === 0 ? st.feet0 : st.pet.feet }, lamps: [], windows: [], shelves: [] };
    }
    return STYLES.includes(room) ? { ...base, src: `/room/room-${room}-${sceneName}.webp` } : base;
  }, [sceneName, room, stage]);
  const posKey = `${PET_POS_KEY}_${sceneName}`;
  // 小河狸站的位置:點地板會走過去,停在那裡超過 1 小時就走回窗戶前(記在這台裝置)
  const home = scene.pet ? { cx: scene.pet.cx, feet: scene.pet.feet } : null;
  const [pos, setPos] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem(posKey) || 'null');
      if (p && Date.now() - p.at < PET_STAY_MS && inFloor(scene.floor, p.cx, p.feet)) return { cx: p.cx, feet: p.feet };
    } catch { /* ignore */ }
    return null;
  });
  const [moveMs, setMoveMs] = useState(0);
  // 視窗大小改變而換房間(手機↔電腦)時,換成那個房間記住的位置
  const firstScene = useRef(sceneName);
  useEffect(() => {
    if (firstScene.current === sceneName) return;
    firstScene.current = sceneName;
    let p = null;
    try { p = JSON.parse(localStorage.getItem(posKey) || 'null'); } catch { /* ignore */ }
    setPos(p && Date.now() - p.at < PET_STAY_MS && inFloor(scene.floor, p.cx, p.feet) ? { cx: p.cx, feet: p.feet } : null);
  }, [sceneName]); // eslint-disable-line react-hooks/exhaustive-deps
  const walkRef = useRef([]);
  const here = pos || home;
  const atDesk = !!scene.desk && Math.abs(here.cx - scene.desk.spot[0]) < 0.6 && Math.abs(here.feet - scene.desk.spot[1]) < 0.6;
  const anchor = scene.pet ? { ...scene.pet, ...here, h: scene.pet.h * (atDesk ? scene.desk.scale ?? 1 : depth(here.feet, scene.pet.feet)), ratio: scene.w / scene.h } : null;
  const [anim, setAnim] = useState(null); // 正在播的動作
  const [busy, setBusy] = useState(false);
  const [flying, setFlying] = useState(null);
  const [sweeping, setSweeping] = useState(false);
  const [data, setData] = useState(null);
  const [focus, setFocus] = useState(null); // 'calendar' | 'todo' | 'window' | 'frame' | 'shelf' | 'hall'
  const [night, setNight] = useState(false);
  const [line, setLine] = useState(null);
  const [lineIdx, setLineIdx] = useState(0);

  // 小河狸:打開房間就記一次「進房間」;每 5 分鐘重新看一次狀態(肚子餓會隨時間變)
  useEffect(() => {
    let alive = true;
    const load = (first) => api.getBeaver().then(({ beaver }) => {
      if (!alive) return;
      setBv(beaver);
      saveScarf(beaver.scarf); saveOutfit(beaver.outfit);
      if (!first) return;
      const base = BASE[beaver.state];
      preload([base], beaver.scarf, beaver.outfit);
      // batch173:第一次記下已經蓋好幾間(之前蓋好的不歡呼);有新蓋好的房間就說一聲
      const built = Math.min(beaver.houses || 0, STYLES.length);
      const seen = readNum(SEEN_KEY, -1);
      if (seen < 0) { try { localStorage.setItem(SEEN_KEY, String(built)); } catch { /* ignore */ } }
      else if (built > seen) setTimeout(() => alive && say(t('build_new_room').replace('{room}', t(`room_style_${STYLES[built - 1]}`))), 1200);
      const valid = ['home', ...STYLES.slice(0, built), ...(built < STYLES.length ? ['site'] : [])];
      if (!valid.includes(roomRef.current)) setRoomId('home');
      if (roomRef.current === 'site' && valid.includes('site')) { enterSite(beaver); return; }
      if (beaver.away_days >= 2 && beaver.state !== 'sleep') { setAnim('idle'); setTimeout(() => alive && startPatrol(), 600); }
      else if (beaver.wake && beaver.state !== 'sleep') setAnim('wake');
      else setAnim(base);
      setTimeout(() => preload(['eat', 'joy', 'joyShort', 'dance', 'sweep', 'full', 'belly', 'think', 'idle', 'walkR'], beaver.scarf, beaver.outfit), 1500);
    }).catch(() => { if (alive && first) setAnim('idle'); }); // 讀不到(例如 SQL 還沒跑)也讓小河狸站著
    load(true);
    const id = setInterval(() => { if (document.visibilityState === 'visible') load(false); }, 5 * 60e3);
    return () => { alive = false; clearInterval(id); };
  }, []);
  // 狀態變了(例如時間到了開始想小魚):沒在播一次性的動作時,換成新的樣子
  const ONESHOT = ['wake', 'eat', 'joy', 'joyShort', 'dance', 'sweep', 'wait', 'walkR', 'walkL', 'lookR', 'lookL', 'carry', 'put', 'plan', 'done'];
  const patrolRef = useRef(false);
  const pt = ([cx, feet]) => ({ cx, feet });
  // 好幾天沒來:在房間裡來回走,走到一頭停下來抬頭、望遠、轉身,再走回去;點小河狸才停下來開心
  function startPatrol() {
    patrolRef.current = true;
    walkTo(pt(scene.patrol[0]), { remember: false, then: () => setAnim('lookL') });
  }
  function stopPatrol() {
    if (!patrolRef.current) return false;
    patrolRef.current = false;
    walkRef.current.forEach(clearTimeout);
    walkRef.current = [];
    setMoveMs(0);
    return true;
  }
  // 能不能走:睡覺、躺著、打掃、正在吃東西跳舞時不走(來回走等你的時候可以打斷)
  function canWalk() {
    if (!anchor || !scene.floor) return false;
    if (patrolRef.current) { stopPatrol(); return true; }
    if (['sleep', 'lying', 'full'].includes(bvRef.current?.state)) return false;
    return !(anim && ONESHOT.includes(anim) && anim !== 'walkR' && anim !== 'walkL');
  }
  // 點東西:打開它,小河狸同時走到旁邊
  function goTo(key, then) {
    // batch174:點書桌 → 走到書桌後面,低頭拿筆寫字
    if (key === 'table' && scene.desk) {
      if (!canWalk()) return false;
      const { spot } = scene.desk;
      const via = here.cx < spot[0] ? scene.desk.viaL : scene.desk.viaR;
      preload(['write'], bvRef.current?.scarf, bvRef.current?.outfit);
      walkTo(pt(spot), { via: [...via, spot], then: then || (() => setAnim('write')) });
      return true;
    }
    const spot = scene.go?.[key];
    if (!spot || !canWalk()) return false;
    walkTo(pt(spot), then ? { then } : undefined);
    return true;
  }

  // 走到某一點:一段一段走(中間會經過不能站的地方時,先走到前面的地板再過去)
  function walkTo(target, { remember = true, then, via } = {}) {
    walkRef.current.forEach(clearTimeout);
    walkRef.current = [];
    const r = scene.w / scene.h;
    // batch174:從書桌後面離開時,照原路繞出來
    const desk = scene.desk;
    const fromDesk = desk && Math.abs(here.cx - desk.spot[0]) < 0.6 && Math.abs(here.feet - desk.spot[1]) < 0.6;
    // 往左邊去就從左邊繞出來,往右邊去就從右邊
    const outVia = fromDesk ? (target.cx < desk.spot[0] ? desk.viaL : desk.viaR) : null;
    const start = fromDesk ? pt(outVia[0]) : here;
    const pts = [
      ...(fromDesk ? [...outVia].reverse().map(pt) : []),
      ...(via ? [...route(scene.floor, start, pt(via[0]), r, scene.avoid, scene.frontY), ...via.slice(1).map(pt)] : route(scene.floor, start, target, r, scene.avoid, scene.frontY)),
    ];
    let t = 0;
    let prev = here;
    for (const p of pts) {
      const dist = Math.hypot(p.cx - prev.cx, (p.feet - prev.feet) / r);
      const ms = Math.max(250, (dist / PET_SPEED) * 1000);
      const dir = p.cx >= prev.cx ? 'walkR' : 'walkL';
      walkRef.current.push(setTimeout(() => { setMoveMs(ms); setAnim(dir); setPos(p); }, t));
      t += ms;
      prev = p;
    }
    walkRef.current.push(setTimeout(() => {
      setMoveMs(0);
      if (then) then();
      else setAnim((a) => (a === 'walkR' || a === 'walkL' ? BASE[bvRef.current?.state] || 'idle' : a));
      const atHome = Math.abs(target.cx - home.cx) < 0.5 && Math.abs(target.feet - home.feet) < 0.5;
      try {
        if (atHome || !remember) localStorage.removeItem(posKey);
        else localStorage.setItem(posKey, JSON.stringify({ ...target, at: Date.now() }));
      } catch { /* ignore */ }
      if (atHome) setPos(null);
    }, t));
  }
  const bvRef = useRef(bv);
  bvRef.current = bv;
  useEffect(() => () => walkRef.current.forEach(clearTimeout), []);
  // 停在別的地方超過 1 小時:自己走回窗戶前
  useEffect(() => {
    if (!pos || !home || moveMs || isSite) return undefined;
    let at = Date.now();
    try { at = JSON.parse(localStorage.getItem(posKey) || 'null')?.at || at; } catch { /* ignore */ }
    const id = setTimeout(() => {
      if (['sleep', 'lying', 'full'].includes(bvRef.current?.state)) { setPos(null); try { localStorage.removeItem(posKey); } catch { /* ignore */ } return; }
      walkTo(home, { remember: false });
    }, Math.max(0, at + PET_STAY_MS - Date.now()));
    return () => clearTimeout(id);
  }, [pos, moveMs]); // eslint-disable-line react-hooks/exhaustive-deps

  // 點地板:能走的時候走過去;睡覺、躺著、打掃時說一句話
  function tapFloor(e) {
    if (!scene.floor || !anchor) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 100;
    const feet = ((e.clientY - rect.top) / rect.height) * 100;
    if (!inFloor(scene.floor, cx, feet)) return;
    if (!patrolRef.current && ['sleep', 'lying', 'full'].includes(bv?.state)) {
      say(t(`pet_say_${bv.state}`));
      return;
    }
    if (!canWalk()) return; // 正在吃東西、跳舞…
    walkTo({ cx, feet });
  }
  useEffect(() => {
    if (roomRef.current === 'site') return;
    if (bv && anim && !ONESHOT.includes(anim) && anim !== BASE[bv.state]) setAnim(BASE[bv.state]);
  }, [bv]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── batch173:工地與換房間 ──
  // 睡覺時間,或超過 3 天沒拿到樹枝:在工地坐著擦汗
  function siteRest(b) {
    if (!b) return false;
    if (b.state === 'sleep') return true;
    if (!b.last_twig_day || !b.today) return false;
    return (Date.parse(b.today) - Date.parse(b.last_twig_day)) / 864e5 > REST_DAYS;
  }
  // 進工地:扛著樹枝從左邊走進來 → 放下 → 敲槌子、鋸木頭
  function enterSite(b = bvRef.current) {
    const st = SITE[sceneName];
    const feet = stageOf(b?.house_twigs ?? 0) === 0 ? st.feet0 : st.pet.feet;
    walkRef.current.forEach(clearTimeout);
    walkRef.current = [];
    patrolRef.current = false;
    preload(['carry', 'put', 'work', 'plan', 'rest'], b?.scarf, b?.outfit);
    setMoveMs(0);
    if (siteRest(b)) { setPos(null); setAnim('rest'); return; }
    setPos({ cx: st.start, feet });
    setAnim('carry');
    const ms = ((st.pet.cx - st.start) / PET_SPEED) * 1400;
    walkRef.current.push(setTimeout(() => { setMoveMs(ms); setPos(null); }, 80));
    walkRef.current.push(setTimeout(() => { setMoveMs(0); setAnim('put'); }, 80 + ms));
  }
  // 換房間:畫面淡出 → 換圖 → 淡入
  const [fade, setFade] = useState(false);
  const nextRoom = rooms[(rooms.indexOf(room) + 1) % rooms.length];
  function switchRoom(next) {
    if (next === roomRef.current) return;
    setFocus(null);
    setLine(null);
    setFade(true);
    setTimeout(() => {
      walkRef.current.forEach(clearTimeout);
      walkRef.current = [];
      patrolRef.current = false;
      roomRef.current = next;
      setRoomId(next);
      try { localStorage.setItem(ROOM_KEY, next); } catch { /* ignore */ }
      setMoveMs(0);
      setPos(null);
      const idx = STYLES.indexOf(next);
      if (next === 'site') enterSite();
      else if (idx >= 0 && idx + 1 > readNum(SEEN_KEY, 0) && bvRef.current?.state !== 'sleep') {
        // 新蓋好的房間第一次進來:戴著安全帽歡呼
        try { localStorage.setItem(SEEN_KEY, String(idx + 1)); } catch { /* ignore */ }
        preload(['done'], bvRef.current?.scarf, bvRef.current?.outfit);
        setAnim('done');
      } else setAnim(BASE[bvRef.current?.state] || 'idle');
      setFade(false);
    }, 380);
  }
  // 點走廊:小河狸走進走廊,再換到下一間
  function goHall() {
    if (rooms.length < 2) { pick('hall'); return; }
    if (!goTo('hall', () => switchRoom(nextRoom))) switchRoom(nextRoom);
  }
  function siteLine() {
    const b = bvRef.current;
    if (!b) return '';
    if (siteRest(b)) return t(b.state === 'sleep' ? 'pet_sleeping' : 'build_say_rest');
    return t('build_say').replace('{room}', t(`room_style_${STYLES[houses] || STYLES[0]}`)).replace('{n}', b.house_twigs).replace('{max}', b.house_max).replace('{left}', b.house_max - b.house_twigs);
  }

  function animDone(name) {
    if (roomRef.current === 'site') {
      if (name === 'put' || name === 'plan') setAnim(siteRest(bvRef.current) ? 'rest' : 'work');
      return;
    }
    if (name === 'lookL' && patrolRef.current) { walkTo(pt(scene.patrol[1]), { remember: false, then: () => setAnim('lookR') }); return; }
    if (name === 'lookR' && patrolRef.current) { walkTo(pt(scene.patrol[0]), { remember: false, then: () => setAnim('lookL') }); return; }
    if (name === 'eat') { setAnim(flying?.after || 'joyShort'); setFlying(null); return; }
    setAnim(BASE[bv?.state] || 'idle');
  }
  async function feed() {
    if (busy || !bv?.can_feed) return;
    setBusy(true);
    try {
      const { beaver } = await api.feedBeaver();
      setFlying({ img: '/beaver/fish.webp', after: beaver.was === 'lying' ? 'joy' : 'joyShort' });
      setAnim('eat');
      setBv((b) => ({ ...b, ...beaver }));
    } catch (e) {
      if (e.data?.beaver) setBv((b) => ({ ...b, ...e.data.beaver }));
    } finally { setBusy(false); }
  }
  // batch172:棉花糖不再拿來跳舞,改成 3 個換一條新顏色的圍巾;換過的顏色可以隨時換回來
  async function pickScarf(id) {
    if (busy || !bv) return;
    const owned = (bv.scarves || ['red']).includes(id);
    if (!owned && bv.treats < SCARF_COST) return;
    setBusy(true);
    try {
      const { beaver, bought } = await api.beaverScarf(id);
      preload([BASE[beaver.state] || 'idle', 'dance', 'joy', 'joyShort', 'eat', 'sweep', 'walkR'], beaver.scarf, beaver.outfit);
      setBv((b) => ({ ...b, ...beaver }));
      saveScarf(beaver.scarf); saveOutfit(beaver.outfit);
      if (bought && beaver.state !== 'sleep') { setFocus(null); setAnim('dance'); }
    } catch (e) {
      if (e.data?.beaver) setBv((b) => ({ ...b, ...e.data.beaver }));
    } finally { setBusy(false); }
  }
  // batch177:吊帶衣,5 個棉花糖買一件;買過的點了就換穿,'none' = 脫下
  async function pickOutfit(id) {
    if (busy || !bv) return;
    const owned = id === 'none' || (bv.outfits || []).includes(id);
    if (!owned && bv.treats < OUTFIT_COST) return;
    setBusy(true);
    try {
      const { beaver, bought } = await api.beaverOutfit(id);
      preload([BASE[beaver.state] || 'idle', 'walkR'], beaver.scarf, beaver.outfit);
      setBv((b) => ({ ...b, ...beaver }));
      saveOutfit(beaver.outfit);
      if (bought && beaver.state !== 'sleep') { setFocus(null); setAnim('dance'); }
    } catch (e) {
      if (e.data?.beaver) setBv((b) => ({ ...b, ...e.data.beaver }));
    } finally { setBusy(false); }
  }
  async function sweepWebs(i = 0) {
    if (busy || !bv?.webs || bv.state === 'sleep') return;
    setBusy(true);
    setSweeping(true);
    // 先走到蜘蛛網下面再揮樹枝
    if (!goTo(`web${i}`, () => setAnim('sweep'))) setAnim('sweep');
    try {
      await api.clearWebs();
      setTimeout(() => { setBv((b) => ({ ...b, webs: 0 })); setSweeping(false); }, 1400);
    } catch { setSweeping(false); } finally { setBusy(false); }
  }
  function tapPet() {
    if (isSite) {
      if (anim === 'work') setAnim('plan');
      say(siteLine());
      return;
    }
    if (stopPatrol() || anim === 'wait') { setAnim('joy'); return; }
    talk();
  }

  useEffect(() => {
    const now = new Date();
    const today = ymd(now);
    const ym = today.slice(0, 7);
    const prev = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    Promise.all([
      api.listEvents({ from: dayStart.toISOString(), to: dayEnd.toISOString() }).catch(() => ({ events: [] })),
      api.listNotes({ status: 'open' }).catch(() => ({ notes: [] })),
      api.listMoods({ from: today, to: today }).catch(() => ({ moods: [] })),
      // 這個月+上個月的日常時光(相框挑一張、下方列出最近 10 張)
      Promise.all([api.listMoments(ym), api.listMoments(prev)]).then(([a, b]) => ({ moments: [...a.moments, ...b.moments] })).catch(() => ({ moments: [] })),
      api.listBooks().catch(() => ({ books: [] })),
      api.listPosts({ board: 'mine' }).catch(() => ({ posts: [] })),
    ]).then(([{ events }, { notes }, { moods }, { moments }, { books }, { posts }]) => {
      const weekAgo = new Date(Date.now() - 7 * 24 * 3600e3).toISOString();
      const withPhoto = (moments || []).filter((m) => m.thumb).sort((a, b) => `${b.date}${b.created_at}`.localeCompare(`${a.date}${a.created_at}`));
      const thisMonth = withPhoto.filter((m) => m.date.startsWith(ym));
      const pool = thisMonth.length ? thisMonth : withPhoto;
      setData({
        events: (events || []).slice().sort((a, b) => a.start_at.localeCompare(b.start_at)),
        notes: notes || [],
        mood: moods?.[0]?.mood || null,
        photo: pool.length ? pool[Math.floor(Math.random() * pool.length)] : null,
        recent: withPhoto.slice(0, 10),
        books: (books || []).length,
        // 箱子:近一週的微光拾憶(自己發的文章)
        posts: (posts || []).filter((x) => x.created_at >= weekAgo),
      });
    });
  }, []);

  const now = new Date();
  const weekday = t('cal_weekdays')[now.getDay()];
  const weather = data?.mood ? WEATHER[data.mood] : null;

  // 小河狸說的話:依今天的紀錄輪流說
  const lines = useMemo(() => {
    const pet = bv ? t(`pet_say_${bv.state}`) : null;
    if (!data) return [pet || t('room_hi')];
    const out = pet ? [pet, t('room_hi')] : [t('room_hi')];
    if (data.events.length) out.push(t('room_events').replace('{n}', data.events.length).replace('{title}', data.events[0].title));
    else out.push(t('room_no_events'));
    if (data.notes.length) out.push(t('room_todos').replace('{n}', data.notes.length));
    if (weather) out.push(t(`room_weather_${weather}`));
    else out.push(t('room_no_mood'));
    if (data.books) out.push(t('room_books').replace('{n}', data.books));
    if (data.posts.length) out.push(t('room_posts_week').replace('{n}', data.posts.length));
    out.push(t('room_tip'));
    return out;
  }, [data, weather, t, bv]);

  function say(text) {
    setLine(text);
    clearTimeout(sayRef.current);
    sayRef.current = setTimeout(() => setLine(null), 3500);
  }
  function talk() {
    setLine(lines[lineIdx % lines.length]);
    setLineIdx((i) => i + 1);
  }
  useEffect(() => {
    if (!line) return undefined;
    const id = setTimeout(() => setLine(null), 5000);
    return () => clearTimeout(id);
  }, [line]);

  const pick = (k, spot = k) => {
    goTo(spot);
    setFocus((f) => (f === k ? null : k));
  };
  const hot = 'room-hot absolute rounded-md';
  const sayRef = useRef(null);
  const petW = anchor ? anchor.h / anchor.ratio : 0;
  const [bl, bt, br] = anchor ? [anchor.cx - petW / 2, anchor.feet - anchor.h * 0.72, anchor.cx + petW / 2] : scene.beaver;
  const cal = scene.calendar || [0, 0, 0, 0]; // 工地沒有月曆
  const calW = cal[2] - cal[0];

  return (
    <div className="mx-auto max-w-xl px-4 py-6 pb-40 md:max-w-6xl md:px-6 md:py-10 xl:max-w-7xl">
      <h1 className="page-title-row page-title mb-1 text-lg font-semibold">{t('nav_room')}</h1>
      <p className="mb-3 text-sm text-muted-foreground">{t('room_hint')}</p>

      <div className={`room-stage relative mx-auto w-full select-none transition-opacity duration-300 ${fade ? 'opacity-0' : 'opacity-100'}`} style={{ aspectRatio: `${scene.w} / ${scene.h}`, containerType: 'inline-size' }}>
        <img src={scene.src} alt="" onClick={tapFloor} className={`absolute inset-0 h-full w-full transition-[filter] duration-500 ${night ? 'room-night' : ''}`} draggable="false" />

        {!isSite && (<>
        {/* 夜晚:檯燈的光 */}
        {night && scene.lamps.map((l, i) => (
          <span key={i} className="room-glow pointer-events-none absolute" style={{ left: `${(l[0] + l[2]) / 2}%`, top: `${l[3]}%` }} />
        ))}

        {/* 窗外天氣(依今天的心情) */}
        {/* 用窗戶玻璃的遮罩圖(public/room/*-win.png)貼齊玻璃,不會蓋到窗框和窗簾 */}
        {weather && (
          <span className="pointer-events-none absolute inset-0" style={{ WebkitMaskImage: `url(${scene.mask})`, maskImage: `url(${scene.mask})`, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }}>
            {scene.windows.map((w, i) => (
              <span key={i} className={`room-window room-w-${weather} absolute`} style={box(w)}>
                {weather === 'sun' && <i className="room-sun" />}
                {(weather === 'rain' || weather === 'storm') && <i className="room-rain" />}
              </span>
            ))}
          </span>
        )}

        {/* 月曆:今天的日期 */}
        <span className="pointer-events-none absolute flex flex-col items-center justify-center rounded-[2px] leading-none" style={{ ...box(cal), background: '#F8DEBA', color: '#5A3B22' }}>
          <b className="font-amount" style={{ fontSize: `${calW * 0.46}cqw` }}>{now.getDate()}</b>
          <span style={{ fontSize: `${calW * 0.2}cqw`, marginTop: `${calW * 0.05}cqw` }}>{language !== 'zh' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][now.getDay()] : `週${weekday}`}</span>
        </span>

        {/* 相框:日常時光的照片 */}
        {data?.photo && (
          <span className="pointer-events-none absolute overflow-hidden" style={box(scene.frame)}>
            <img src={data.photo.thumb} alt="" className="h-full w-full object-cover" />
          </span>
        )}

        {/* 待辦的數量 */}
        {data?.notes.length > 0 && (
          <span className="pointer-events-none absolute flex items-center justify-center rounded-full font-semibold text-white shadow"
            style={{ left: `${scene.todo[2] - 1.2}%`, top: `${scene.todo[1] - 1.5}%`, minWidth: `max(16px, ${(scene.todo[2] - scene.todo[0]) * 0.42}cqw)`, height: `max(16px, ${(scene.todo[2] - scene.todo[0]) * 0.42}cqw)`, fontSize: `max(10px, ${(scene.todo[2] - scene.todo[0]) * 0.26}cqw)`, padding: '0 3px', background: '#C1666B' }}>
            {data.notes.length > 9 ? '9+' : data.notes.length}
          </span>
        )}

        {/* 可以點的地方 */}
        {/* 大的(書櫃)放前面,小的(月曆、To Do)放後面,重疊時點得到小的 */}
        {scene.shelves.map((s, i) => <button key={i} type="button" aria-label={t('nav_bookshelf')} className={hot} style={box(s)} onClick={() => pick('shelf', `shelf${i}`)} />)}
        {scene.windows.map((w, i) => <button key={i} type="button" aria-label={t('room_window')} className={hot} style={box(w)} onClick={() => pick('window', `window${i}`)} />)}
        <button type="button" aria-label={t('room_calendar')} className={hot} style={box(cal)} onClick={() => pick('calendar')} />
        <button type="button" aria-label={t('room_todo')} className={hot} style={box(scene.todo)} onClick={() => pick('todo')} />
        <button type="button" aria-label={t('room_frame')} className={hot} style={box(scene.frame)} onClick={() => pick('frame')} />
        <button type="button" aria-label={t('room_chest')} className={hot} style={box(scene.chest)} onClick={() => pick('chest')} />
        {scene.lamps.map((l, i) => <button key={i} type="button" aria-label={t('room_lamp')} className={hot} style={box(l)} onClick={() => { goTo(`lamp${i}`); setNight((v) => !v); }} />)}
        {scene.hall && <button type="button" aria-label={t('room_hall')} className={hot} style={box(scene.hall)} onClick={goHall} />}
        {scene.table && (
          <button type="button" aria-label={t('room_table')} className={`${hot} z-[4]`} style={box(scene.table)} onClick={() => pick('table')}>
            {scene.tableImg !== false && <img src="/beaver/table.webp" alt="" draggable="false" className="pointer-events-none h-full w-full" />}
          </button>
        )}
        {/* batch174:手機版的書桌(從房間圖剪下來),小河狸走到書桌後面時會被擋住 */}
        {scene.tableCut && <img src={room === 'home' ? '/room/table-single.webp' : `/room/table-single-${room}.webp`} alt="" draggable="false" className="pointer-events-none absolute inset-0 z-[4] h-full w-full" />}
        {/* 蜘蛛網:超過 24 小時沒來長出來,點一下小河狸拿樹枝清掉 */}
        {scene.webs && bv?.webs > 0 && scene.webs.slice(0, bv.webs >= 2 ? scene.webs.length : 1).map((w, i) => (
          <button key={i} type="button" aria-label={t('pet_web')} onClick={() => sweepWebs(i)}
            className={`${hot} z-[4] ${sweeping ? 'pet-web-out' : ''}`} style={{ left: `${w.l}%`, top: `${w.t}%`, width: `${w.w}%`, aspectRatio: '1', padding: 0 }}>
            <img src="/beaver/web.webp" alt="" draggable="false" className="pet-web pointer-events-none h-full w-full" style={w.flip ? { transform: 'scaleX(-1)' } : undefined} />
          </button>
        ))}
        </>)}
        {anchor ? (
          anim && (
            <BeaverPet anchor={anchor} anim={anim} onDone={animDone} onTap={tapPet} label="🦫" moveMs={moveMs} scarf={bv?.scarf || savedScarf()} outfit={bv ? bv.outfit : savedOutfit()}
              z={here.feet < (scene.behind ?? 79) || (scene.behindZone && here.cx >= scene.behindZone[0] && here.cx <= scene.behindZone[2] && here.feet >= scene.behindZone[1] && here.feet <= scene.behindZone[3]) ? 3 : 5}
              bubble={bv?.can_feed && ['think', 'belly', 'lying'].includes(anim) ? { img: '/beaver/fish.webp', label: t('pet_feed') } : null}
              onBubble={feed}
              growl={anim === 'lying' || anim === 'belly' ? t('pet_growl') : null} />
          )
        ) : (
          <button type="button" aria-label="🦫" className={`${hot} room-beaver`} style={box(scene.beaver)} onClick={talk} />
        )}
        {flying && anchor && <FlyingFood key={flying.img + anim} anchor={anchor} img={flying.img} />}

        {line && (
          <span key={line} className="guide-bubble pointer-events-none absolute z-10 rounded-2xl border bg-white px-3 py-1.5 text-[13px] leading-snug shadow-lg md:text-sm"
            style={{ right: `${Math.max(2, 100 - br - 2)}%`, bottom: `${100 - bt + 1}%`, maxWidth: '62%', borderColor: 'rgba(51,65,92,.15)', color: 'var(--ink)' }}>
            {line}
          </span>
        )}
        {/* 讓人知道小河狸可以點 */}
        {!anchor && <span className="room-ping pointer-events-none absolute" style={{ left: `${(bl + br) / 2}%`, top: `${bt}%` }} />}
      </div>

      {/* batch173:換房間(蓋好的房間+工地);點走廊也會依序換過去 */}
      {bv && rooms.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          {rooms.map((r) => (
            <button key={r} type="button" onClick={() => switchRoom(r)}
              className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${r === room ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:bg-muted'}`}>
              {t(`room_style_${r}`)}{r === 'site' ? ` ${bv.house_twigs}/${bv.house_max}` : ''}
            </button>
          ))}
        </div>
      )}

      {/* 小河狸今天的小魚、存的樹枝和棉花糖 */}
      {bv && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><img src="/beaver/fish.webp" alt="" className="h-4 w-auto" />{bv.fish_today}/{bv.fish_max}</span>
          <span className="flex items-center gap-1"><img src="/beaver/twig.webp" alt="" className="h-3 w-auto" />{bv.twigs}</span>
          <button type="button" onClick={() => pick('chest')} className="flex items-center gap-1 hover:text-foreground"><img src="/beaver/cotton-candy.webp" alt="" className="h-4 w-auto" />{bv.treats}</button>
          <button type="button" onClick={() => setFocus((f) => (f === 'shop' ? null : 'shop'))}
            className={`rounded-full border px-2.5 py-0.5 transition-colors ${focus === 'shop' ? 'border-primary bg-primary/10 text-foreground' : 'border-border hover:bg-muted hover:text-foreground'}`}>
            🛍️ {t('shop_title')}
          </button>
          {bv.state === 'sleep' && <span>💤 {t('pet_sleeping')}</span>}
          {bv.state === 'full' && <span>🧹 {t('pet_full')}</span>}
        </div>
      )}

      {focus && (
        <Card className="guide-bubble mx-auto mt-3 max-w-xl">
          <CardContent className="space-y-2 p-4 text-sm">
            {focus === 'calendar' && (
              <>
                <p className="font-medium">📅 {t('room_today')} {now.getMonth() + 1}/{now.getDate()}（{weekday}）</p>
                {!data ? <p className="text-muted-foreground">{t('loading')}</p> : data.events.length === 0 ? <p className="text-muted-foreground">{t('room_no_events')}</p> : (
                  <ul className="space-y-1">
                    {data.events.slice(0, 5).map((ev) => (
                      <li key={ev.id} className="flex gap-2"><span className="w-11 shrink-0 font-amount text-xs leading-5 text-muted-foreground">{new Date(ev.start_at).getHours() || new Date(ev.start_at).getMinutes() ? new Date(ev.start_at).toTimeString().slice(0, 5) : t('home_all_day')}</span><span className="min-w-0 truncate">{ev.title}</span></li>
                    ))}
                  </ul>
                )}
                <Link to="/calendar" className="block text-right text-xs text-muted-foreground underline">{t('room_open_calendar')}</Link>
              </>
            )}
            {focus === 'todo' && (
              <>
                <p className="font-medium">📝 {t('room_todo')}</p>
                {!data ? <p className="text-muted-foreground">{t('loading')}</p> : data.notes.length === 0 ? <p className="text-muted-foreground">{t('room_no_todos')}</p> : (
                  <ul className="space-y-1">
                    {data.notes.slice(0, 5).map((n) => <li key={n.id} className="truncate">☐ {n.content}</li>)}
                    {data.notes.length > 5 && <li className="text-xs text-muted-foreground">+{data.notes.length - 5}</li>}
                  </ul>
                )}
                <Link to="/notes" className="block text-right text-xs text-muted-foreground underline">{t('room_open_notes')}</Link>
              </>
            )}
            {focus === 'window' && (
              <>
                <p className="font-medium">🪟 {data?.mood ? `${t('room_mood_today')} ${moodEmoji(data.mood)}` : t('room_no_mood')}</p>
                <p className="text-muted-foreground">{t('room_window_hint')}</p>
                <Link to="/" className="block text-right text-xs text-muted-foreground underline">{t('room_open_home')}</Link>
              </>
            )}
            {focus === 'frame' && (
              <>
                {data?.photo ? (
                  <p className="font-medium">🖼️ {data.photo.date.slice(5).replace('-', '/')}{data.photo.caption ? `　${data.photo.caption}` : ''}</p>
                ) : <p className="text-muted-foreground">{t('room_no_photo')}</p>}
                {/* 最近 10 張:點一下就掛到相框上 */}
                {data?.recent?.length > 1 && (
                  <div className="grid grid-cols-5 gap-1.5 md:grid-cols-10">
                    {data.recent.map((m) => (
                      <button key={m.id} type="button" onClick={() => setData((d) => ({ ...d, photo: m }))} aria-label={m.date}
                        className={`aspect-square overflow-hidden rounded-md bg-muted ${data.photo?.id === m.id ? 'ring-2 ring-[var(--ink)] ring-offset-1' : 'opacity-90 hover:opacity-100'}`}>
                        <img src={m.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                {data?.recent?.length > 1 && <p className="text-xs text-muted-foreground">{t('room_pick_photo')}</p>}
                <Link to="/moments" className="block text-right text-xs text-muted-foreground underline">{t('room_open_moments')}</Link>
              </>
            )}
            {focus === 'shelf' && (
              <>
                <p className="font-medium">📚 {data?.books ? t('room_books').replace('{n}', data.books) : t('room_no_books')}</p>
                <Link to="/bookshelf" className="block text-right text-xs text-muted-foreground underline">{t('room_open_shelf')}</Link>
              </>
            )}
            {focus === 'chest' && (
              <>
                <p className="font-medium">📦 {t('room_chest')}</p>
                {!bv ? <p className="text-muted-foreground">{t('loading')}</p> : (
                  <>
                    <p className="flex items-center gap-2"><img src="/beaver/twig.webp" alt="" className="h-4 w-auto" />{t('pet_twigs').replace('{n}', bv.twigs)}<span className="text-xs text-muted-foreground">{t('pet_house').replace('{n}', bv.house_twigs).replace('{max}', bv.house_max)}</span></p>
                    <p className="flex items-center gap-2"><img src="/beaver/cotton-candy.webp" alt="" className="h-5 w-auto" />{t('pet_treats').replace('{n}', bv.treats)}</p>
                    <button type="button" onClick={() => setFocus('shop')} className="text-xs text-muted-foreground underline">🛍️ {t('shop_open')}</button>
                    <p className="text-xs text-muted-foreground">{t('pet_how')}</p>
                  </>
                )}
              </>
            )}
            {focus === 'shop' && (
              <>
                <p className="flex items-center justify-between font-medium">
                  <span>🛍️ {t('shop_title')}</span>
                  {bv && <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground"><img src="/beaver/cotton-candy.webp" alt="" className="h-4 w-auto" />{bv.treats}</span>}
                </p>
                {!bv ? <p className="text-muted-foreground">{t('loading')}</p> : (
                  <>
                    <p className="text-xs text-muted-foreground">{t('shop_scarves')}</p>
                                        <div className="flex flex-wrap items-center gap-2.5">
                      {SCARVES.map((s) => {
                        const owned = (bv.scarves || ['red']).includes(s.id);
                        const on = (bv.scarf || 'red') === s.id;
                        return (
                          <button key={s.id} type="button" aria-label={t(`scarf_${s.id}`)} title={t(`scarf_${s.id}`)}
                            disabled={busy || on || (!owned && bv.treats < SCARF_COST)} onClick={() => pickScarf(s.id)}
                            className={`relative h-9 w-9 rounded-full ring-offset-2 ring-offset-card ${on ? 'ring-2 ring-foreground' : ''} ${!owned && bv.treats < SCARF_COST ? 'opacity-40' : ''}`}
                            style={{ background: s.color }}>
                            {!owned && (
                              <span className="absolute -bottom-1.5 -right-1.5 flex items-center gap-px rounded-full bg-card px-1 text-[10px] font-medium shadow">
                                <img src="/beaver/cotton-candy.webp" alt="" className="h-3 w-auto" />{SCARF_COST}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <p className="pt-1 text-xs text-muted-foreground">{t('shop_outfits')}</p>
                    {/* 吊帶衣:買過的點了就換穿;沒買過的要 5 個棉花糖;最前面是「不穿」 */}
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                      {['none', ...OUTFITS].map((o) => {
                        const owned = o === 'none' || (bv.outfits || []).includes(o);
                        const on = (bv.outfit || 'none') === o;
                        const poor = !owned && bv.treats < OUTFIT_COST;
                        return (
                          <button key={o} type="button" aria-label={t(`outfit_${o}`)} title={t(`outfit_${o}`)}
                            disabled={busy || on || poor} onClick={() => pickOutfit(o)}
                            className={`relative flex flex-col items-center rounded-lg border p-1 ${on ? 'border-foreground bg-muted' : 'border-border'} ${poor ? 'opacity-40' : 'hover:bg-muted'}`}>
                            {o === 'none'
                              ? <span className="flex aspect-square w-full items-center justify-center text-lg">🚫</span>
                              : <img src={outfitThumb(o)} alt="" loading="lazy" className="aspect-square w-full object-contain" />}
                            <span className="w-full truncate text-center text-[10px] leading-4">{t(`outfit_${o}`)}</span>
                            {!owned && (
                              <span className="absolute -right-1 -top-1.5 flex items-center gap-px rounded-full bg-card px-1 text-[10px] font-medium shadow">
                                <img src="/beaver/cotton-candy.webp" alt="" className="h-3 w-auto" />{OUTFIT_COST}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">{t('shop_hint').replace('{s}', SCARF_COST).replace('{o}', OUTFIT_COST)}</p>
                  </>
                )}
              </>
            )}
            {focus === 'table' && (
              <>
                <p className="font-medium">📖 {t('room_chest_title')}</p>
                {!data ? <p className="text-muted-foreground">{t('loading')}</p> : data.posts.length === 0 ? <p className="text-muted-foreground">{t('room_no_posts')}</p> : (
                  <ul className="space-y-2">
                    {data.posts.slice(0, 6).map((x) => (
                      <li key={x.id} className="flex gap-2">
                        <span className="w-11 shrink-0 font-amount text-xs leading-5 text-muted-foreground">{new Date(x.created_at).getMonth() + 1}/{new Date(x.created_at).getDate()}</span>
                        <span className="min-w-0">
                          {x.title && <span className="block truncate font-medium">{x.title}</span>}
                          <span className="line-clamp-2 text-muted-foreground">{x.content}</span>
                        </span>
                      </li>
                    ))}
                    {data.posts.length > 6 && <li className="text-xs text-muted-foreground">+{data.posts.length - 6}</li>}
                  </ul>
                )}
                <Link to="/community/mine" className="block text-right text-xs text-muted-foreground underline">{t('room_open_posts')}</Link>
              </>
            )}
            {focus === 'hall' && <p>🚪 {t('room_hall_soon')}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
