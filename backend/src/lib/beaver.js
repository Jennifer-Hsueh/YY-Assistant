// 小河狸養成(batch153):小魚、樹枝、棉花糖、蜘蛛網都記在伺服器(yy_beaver),不看手機時間
// 規則見 Projects 文件 claude/yy-beaver-care.md
const supabase = require('../config/supabase');

const DEFAULT_TZ = 'Asia/Taipei';
const FISH_MAX = 5; // 一天最多 5 隻
const FISH_GAP_H = 3; // 兩次餵食至少相隔 3 小時
const TREAT_MAX = 2; // 棉花糖一天最多拿 2 個
const HOUSE_TWIGS = 99; // 99 枝蓋一間房
const WAKE_H = 6;
const SLEEP_H = 23;
const H = 3600e3;

function validTz(tz) {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return null;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return null; }
}

// 某個時間點在時區裡的年月日時分
function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
}
const dayOf = (date, tz) => { const p = parts(date, tz); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };

// 時區裡某天某點鐘的實際時間
function localAt(day, hour, tz) {
  const [y, m, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, hour);
  const p = parts(new Date(guess), tz);
  const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - guess;
  return new Date(guess - offset);
}

const tzOf = (req, row) => validTz(req?.headers?.['x-tz']) || validTz(row?.tz) || DEFAULT_TZ;

