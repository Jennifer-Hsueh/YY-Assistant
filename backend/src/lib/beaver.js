// 小河狸養成(batch153):小魚、樹枝、棉花糖、蜘蛛網都記在伺服器(yy_beaver),不看手機時間
// 規則見 Projects 文件 claude/yy-beaver-care.md;batch189 起:小帳本、樹枝會扣掉(自己放進工地)、棒棒糖
const supabase = require('../config/supabase');

const DEFAULT_TZ = 'Asia/Taipei';
const FISH_MAX = 7; // batch189:一天最多 7 隻(原本 5 隻)
const FISH_GAP_H = 3; // 兩次餵食至少相隔 3 小時
const TREAT_MAX = 2; // 棉花糖一天最多拿 2 個
const HOUSE_TWIGS = 99; // 99 枝蓋一間房
const TWIG_CAP = HOUSE_TWIGS * 4; // 目前有 4 間房間(櫻花、海邊、楓葉、星空)
const EXCHANGE_RATE = 5; // batch189:5 個棉花糖換 1 支棒棒糖
const STREAK_DAYS = 7; // 連續 7 天有記錄得 1 支棒棒糖
const TIDY_H = 22; // 22:00~23:00 睡前掃地
const LOG_PAGE = 50;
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

// batch189:改成「比對 updated_at 再寫入」,兩個請求同時扣棉花糖／樹枝時不會重複扣或多給
// 回傳 false = 這段時間有別的請求改過,要重讀再算一次
async function casSave(userId, row, patch) {
  const next = { ...patch, updated_at: new Date().toISOString() };
  if (!row) {
    const { error } = await supabase.from('yy_beaver').insert({ user_id: userId, ...next });
    if (error) { if (error.code === '23505') return false; throw error; }
    return true;
  }
  let q = supabase.from('yy_beaver').update(next).eq('user_id', userId);
  q = row.updated_at == null ? q.is('updated_at', null) : q.eq('updated_at', row.updated_at);
  const { data, error } = await q.select('user_id');
  if (error) throw error;
  return Array.isArray(data) ? data.length > 0 : !!data;
}

// 小帳本:每一筆樹枝／棉花糖／棒棒糖的進出(item, delta, reason, ref, balance)
const BAL = { twig: 'twigs', treat: 'treats', lollipop: 'lollipops' };
async function writeLogs(userId, logs, after) {
  const rows = logs.filter((l) => BAL[l.item] && Number.isInteger(l.delta)).map((l) => ({
    user_id: userId, item: l.item, delta: l.delta, reason: l.reason, ref: l.ref ?? null, balance: after[BAL[l.item]] ?? 0,
  }));
  if (!rows.length) return;
  const { error } = await supabase.from('yy_beaver_log').insert(rows);
  if (error) console.error('[beaver.log]', error.message); // 紀錄失敗不影響數量
}

// 讀 → 算 → 寫;fn(r, row) 回傳 { patch, logs, ... } 或 { error };被別人搶先改過就重來(最多 4 次)
async function mutate(userId, fn) {
  for (let i = 0; i < 4; i++) {
    const row = await load(userId);
    const r = { ...blank(), ...(row || {}) };
    const out = fn(r, row) || {};
    if (out.error || !out.patch) return { ...out, row: r };
    if (!(await casSave(userId, row, out.patch))) continue;
    const merged = { ...r, ...out.patch };
    if (out.logs?.length) await writeLogs(userId, out.logs, merged);
    return { ...out, row: merged };
  }
  const err = new Error('busy');
  err.code = 'BUSY';
  throw err;
}

const blank = () => ({ tz: null, fish_day: null, fish_today: 0, last_fed_at: null, last_visit_at: null, visit_day: null, webs: 0, web_cleared_at: null, sweep_pending: 0, twigs: 0, twigs_total: 0, twig_day: null, twig_tx_day: null, twig_ev_day: null, treats: 0, treat_day: null, treat_today: 0, mood_day: null, lollipops: 0, streak_day: null, streak_n: 0, book_yms: [], scarf: 'red', scarves: ['red'], outfit: null, outfits: [] });

