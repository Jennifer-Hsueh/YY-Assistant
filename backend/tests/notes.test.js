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
  if (req.endsWith('/fcmService')) return 'FAKE_FCM';
  return origResolve.call(this, req, parent, ...rest);
};
db.yy_settings = [];
require.cache.FAKE_SUPABASE = { id: 'FAKE_SUPABASE', filename: 'FAKE_SUPABASE', loaded: true, exports: { from: (t) => { if (!db[t]) db[t] = []; return q(t); }, storage: { from: () => ({}) } } };
process.env.JWT_SECRET = 'x';
const pushes = [];
require.cache.FAKE_FCM = { id: 'FAKE_FCM', filename: 'FAKE_FCM', loaded: true, exports: { sendPushToUser: async (uid, p) => { pushes.push({ uid, ...p }); return { sent: true }; } } };
require.cache.FAKE_MAIL = { id: 'FAKE_MAIL', filename: 'FAKE_MAIL', loaded: true, exports: {} };
const B = require('path').join(__dirname, '../src') + '/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const call = async (fn, { user, body = {}, params = {}, headers = { 'x-tz': 'Asia/Taipei' } } = {}) => {
  let status = 200, json; const res = { status(s) { status = s; return res; }, json(j) { json = j; return res; } };
  await fn({ user: { id: user }, params, query: {}, body, headers }, res); return { status, json };
};

// batch182:待辦期限與提醒
const n = require(B + 'controllers/noteController.js');
const { runEventReminders } = require(B + 'jobs/eventReminder.js');
(async () => {
  db.yy_beaver = []; db.yy_events = [];
  const U = require('crypto').randomUUID();
  let r = await call(n.createNote, { user: U, body: { content: '繳電話費' } });
  ok(r.status === 201 && r.json.note.due_at == null, 'note without due date');
  const due = new Date(Date.now() + 20 * 60000).toISOString();
  r = await call(n.createNote, { user: U, body: { content: '交報告', due_at: due, remind_before_minutes: 30 } });
  ok(r.status === 201 && r.json.note.due_at === due && r.json.note.remind_before_minutes === 30, 'note with due + remind');
  const id = r.json.note.id;
  r = await call(n.createNote, { user: U, body: { content: 'x', due_at: 'tomorrow' } });
  ok(r.status === 400, 'bad due date refused');
  r = await call(n.createNote, { user: U, body: { content: 'x', remind_before_minutes: 10 } });
  ok(r.status === 400, 'remind without due refused');
  r = await call(n.createNote, { user: U, body: { content: 'x', due_at: due, remind_before_minutes: 'soon' } });
  ok(r.status === 400, 'bad remind refused');
  // 提醒時間到了(20 分鐘後到期、提前 30 分鐘)→ 推播一次
  let out = await runEventReminders(new Date());
  ok(out.notes.sent === 1 && pushes.length === 1 && pushes[0].data.url === '/notes', 'due reminder pushed once');
  out = await runEventReminders(new Date());
  ok(out.notes.sent === 0 && pushes.length === 1, 'no duplicate reminder');
  // 改期限 → 重新提醒
  r = await call(n.updateNote, { user: U, params: { id }, body: { due_at: new Date(Date.now() + 5 * 60000).toISOString(), remind_before_minutes: 10 } });
  ok(r.status === 200 && db.yy_notes.find((x) => x.id === id).reminder_sent_at === null, 'changing due resets reminder');
  // 完成的不提醒
  await call(n.updateNote, { user: U, params: { id }, body: { is_done: true } });
  out = await runEventReminders(new Date());
  ok(out.notes.sent === 0, 'done todo not reminded');
  // 清掉期限:提醒一起清掉
  r = await call(n.updateNote, { user: U, params: { id }, body: { due_at: null } });
  ok(r.json.note.due_at === null && r.json.note.remind_before_minutes === null, 'clearing due clears remind');
  // 別人改不到
  r = await call(n.updateNote, { user: require('crypto').randomUUID(), params: { id }, body: { content: 'hack' } });
  ok(r.status === 404, 'other user cannot edit');
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
