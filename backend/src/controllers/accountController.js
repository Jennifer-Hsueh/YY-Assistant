const supabase = require('../config/supabase');
const NB = require('../lib/negativeBalance');

const isHexColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
// 銀行名稱:選填,自由輸入(前端提供常見銀行與自己用過的名稱當建議),最多 40 字
const cleanBank = (v) => { const s = String(v ?? '').trim().slice(0, 40); return s || null; };

// batch184:信用卡帳戶的結算日、繳款截止日(1~31)、截止前幾天提醒(0~15,不填 = 不提醒)
const dayOrNull = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
function creditFields(body, partial) {
  const out = {};
  if (body.kind !== undefined) {
    if (!['normal', 'credit'].includes(body.kind)) return { error: 'Invalid kind' };
    out.kind = body.kind;
  }
  for (const k of ['statement_day', 'due_day']) {
    if (body[k] === undefined) continue;
    const v = dayOrNull(body[k]);
    if (v !== null && !(Number.isInteger(v) && v >= 1 && v <= 31)) return { error: '結算日、繳款截止日要填 1~31' };
    out[k] = v;
  }
  if (body.remind_days !== undefined) {
    const v = dayOrNull(body.remind_days);
    if (v !== null && !(Number.isInteger(v) && v >= 0 && v <= 15)) return { error: '提醒天數要填 0~15' };
    out.remind_days = v;
  }
  if (!partial && out.kind === 'credit' && (out.statement_day == null || out.due_day == null)) {
    return { error: '信用卡要填每月結算日和繳款截止日' };
  }
  return { fields: out };
}

async function listAccounts(req, res) {
  try {
    const base = () => supabase.from('yy_accounts').select('*').eq('ledger_id', req.ledger.id);
    let { data, error } = await base()
      .order('bank', { ascending: true, nullsFirst: false })
      .order('name', { ascending: true });
    // 資料庫還沒加 bank 欄位(SQL 漏跑)時改用名稱排序,不讓帳戶整個讀不到
    if (error && error.code === '42703') {
      console.error('[accountController.listAccounts] 缺少 yy_accounts.bank 欄位,請在 Supabase 執行 SQL');
      ({ data, error } = await base().order('name', { ascending: true }));
    }
    if (error) throw error;
    return res.json({ accounts: data });
  } catch (err) {
    console.error('[accountController.listAccounts]', err);
    return res.status(500).json({ error: 'Failed to fetch accounts' });
  }
}

async function createAccount(req, res) {
  try {
    const { name, balance, currency, color, bank } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    if (color != null && !isHexColor(color)) return res.status(400).json({ error: 'Invalid color' });
    const allowNegative = !!req.body.allow_negative;
    if (!allowNegative && Number(balance) < 0) {
      return res.status(400).json({ error: '期初餘額不能是負數（信用卡等帳戶請勾選「允許負數」）', code: 'NEGATIVE_BALANCE' });
    }

    const cc = creditFields(req.body, false);
    if (cc.error) return res.status(400).json({ error: cc.error });
    const row = { user_id: req.user.id, ledger_id: req.ledger.id, name, balance: balance || 0, currency: currency || 'TWD', color: color || null, bank: cleanBank(bank) };
    if (allowNegative) row.allow_negative = true; // 沒勾就不送這個欄位(SQL 還沒跑時也能新增帳戶)
    if (cc.fields.kind === 'credit') Object.assign(row, cc.fields); // 一般帳戶不送信用卡欄位(SQL 還沒跑時也能新增)
    const { data, error } = await supabase
      .from('yy_accounts')
      .insert(row)
      .select()
      .single();
    if (error) throw error;
    return res.status(201).json({ account: data });
  } catch (err) {
    console.error('[accountController.createAccount]', err);
    return res.status(500).json({ error: 'Failed to create account' });
  }
}

async function updateAccount(req, res) {
  try {
    const { id } = req.params;
    const { name, balance, currency, color, bank } = req.body;
    if (color != null && !isHexColor(color)) return res.status(400).json({ error: 'Invalid color' });

    const { data: existing, error: fetchErr } = await supabase
      .from('yy_accounts')
      .select('id, ledger_id')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existing || existing.ledger_id !== req.ledger.id) {
      return res.status(404).json({ error: 'Account not found' });
    }
    const cc = creditFields(req.body, true);
    if (cc.error) return res.status(400).json({ error: cc.error });
    if (cc.fields.kind === 'credit' && (req.body.statement_day == null || req.body.due_day == null)) {
      return res.status(400).json({ error: '信用卡要填每月結算日和繳款截止日' });
    }

    const updates = { ...cc.fields };
    if (name !== undefined) updates.name = name;
    if (balance !== undefined) updates.balance = balance;
    if (currency !== undefined) updates.currency = currency;
    if (color !== undefined) updates.color = color;
    if (bank !== undefined) updates.bank = cleanBank(bank);
    if (req.body.allow_negative !== undefined) updates.allow_negative = !!req.body.allow_negative;
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Nothing to update' });
    }

    const { data, error } = await supabase
      .from('yy_accounts')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return res.json({ account: data });
  } catch (err) {
    console.error('[accountController.updateAccount]', err);
    return res.status(500).json({ error: 'Failed to update account' });
  }
}

