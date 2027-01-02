const supabase = require('../config/supabase');
const beaver = require('../lib/beaver');
const { validRemind } = require('../lib/remind');

// 墨箋絮語:隨手記事(短便條),可打勾完成
const MAX_LEN = 2000;
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const cleanContent = (v) => (typeof v === 'string' ? v.trim().slice(0, MAX_LEN) : '');
// batch182:待辦期限與提醒(due_at 只有日期時存那天 00:00 並設 due_all_day)
const COLS = 'id, content, is_done, done_at, created_at, updated_at, due_at, due_all_day, remind_before_minutes';

// 從 body 取出期限與提醒;格式不對回 { error }
function duePatch(body) {
  const out = {};
  if (body?.due_at !== undefined) {
    if (body.due_at === null || body.due_at === '') {
      out.due_at = null;
      out.due_all_day = false;
      out.remind_before_minutes = null;
    } else {
      const d = new Date(body.due_at);
      if (typeof body.due_at !== 'string' || Number.isNaN(d.getTime())) return { error: 'Invalid due date' };
      out.due_at = d.toISOString();
      out.due_all_day = body.due_all_day === true;
    }
  }
  if (body?.remind_before_minutes !== undefined && out.due_at !== null) {
    if (!validRemind(body.remind_before_minutes)) return { error: 'Invalid reminder' };
    out.remind_before_minutes = body.remind_before_minutes;
  }
  if (Object.keys(out).length) out.reminder_sent_at = null; // 改了期限或提醒:重新提醒
  return { patch: out };
}

// GET /notes?status=open|done|all&q=關鍵字&from=YYYY-MM-DD&to=YYYY-MM-DD
async function listNotes(req, res) {
  try {
    const { status = 'all', q, from, to } = req.query;
    let query = supabase
      .from('yy_notes')
      .select(COLS)
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(500);
    if (status === 'open') query = query.eq('is_done', false);
    if (status === 'done') query = query.eq('is_done', true);
    if (typeof q === 'string' && q.trim()) {
      // 跳脫 LIKE 的萬用字元,關鍵字照字面比對
      const kw = q.trim().slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`);
      query = query.ilike('content', `%${kw}%`);
    }
    // 日期以台灣時間的整天計算
    if (isDate(from)) query = query.gte('created_at', new Date(`${from}T00:00:00+08:00`).toISOString());
    if (isDate(to)) query = query.lt('created_at', new Date(new Date(`${to}T00:00:00+08:00`).getTime() + 86400000).toISOString());
    const { data, error } = await query;
    if (error) throw error;
    return res.json({ notes: data });
  } catch (err) {
    console.error('[noteController.listNotes]', err);
    return res.status(500).json({ error: 'Failed to fetch notes' });
  }
}

// POST /notes { content, due_at?, due_all_day?, remind_before_minutes? }
async function createNote(req, res) {
  try {
    const content = cleanContent(req.body?.content);
    if (!content) return res.status(400).json({ error: 'Content is required' });
    const due = duePatch(req.body);
    if (due.error) return res.status(400).json({ error: due.error });
    if (due.patch.remind_before_minutes != null && !due.patch.due_at) return res.status(400).json({ error: 'Reminder needs a due date' });
    const { data, error } = await supabase
      .from('yy_notes')
      .insert({ user_id: req.user.id, content, ...due.patch })
      .select(COLS)
      .single();
    if (error) throw error;
    await beaver.award(req, 'treat', { reason: 'note' }); // 小河狸的棉花糖
    return res.status(201).json({ note: data });
  } catch (err) {
    console.error('[noteController.createNote]', err);
    return res.status(500).json({ error: 'Failed to create note' });
  }
}

// PUT /notes/:id { content?, is_done?, due_at?, due_all_day?, remind_before_minutes? }
async function updateNote(req, res) {
  try {
    const due = duePatch(req.body);
    if (due.error) return res.status(400).json({ error: due.error });
    const patch = { updated_at: new Date().toISOString(), ...due.patch };
    if (req.body?.content !== undefined) {
      const content = cleanContent(req.body.content);
      if (!content) return res.status(400).json({ error: 'Content is required' });
      patch.content = content;
    }
    if (req.body?.is_done !== undefined) {
      patch.is_done = req.body.is_done === true;
      patch.done_at = patch.is_done ? new Date().toISOString() : null;
    }
    const { data, error } = await supabase
      .from('yy_notes')
      .update(patch)
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select(COLS)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Note not found' });
    // batch189:待辦打勾完成 → 小河狸清掉一層蜘蛛網
    const swept = patch.is_done ? await beaver.todoDone(req) : false;
    return res.json({ note: data, ...(swept ? { swept: true } : {}) });
  } catch (err) {
    console.error('[noteController.updateNote]', err);
    return res.status(500).json({ error: 'Failed to update note' });
  }
}

// DELETE /notes/:id
async function deleteNote(req, res) {
  try {
    const { data, error } = await supabase
      .from('yy_notes')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select('id');
    if (error) throw error;
    if (!data || data.length === 0) return res.status(404).json({ error: 'Note not found' });
    return res.json({ ok: true });
  } catch (err) {
    console.error('[noteController.deleteNote]', err);
    return res.status(500).json({ error: 'Failed to delete note' });
  }
}

module.exports = { listNotes, createNote, updateNote, deleteNote };
