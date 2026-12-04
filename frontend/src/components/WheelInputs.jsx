import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Input } from './ui/input';
import { useLanguage } from '../context/LanguageContext';

// 日期、時間的上下滑動滾輪(batch160)
// 手機(手指操作):點欄位從下方跳出滾輪,上下滑動選擇,按「完成」才帶入;有「今天/現在」可以一鍵跳回
// 電腦:照原本的方式輸入(不顯示滾輪)
const coarse = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
export const useTouch = () => useState(coarse)[0];

const ROW = 40; // 每一格高度
const VISIBLE = 5; // 看得到 5 格,中間那格是選中的
const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const Y_MIN = 1920;
const Y_MAX = 2100;

// 一欄滾輪:items = [{ v, label }];捲動停下來時回報中間那格
function Column({ items, value, onChange, label, wide }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const idx = Math.max(0, items.findIndex((it) => it.v === value));
  // 打開、或外部改了值(例如按「今天」、月份變了天數)時捲到那一格
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.scrollTop - idx * ROW) > 2) el.scrollTop = idx * ROW;
  }, [idx, items.length]);
  function onScroll() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / ROW)));
      if (items[i] && items[i].v !== value) onChange(items[i].v);
    }, 90);
  }
  return (
    <div className={`relative ${wide ? 'flex-[1.4]' : 'flex-1'}`}>
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const n = items[Math.min(items.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)))];
          if (n) onChange(n.v);
        }}
        className="wheel-col overflow-y-scroll overscroll-contain"
        style={{ height: ROW * VISIBLE, scrollSnapType: 'y mandatory', paddingTop: ROW * 2, paddingBottom: ROW * 2 }}
      >
        {items.map((it, i) => (
          <div key={it.v} role="option" aria-selected={i === idx}
            onClick={() => onChange(it.v)}
            className={`flex items-center justify-center font-amount tabular-nums transition-colors ${i === idx ? 'text-lg font-semibold text-foreground' : 'text-base text-muted-foreground/70'}`}
            style={{ height: ROW, scrollSnapAlign: 'center' }}>
            {it.label}
          </div>
        ))}
      </div>
    </div>
  );
}

// 下方跳出的面板
function Sheet({ title, children, onNow, nowLabel, onClear, onCancel, onDone }) {
  const { t } = useLanguage();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/25"
      onClick={(e) => { e.stopPropagation(); onCancel(); }}
      onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
      <div role="dialog" aria-label={title}
        className="w-full max-w-sm rounded-t-2xl border border-border bg-background p-3 shadow-2xl"
        style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between px-1 text-sm">
          <span className="font-medium">{title}</span>
          {onClear && <button type="button" onClick={onClear} className="text-xs text-muted-foreground hover:text-foreground">{t('wheel_clear')}</button>}
        </div>
        <div className="relative">
          {/* 中間選中那一格的底色與上下漸淡 */}
          <div className="pointer-events-none absolute inset-x-0 rounded-lg bg-muted/60" style={{ top: ROW * 2, height: ROW }} />
          <div className="wheel-fade pointer-events-none absolute inset-0 z-[1]" />
          <div className="relative flex">{children}</div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={onNow} className="h-11 rounded-xl border border-border text-sm hover:bg-muted">{nowLabel}</button>
          <button type="button" onClick={onCancel} className="h-11 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted">{t('cancel')}</button>
          <button type="button" onClick={onDone} className="h-11 rounded-xl bg-primary text-sm font-medium text-primary-foreground hover:opacity-90">{t('wheel_done')}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// 欄位外觀(手機):像輸入框的按鈕,點了打開滾輪;隱藏的 input 讓表單的「必填」檢查照常運作
function FieldButton({ text, placeholder, onOpen, required, value, disabled, className = '' }) {
  return (
    <span className={`relative flex min-w-0 ${className}`}>
      <button type="button" disabled={disabled} onClick={onOpen}
        className="flex h-9 w-full min-w-0 items-center rounded-md border border-input bg-background px-3 text-left text-sm shadow-sm disabled:cursor-not-allowed disabled:opacity-50">
        <span className={`truncate font-amount ${text ? '' : 'text-muted-foreground'}`}>{text || placeholder}</span>
      </button>
      {required && <input tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}} className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />}
    </span>
  );
}

const WEEK = { zh: '日一二三四五六', ja: '日月火水木金土' };
const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dateText(v, noYear, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  if (!m) return '';
  if (noYear) return `${m[2]}/${m[3]}`;
  const wd = new Date(+m[1], +m[2] - 1, +m[3]).getDay();
  const w = lang === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][wd] : (WEEK[lang] || WEEK.zh)[wd];
  return `${m[1]}/${m[2]}/${m[3]}（${w}）`;
}

