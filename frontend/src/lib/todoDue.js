import { ymd } from './recurrence';

// batch182:待辦期限
// 只有日期 → 存那天 00:00(due_all_day = true);有時間 → 存那個時間
export function dueIso(date, time) {
  if (!date) return null;
  return new Date(`${date}T${time || '00:00'}:00`).toISOString();
}

// 資料 → 表單的日期、時間
export function dueFields(note) {
  if (!note?.due_at) return { due_date: '', due_time: '' };
  const d = new Date(note.due_at);
  const pad = (n) => String(n).padStart(2, '0');
  return { due_date: ymd(d), due_time: note.due_all_day ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

// 到期狀態:overdue 逾期、today 今天到期、soon 三天內、later 之後、null 沒有期限或已完成
export function dueStatus(note, now = new Date()) {
  if (!note?.due_at || note.is_done) return null;
  const d = new Date(note.due_at);
  const end = note.due_all_day ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : d;
  if (end <= now) return 'overdue';
  if (ymd(d) === ymd(now)) return 'today';
  return d - now < 3 * 86400000 ? 'soon' : 'later';
}

// 顯示用:12/24 或 12/24 15:00
export function dueText(note) {
  if (!note?.due_at) return '';
  const { due_date, due_time } = dueFields(note);
  const [, m, d] = due_date.split('-');
  return `${Number(m)}/${Number(d)}${due_time ? ` ${due_time}` : ''}`;
}

// 排序:未完成在前;未完成裡逾期與快到期的在前(依期限),沒期限的依建立時間新到舊;已完成依建立時間
export function sortTodos(list) {
  return list.slice().sort((a, b) => {
    if (a.is_done !== b.is_done) return a.is_done ? 1 : -1;
    if (!a.is_done) {
      if (a.due_at && b.due_at) return a.due_at.localeCompare(b.due_at);
      if (a.due_at) return -1;
      if (b.due_at) return 1;
    }
    return b.created_at.localeCompare(a.created_at);
  });
}

export const DUE_STYLE = {
  overdue: 'bg-destructive/10 text-destructive',
  today: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  soon: 'bg-muted text-foreground',
  later: 'bg-muted text-muted-foreground',
};
