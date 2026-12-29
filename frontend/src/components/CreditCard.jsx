// batch184:信用卡帳戶 —— 新增/編輯的欄位、帳戶列表上的帳單摘要、點開的帳單明細
import { useState } from 'react';
import { Input } from './ui/input';

export const REMIND_OPTIONS = ['', '0', '1', '3', '5', '7'];

const fill = (s, map) => Object.entries(map).reduce((acc, [k, v]) => acc.replace(`{${k}}`, v), s);
const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
const money = (cur, n) => `${cur} ${Number(n).toLocaleString()}`;

// 帳戶類型 + 信用卡設定(結算日、繳款截止日、提醒)
export function CreditFields({ value, onChange, t, idPrefix }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const isCredit = value.kind === 'credit';
  return (
    <div className="space-y-2">
      <div className="flex rounded-md border border-border p-0.5 text-sm">
        {['normal', 'credit'].map((k) => (
          <button key={k} type="button" onClick={() => set('kind', k)}
            className={`flex-1 rounded px-2 py-1 ${value.kind === k ? 'bg-muted font-medium' : 'text-muted-foreground'}`}>
            {t(`cc_kind_${k}`)}
          </button>
        ))}
      </div>
      {isCredit && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1" htmlFor={`${idPrefix}-st`}>
              <span className="text-xs text-muted-foreground">{t('cc_statement_day')}</span>
              <Input id={`${idPrefix}-st`} type="number" inputMode="numeric" min={1} max={31} value={value.statement_day}
                onChange={(e) => set('statement_day', e.target.value)} />
            </label>
            <label className="space-y-1" htmlFor={`${idPrefix}-due`}>
              <span className="text-xs text-muted-foreground">{t('cc_due_day')}</span>
              <Input id={`${idPrefix}-due`} type="number" inputMode="numeric" min={1} max={31} value={value.due_day}
                onChange={(e) => set('due_day', e.target.value)} />
            </label>
          </div>
          <label className="flex items-center justify-between gap-2 text-sm" htmlFor={`${idPrefix}-remind`}>
            <span className="text-muted-foreground">{t('cc_remind')}</span>
            <select id={`${idPrefix}-remind`} value={value.remind_days} onChange={(e) => set('remind_days', e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm">
              {REMIND_OPTIONS.map((o) => (
                <option key={o || 'none'} value={o}>
                  {o === '' ? t('cc_remind_none') : o === '0' ? t('cc_remind_0') : fill(t('cc_remind_n'), { n: o })}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

const okDay = (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 31;
export const creditValid = (v) => v.kind !== 'credit' || (okDay(v.statement_day) && okDay(v.due_day));

// 送到後端的欄位:一般帳戶(而且原本也不是信用卡)不送,SQL 還沒跑時也能存
export function creditPayload(v, wasCredit = false) {
  if (v.kind !== 'credit' && !wasCredit) return {};
  if (v.kind !== 'credit') return { kind: 'normal' };
  return {
    kind: 'credit',
    statement_day: Number(v.statement_day),
    due_day: Number(v.due_day),
    remind_days: v.remind_days === '' ? null : Number(v.remind_days),
  };
}

export const creditForm = (acc) => ({
  kind: acc?.kind === 'credit' ? 'credit' : 'normal',
  statement_day: acc?.statement_day ? String(acc.statement_day) : '',
  due_day: acc?.due_day ? String(acc.due_day) : '',
  remind_days: acc?.remind_days == null ? '' : String(acc.remind_days),
});

// 截止日倒數/已繳清的小標
export function DueBadge({ s, t, className = '' }) {
  if (!s) return null;
  let text;
  let tone = 'text-muted-foreground';
  if (s.status === 'paid') { text = t('cc_status_paid'); tone = 'text-emerald-600'; }
  else if (s.status === 'none') text = t('cc_status_none');
  else if (s.status === 'overdue') { text = fill(t('cc_overdue'), { n: -s.daysLeft }); tone = 'text-red-500'; }
  else if (s.daysLeft === 0) { text = t('cc_due_today'); tone = 'text-red-500'; }
  else { text = fill(t('cc_days_left'), { n: s.daysLeft }); if (s.daysLeft <= 3) tone = 'text-amber-600'; }
  return <span className={`${tone} ${className}`}>{text}</span>;
}

// 帳戶列表上的一行摘要:本期帳單 + 倒數
export function CardSummaryLine({ acc, s, t, className = '' }) {
  if (!s) return null;
  const cur = acc.currency || 'TWD';
  return (
    <p className={`flex items-center gap-2 text-xs ${className}`}>
      {(s.status === 'unpaid' || s.status === 'overdue') && <span>{t('cc_remaining')} {money(cur, s.remaining)}</span>}
      {s.status === 'paid' && <span>{t('cc_bill')} {money(cur, s.bill)}</span>}
      <DueBadge s={s} t={t} />
    </p>
  );
}

// 點開的帳單明細
export function CreditCardDetail({ acc, s, t, onClose }) {
  const [open, setOpen] = useState(() => new Set([s?.periods?.[0]?.end, s?.periods?.[1]?.end]));
  if (!acc || !s) return null;
  const cur = acc.currency || 'TWD';
  const toggle = (k) => setOpen((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const itemAmount = (tx) => (tx.type === 'expense' ? Number(tx.amount) : -Number(tx.amount));
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/25 md:items-center" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-card p-4 shadow-xl md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{acc.name}</p>
            <p className="text-xs text-muted-foreground">{fill(t('cc_due_on'), { d: md(s.due) })} · <DueBadge s={s} t={t} /></p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('cancel')} className="rounded-full px-2 text-lg text-muted-foreground">×</button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-muted px-3 py-2">
            <p className="text-xs text-muted-foreground">{t('cc_bill')}（{fill(t('cc_period'), { a: md(s.start), b: md(s.closing) })}）</p>
            <p className="font-amount text-lg font-semibold">{money(cur, s.bill)}</p>
            {s.bill > 0 && (
              <p className="text-xs text-muted-foreground">
                {t('cc_paid')} {Number(s.paid).toLocaleString()}
                {s.status !== 'paid' && <> · {t('cc_remaining')} {Number(s.remaining).toLocaleString()}</>}
              </p>
            )}
          </div>
          <div className="rounded-lg bg-muted px-3 py-2">
            <p className="text-xs text-muted-foreground">{t('cc_unbilled')}</p>
            <p className="font-amount text-lg font-semibold">{money(cur, s.unbilled)}</p>
          </div>
        </div>
        {s.status !== 'paid' && s.bill > 0 && <p className="mb-3 text-xs text-muted-foreground">{t('cc_pay_hint')}</p>}

        <div className="divide-y divide-border rounded-lg border border-border">
          {s.periods.map((p) => (
            <div key={p.end}>
              <button type="button" onClick={() => toggle(p.end)} className="flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm">
                <span>
                  {fill(t('cc_period'), { a: md(p.start), b: md(p.end) })}
                  {p.open && <span className="text-xs text-muted-foreground">{t('cc_period_open')}</span>}
                </span>
                <span className="font-amount font-semibold">{money(cur, p.total)}</span>
              </button>
              {open.has(p.end) && (
                <div className="space-y-1 px-3 pb-2">
                  {p.items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t('cc_no_items')}</p>
                  ) : (
                    p.items.slice().sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1)).map((tx) => (
                      <div key={tx.id} className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate text-muted-foreground">
                          {md(new Date(Date.parse(tx.occurred_at) + 8 * 3600 * 1000).toISOString().slice(0, 10))}　{tx.note || tx.category}
                        </span>
                        <span className="shrink-0 font-amount">{itemAmount(tx) < 0 ? `${t('cc_refund')} ` : ''}{Math.abs(itemAmount(tx)).toLocaleString()}</span>
                      </div>
                    ))
                  )}
                  <div className="flex justify-between border-t border-border pt-1 text-xs font-medium">
                    <span>{t('cc_subtotal')}</span>
                    <span className="font-amount">{Number(p.total).toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