// 日期滾輪:value / onChange 都是 'YYYY-MM-DD';noYear = 只選月日(年固定 2000,同 DigitDateInput)
export function WheelDate({ value, onChange, min, max, required, noYear, disabled, className, placeholder }) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(null);
  const today = new Date();
  function start() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    setSel(m ? { y: +m[1], m: +m[2], d: +m[3] } : { y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() });
    setOpen(true);
  }
  const set = (patch) => setSel((s) => { const n = { ...s, ...patch }; return { ...n, d: Math.min(n.d, daysIn(noYear ? 2000 : n.y, n.m)) }; });
  function done() {
    let v = `${noYear ? 2000 : sel.y}-${pad(sel.m)}-${pad(sel.d)}`;
    if (min && v < min) v = min;
    if (max && v > max) v = max;
    onChange(v);
    setOpen(false);
  }
  const yLo = Math.min(Y_MIN, min ? +min.slice(0, 4) : Y_MIN);
  const yHi = Math.max(Y_MAX, max ? +max.slice(0, 4) : Y_MAX);
  const L = language === 'en' ? { y: (n) => `${n}`, m: (n) => MON_EN[n - 1], d: (n) => `${n}` } : { y: (n) => `${n}年`, m: (n) => `${n}月`, d: (n) => `${n}日` };
  return (
    <>
      <FieldButton text={dateText(value, noYear, language)} placeholder={placeholder || (noYear ? 'mm/dd' : 'yyyy/mm/dd')} onOpen={start}
        required={required} value={value} disabled={disabled} className={className} />
      {open && sel && (
        <Sheet title={noYear ? t('wheel_month_day') : t('wheel_date')} nowLabel={t('wheel_today')}
          onNow={() => setSel({ y: today.getFullYear(), m: today.getMonth() + 1, d: today.getDate() })}
          onClear={!required && value ? () => { onChange(''); setOpen(false); } : null}
          onCancel={() => setOpen(false)} onDone={done}>
          {!noYear && <Column wide label={t('wheel_year')} value={sel.y} onChange={(y) => set({ y })}
            items={Array.from({ length: yHi - yLo + 1 }, (_, i) => ({ v: yLo + i, label: L.y(yLo + i) }))} />}
          <Column label={t('wheel_month')} value={sel.m} onChange={(m) => set({ m })}
            items={Array.from({ length: 12 }, (_, i) => ({ v: i + 1, label: L.m(i + 1) }))} />
          <Column label={t('wheel_day')} value={sel.d} onChange={(d) => set({ d })}
            items={Array.from({ length: daysIn(noYear ? 2000 : sel.y, sel.m) }, (_, i) => ({ v: i + 1, label: L.d(i + 1) }))} />
        </Sheet>
      )}
    </>
  );
}

// 時間滾輪:value / onChange 都是 'HH:MM',分鐘每 1 分一格
export function WheelTime({ value, onChange, required, disabled, className }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(null);
  function start() {
    const m = /^(\d{2}):(\d{2})/.exec(value || '');
    const now = new Date();
    setSel(m ? { h: +m[1], mi: +m[2] } : { h: now.getHours(), mi: now.getMinutes() });
    setOpen(true);
  }
  return (
    <>
      <FieldButton text={/^\d{2}:\d{2}/.test(value || '') ? value.slice(0, 5) : ''} placeholder="--:--" onOpen={start}
        required={required} value={value} disabled={disabled} className={className} />
      {open && sel && (
        <Sheet title={t('wheel_time')} nowLabel={t('wheel_now')}
          onNow={() => { const n = new Date(); setSel({ h: n.getHours(), mi: n.getMinutes() }); }}
          onClear={!required && value ? () => { onChange(''); setOpen(false); } : null}
          onCancel={() => setOpen(false)} onDone={() => { onChange(`${pad(sel.h)}:${pad(sel.mi)}`); setOpen(false); }}>
          <Column label={t('wheel_hour')} value={sel.h} onChange={(h) => setSel((s) => ({ ...s, h }))}
            items={Array.from({ length: 24 }, (_, i) => ({ v: i, label: pad(i) }))} />
          <div className="flex items-center text-lg font-semibold">:</div>
          <Column label={t('wheel_minute')} value={sel.mi} onChange={(mi) => setSel((s) => ({ ...s, mi }))}
            items={Array.from({ length: 60 }, (_, i) => ({ v: i, label: pad(i) }))} />
        </Sheet>
      )}
    </>
  );
}

// 取代 <Input type="date">:手機用滾輪、電腦照舊
export function DateInput({ value, onChange, min, max, required, disabled, className, ...rest }) {
  const touch = useTouch();
  if (touch) return <WheelDate value={value} onChange={onChange} min={min} max={max} required={required} disabled={disabled} className={className} />;
  return <Input type="date" value={value} min={min} max={max} required={required} disabled={disabled} className={className} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

// 取代 <Input type="time">
export function TimeInput({ value, onChange, required, disabled, className, ...rest }) {
  const touch = useTouch();
  if (touch) return <WheelTime value={value} onChange={onChange} required={required} disabled={disabled} className={className} />;
  return <Input type="time" value={value} required={required} disabled={disabled} className={className} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export { ymdOf };
