// batch184:信用卡帳單計算(前端 frontend/src/lib/creditCard.js 是同一份邏輯)
// 日期一律用台灣時間的 YYYY-MM-DD 字串比較
// 帳單期:上一個結算日的隔天 ~ 這個結算日(含);繳款截止日 = 結算日之後第一個「每月繳款日」
// 金額:支出算消費;非轉帳的收入算退款(扣掉);從別的帳戶轉進來 = 繳款;「餘額調整」不算

const TRANSFER = '轉帳';
const ADJUST = '餘額調整';

const pad = (n) => String(n).padStart(2, '0');
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1~12
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(Math.min(d, lastDay(y, m)))}`;
const parts = (s) => s.split('-').map(Number);
const addMonth = (y, m, k) => {
  const t = (y * 12 + (m - 1)) + k;
  return [Math.floor(t / 12), (t % 12) + 1];
};

// UTC 時間 → 台灣日期
function localDate(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

function dayDiff(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

const validDay = (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 31;

// 某天所屬帳單期的結算日(那天或之後最近的結算日)
function closingFor(date, S) {
  const [y, m, d] = parts(date);
  const thisMonth = ymd(y, m, S);
  if (date <= thisMonth) return thisMonth;
  const [ny, nm] = addMonth(y, m, 1);
  return ymd(ny, nm, S);
}

// 那天或之前最近的結算日
function closingOnOrBefore(date, S) {
  const [y, m] = parts(date);
  const thisMonth = ymd(y, m, S);
  if (thisMonth <= date) return thisMonth;
  const [py, pm] = addMonth(y, m, -1);
  return ymd(py, pm, S);
}

function prevClosing(closing, S) {
  const [y, m] = parts(closing);
  const [py, pm] = addMonth(y, m, -1);
  return ymd(py, pm, S);
}

// 結算日之後第一個繳款日
function dueFor(closing, D) {
  const [y, m] = parts(closing);
  const same = ymd(y, m, D);
  if (same > closing) return same;
  const [ny, nm] = addMonth(y, m, 1);
  return ymd(ny, nm, D);
}

function classify(tx) {
  const amt = Number(tx.amount) || 0;
  if (tx.category === ADJUST) return { kind: 'skip', amt: 0 };
  if (tx.type === 'income' && tx.category === TRANSFER) return { kind: 'pay', amt };
  if (tx.type === 'expense') return { kind: 'spend', amt };
  return { kind: 'spend', amt: -amt }; // 退款
}

const round2 = (n) => Math.round(n * 100) / 100;

// account: { statement_day, due_day }  txs: 這張卡的交易  today: YYYY-MM-DD
function summarize(account, txs, today, periodsBack = 6) {
  const S = Number(account.statement_day);
  const D = Number(account.due_day);
  if (!validDay(S) || !validDay(D)) return null;
  const closing = closingOnOrBefore(today, S); // 本期帳單的結算日
  const prev = prevClosing(closing, S);
  const due = dueFor(closing, D);

  let bill = 0;
  let paid = 0;
  let unbilled = 0;
  const byPeriod = new Map();
  for (const tx of txs || []) {
    const d = localDate(tx.occurred_at);
    if (!d) continue;
    const c = classify(tx);
    if (c.kind === 'skip') continue;
    if (c.kind === 'pay') {
      if (d > closing) paid += c.amt; // 結算日之後的繳款算這期
      continue;
    }
    if (d > closing) unbilled += c.amt;
    else if (d > prev) bill += c.amt;
    const end = closingFor(d, S);
    if (!byPeriod.has(end)) byPeriod.set(end, { end, total: 0, items: [] });
    const p = byPeriod.get(end);
    p.total += c.amt;
    p.items.push(tx);
  }

  // 依帳單期分組:未出帳那期 + 最近幾期(沒有消費的期也列出,方便對帳)
  const periods = [];
  let end = closingFor(today, S);
  for (let i = 0; i <= periodsBack; i += 1) {
    const p = byPeriod.get(end) || { end, total: 0, items: [] };
    const start = (() => {
      const pc = prevClosing(end, S);
      return new Date(Date.parse(`${pc}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    })();
    periods.push({ ...p, total: round2(p.total), start, due: dueFor(end, D), open: end > closing });
    end = prevClosing(end, S);
  }

  bill = round2(bill);
  paid = round2(paid);
  const remaining = round2(Math.max(0, bill - paid));
  const daysLeft = dayDiff(today, due);
  let status;
  if (bill <= 0) status = 'none';
  else if (remaining <= 0) status = 'paid';
  else if (daysLeft < 0) status = 'overdue';
  else status = 'unpaid';
  const start = new Date(Date.parse(`${prev}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return { closing, start, due, daysLeft, bill, paid, remaining, unbilled: round2(unbilled), status, periods };
}

module.exports = { summarize, localDate, closingFor, closingOnOrBefore, dueFor, validDay, dayDiff };
