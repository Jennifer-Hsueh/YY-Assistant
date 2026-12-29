// batch184:信用卡帳單計算、帳戶欄位驗證、繳款提醒
const Module = require('module');
const db = { yy_accounts: [], yy_transactions: [], yy_reminder_log: [] };
const pushes = [];
function q(table) {
  const st = { filters: [], op: 'select', payload: null, single: false, maybe: false, onConflict: null };
  const api = {
    select() { return api; },
    eq(k, v) { st.filters.push((r) => r[k] === v); return api; },
    not(k, op, v) { st.filters.push((r) => (r[k] ?? null) !== v); return api; },
    gte(k, v) { st.filters.push((r) => r[k] >= v); return api; },
    in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return api; },
    order() { return api; },
    insert(p) { st.op = 'insert'; st.payload = p; return api; },
    update(p) { st.op = 'update'; st.payload = p; return api; },
    upsert(p, o) { st.op = 'upsert'; st.payload = p; st.onConflict = o; return api; },
    delete() { st.op = 'delete'; return api; },
    single() { st.single = true; return api; },
    maybeSingle() { st.maybe = true; return api; },
    then(res, rej) { return Promise.resolve(run()).then(res, rej); },
  };
  function run() {
    const rows = db[table];
    const hit = () => rows.filter((r) => st.filters.every((f) => f(r)));
    if (st.op === 'insert') {
      const list = (Array.isArray(st.payload) ? st.payload : [st.payload]).map((p) => ({ id: `id${rows.length + 1}`, ...p }));
      rows.push(...list);
      return { data: st.single ? list[0] : list, error: null };
    }
    if (st.op === 'upsert') {
      if (rows.some((r) => r.key === st.payload.key)) return { data: [], error: null };
      rows.push(st.payload);
      return { data: [st.payload], error: null };
    }
    if (st.op === 'update') {
      const h = hit(); h.forEach((r) => Object.assign(r, st.payload));
      return { data: st.single ? h[0] : h, error: null };
    }
    const h = hit();
    if (st.single || st.maybe) return { data: h[0] || null, error: null };
    return { data: h, error: null };
  }
  return api;
}
const fakeSupabase = { from: q };
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (req.endsWith('config/supabase')) return fakeSupabase;
  if (req.endsWith('services/fcmService')) return { sendPushToUser: async (uid, p) => { pushes.push({ uid, ...p }); } };
  return origLoad.apply(this, arguments);
};

const CC = require('../src/lib/creditCard');
const ac = require('../src/controllers/accountController');
const { runCardReminders } = require('../src/jobs/dailyReminders');

let fails = 0;
const ok = (c, m) => { if (c) console.log(`PASS ${m}`); else { fails += 1; console.log(`FAIL ${m}`); } };
async function call(fn, { params = {}, body = {} } = {}) {
  const out = { status: 200, json: null };
  const res = { status(s) { out.status = s; return res; }, json(j) { out.json = j; return res; } };
  await fn({ params, body, query: {}, user: { id: 'U1' }, ledger: { id: 'L1' } }, res);
  return out;
}
// 台灣時間某天中午 → UTC
const at = (d) => new Date(Date.parse(`${d}T12:00:00+08:00`)).toISOString();
const tx = (d, type, amount, category = '餐飲') => ({ occurred_at: at(d), type, amount, category });

