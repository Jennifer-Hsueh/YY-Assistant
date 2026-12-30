// batch187:常用行程範本(所有方案都能用;每人最多 20 個)
const supabase = require('../config/supabase');
const { validRemind } = require('../lib/remind');

const MAX = 20;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLS = 'id, title, start_time, end_time, category, remind_before_minutes, note, created_at';

function fail(res, where, err, msg) {
  console.error(`[eventTemplateController.${where}]`, err);
  return res.status(500).json({ error: msg });
}

// 檢查並整理輸入;不合法回傳字串(錯誤訊息)
function clean(body) {
  const title = String(body.title || '').trim().slice(0, 60);
  if (!title) return '請輸入行程名稱';
  const t = (v) => (v == null || v === '' ? null : String(v));
  const start = t(body.start_time);
  const end = t(body.end_time);
  if (start && !TIME_RE.test(start)) return '時間格式不正確';
  if (end && !TIME_RE.test(end)) return '時間格式不正確';
  const remind = body.remind_before_minutes == null || body.remind_before_minutes === '' ? null : Number(body.remind_before_minutes);
  if (!validRemind(remind)) return '提醒設定不正確';
  const category = body.category ? String(body.category).trim().slice(0, 40) || null : null;
  const note = body.note ? String(body.note).slice(0, 500) : null;
  return { title, start_time: start, end_time: start ? end : null, category, remind_before_minutes: remind, note };
}

async function list(req, res) {
  try {
    const { data, error } = await supabase.from('yy_event_templates').select(COLS).eq('user_id', req.user.id).order('created_at', { ascending: true });
    if (error) throw error;
    return res.json({ templates: data || [] });
  } catch (err) {
    return fail(res, 'list', err, '讀取範本失敗');
  }
}

async function create(req, res) {
  try {
    const row = clean(req.body || {});
    if (typeof row === 'string') return res.status(400).json({ error: row });
    const { count, error: cErr } = await supabase.from('yy_event_templates').select('id', { count: 'exact', head: true }).eq('user_id', req.user.id);
    if (cErr) throw cErr;
    if ((count || 0) >= MAX) return res.status(400).json({ error: `最多 ${MAX} 個範本，請先刪掉不用的` });
    const { data, error } = await supabase.from('yy_event_templates').insert({ ...row, user_id: req.user.id }).select(COLS).single();
    if (error) throw error;
    return res.status(201).json({ template: data });
  } catch (err) {
    return fail(res, 'create', err, '存成範本失敗');
  }
}

async function remove(req, res) {
  try {
    const { error } = await supabase.from('yy_event_templates').delete().eq('id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    return res.status(204).send();
  } catch (err) {
    return fail(res, 'remove', err, '刪除範本失敗');
  }
}

module.exports = { list, create, remove, clean, MAX };
