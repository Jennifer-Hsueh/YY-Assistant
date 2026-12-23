// 行程提醒選項(分鐘);有時間的行程用 TIMED,全天行程用 ALL_DAY(-480 = 當天 08:00、960 = 前一天 08:00)
export const REMIND_TIMED = ['none', '0', '10', '30', '60', '1440'];
export const REMIND_ALL_DAY = ['none', '-480', '960'];

// 切換「有沒有填時間」時,把提醒換成另一組裡最接近的選項
export function normalizeRemind(remind, hasTime) {
  if (remind === 'none') return 'none';
  if (hasTime) return remind === '960' ? '1440' : remind === '-480' ? '0' : remind;
  return remind === '1440' ? '960' : REMIND_ALL_DAY.includes(remind) ? remind : '-480';
}

// batch182:新增、編輯、快速新增、待辦都用這一組選項與文字(同一張對照表)
// 舊資料的提醒分鐘數不在選項裡時(例如 15、120),照原值多列一個選項,打開編輯不會變成空白、存檔也不會被改掉
export function remindChoices(hasTime, current) {
  const base = hasTime ? REMIND_TIMED : REMIND_ALL_DAY;
  const cur = normalizeRemind(current ?? 'none', hasTime);
  return base.includes(cur) || !/^-?\d+$/.test(cur) ? base : [...base, cur].sort((a, b) => (a === 'none' ? -1 : b === 'none' ? 1 : Number(a) - Number(b)));
}

export function remindLabel(v, t) {
  const key = `cal_remind_${String(v).replace('-', 'm')}`;
  const txt = t(key);
  if (txt !== key) return txt;
  const n = Number(v);
  if (n > 0 && n % 60 === 0) return t('remind_custom_hr').replace('{n}', n / 60);
  return t('remind_custom_min').replace('{n}', n);
}

// 資料庫的分鐘數 → 表單的值
export const remindFromMinutes = (m) => (m == null ? 'none' : String(m));

export const remindMinutes = (remind, hasTime) => {
  const r = normalizeRemind(remind, hasTime);
  return r === 'none' ? null : Number(r);
};

// 結束:可只填結束時間(同一天),或填結束日期(跨日)
export function endAtIso({ date, time, end_date: ed, end_time }) {
  const end_date = ed && ed > date ? ed : ''; // 和開始同一天(或更早)= 不跨日
  if (!end_date && !end_time) return null;
  return new Date(`${end_date || date}T${end_time || (end_date ? '23:59' : time || '00:00')}:00`).toISOString();
}
