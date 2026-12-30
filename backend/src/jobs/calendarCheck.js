// batch187:每天檢查共用行事曆的有效成員(跟 /cron/recurring 一起跑)
const supabase = require('../config/supabase');
const R = require('../lib/calendarRules');
const { sendPushToUser } = require('../services/fcmService');

const push = (ids, title, body) => Promise.all(ids.map((id) => sendPushToUser(id, { title, body, data: { url: '/calendar' } }).catch(() => {})));

async function runCalendarCheck(now = new Date()) {
  // 早上 8 點以前不跑(伺服器半夜重開時不吵人)
  if (Number(new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(11, 13)) < 8) return { skipped: 'too early' };
  const { data: cals, error } = await supabase.from('yy_calendars').select('*').is('frozen_at', null);
  if (error) throw error;
  const out = { checked: 0, warned: 0, frozen: 0, cleared: 0 };
  for (const cal of cals || []) {
    out.checked += 1;
    const { data: ms, error: mErr } = await supabase.from('yy_calendar_members').select('user_id').eq('calendar_id', cal.id).eq('status', 'active');
    if (mErr) throw mErr;
    const ids = [cal.user_id, ...(ms || []).map((m) => m.user_id)];
    const action = R.decide(cal, await R.usersOf(ids), now);
    if (action === 'clear') {
      const { error: e } = await supabase.from('yy_calendars').update({ warned_at: null }).eq('id', cal.id);
      if (e) throw e;
      out.cleared += 1;
    } else if (action === 'warn') {
      const { error: e } = await supabase.from('yy_calendars').update({ warned_at: now.toISOString() }).eq('id', cal.id);
      if (e) throw e;
      await push(ids, `${cal.name} 📅`, `有行事曆功能的成員已經 ${R.WARN_DAYS} 天沒上線了，再 2 天沒有人上線，「${cal.name}」就會解除共用、變成只能看。`);
      out.warned += 1;
    } else if (action === 'freeze') {
      const { error: e } = await supabase.from('yy_calendars').update({ frozen_at: now.toISOString() }).eq('id', cal.id);
      if (e) throw e;
      // 還沒回覆的邀請一併取消(行程都保留)
      const { error: e2 } = await supabase.from('yy_calendar_members').delete().eq('calendar_id', cal.id).eq('status', 'invited');
      if (e2) throw e2;
      await push(ids, `${cal.name} 📅`, `「${cal.name}」已解除共用，裡面的行程只能查看。想繼續一起用，請重新建立一本共用行事曆再邀請大家。`);
      out.frozen += 1;
    }
  }
  return out;
}

module.exports = { runCalendarCheck };