async function deleteAccount(req, res) {
  try {
    const { id } = req.params;
    const { data: existing, error: fetchErr } = await supabase
      .from('yy_accounts')
      .select('id, ledger_id')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existing || existing.ledger_id !== req.ledger.id) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const { error } = await supabase.from('yy_accounts').delete().eq('id', id);
    if (error) throw error;
    return res.json({ message: 'Account deleted' });
  } catch (err) {
    console.error('[accountController.deleteAccount]', err);
    return res.status(500).json({ error: 'Failed to delete account' });
  }
}

// Transfer between two accounts. If they use different currencies, the
// caller must supply exchange_rate (destination currency units per 1 unit
// of source currency) — we don't call any live FX rate API, the user
// enters the rate manually. `amount` is always expressed in the source
// (from) account's currency; the destination account is credited
// amount * exchange_rate.
async function transferBetweenAccounts(req, res) {
  try {
    const { from_account_id, to_account_id, amount, exchange_rate, occurred_at } = req.body;
    if (!from_account_id || !to_account_id || !amount || amount <= 0) {
      return res.status(400).json({ error: 'from_account_id, to_account_id and a positive amount are required' });
    }
    if (from_account_id === to_account_id) {
      return res.status(400).json({ error: 'from_account_id and to_account_id must differ' });
    }

    const { data: accounts, error } = await supabase
      .from('yy_accounts')
      .select('id, name, balance, ledger_id, currency')
      .in('id', [from_account_id, to_account_id]);
    if (error) throw error;

    const from = accounts.find((a) => a.id === from_account_id);
    const to = accounts.find((a) => a.id === to_account_id);
    if (!from || !to || from.ledger_id !== req.ledger.id || to.ledger_id !== req.ledger.id) {
      return res.status(404).json({ error: 'One or both accounts were not found' });
    }

    const differentCurrency = from.currency !== to.currency;
    const rate = differentCurrency ? Number(exchange_rate) : 1;
    if (differentCurrency && (!rate || rate <= 0)) {
      return res.status(400).json({ error: 'A positive exchange_rate is required when currencies differ' });
    }

    const creditedAmount = Number(amount) * rate;

    // 轉出後會變成負數時不能轉(帳戶勾了「允許負數」的除外)
    const hit = await NB.findNegative({ [from_account_id]: -Number(amount) });
    if (hit) return NB.reject(res, hit);

    await supabase.from('yy_accounts').update({ balance: Number(from.balance) - Number(amount) }).eq('id', from_account_id);
    await supabase.from('yy_accounts').update({ balance: Number(to.balance) + creditedAmount }).eq('id', to_account_id);

    // Also record the transfer as two transaction rows so it shows up in
    // the ledger — one outflow on the source account, one inflow on the
    // destination account, tagged with category "轉帳" (Transfer).
    // batch171:可以指定轉帳日期(沒給或格式不對就用現在)
    const when = occurred_at && !Number.isNaN(Date.parse(occurred_at)) ? new Date(occurred_at).toISOString() : new Date().toISOString();
    const now = when;
    await supabase.from('yy_transactions').insert([
      {
        user_id: req.user.id,
        ledger_id: req.ledger.id,
        account_id: from_account_id,
        type: 'expense',
        amount: Number(amount),
        category: '轉帳',
        note: `轉出至:${to.name}`,
        occurred_at: now,
      },
      {
        user_id: req.user.id,
        ledger_id: req.ledger.id,
        account_id: to_account_id,
        type: 'income',
        amount: creditedAmount,
        category: '轉帳',
        note: `轉入自:${from.name}`,
        occurred_at: now,
      },
    ]);

    return res.json({ message: 'Transfer complete', credited_amount: creditedAmount });
  } catch (err) {
    console.error('[accountController.transferBetweenAccounts]', err);
    return res.status(500).json({ error: 'Failed to transfer between accounts' });
  }
}

module.exports = { listAccounts, createAccount, updateAccount, deleteAccount, transferBetweenAccounts };
