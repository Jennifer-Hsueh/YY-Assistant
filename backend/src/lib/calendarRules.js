// batch187:共用行事曆的「有效成員」規則
// - 有效成員 = 方案有行事曆功能、帳號沒停用、7 天內上線過
// - 只要還有有效成員,沒有行事曆方案的成員也能新增/修改/刪除裡面的行程
// - 有行事曆功能的成員都 5 天沒上線(或沒有人有行事曆功能)→ 推播提醒全部成員
// - 提醒後 2 天仍沒有有效成員 → 解除共用(frozen_at):只能看,不會自動恢復
// - 只有一個人的行事曆(沒有其他已加入的成員)不算共用,不會解除
const supabase = require('../config/supabase');
const { computeEntitlements, has } = require('./entitlements');
const { withBeta } = require('./beta');

const DAY = 24 * 60 * 60 * 1000;
const ACTIVE_DAYS = 7;
const WARN_DAYS = 5;
const FREEZE_AFTER_WARN_MS = 36 * 60 * 60 * 1000; // 每天排程一次:提醒後第 2 次排程才解除(至少提前 1.5 天通知)
const USER_COLS = 'id, role, plan, plan_expires_at, addon_community, basic_choice, basic_choice_changed_at, trial_ends_at, created_at, last_active_at, is_disabled';

const hasCalendar = (u) => !!u && !u.is_disabled && has(withBeta(computeEntitlements(u)), 'calendar');

// 純計算(方便測試):users = 這本行事曆建立者+已加入成員的資料
function evaluate(users, now = new Date()) {
  const t = now.getTime();
  const withCal = users.filter(hasCalendar);
  const lastAt = withCal.reduce((m, u) => Math.max(m, u.last_active_at ? Date.parse(u.last_active_at) : 0), 0);
  const days = lastAt ? (t - lastAt) / DAY : Infinity;
  const valid = withCal.filter((u) => u.last_active_at && t - Date.parse(u.last_active_at) < ACTIVE_DAYS * DAY).map((u) => u.id);
  return { valid, days, shared: users.length >= 2 };
}

// 每天排程用:這本要做什麼 none / clear(取消提醒狀態)/ warn / freeze
function decide(cal, users, now = new Date()) {
  if (cal.frozen_at) return 'none';
  const ev = evaluate(users, now);
  if (!ev.shared || ev.days < WARN_DAYS) return cal.warned_at ? 'clear' : 'none';
  if (!cal.warned_at) return 'warn';
  if (!ev.valid.length && now.getTime() - Date.parse(cal.warned_at) >= FREEZE_AFTER_WARN_MS) return 'freeze';
  return 'none';
}

async function usersOf(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('yy_users').select(USER_COLS).in('id', ids);
  if (error) throw error;
  return data || [];
}

// 這位使用者能不能改這本行事曆裡的行程:{ ok, code }
// userHasCal:這位使用者自己的方案有沒有行事曆功能
async function canWrite(cal, userHasCal, memberIds) {
  if (cal.frozen_at) return { ok: false, code: 'CALENDAR_FROZEN' };
  if (userHasCal) return { ok: true };
  const { valid } = evaluate(await usersOf(memberIds));
  return valid.length ? { ok: true } : { ok: false, code: 'PLAN_REQUIRED' };
}

module.exports = { ACTIVE_DAYS, WARN_DAYS, FREEZE_AFTER_WARN_MS, hasCalendar, evaluate, decide, usersOf, canWrite };
