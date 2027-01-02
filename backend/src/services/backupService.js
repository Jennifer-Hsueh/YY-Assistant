const zlib = require('zlib');
const supabase = require('../config/supabase');
const { sendEmail } = require('./emailService');

// 每週自動備份:把 YY手帳 所有資料表匯出成一個壓縮的 JSON,
// 存到 Supabase Storage 的私人 bucket「yy-backups」,保留最近 KEEP 份。
// 不備份:密碼重設 token、推播 token(都是暫時性資料,還原後也用不到)
const BUCKET = 'yy-backups';
const KEEP = 8;
// 順序 = 還原時寫入的順序(被參照的表在前)
const TABLES = [
  'yy_users', 'yy_ledgers', 'yy_ledger_members', 'yy_accounts', 'yy_categories', 'yy_transactions', 'yy_recurring_items',
  'yy_calendars', 'yy_events', 'yy_event_members', 'yy_calendar_members', 'yy_anniversaries', 'yy_anniversary_members', 'yy_budgets', 'yy_moods', 'yy_notes', 'yy_announcements',
  'yy_posts', 'yy_post_comments', 'yy_post_reactions', 'yy_post_reports',
  'yy_payments', 'yy_plan_notices', 'yy_bug_reports', 'yy_moderation_actions', 'yy_settings',
  'yy_friendships', 'yy_user_blocks', 'yy_user_reports', 'yy_active_days',
  'yy_event_templates', // batch187
  'yy_beaver', 'yy_beaver_log', // batch189:小河狸(樹枝／棉花糖／棒棒糖)與小帳本
];
// 後來才新增的表:資料庫還沒建立時略過,不讓整份備份失敗
const OPTIONAL = new Set(['yy_payments', 'yy_plan_notices', 'yy_bug_reports', 'yy_moderation_actions', 'yy_settings', 'yy_ledgers', 'yy_ledger_members', 'yy_event_members', 'yy_anniversaries', 'yy_anniversary_members', 'yy_friendships', 'yy_user_blocks', 'yy_user_reports', 'yy_active_days', 'yy_calendars', 'yy_calendar_members', 'yy_event_templates', 'yy_beaver', 'yy_beaver_log']);
const PAGE = 1000;

async function dumpTable(table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + PAGE - 1);
    if (error && OPTIONAL.has(table)) return null;
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

async function ensureBucket() {
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
  if (error && !/already exists/i.test(error.message)) throw error;
}

// 台灣時間的日期,例如 20261016
function stamp(d = new Date()) {
  return new Date(d.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
}

// 把目前所有資料表打包成一份備份內容
async function buildSnapshot(kind = 'full-backup') {
  const tables = {};
  const counts = {};
  for (const t of TABLES) {
    const rows = await dumpTable(t);
    if (rows === null) continue;
    tables[t] = rows;
    counts[t] = rows.length;
  }
  return { app: 'YY手帳', kind, created_at: new Date().toISOString(), counts, tables };
}

async function runBackup() {
  const started = Date.now();
  const payload = await buildSnapshot();
  const { counts } = payload;
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload)));

  await ensureBucket();
  const path = `weekly/yy-backup-${stamp()}.json.gz`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, gz, { contentType: 'application/gzip', upsert: true });
  if (upErr) throw upErr;

  // 只保留最近 KEEP 份(檔名含日期,排序後刪掉最舊的)
  const { data: files, error: listErr } = await supabase.storage.from(BUCKET).list('weekly', { limit: 100 });
  if (listErr) throw listErr;
  const names = files.map((f) => f.name).filter((n) => n.startsWith('yy-backup-')).sort();
  const old = names.slice(0, Math.max(0, names.length - KEEP)).map((n) => `weekly/${n}`);
  if (old.length) {
    const { error: rmErr } = await supabase.storage.from(BUCKET).remove(old);
    if (rmErr) console.error('[backup] prune failed', rmErr);
  }

  const result = {
    path,
    size_kb: Math.round(gz.length / 1024),
    rows: Object.values(counts).reduce((a, b) => a + b, 0),
    kept: Math.min(names.length, KEEP),
    removed: old.length,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  };
  console.log('[backup] done', result);
  return { ...result, counts };
}

// 備份結果寄給開發者(BACKUP_EMAIL,沒設定時用 BUG_REPORT_EMAIL);寄信失敗不影響備份
async function notify(ok, info) {
  const to = process.env.BACKUP_EMAIL || process.env.BUG_REPORT_EMAIL;
  if (!to) return;
  const rows = ok
    ? Object.entries(info.counts).map(([t, n]) => `<tr><td>${t}</td><td style="text-align:right">${n}</td></tr>`).join('')
    : '';
  const html = ok
    ? `<div style="font-family:sans-serif"><p>每週備份完成:<b>${info.path}</b>(${info.size_kb} KB,共 ${info.rows} 筆,保留最近 ${info.kept} 份)</p><table>${rows}</table></div>`
    : `<div style="font-family:sans-serif"><p style="color:#b91c1c">每週備份失敗:${String(info).replace(/[<>&]/g, '')}</p><p>請到 Render 後端紀錄查看 [backup] 開頭的訊息。</p></div>`;
  // 順便附上 Supabase 用量;超過 70% 時主旨加上提醒
  let usageHtml = '';
  let usageTag = '';
  try {
    const U = require('../lib/usage');
    const u = await U.getUsage();
    if (!u.missing) {
      const line = (name, x) => `<li style="color:${x.level === 'danger' ? '#b91c1c' : x.level === 'warn' ? '#b45309' : 'inherit'}">${name}:${U.fmtMb(x.bytes)} / ${U.fmtMb(x.limit)}(${x.pct}%)</li>`;
      usageHtml = `<p>Supabase 用量:</p><ul>${line('資料庫', u.db)}${line('檔案(照片、備份)', u.storage)}</ul>`;
      if (u.level !== 'ok') usageTag = ` ⚠ 用量 ${Math.max(u.db.pct, u.storage.pct)}%`;
    }
  } catch (err) {
    console.error('[backup] usage failed', err.message);
  }
  try {
    await sendEmail({ to, subject: (ok ? `[YY手帳] 每週備份完成 ${stamp()}` : `[YY手帳] 每週備份失敗 ${stamp()}`) + usageTag, html: html + usageHtml });
  } catch (err) {
    console.error('[backup] notify email failed', err.message);
  }
}

module.exports = { runBackup, notify, buildSnapshot, ensureBucket, stamp, TABLES, BUCKET, KEEP };