async function load(userId) {
  const { data, error } = await supabase.from('yy_beaver').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

async function save(userId, patch, exists) {
  const row = { ...patch, updated_at: new Date().toISOString() };
  if (exists) {
    const { error } = await supabase.from('yy_beaver').update(row).eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('yy_beaver').upsert({ user_id: userId, ...row }, { onConflict: 'user_id' });
    if (error) throw error;
  }
}

const blank = () => ({ tz: null, fish_day: null, fish_today: 0, last_fed_at: null, last_visit_at: null, visit_day: null, webs: 0, twigs: 0, twigs_total: 0, twig_day: null, treats: 0, treat_day: null, treat_today: 0, mood_day: null, scarf: 'red', scarves: ['red'], outfit: null, outfits: [] });

// batch172:圍巾顏色,3 個棉花糖換一個新顏色(換過的可以隨時換回來)
const SCARVES = ['red', 'blue', 'purple', 'green', 'yellow'];
const SCARF_COST = 3;
// batch177:吊帶衣,5 個棉花糖買一件(買過的隨時換穿;脫下不用錢)
const OUTFITS = ['flower', 'tools', 'cottoncandy', 'lollipop', 'sneaker', 'crab', 'taiwan'];
const OUTFIT_COST = 5;
const ownedOutfits = (r) => (Array.isArray(r.outfits) ? r.outfits.filter((o) => OUTFITS.includes(o)) : []);
const ownedScarves = (r) => { const list = Array.isArray(r.scarves) && r.scarves.length ? r.scarves : ['red']; return list.includes('red') ? list : ['red', ...list]; };

// 現在小河狸的樣子(只依伺服器的時間計算)
function compute(row, tz, now = new Date()) {
  const r = { ...blank(), ...(row || {}) };
  const today = dayOf(now, tz);
  const hour = parts(now, tz).h;
  const sleeping = hour >= SLEEP_H || hour < WAKE_H;
  const fishToday = r.fish_day === today ? r.fish_today : 0;
  // 睡醒(06:00)以後才開始算今天;凌晨 0~6 點還算睡覺
  const wakeAt = localAt(today, WAKE_H, tz);
  const lastFed = r.last_fed_at ? new Date(r.last_fed_at) : null;
  const fedToday = lastFed && lastFed >= wakeAt;
  const base = fedToday ? lastFed : wakeAt;
  const hungryH = Math.max(0, (now - base) / H);
  const canFeed = !sleeping && fishToday < FISH_MAX && (!fedToday || now - lastFed >= FISH_GAP_H * H);
  let state;
  if (sleeping) state = 'sleep';
  else if (fishToday >= FISH_MAX) state = 'full';
  else if (!canFeed) state = 'ok';
  else if (hungryH >= 9) state = 'lying';
  else if (hungryH >= 6) state = 'belly';
  else state = 'think';
  return {
    state,
    can_feed: canFeed,
    fish_today: fishToday,
    fish_max: FISH_MAX,
    next_feed_at: !sleeping && !canFeed && fishToday < FISH_MAX && lastFed ? new Date(lastFed.getTime() + FISH_GAP_H * H).toISOString() : null,
    twigs: r.twigs,
    twigs_total: r.twigs_total,
    houses: Math.floor(r.twigs_total / HOUSE_TWIGS),
    house_twigs: r.twigs_total % HOUSE_TWIGS,
    house_max: HOUSE_TWIGS,
    last_twig_day: r.twig_day, // batch173:工地裡超過 3 天沒拿到樹枝就坐著休息
    treats: r.treats,
    scarf: SCARVES.includes(r.scarf) ? r.scarf : 'red',
    scarves: ownedScarves(r),
    scarf_cost: SCARF_COST,
    outfit: OUTFITS.includes(r.outfit) && ownedOutfits(r).includes(r.outfit) ? r.outfit : null,
    outfits: ownedOutfits(r),
    outfit_cost: OUTFIT_COST,
    webs: r.webs,
    today,
    hour,
  };
}

// 打開小河狸的家:記下進房間的時間,超過 24 小時沒來長蜘蛛網(2 天以上不再增加)
async function visit(req) {
  const uid = req.user.id;
  const row = await load(uid);
  const tz = tzOf(req, row);
  const now = new Date();
  const today = dayOf(now, tz);
  const last = row?.last_visit_at ? new Date(row.last_visit_at) : null;
  const gapH = last ? (now - last) / H : 0;
  const webs = Math.max(row?.webs || 0, gapH >= 48 ? 2 : gapH >= 24 ? 1 : 0);
  // 中午前今天第一次進來:剛睡醒伸懶腰
  const firstToday = !row || row.visit_day !== today;
  const wake = firstToday && parts(now, tz).h >= WAKE_H && parts(now, tz).h < 12;
  const patch = { tz, last_visit_at: now.toISOString(), visit_day: today, webs };
  await save(uid, patch, !!row);
  return { ...compute({ ...row, ...patch }, tz, now), wake, away_days: Math.floor(gapH / 24) };
}

async function feed(req) {
  const uid = req.user.id;
  const row = await load(uid);
  const tz = tzOf(req, row);
  const now = new Date();
  const s = compute(row, tz, now);
  if (!s.can_feed) return { error: s.state === 'sleep' ? 'sleeping' : s.fish_today >= FISH_MAX ? 'full' : 'not_hungry', beaver: s };
  const patch = { tz, fish_day: s.today, fish_today: s.fish_today + 1, last_fed_at: now.toISOString() };
  await save(uid, patch, !!row);
  return { beaver: { ...compute({ ...row, ...patch }, tz, now), was: s.state } };
}

// 吃一個存起來的棉花糖:小河狸開心跳舞(睡覺時間不能餵)
async function eatTreat(req) {
  const uid = req.user.id;
  const row = await load(uid);
  const tz = tzOf(req, row);
  const s = compute(row, tz);
  if (s.state === 'sleep') return { error: 'sleeping', beaver: s };
  if (!row || row.treats < 1) return { error: 'no_treat', beaver: s };
  await save(uid, { treats: row.treats - 1 }, true);
  return { beaver: compute({ ...row, treats: row.treats - 1 }, tz) };
}

async function setScarf(req) {
  const uid = req.user.id;
  const id = String(req.body?.scarf || '');
  if (!SCARVES.includes(id)) return { error: 'bad_scarf' };
  const row = await load(uid);
  const tz = tzOf(req, row);
  const r = { ...blank(), ...(row || {}) };
  const owned = ownedScarves(r);
  if (owned.includes(id)) {
    await save(uid, { scarf: id }, !!row);
    return { beaver: compute({ ...r, scarf: id }, tz), bought: false };
  }
  if (r.treats < SCARF_COST) return { error: 'not_enough', beaver: compute(r, tz) };
  const patch = { scarf: id, scarves: [...owned, id], treats: r.treats - SCARF_COST };
  await save(uid, patch, !!row);
  return { beaver: compute({ ...r, ...patch }, tz), bought: true };
}

// outfit: 衣服代號;'none' 或空字串 = 脫下
async function setOutfit(req) {
  const uid = req.user.id;
  const raw = req.body?.outfit;
  const id = raw == null || raw === '' || raw === 'none' ? null : String(raw);
  if (id && !OUTFITS.includes(id)) return { error: 'bad_outfit' };
  const row = await load(uid);
  const tz = tzOf(req, row);
  const r = { ...blank(), ...(row || {}) };
  const owned = ownedOutfits(r);
  if (!id || owned.includes(id)) {
    await save(uid, { outfit: id }, !!row);
    return { beaver: compute({ ...r, outfit: id }, tz), bought: false };
  }
  if (r.treats < OUTFIT_COST) return { error: 'not_enough', beaver: compute(r, tz) };
  const patch = { outfit: id, outfits: [...owned, id], treats: r.treats - OUTFIT_COST };
  await save(uid, patch, !!row);
  return { beaver: compute({ ...r, ...patch }, tz), bought: true };
}

async function clearWebs(req) {
  const uid = req.user.id;
  const row = await load(uid);
  const tz = tzOf(req, row);
  if (row?.webs) await save(uid, { webs: 0 }, true);
  return { beaver: compute({ ...row, webs: 0 }, tz) };
}

// 獎勵:新增行程或記帳 → 樹枝(一天 1 枝);社群文章、墨箋絮語、今天的心情 → 棉花糖(一天合計 2 個,心情一天只算一次)
// 失敗不影響原本的動作(例如 SQL 還沒跑)
async function award(req, kind, opts = {}) {
  try {
    const uid = req.user.id;
    const row = await load(uid);
    const tz = tzOf(req, row);
    const today = dayOf(new Date(), tz);
    const r = { ...blank(), ...(row || {}) };
    let patch = null;
    if (kind === 'twig') {
      if (r.twig_day === today) return null;
      patch = { twig_day: today, twigs: r.twigs + 1, twigs_total: r.twigs_total + 1 };
    } else if (kind === 'treat' || kind === 'mood') {
      if (kind === 'mood' && (opts.date !== today || r.mood_day === today)) return null;
      const used = r.treat_day === today ? r.treat_today : 0;
      if (used >= TREAT_MAX) return null;
      patch = { treat_day: today, treat_today: used + 1, treats: r.treats + 1, ...(kind === 'mood' ? { mood_day: today } : {}) };
    } else return null;
    await save(uid, { tz, ...patch }, !!row);
    return kind === 'twig' ? 'twig' : 'treat';
  } catch (err) {
    console.error('[beaver.award]', kind, err.message);
    return null;
  }
}

module.exports = { visit, feed, eatTreat, setScarf, setOutfit, clearWebs, award, compute, localAt, dayOf, parts, FISH_MAX, TREAT_MAX, HOUSE_TWIGS };
