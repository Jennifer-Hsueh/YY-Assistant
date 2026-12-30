// batch187:共用行事曆有效成員規則、行程寫入權限、每日檢查、行程範本、拿掉養豬小能手
const Module = require('module');
const db = {
  yy_users: [], yy_calendars: [], yy_calendar_members: [], yy_events: [], yy_event_members: [],
  yy_event_templates: [], yy_posts: [], yy_friendships: [], yy_user_blocks: [], yy_settings: [], yy_beaver: [],
};
const pushes = [];
function q(table) {
  const st = { filters: [], op: 'select', payload: null, single: false, maybe: false, head: false };
  const api = {
    select(_c, o) { if (o?.head) st.head = true; return api; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return api; },
    neq(k, v) { st.filters.push((r) => r[k] !== v); return api; },
    is(k, v) { st.filters.push((r) => (r[k] ?? null) === v); return api; },
    in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return api; },
    or() { return api; },
    not() { return api; },
    lt() { return api; }, lte() { return api; }, gte() { return api; },
    order() { return api; }, limit() { return api; }, range() { return api; },
    insert(p) { st.op = 'insert'; st.payload = p; return api; },
    update(p) { st.op = 'update'; st.payload = p; return api; },
    upsert(p) { st.op = 'upsert'; st.payload = p; return api; },
    delete() { st.op = 'delete'; return api; },
    single() { st.single = true; return api; },
    maybeSingle() { st.maybe = true; return api; },
    then(res, rej) { return Promise.resolve(run()).then(res, rej); },
  };
  function run() {
    const rows = db[table] || (db[table] = []);
    const hit = () => rows.filter((r) => st.filters.every((f) => f(r)));
    if (st.op === 'insert') {
      const list = (Array.isArray(st.payload) ? st.payload : [st.payload]).map((p) => ({ id: `${table}-${rows.length + 1}`, created_at: new Date(Date.now() + rows.length).toISOString(), ...p }));
      rows.push(...list);
      return { data: st.single ? list[0] : list, error: null };
    }
    if (st.op === 'upsert') { rows.push(st.payload); return { data: [st.payload], error: null }; }
    if (st.op === 'update') { const h = hit(); h.forEach((r) => Object.assign(r, st.payload)); return { data: st.single || st.maybe ? h[0] || null : h, error: null }; }
    if (st.op === 'delete') { const h = new Set(hit()); db[table] = rows.filter((r) => !h.has(r)); return { data: null, error: null }; }
    const h = hit();
    if (st.head) return { count: h.length, data: null, error: null };
    if (st.single || st.maybe) return { data: h[0] || null, error: null };
    return { data: h, error: null };
  }
  return api;
}
const origLoad = Module._load;
Module._load = function (req) {
  if (req.endsWith('config/supabase')) return { from: q };
  if (req.endsWith('services/fcmService')) return { sendPushToUser: async (uid, p) => { pushes.push({ uid, ...p }); } };
  return origLoad.apply(this, arguments);
};

const R = require('../src/lib/calendarRules');
const { computeEntitlements } = require('../src/lib/entitlements');
const cal = require('../src/controllers/calendarController');
const evc = require('../src/controllers/eventController');
const tpl = require('../src/controllers/eventTemplateController');
const cm = require('../src/controllers/communityController');
const { runCalendarCheck } = require('../src/jobs/calendarCheck');

let fails = 0;
const ok = (c, m) => { if (c) console.log(`PASS ${m}`); else { fails += 1; console.log(`FAIL ${m}`); } };
const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const recent = new Date().toISOString();
// 試用中(有行事曆) / 基本免費版選記帳(沒有行事曆) / 基本免費版選行事曆
const trial = { role: 'user', plan: 'basic', created_at: ago(10) };
const ledgerOnly = { role: 'user', plan: 'basic', basic_choice: 'ledger', created_at: ago(400), trial_ends_at: '2025-01-01' };
const calBasic = { role: 'user', plan: 'basic', basic_choice: 'calendar', created_at: ago(400), trial_ends_at: '2025-01-01' };
const user = (id, base, lastDays) => ({ id, username: id, ...base, last_active_at: lastDays == null ? null : ago(lastDays) });
async function call(fn, uid, { params = {}, body = {}, query = {} } = {}) {
  const out = { status: 200, json: null };
  const res = { status(s) { out.status = s; return res; }, json(j) { out.json = j; return res; }, send() { return res; } };
  const u = db.yy_users.find((x) => x.id === uid);
  await fn({ params, body, query, user: { id: uid }, ent: u ? computeEntitlements(u) : undefined, headers: {} }, res);
  return out;
}