(async () => {
  // ---- 日期計算
  ok(CC.closingFor('2026-12-05', 5) === '2026-12-05' && CC.closingFor('2026-12-06', 5) === '2027-01-05', '結算日當天算這期,隔天算下期');
  ok(CC.dueFor('2026-12-05', 20) === '2026-12-20', '繳款日大於結算日:同月');
  ok(CC.dueFor('2026-12-25', 10) === '2027-01-10', '繳款日小於結算日:下個月');
  ok(CC.closingFor('2027-02-10', 31) === '2027-02-28', '結算日 31 號遇到 2 月:用月底');
  ok(CC.localDate('2026-12-31T17:00:00Z') === '2027-01-01', 'UTC 晚上算台灣隔天');

  // ---- 帳單:結算日 5 號、繳款 20 號,今天 12/12
  const acc = { statement_day: 5, due_day: 20 };
  const txs = [
    tx('2026-11-10', 'expense', 1000), // 本期(11/6~12/5)
    tx('2026-12-05', 'expense', 500), // 本期最後一天
    tx('2026-11-20', 'income', 200, '退款'), // 本期退款
    tx('2026-11-01', 'expense', 999), // 上一期
    tx('2026-12-06', 'expense', 300), // 未出帳
    tx('2026-12-08', 'income', 800, '轉帳'), // 繳款
    tx('2026-12-09', 'income', 5000, '餘額調整'), // 不算
  ];
  let s = CC.summarize(acc, txs, '2026-12-12');
  ok(s.closing === '2026-12-05' && s.due === '2026-12-20' && s.daysLeft === 8, '本期結算日、截止日、倒數');
  ok(s.bill === 1300, `本期帳單 = 消費 - 退款(${s.bill})`);
  ok(s.paid === 800 && s.remaining === 500 && s.status === 'unpaid', '轉帳繳款從帳單扣掉,還沒繳清');
  ok(s.unbilled === 300, '結算日後的消費算未出帳');
  ok(s.periods[0].open && s.periods[0].total === 300 && s.periods[1].total === 1300 && s.periods[2].total === 999, '依帳單期分組小計');
  ok(s.start === '2026-11-06', '本期起日');
  s = CC.summarize(acc, [...txs, tx('2026-12-10', 'income', 500, '轉帳')], '2026-12-12');
  ok(s.status === 'paid' && s.remaining === 0, '繳清 → 已繳清');
  s = CC.summarize(acc, txs, '2026-12-22');
  ok(s.status === 'overdue' && s.daysLeft === -2, '過了截止日沒繳清 → 逾期');
  s = CC.summarize(acc, [tx('2026-12-06', 'expense', 100)], '2026-12-12');
  ok(s.status === 'none' && s.bill === 0, '本期沒有消費 → 不用繳');
  ok(CC.summarize({ statement_day: null, due_day: 20 }, txs, '2026-12-12') === null, '沒設定結算日 → 不計算');

  // ---- 帳戶欄位
  let r = await call(ac.createAccount, { body: { name: '玉山卡', kind: 'credit', statement_day: 5 } });
  ok(r.status === 400, '信用卡沒填繳款截止日 → 擋下');
  r = await call(ac.createAccount, { body: { name: '玉山卡', kind: 'credit', statement_day: 32, due_day: 20 } });
  ok(r.status === 400, '結算日超過 31 → 擋下');
  r = await call(ac.createAccount, { body: { name: '玉山卡', kind: 'credit', statement_day: 5, due_day: 20, remind_days: 3, allow_negative: true } });
  ok(r.status === 201 && r.json.account.kind === 'credit' && r.json.account.due_day === 20 && r.json.account.remind_days === 3, '新增信用卡帳戶');
  const cardId = r.json.account.id;
  r = await call(ac.createAccount, { body: { name: '錢包', balance: 100 } });
  ok(r.status === 201 && r.json.account.kind === undefined, '一般帳戶不送信用卡欄位(SQL 沒跑也能用)');
  r = await call(ac.updateAccount, { params: { id: cardId }, body: { remind_days: 99 } });
  ok(r.status === 400, '提醒天數超過 15 → 擋下');
  r = await call(ac.updateAccount, { params: { id: cardId }, body: { kind: 'credit', statement_day: 10, due_day: 25, remind_days: null } });
  ok(r.status === 200 && r.json.account.statement_day === 10 && r.json.account.remind_days === null, '編輯結算日、關掉提醒');
  r = await call(ac.updateAccount, { params: { id: cardId }, body: { kind: 'credit', statement_day: 5, due_day: 20, remind_days: 3 } });

  // ---- 提醒
  const card = db.yy_accounts.find((a) => a.id === cardId);
  db.yy_transactions.push(...txs.map((t) => ({ ...t, account_id: cardId })));
  let n = await runCardReminders('2026-12-12');
  ok(n === 0 && pushes.length === 0, '離截止日 8 天、設 3 天前 → 還不提醒');
  n = await runCardReminders('2026-12-17');
  ok(n === 1 && pushes[0].uid === 'U1' && /3 天後/.test(pushes[0].title) && /500/.test(pushes[0].body), '截止前 3 天、沒繳清 → 推播');
  n = await runCardReminders('2026-12-18');
  ok(n === 0 && pushes.length === 1, '同一期只推一次');
  card.due_day = 19; // 換一期的截止日來測繳清
  db.yy_transactions.push({ account_id: cardId, ...tx('2026-12-16', 'income', 500, '轉帳') });
  n = await runCardReminders('2026-12-17');
  ok(n === 0, '繳清了 → 不推播');

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
