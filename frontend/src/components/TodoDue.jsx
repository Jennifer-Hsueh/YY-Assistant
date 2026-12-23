import { X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DateInput, TimeInput } from './WheelInputs';
import RemindSelect from './RemindSelect';
import { dueStatus, dueText, DUE_STYLE, dueIso } from '../lib/todoDue';
import { remindMinutes } from '../lib/eventRemind';

// batch182:待辦的期限與提醒欄位(新增、編輯、一句話助理共用)
// value = { due_date, due_time, remind }
export function TodoDueFields({ value, onChange }) {
  const { t } = useLanguage();
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="w-9 shrink-0 text-xs text-muted-foreground">{t('todo_due')}</span>
        <DateInput value={value.due_date} onChange={(v) => set({ due_date: v })} className="min-w-0 flex-1" />
        <TimeInput value={value.due_time} onChange={(v) => set({ due_time: v })} className="w-28" />
        {value.due_date && (
          <button type="button" aria-label={t('todo_due_clear')} title={t('todo_due_clear')} onClick={() => set({ due_date: '', due_time: '', remind: 'none' })}
            className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        )}
      </div>
      {value.due_date && (
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">🔔 {t('cal_remind')}</span>
          <RemindSelect value={value.remind} hasTime={!!value.due_time} onChange={(v) => set({ remind: v })} />
        </div>
      )}
    </div>
  );
}

// 表單 → API 的欄位
export const todoDuePayload = ({ due_date, due_time, remind }) => ({
  due_at: dueIso(due_date, due_time),
  due_all_day: !!due_date && !due_time,
  remind_before_minutes: due_date ? remindMinutes(remind || 'none', !!due_time) : null,
});

// 列表上的到期標籤
export function DueBadge({ note, className = '' }) {
  const { t } = useLanguage();
  const st = dueStatus(note);
  if (!note?.due_at) return null;
  const label = st === 'overdue' ? t('todo_overdue') : st === 'today' ? t('todo_due_today') : t('todo_due_on');
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] leading-none ${note.is_done ? 'bg-muted text-muted-foreground' : DUE_STYLE[st] || ''} ${className}`}>
      {note.remind_before_minutes != null && !note.is_done && '🔔'}{label} {dueText(note)}
    </span>
  );
}