(async () => {
  // ---- 純規則
  let ev = R.evaluate([user('a', trial, 1), user('b', ledgerOnly, 0)]);
  ok(ev.valid.length === 1 && ev.valid[0] === 'a' && ev.shared, '有行事曆、7 天內上線 = 有效成員;沒有行事曆方案的不算');
  ev = R.evaluate([user('a', trial, 8), user('b', ledgerOnly, 0)]);
  ok(ev.valid.length === 0, '有行事曆但 8 天沒上線 → 不是有效成員');
  ev = R.evaluate([user('a', calBasic, 3), user('b', ledgerOnly, 0)]);
  ok(ev.valid.length === 1, '免費版選行事曆的人也算(7 天內有上線)');
  const c0 = { warned_at: null, frozen_at: null };
  ok(R.decide(c0, [user('a', trial, 4), user('b', ledgerOnly, 0)]) === 'none', '4 天沒上線:不用提醒');
  ok(R.decide(c0, [user('a', trial, 5.2), user('b', ledgerOnly, 0)]) === 'warn', '5 天沒上線:提醒');
  ok(R.decide({ warned_at: ago(1) }, [user('a', trial, 7.2), user('b', ledgerOnly, 0)]) === 'none', '提醒後未滿 1.5 天:先不解除');
  ok(R.decide({ warned_at: ago(2) }, [user('a', trial, 7.2), user('b', ledgerOnly, 0)]) === 'freeze', '提醒後 2 天仍沒有有效成員:解除共用');
  ok(R.decide({ warned_at: ago(2) }, [user('a', trial, 6.5), user('b', ledgerOnly, 0)]) === 'none', '第 6.5 天還算有效成員:不解除');
  ok(R.decide({ warned_at: ago(2) }, [user('a', trial, 1), user('b', ledgerOnly, 0)]) === 'clear', '有效成員回來了:取消提醒狀態');
  ok(R.decide(c0, [user('b', ledgerOnly, 0), user('c', ledgerOnly, 0)]) === 'warn', '沒有人有行事曆功能:提醒');
  ok(R.decide(c0, [user('a', trial, 30)]) === 'none', '只有一個人的行事曆不算共用:不提醒、不解除');
  ok(R.decide({ frozen_at: ago(1) }, [user('a', trial, 30), user('b', trial, 30)]) === 'none', '已解除共用:不會再動(也不會自動恢復)');

  // ---- 建立 / 改名要有行事曆方案
  db.yy_users.push(user('A', trial, 0), user('B', ledgerOnly, 0), user('C', trial, 0));
  let r = await call(cal.create, 'B', { body: { name: '家庭' } });
  ok(r.status === 403 && r.json.code === 'PLAN_REQUIRED', '沒有行事曆方案:不能建立共用行事曆');
  r = await call(cal.create, 'A', { body: { name: '家庭' } });
  ok(r.status === 201, '有行事曆方案:可以建立');
  const cid = r.json.calendar.id;
  db.yy_calendar_members.push({ calendar_id: cid, user_id: 'B', status: 'active', joined_at: recent });
  r = await call(cal.update, 'B', { params: { id: cid }, body: { name: '我家' } });
  ok(r.status === 403 && r.json.code === 'PLAN_REQUIRED', '沒有行事曆方案的成員:不能改名');
  r = await call(cal.update, 'A', { params: { id: cid }, body: { color: '#6E8B5D' } });
  ok(r.status === 200, '有方案的成員可以改顏色');

  // ---- 行程:沒有方案的成員,有有效成員時可以新增/修改/刪除
  r = await call(evc.createEvent, 'B', { body: { title: '晚餐', start_at: recent, calendar_id: cid } });
  ok(r.status === 201, '沒有方案,但 A 是有效成員:可以新增到共用行事曆');
  const eid = r.json.event.id;
  r = await call(evc.createEvent, 'B', { body: { title: '自己的', start_at: recent } });
  ok(r.status === 403 && r.json.code === 'PLAN_REQUIRED', '沒有方案:不能新增到自己的行事曆');
  db.yy_users.find((u) => u.id === 'A').last_active_at = ago(8);
  r = await call(evc.updateEvent, 'B', { params: { id: eid }, body: { title: '晚餐 7 點' } });
  ok(r.status === 403 && r.json.code === 'PLAN_REQUIRED', 'A 8 天沒上線(沒有有效成員):沒有方案的人不能改');
  r = await call(evc.updateEvent, 'A', { params: { id: eid }, body: { title: '晚餐 7 點' } });
  ok(r.status === 200, '有方案的人自己照常可以改');

  // ---- 每日檢查:提醒 → 解除共用
  const noon = new Date(Date.parse(`${new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)}T12:00:00+08:00`));
  db.yy_users.find((u) => u.id === 'A').last_active_at = new Date(noon - 5.5 * DAY).toISOString();
  let out = await runCalendarCheck(noon);
  const c = db.yy_calendars.find((x) => x.id === cid);
  ok(out.warned === 1 && c.warned_at && pushes.filter((p) => /再 2 天/.test(p.body)).length === 2, '5 天沒上線:推播提醒兩位成員');
  out = await runCalendarCheck(new Date(noon.getTime() + DAY));
  ok(out.frozen === 0 && !c.frozen_at, '隔天(第 6.5 天)還不解除');
  db.yy_calendar_members.push({ calendar_id: cid, user_id: 'C', status: 'invited' });
  out = await runCalendarCheck(new Date(noon.getTime() + 2 * DAY));
  ok(out.frozen === 1 && c.frozen_at && pushes.some((p) => /已解除共用/.test(p.body)), '第 7.5 天:解除共用並通知');
  ok(!db.yy_calendar_members.some((m) => m.calendar_id === cid && m.status === 'invited'), '解除共用時取消還沒回覆的邀請');
  ok(db.yy_events.some((e) => e.id === eid), '行程都保留');
  db.yy_users.find((u) => u.id === 'A').last_active_at = recent;
  r = await call(evc.updateEvent, 'A', { params: { id: eid }, body: { title: 'x' } });
  ok(r.status === 403 && r.json.code === 'CALENDAR_FROZEN', '解除共用後:有方案的人也只能看');
  r = await call(evc.deleteEvent, 'A', { params: { id: eid } });
  ok(r.status === 403 && db.yy_events.some((e) => e.id === eid), '解除共用後:不能刪除行程');
  r = await call(cal.invite, 'A', { params: { id: cid }, body: { friend_id: 'C' } });
  ok(r.status === 403, '解除共用後:不能再邀請');
  out = await runCalendarCheck(new Date(noon.getTime() + 3 * DAY));
  ok(c.frozen_at && out.checked === 0, '有效成員回來也不會自動恢復');
  r = await call(cal.list, 'B');
  const listed = r.json.calendars.find((x) => x.id === cid);
  ok(listed && listed.frozen && !listed.writable, '清單標示已解除共用、不能改');

  // ---- 行程範本
  r = await call(tpl.create, 'B', { body: { title: '瑜珈課', start_time: '19:00', end_time: '20:00', remind_before_minutes: 30, category: '運動' } });
  ok(r.status === 201 && r.json.template.start_time === '19:00', '沒有方案也能存範本');
  r = await call(tpl.create, 'B', { body: { title: '', start_time: '19:00' } });
  ok(r.status === 400, '沒有名稱:擋下');
  r = await call(tpl.create, 'B', { body: { title: 'x', start_time: '25:00' } });
  ok(r.status === 400, '時間格式不對:擋下');
  for (let i = 0; i < 19; i += 1) await call(tpl.create, 'B', { body: { title: `t${i}` } });
  r = await call(tpl.create, 'B', { body: { title: 'too many' } });
  ok(r.status === 400 && db.yy_event_templates.filter((t) => t.user_id === 'B').length === 20, '最多 20 個');
  const tid = db.yy_event_templates[0].id;
  await call(tpl.remove, 'A', { params: { id: tid } });
  ok(db.yy_event_templates.some((t) => t.id === tid), '不能刪別人的範本');
  r = await call(tpl.list, 'A');
  ok(r.json.templates.length === 0, '只列出自己的範本');

  // ---- 養豬小能手
  r = await call(cm.createPost, 'A', { body: { board: 'finance', visibility: 'public', content: 'hi' } });
  ok(r.status === 400, '不能再發到養豬小能手');
  db.yy_posts.push({ id: 'old', user_id: 'A', board: 'finance', visibility: 'public', anonymous: false, hidden: false, content: '舊文章', created_at: ago(30) });
  r = await call(cm.listPosts, 'A', { query: { board: 'mine' } });
  ok(r.json.posts.some((p) => p.id === 'old'), '作者自己的微光拾憶還看得到舊文章');
  r = await call(cm.listPosts, 'B', { query: { board: 'finance' } });
  ok(r.status === 400, '別人打開養豬小能手:沒有這個版');
  r = await call(cm.listComments, 'B', { params: { id: 'old' } });
  ok(r.status === 404 || r.status === 403, '別人看不到舊文章的內容');

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