// batch172:圍巾顏色,3 個棉花糖換一個新顏色(換過的可以隨時換回來)
const SCARVES = ['red', 'blue', 'purple', 'green', 'yellow'];
const SCARF_COST = 3;
// batch177:吊帶衣,5 個棉花糖買一件(買過的隨時換穿;脫下不用錢)
const OUTFITS = ['flower', 'tools', 'cottoncandy', 'lollipop', 'sneaker', 'crab', 'taiwan'];
const OUTFIT_COST = 5;
const ownedOutfits = (r) => (Array.isArray(r.outfits) ? r.outfits.filter((o) => OUTFITS.includes(o)) : []);
const ownedScarves = (r) => { const list = Array.isArray(r.scarves) && r.scarves.length ? r.scarves : ['red']; return list.includes('red') ? list : ['red', ...list]; };

// 蜘蛛網:從「上次進房間」或「上次完成待辦清掉」起算,超過 24 小時 1 層、48 小時 2 層(最多 2 層)
function websNow(r, now) {
  const times = [r.last_visit_at, r.web_cleared_at].filter(Boolean).map((x) => new Date(x).getTime());
  if (!times.length) return r.webs || 0;
  const gapH = (now - Math.max(...times)) / H;
  return Math.min(2, Math.max(r.webs || 0, gapH >= 48 ? 2 : gapH >= 24 ? 1 : 0));
}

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
  // batch189:每天 22:00~23:00 睡前掃地(肚子餓的時候還是先想小魚)
  if (hour >= TIDY_H && hour < SLEEP_H && (state === 'ok' || state === 'full')) state = 'tidy';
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
    can_place: Math.max(0, Math.min(r.twigs, TWIG_CAP - r.twigs_total)),
    last_twig_day: r.twig_day, // batch173:工地裡超過 3 天沒有新的樹枝就坐著休息
    treats: r.treats,
    lollipops: r.lollipops || 0,
    exchange_rate: EXCHANGE_RATE,
    streak: r.streak_n || 0,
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
// batch189:之前完成待辦清掉的蜘蛛網,進房間時播揮樹枝(sweep = 清掉幾層);睡覺時間先留著
async function visit(req) {
  const uid = req.user.id;
  const now = new Date();
  let extra = {};
  const { row } = await mutate(uid, (r, raw) => {
    const tz = tzOf(req, raw);
    const today = dayOf(now, tz);
    const last = r.last_visit_at ? new Date(r.last_visit_at) : null;
    const gapH = last ? (now - last) / H : 0;
    const webs = websNow(r, now);
    const h = parts(now, tz).h;
    const sleeping = h >= SLEEP_H || h < WAKE_H;
    // 中午前今天第一次進來:剛睡醒伸懶腰
    const firstToday = !raw || r.visit_day !== today;
    const sweep = sleeping ? 0 : Math.min(2, r.sweep_pending || 0);
    extra = { tz, wake: firstToday && h >= WAKE_H && h < 12, away_days: Math.floor(gapH / 24), sweep };
    return { patch: { tz, last_visit_at: now.toISOString(), visit_day: today, webs, ...(sweep ? { sweep_pending: 0 } : {}) } };
  });
  return { ...compute(row, extra.tz, now), wake: extra.wake, away_days: extra.away_days, sweep: extra.sweep };
}

async function feed(req) {
  const now = new Date();
  let tz;
  let was;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const s = compute(r, tz, now);
    was = s.state;
    if (!s.can_feed) return { error: s.state === 'sleep' ? 'sleeping' : s.fish_today >= FISH_MAX ? 'full' : 'not_hungry', beaver: s };
    return { patch: { tz, fish_day: s.today, fish_today: s.fish_today + 1, last_fed_at: now.toISOString() } };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: { ...compute(out.row, tz, now), was } };
}

// 吃一個存起來的棉花糖:小河狸開心跳舞(睡覺時間不能餵)
async function eatTreat(req) {
  let tz;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const s = compute(r, tz);
    if (s.state === 'sleep') return { error: 'sleeping', beaver: s };
    if (!raw || r.treats < 1) return { error: 'no_treat', beaver: s };
    return { patch: { treats: r.treats - 1 }, logs: [{ item: 'treat', delta: -1, reason: 'eat' }] };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: compute(out.row, tz) };
}

