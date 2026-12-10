// In-memory fake of the supabase-js query builder, enough for communityController.
const Module = require('module');
const path = require('path');
const db = { yy_users: [], yy_notes: [], yy_posts: [], yy_post_reports: [], yy_post_comments: [], yy_post_reactions: [], yy_announcements: [], yy_payments: [], yy_plan_notices: [], yy_recurring_items: [], yy_transactions: [], yy_accounts: [], yy_push_subscriptions: [] };
let seq = 0;
function q(table) {
  const st = { table, filters: [], op: 'select', order: null, limit: null, single: false, maybe: false, count: false, head: false, payload: null, onConflict: null, returning: false };
  const api = {
    select(cols, opts = {}) { if (st.op === 'select') st.op = 'select'; else st.returning = true; st.count = !!opts.count; st.head = !!opts.head; return api; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return api; },
    neq(k, v) { st.filters.push((r) => r[k] !== v); return api; },
    in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return api; },
    ilike(k, pat) { const kw = pat.slice(1, -1).replace(/\\(.)/g, '$1').toLowerCase(); st.filters.push((r) => (r[k] || '').toLowerCase().includes(kw)); return api; },
    lt(k, v) { st.filters.push((r) => r[k] < v); return api; },
    lte(k, v) { st.filters.push((r) => r[k] <= v); return api; },
    gte(k, v) { st.filters.push((r) => r[k] >= v); return api; },
    is(k, v) { st.filters.push((r) => (r[k] ?? null) === v); return api; },
    not(k, op, v) { st.filters.push((r) => !((r[k] ?? null) === v)); return api; },
    order(k, o) { st.order = [k, o?.ascending !== false]; return api; },
    limit(n) { st.limit = n; return api; },
    range(a, b) { st.range = [a, b]; return api; },
    or(expr) { st.filters.push(parseOr(expr)); return api; },
    orOld(expr) { const parts = expr.split(',').map((p) => p.split('.')); st.filters.push((r) => parts.some(([k, op, ...v]) => op === 'is' ? (r[k] ?? null) === null : String(r[k]) === v.join('.'))); return api; },
    insert(p) { st.op = 'insert'; st.payload = p; return api; },
    update(p) { st.op = 'update'; st.payload = p; return api; },
    delete() { st.op = 'delete'; return api; },
    upsert(p, o) { st.op = 'upsert'; st.payload = p; st.onConflict = o?.onConflict; st.ignoreDup = o?.ignoreDuplicates; return api; },
    single() { st.single = true; return api; },
    maybeSingle() { st.maybe = true; return api; },
    then(res, rej) { try { res(run(st)); } catch (e) { rej(e); } },
  };
  return api;
}
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }
function cond(c) {
  const m = c.match(/^and\((.*)\)$/); if (m) { const fs = splitTop(m[1]).map(cond); return (r) => fs.every((f) => f(r)); }
  const [k, op, ...v] = c.split('.'); const val = v.join('.');
  if (op === 'eq') return (r) => String(r[k]) === val;
  if (op === 'is') return (r) => (r[k] ?? null) === null;
  if (op === 'in') { const set = val.replace(/^\(|\)$/g, '').split(','); return (r) => set.includes(String(r[k])); }
  throw new Error('op ' + op);
}
function parseOr(expr) { const fs = splitTop(expr).map(cond); return (r) => fs.some((f) => f(r)); }
function run(st) {
  const rows = db[st.table];
  const match = (r) => st.filters.every((f) => f(r));
  let out;
  if (st.op === 'insert' && st.table === 'yy_plan_notices' && rows.some((r) => ['user_id','kind','ref_date','threshold'].every((k) => r[k] === st.payload[k]))) {
    return { data: null, error: { code: '23505', message: 'dup' } };
  }
  if (st.op === 'insert' && Array.isArray(st.payload)) {
    out = st.payload.map((p) => ({ id: require('crypto').randomUUID(), _seq: ++seq, ...p })); rows.push(...out);
  } else if (st.op === 'insert') {
    const r = { id: require('crypto').randomUUID(), _seq: ++seq, created_at: new Date(Date.now() + seq).toISOString(), hidden: false, ...(st.table === 'yy_notes' ? { is_done: false, done_at: null } : {}), ...st.payload };
    if (st.table === 'yy_posts') r.updated_at = r.created_at;
    rows.push(r); out = [r];
  } else if (st.op === 'upsert') {
    const keys = st.onConflict.split(',');
    const ex = rows.find((r) => keys.every((k) => r[k] === st.payload[k]));
    if (ex) { if (!st.ignoreDup) Object.assign(ex, st.payload); out = []; } else { const nr = { id: require('crypto').randomUUID(), _seq: ++seq, created_at: new Date().toISOString(), ...st.payload }; rows.push(nr); out = [nr]; }
  } else if (st.op === 'update') {
    out = rows.filter(match); out.forEach((r) => Object.assign(r, st.payload));
  } else if (st.op === 'delete') {
    const del = rows.filter(match);
    db[st.table] = rows.filter((r) => !match(r));
    if (st.table === 'yy_posts') for (const t of ['yy_post_comments', 'yy_post_reactions', 'yy_post_reports']) db[t] = db[t].filter((r) => !del.some((d) => d.id === r.post_id));
    out = del;
  } else {
    out = rows.filter(match).map((r) => ({ ...r }));
    if (st.order) { const [k, asc] = st.order; out.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1)); }
    if (st.limit) out = out.slice(0, st.limit);
    if (st.range) out = out.slice(st.range[0], st.range[1] + 1);
    if (st.count) return { data: st.head ? null : out, count: out.length, error: null };
  }
  if (st.single) return { data: out[0] ? { ...out[0] } : null, error: out[0] ? null : { message: 'no rows' } };
  if (st.maybe) return { data: out[0] ? { ...out[0] } : null, error: null };
  return { data: out, error: null };
}
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, parent, ...rest) {
  if (req.endsWith('config/supabase')) return 'FAKE_SUPABASE';
  if (req.endsWith('/emailService')) return 'FAKE_MAIL';
  return origResolve.call(this, req, parent, ...rest);
};
db.yy_settings = [];
require.cache.FAKE_SUPABASE = { id: 'FAKE_SUPABASE', filename: 'FAKE_SUPABASE', loaded: true, exports: { from: (t) => { if (!db[t]) db[t] = []; return q(t); }, storage: { from: () => ({}) } } };
process.env.JWT_SECRET = 'x';
const B = require('path').join(__dirname, '../src') + '/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const call = async (fn, { user, body = {}, params = {}, headers = { 'x-tz': 'Asia/Taipei' } } = {}) => {
  let status = 200, json; const res = { status(s) { status = s; return res; }, json(j) { json = j; return res; } };
  await fn({ user: { id: user }, params, query: {}, body, headers }, res); return { status, json };
};
const L = require(B + 'lib/beaver.js');
const c = require(B + 'controllers/beaverController.js');
const R = () => require('crypto').randomUUID();
const TZ = 'Asia/Taipei';
const at = (day, h, m = 0) => new Date(L.localAt(day, h, TZ).getTime() + m * 60e3);
(async () => {
  db.yy_beaver = [];
  const D = '2026-12-04';
  ok(L.localAt(D, 6, TZ).toISOString() === '2026-12-03T22:00:00.000Z', 'localAt Taipei 06:00');
  ok(L.localAt('2026-07-01', 6, 'America/New_York').toISOString() === '2026-07-01T10:00:00.000Z', 'localAt NY summer time');
  ok(L.compute(null, TZ, at(D, 3)).state === 'sleep', '03:00 sleeping');
  ok(L.compute(null, TZ, at(D, 23, 30)).state === 'sleep', '23:30 sleeping');
  let s = L.compute(null, TZ, at(D, 7));
  ok(s.state === 'think' && s.can_feed, '07:00 thinking of fish, can feed');
  ok(L.compute(null, TZ, at(D, 12, 30)).state === 'belly', '6.5h since 06:00 -> belly');
  ok(L.compute(null, TZ, at(D, 16)).state === 'lying', '10h -> lying');
  const fed7 = { fish_day: D, fish_today: 1, last_fed_at: at(D, 7).toISOString() };
  s = L.compute(fed7, TZ, at(D, 9));
  ok(s.state === 'ok' && !s.can_feed && s.next_feed_at === at(D, 10).toISOString(), 'fed at 7 -> ok until 10');
  ok(L.compute(fed7, TZ, at(D, 10, 5)).state === 'think', '3h after feed -> think');
  ok(L.compute({ ...fed7, fish_today: 5 }, TZ, at(D, 18)).state === 'full', '5 fish -> full');
  ok(L.compute({ fish_day: '2026-12-03', fish_today: 5, last_fed_at: at('2026-12-03', 21).toISOString() }, TZ, at(D, 7)).state === 'think', 'new day resets fish');

  // 獎勵
  const U = R(); const req = { user: { id: U }, headers: { 'x-tz': TZ } };
  ok(await L.award(req, 'twig') === 'twig', 'first twig');
  ok(await L.award(req, 'twig') === null, 'second twig same day blocked');
  ok(await L.award(req, 'treat') === 'treat', 'treat 1');
  const today = L.dayOf(new Date(), TZ);
  ok(await L.award(req, 'mood', { date: '2000-01-01' }) === null, 'mood for other day: no treat');
  ok(await L.award(req, 'mood', { date: today }) === 'treat', 'mood today: treat 2');
  ok(await L.award(req, 'treat') === null, 'daily treat cap 2');
  let row = db.yy_beaver.find((r) => r.user_id === U);
  ok(row.twigs === 1 && row.twigs_total === 1 && row.treats === 2 && row.tz === TZ, 'stored counts');
  row.treat_day = '2000-01-01';
  ok(await L.award(req, 'mood', { date: today }) === null, 'mood counted only once a day');
  ok(await L.award({ user: { id: U }, headers: { 'x-tz': 'Bad/Zone' } }, 'treat') === 'treat', 'bad tz falls back');

  // 進房間與蜘蛛網
  row.last_visit_at = new Date(Date.now() - 30 * 3600e3).toISOString();
  let r = await call(c.get, { user: U });
  ok(r.status === 200 && r.json.beaver.webs === 1 && r.json.beaver.away_days === 1, 'webs after 30h');
  r = await call(c.get, { user: U });
  ok(r.json.beaver.webs === 1, 'webs stay until cleared');
  row = db.yy_beaver.find((x) => x.user_id === U); row.last_visit_at = new Date(Date.now() - 50 * 3600e3).toISOString();
  r = await call(c.get, { user: U });
  ok(r.json.beaver.webs === 2 && r.json.beaver.away_days === 2, 'webs level 2 after 2 days');
  row = db.yy_beaver.find((x) => x.user_id === U); row.last_visit_at = new Date(Date.now() - 400 * 3600e3).toISOString();
  r = await call(c.get, { user: U });
  ok(r.json.beaver.webs === 2, 'webs max 2');
  r = await call(c.webs, { user: U });
  ok(r.json.beaver.webs === 0 && db.yy_beaver.find((x) => x.user_id === U).webs === 0, 'clear webs');

  // 棉花糖
  const before = db.yy_beaver.find((x) => x.user_id === U).treats;
  const hour = L.parts(new Date(), TZ).h;
  r = await call(c.treat, { user: U });
  if (hour >= 23 || hour < 6) ok(r.status === 409 && r.json.error === 'sleeping', 'no treat while sleeping');
  else ok(r.status === 200 && r.json.beaver.treats === before - 1, 'eat treat');
  const V = R();
  r = await call(c.treat, { user: V });
  ok(r.status === 409, 'no treat without stock');

  // 餵魚
  const W = R();
  db.yy_beaver.push({ user_id: W, tz: TZ, fish_day: today, fish_today: 1, last_fed_at: new Date(Date.now() - 3600e3).toISOString(), twigs: 0, twigs_total: 0, treats: 0, webs: 0 });
  r = await call(c.feed, { user: W });
  ok(r.status === 409, 'feeding 1h after last feed refused');
  db.yy_beaver.find((x) => x.user_id === W).last_fed_at = new Date(Date.now() - 4 * 3600e3).toISOString();
  r = await call(c.feed, { user: W });
  if (hour >= 23 || hour < 6) ok(r.status === 409 && r.json.error === 'sleeping', 'cannot feed while sleeping');
  else ok(r.status === 200 && r.json.beaver.fish_today === 2 && r.json.beaver.state === 'ok', 'fed 2nd fish');

  // batch172:圍巾,3 個棉花糖換一個顏色
  const S = R();
  db.yy_beaver.push({ user_id: S, tz: TZ, twigs: 0, twigs_total: 0, treats: 4, webs: 0 });
  r = await call(c.get, { user: S });
  ok(r.json.beaver.scarf === 'red' && r.json.beaver.scarves.join() === 'red', 'default red scarf');
  r = await call(c.scarf, { user: S, body: { scarf: 'pink' } });
  ok(r.status === 409 && r.json.error === 'bad_scarf', 'unknown color refused');
  r = await call(c.scarf, { user: S, body: { scarf: 'blue' } });
  ok(r.status === 200 && r.json.bought && r.json.beaver.scarf === 'blue' && r.json.beaver.treats === 1 && r.json.beaver.scarves.join() === 'red,blue', 'buy blue for 3');
  r = await call(c.scarf, { user: S, body: { scarf: 'green' } });
  ok(r.status === 409 && r.json.error === 'not_enough', 'not enough cotton candy');
  r = await call(c.scarf, { user: S, body: { scarf: 'red' } });
  ok(r.status === 200 && !r.json.bought && r.json.beaver.scarf === 'red' && r.json.beaver.treats === 1, 'switch back to red free');
  r = await call(c.scarf, { user: S, body: { scarf: 'blue' } });
  ok(r.status === 200 && !r.json.bought && r.json.beaver.treats === 1, 'switch to owned blue free');

  // batch177:吊帶衣,5 個棉花糖買一件;脫下不用錢
  const O = R();
  db.yy_beaver.push({ user_id: O, tz: TZ, twigs: 0, twigs_total: 0, treats: 7, webs: 0 });
  r = await call(c.get, { user: O });
  ok(r.json.beaver.outfit === null && r.json.beaver.outfits.length === 0 && r.json.beaver.outfit_cost === 5, 'no outfit by default');
  r = await call(c.outfit, { user: O, body: { outfit: 'tuxedo' } });
  ok(r.status === 409 && r.json.error === 'bad_outfit', 'unknown outfit refused');
  r = await call(c.outfit, { user: O, body: { outfit: 'crab' } });
  ok(r.status === 200 && r.json.bought && r.json.beaver.outfit === 'crab' && r.json.beaver.treats === 2 && r.json.beaver.outfits.join() === 'crab', 'buy crab for 5');
  r = await call(c.outfit, { user: O, body: { outfit: 'flower' } });
  ok(r.status === 409 && r.json.error === 'not_enough', 'not enough for 2nd outfit');
  r = await call(c.outfit, { user: O, body: { outfit: 'none' } });
  ok(r.status === 200 && !r.json.bought && r.json.beaver.outfit === null && r.json.beaver.treats === 2, 'take off free');
  r = await call(c.outfit, { user: O, body: { outfit: 'crab' } });
  ok(r.status === 200 && !r.json.bought && r.json.beaver.outfit === 'crab' && r.json.beaver.treats === 2, 'wear owned crab free');

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