async function setScarf(req) {
  const id = String(req.body?.scarf || '');
  if (!SCARVES.includes(id)) return { error: 'bad_scarf' };
  let tz;
  let bought = false;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const owned = ownedScarves(r);
    if (owned.includes(id)) return { patch: { scarf: id } };
    if (r.treats < SCARF_COST) return { error: 'not_enough', beaver: compute(r, tz) };
    bought = true;
    return { patch: { scarf: id, scarves: [...owned, id], treats: r.treats - SCARF_COST }, logs: [{ item: 'treat', delta: -SCARF_COST, reason: 'scarf', ref: id }] };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: compute(out.row, tz), bought };
}

// outfit: 衣服代號;'none' 或空字串 = 脫下
async function setOutfit(req) {
  const raw0 = req.body?.outfit;
  const id = raw0 == null || raw0 === '' || raw0 === 'none' ? null : String(raw0);
  if (id && !OUTFITS.includes(id)) return { error: 'bad_outfit' };
  let tz;
  let bought = false;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const owned = ownedOutfits(r);
    if (!id || owned.includes(id)) return { patch: { outfit: id } };
    if (r.treats < OUTFIT_COST) return { error: 'not_enough', beaver: compute(r, tz) };
    bought = true;
    return { patch: { outfit: id, outfits: [...owned, id], treats: r.treats - OUTFIT_COST }, logs: [{ item: 'treat', delta: -OUTFIT_COST, reason: 'outfit', ref: id }] };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: compute(out.row, tz), bought };
}

// batch189:棉花糖換棒棒糖(5 個換 1 支),一次最多換 20 支
async function exchange(req) {
  const n = Number(req.body?.n ?? 1);
  if (!Number.isInteger(n) || n < 1 || n > 20) return { error: 'bad_amount' };
  let tz;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const cost = n * EXCHANGE_RATE;
    if (r.treats < cost) return { error: 'not_enough', beaver: compute(r, tz) };
    return {
      patch: { treats: r.treats - cost, lollipops: (r.lollipops || 0) + n },
      logs: [{ item: 'treat', delta: -cost, reason: 'exchange' }, { item: 'lollipop', delta: n, reason: 'exchange' }],
    };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: compute(out.row, tz), got: n };
}

// batch189:自己按「放樹枝」把手上的樹枝放進工地(99 枝一間,最多蓋 4 間)
// n = 枝數,或 'all' = 全部
async function place(req) {
  const rawN = req.body?.n;
  const all = rawN === 'all';
  const n = all ? Infinity : Number(rawN);
  if (!all && (!Number.isInteger(n) || n < 1 || n > TWIG_CAP)) return { error: 'bad_amount' };
  let tz;
  let placed = 0;
  let built = false;
  const out = await mutate(req.user.id, (r, raw) => {
    tz = tzOf(req, raw);
    const room = Math.max(0, TWIG_CAP - r.twigs_total);
    if (!room) return { error: 'all_built', beaver: compute(r, tz) };
    if (r.twigs < 1) return { error: 'no_twig', beaver: compute(r, tz) };
    const k = Math.min(n, r.twigs, room);
    placed = k;
    const house = Math.floor(r.twigs_total / HOUSE_TWIGS) + 1; // 放進第幾間
    built = Math.floor((r.twigs_total + k) / HOUSE_TWIGS) > house - 1;
    return {
      patch: { twigs: r.twigs - k, twigs_total: r.twigs_total + k, twig_day: dayOf(new Date(), tz) },
      logs: [{ item: 'twig', delta: -k, reason: 'place', ref: String(house) }],
    };
  });
  if (out.error) return { error: out.error, beaver: out.beaver };
  return { beaver: compute(out.row, tz), placed, built };
}

// batch189:墨箋絮語的待辦打勾完成 → 清掉一層蜘蛛網(回到房間時播揮樹枝)
async function todoDone(req) {
  try {
    const now = new Date();
    const out = await mutate(req.user.id, (r) => {
      const cur = websNow(r, now);
      if (cur < 1) return {};
      return { patch: { webs: cur - 1, web_cleared_at: now.toISOString(), sweep_pending: Math.min(2, (r.sweep_pending || 0) + 1) } };
    });
    return !!out.patch;
  } catch (err) {
    console.error('[beaver.todoDone]', err.message);
    return false;
  }
}

// 小帳本:GET /beaver/log?item=twig|treat|lollipop&before=ISO(每次 50 筆)
async function history(req) {
  const item = String(req.query?.item || '');
  let q = supabase.from('yy_beaver_log').select('id, item, delta, reason, ref, balance, created_at').eq('user_id', req.user.id);
  if (BAL[item]) q = q.eq('item', item);
  const before = String(req.query?.before || '');
  if (before && !Number.isNaN(Date.parse(before))) q = q.lt('created_at', before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(LOG_PAGE);
  if (error) throw error;
  return { log: data || [], more: (data || []).length === LOG_PAGE };
}

const prevDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);

// 連續 7 天有記錄(記帳、行程、墨箋絮語、微光拾憶、心情任一項)→ 1 支棒棒糖,之後重新算
function streakPatch(r, today, logs) {
  if (r.streak_day === today) return {};
  const n = r.streak_day === prevDay(today) ? (r.streak_n || 0) + 1 : 1;
  if (n >= STREAK_DAYS) {
    logs.push({ item: 'lollipop', delta: 1, reason: 'streak' });
    return { streak_day: today, streak_n: 0, lollipops: (r.lollipops || 0) + 1 };
  }
  return { streak_day: today, streak_n: n };
}

// 獎勵(失敗不影響原本的動作,例如 SQL 還沒跑):
// 'twig' + src 'tx'|'event' → 樹枝(記帳、新增行程各 1 枝,一天最多 2 枝)
// 'treat' + reason 'post'|'note'、'mood' → 棉花糖(一天合計 2 個,心情一天只算一次)
async function award(req, kind, opts = {}) {
  try {
    let got = null;
    await mutate(req.user.id, (r, raw) => {
      got = null;
      const tz = tzOf(req, raw);
      const today = dayOf(new Date(), tz);
      const logs = [];
      let patch = {};
      if (kind === 'twig') {
        const col = opts.src === 'event' ? 'twig_ev_day' : 'twig_tx_day';
        if (r[col] !== today) {
          patch = { [col]: today, twig_day: today, twigs: r.twigs + 1 };
          logs.push({ item: 'twig', delta: 1, reason: opts.src === 'event' ? 'event' : 'tx' });
          got = 'twig';
        }
      } else if (kind === 'treat' || kind === 'mood') {
        const okMood = kind !== 'mood' || (opts.date === today && r.mood_day !== today);
        const used = r.treat_day === today ? r.treat_today : 0;
        if (okMood && used < TREAT_MAX) {
          patch = { treat_day: today, treat_today: used + 1, treats: r.treats + 1, ...(kind === 'mood' ? { mood_day: today } : {}) };
          logs.push({ item: 'treat', delta: 1, reason: kind === 'mood' ? 'mood' : opts.reason === 'post' ? 'post' : 'note' });
          got = 'treat';
        }
      } else return {};
      const merged = { ...r, ...patch };
      patch = { ...patch, ...streakPatch(merged, today, logs) };
      if (!Object.keys(patch).length) return {};
      return { patch: { tz, ...patch }, logs };
    });
    return got;
  } catch (err) {
    console.error('[beaver.award]', kind, err.message);
    return null;
  }
}

// 月刊寫了那本的「一句話」→ 1 支棒棒糖(每本只給一次)
async function awardBook(req, ym) {
  try {
    if (!/^\d{4}-\d{2}$/.test(String(ym))) return false;
    const out = await mutate(req.user.id, (r) => {
      const list = Array.isArray(r.book_yms) ? r.book_yms : [];
      if (list.includes(ym)) return {};
      return { patch: { book_yms: [...list, ym].slice(-12), lollipops: (r.lollipops || 0) + 1 }, logs: [{ item: 'lollipop', delta: 1, reason: 'book', ref: ym }] };
    });
    return !!out.patch;
  } catch (err) {
    console.error('[beaver.awardBook]', err.message);
    return false;
  }
}

module.exports = { visit, feed, eatTreat, setScarf, setOutfit, exchange, place, todoDone, history, award, awardBook, compute, localAt, dayOf, parts, FISH_MAX, TREAT_MAX, HOUSE_TWIGS, TWIG_CAP, EXCHANGE_RATE };
