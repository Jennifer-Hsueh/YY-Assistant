import { useEffect, useState } from 'react';
import ListSkeleton from '../components/ListSkeleton';
import { showToast } from '../lib/toast';
import { readDraft, writeDraft, dropDraft } from '../lib/useDraft';
import { usePlan } from '../context/PlanContext';
import { accountLabel } from '../lib/banks';
import { askUpgrade } from '../components/PlanNotice';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useLedger } from '../context/LedgerContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import AmountInput from '../components/AmountInput';
import NoteField from '../components/NoteField';
import { NoteText } from '../lib/annivIcons';
import { Card, CardContent } from '../components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select';
import LedgerSubNav from '../components/LedgerSubNav';
import Categories from './Categories';
import { useIsDesktop, DESKTOP_QUERY } from '../lib/useIsDesktop';
import MonthSwitcher from '../components/MonthSwitcher';
import { DateInput } from '../components/WheelInputs';

function todayLocal() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function toLocalDateInput(isoString) {
  const d = new Date(isoString);
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

const emptyForm = { type: 'expense', amount: '', category: '', note: '', account_id: '', occurred_at: todayLocal() };
// batch171:轉帳加日期(預設今天)
const emptyTransfer = () => ({ from: '', to: '', amount: '', exchangeRate: '', date: todayLocal() });
// 功能列(分段按鈕)統一樣式:紙色底框 + 選中項目用 muted 底
const SEG_BAR = 'flex rounded-lg border border-border bg-card p-1 text-sm shadow-sm';
const segBtn = (on) => `rounded-md transition-colors ${on ? 'bg-muted font-medium' : 'text-muted-foreground'}`;

const emptyFilters = { from: '', to: '', type: 'all', account: '', category: '', min: '', max: '', keyword: '' };

export default function Transactions() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const { current: ledger } = useLedger();
  // 共同帳本:別人記的帳顯示記錄人
  const recorderName = (uid) => {
    if (!ledger?.shared && !(ledger?.members || []).length) return null;
    if (!uid) return language !== 'zh' ? 'Former member' : '已刪除的成員';
    if (uid === user?.id) return null;
    if (ledger.owner?.id === uid) return ledger.owner.name || '?';
    return (ledger.members || []).find((m) => m.id === uid)?.name || '?';
  };
  const [view, setView] = useState('list');
  const [transactions, setTransactions] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  // batch182:新增的草稿切換分頁後還在(編輯不存草稿)
  const [form, setForm] = useState(() => readDraft('tx_add', emptyForm));

  // 桌機版預設「新增」;手機版一進來不選任何功能,直接顯示帳務資料
  const [actionMode, setActionMode] = useState(() => (window.matchMedia(DESKTOP_QUERY).matches ? 'add' : null));
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 編輯模式下勾選多筆,一次刪除
  // 編輯 → 先選「刪除」(勾選多筆) 或「修改」(點一筆)
  const [editSub, setEditSub] = useState(null);
  const [checked, setChecked] = useState([]);
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [activeId, setActiveId] = useState(null);
  useEffect(() => { if (actionMode === 'add' && !activeId) writeDraft('tx_add', form); }, [form, actionMode, activeId]);

  const [transfer, setTransfer] = useState(emptyTransfer);
  const [transferError, setTransferError] = useState('');
  const [rates, setRates] = useState({ TWD: 1 });
  // 桌機版左側顯示內容:記帳明細 / 查詢 / 管理分類
  const [panel, setPanel] = useState('list');
  const isDesktop = useIsDesktop();
  const { can } = usePlan();
  const canLedger = can('ledger');
  // 日曆檢視:點選的日期(下方列出當天紀錄,可直接點選編輯/刪除)
  const [selectedDay, setSelectedDay] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [{ transactions }, { accounts }, { categories }] = await Promise.all([
        api.listTransactions(),
        api.listAccounts(),
        api.listCategories(),
      ]);
      setTransactions(transactions);
      setAccounts(accounts);
      setCategories(categories.filter((c) => c.type !== 'event'));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    const onChanged = () => load();
    window.addEventListener('yy:data-changed', onChanged);
    return () => window.removeEventListener('yy:data-changed', onChanged);
  }, []);

  async function reloadCategories() {
    try {
      const { categories } = await api.listCategories();
      setCategories(categories.filter((c) => c.type !== 'event'));
    } catch (err) {
      console.error(err);
    }
  }

  // 新增/編輯/轉帳/查詢/管理分類 五選一(手機、網頁相同);再點一次已選的項目 = 回到只看帳務資料
  function selectMobile(key) {
    // 方案沒有記帳功能:只能查詢,其他功能跳出提示
    if (!canLedger && key !== 'search') { askUpgrade('ledger'); return; }
    const isPanel = key === 'search' || key === 'categories';
    const already = isPanel ? panel === key : panel === 'list' && actionMode === key;
    setFilters(emptyFilters);
    switchActionMode(null);
    setPanel(already || !isPanel ? 'list' : key);
    if (!already && !isPanel) switchActionMode(key);
  }

  function togglePanel(next) {
    const target = panel === next ? 'list' : next;
    if (target !== 'search') setFilters(emptyFilters);
    setPanel(target);
  }

  // 各幣別換算台幣的匯率,用來比較「當日消費最高」的那一筆
  useEffect(() => {
    const currencies = [...new Set(accounts.map((a) => a.currency || 'TWD'))].filter((c) => c !== 'TWD' && rates[c] == null);
    if (currencies.length === 0) return;
    Promise.all(
      currencies.map((c) => api.getExchangeRate(c, 'TWD').then(({ rate }) => [c, rate]).catch(() => [c, 1]))
    ).then((pairs) => setRates((prev) => ({ ...prev, ...Object.fromEntries(pairs) })));
  }, [accounts]);

  useEffect(() => {
    const fromAcc = accounts.find((a) => a.id === transfer.from);
    const toAcc = accounts.find((a) => a.id === transfer.to);
    if (fromAcc && toAcc && fromAcc.currency !== toAcc.currency) {
      api.getExchangeRate(fromAcc.currency, toAcc.currency)
        .then(({ rate }) => setTransfer((prev) => ({ ...prev, exchangeRate: String(rate) })))
        .catch((err) => console.error('[exchange rate]', err));
    }
  }, [transfer.from, transfer.to, accounts]);

  function switchActionMode(newMode) {
    setActionMode(newMode);
    setEditSub(null);
    if (panel === 'categories') setPanel('list');
    setActiveId(null);
    setConfirmDelete(false);
    setChecked([]);
    setBulkConfirm(false);
    setForm(newMode === 'add' ? readDraft('tx_add', emptyForm) : emptyForm);
    setTransfer(emptyTransfer());
    setTransferError('');
  }

  // batch182:不在編輯模式時點一筆,直接打開這筆的編輯
  function openEdit(tx) {
    if (actionMode !== 'edit') { setActionMode('edit'); }
    setEditSub('modify');
    setPanel('list');
    pickTransaction(tx);
    if (!isDesktop) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function pickTransaction(t) {
    setActiveId(t.id);
    setConfirmDelete(false);
    setForm({
      type: t.type,
      amount: String(t.amount),
      category: t.category || '',
      note: t.note || '',
      account_id: t.account_id || '',
      occurred_at: toLocalDateInput(t.occurred_at),
    });
  }

  // 新增後留在新增(方便連續記帳);編輯/刪除後,桌機版回到新增、手機版回到只看帳務資料
  function resetAfterAction() {
    const next = actionMode === 'add' || isDesktop ? 'add' : null;
    setForm(next === 'add' && actionMode !== 'add' ? readDraft('tx_add', emptyForm) : emptyForm);
    setActionMode(next);
    setEditSub(null);
    setActiveId(null);
    setConfirmDelete(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.amount) return;
    const occurredAtIso = new Date(`${form.occurred_at}T12:00:00`).toISOString();
    const payload = {
      type: form.type,
      amount: Number(form.amount),
      category: form.category || null,
      note: form.note || null,
      account_id: form.account_id || null,
      occurred_at: occurredAtIso,
    };

    const editing = actionMode === 'edit' && activeId;
    try {
      if (editing) {
        await api.updateTransaction(activeId, payload);
      } else {
        await api.createTransaction(payload);
        dropDraft('tx_add');
      }
      showToast(editing ? t('saved_ok') : t('qa_tx_saved'));
    } catch (err) {
      // 會變成負數:提醒視窗已跳出,表單保留讓使用者修改
      if (err.code === 'NEGATIVE_BALANCE') return;
      throw err;
    }
    resetAfterAction();
    load();
  }

  function chooseEditSub(sub) {
    setEditSub(sub);
    setActiveId(null);
    setForm(emptyForm);
    setChecked([]);
    setBulkConfirm(false);
  }
  const toggleChecked = (id) => { setBulkConfirm(false); setChecked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])); };
  // 一筆一筆依序刪除(每筆都會把帳戶餘額調回來)
  async function handleBulkDelete() {
    setBulkBusy(true);
    try {
      for (const id of checked) await api.deleteTransaction(id);
    } catch (err) {
      console.error(err);
    } finally {
      setBulkBusy(false);
      setChecked([]);
      setBulkConfirm(false);
      if (checked.includes(activeId)) { setActiveId(null); setForm(emptyForm); }
      load();
    }
  }

  async function handleConfirmDelete() {
    await api.deleteTransaction(activeId);
    showToast(t('deleted_ok'));
    resetAfterAction();
    load();
  }

  async function handleTransfer(e) {
    e.preventDefault();
    setTransferError('');
    if (!transfer.from || !transfer.to || !transfer.amount) return;
    if (transfer.from === transfer.to) {
      setTransferError(t('tx_transfer_error_same'));
      return;
    }
    const fromAcc = accounts.find((a) => a.id === transfer.from);
    const toAcc = accounts.find((a) => a.id === transfer.to);
    const needsRate = fromAcc && toAcc && fromAcc.currency !== toAcc.currency;
    if (needsRate && (!transfer.exchangeRate || Number(transfer.exchangeRate) <= 0)) {
      setTransferError(t('tx_transfer_error_rate'));
      return;
    }
    try {
      await api.transferBetweenAccounts({
        from_account_id: transfer.from,
        to_account_id: transfer.to,
        amount: Number(transfer.amount),
        exchange_rate: needsRate ? Number(transfer.exchangeRate) : undefined,
        // 今天:記在現在這個時間;其他日期:記在那天中午(跟一般記帳一樣)
        occurred_at: transfer.date && transfer.date !== todayLocal() ? new Date(`${transfer.date}T12:00:00`).toISOString() : undefined,
      });
      setTransfer(emptyTransfer());
      showToast(t('saved_ok'));
      load();
    } catch (err) {
      if (err.code === 'NEGATIVE_BALANCE') return; // 提醒視窗已跳出
      console.error(err);
      setTransferError(t('tx_transfer_error_fail'));
    }
  }

  const grouped = transactions.reduce((acc, t) => {
    const day = toLocalDateInput(t.occurred_at);
    (acc[day] ||= []).push(t);
    return acc;
  }, {});

  // 當日消費最高那一筆(換算台幣比較)的分類顏色;沒有分類顏色時用灰色
  function dayColor(dateKey) {
    const expenses = (grouped[dateKey] || []).filter((tx) => tx.type === 'expense');
    if (expenses.length === 0) return null;
    const toTwd = (tx) => Number(tx.amount) * (rates[accountCurrency(tx.account_id)] ?? 1);
    const top = expenses.reduce((a, b) => (toTwd(b) > toTwd(a) ? b : a));
    return categories.find((c) => c.name === top.category)?.color || '#9CA3AF';
  }

  function accountName(id) {
    return accountLabel(accounts.find((a) => a.id === id));
  }

  function accountCurrency(id) {
    return accounts.find((a) => a.id === id)?.currency || 'TWD';
  }

  const pickingMode = actionMode === 'edit' && editSub === 'modify' && !activeId;
  const relevantCategories = categories.filter((c) => c.type === form.type || c.type === 'general');

  const [filters, setFilters] = useState(emptyFilters);
  const hasFilter = Object.keys(emptyFilters).some((k) => filters[k] !== emptyFilters[k]);

  const currentMonthPrefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const monthTransactions = transactions.filter((tx) => toLocalDateInput(tx.occurred_at).slice(0, 7) === currentMonthPrefix);

  // 沒有設定任何查詢條件時顯示本月;有條件時查詢全部紀錄
  const filteredTransactions = !hasFilter
    ? monthTransactions
    : transactions.filter((tx) => {
        const day = toLocalDateInput(tx.occurred_at);
        const amount = Number(tx.amount);
        if (filters.from && day < filters.from) return false;
        if (filters.to && day > filters.to) return false;
        if (filters.type !== 'all' && tx.type !== filters.type) return false;
        if (filters.account && tx.account_id !== filters.account) return false;
        if (filters.category && tx.category !== filters.category) return false;
        if (filters.min !== '' && amount < Number(filters.min)) return false;
        if (filters.max !== '' && amount > Number(filters.max)) return false;
        if (filters.keyword && !(tx.note || '').toLowerCase().includes(filters.keyword.toLowerCase())) return false;
        return true;
      });
  const filteredGrouped = filteredTransactions.reduce((acc, t) => {
    const day = toLocalDateInput(t.occurred_at);
    (acc[day] ||= []).push(t);
    return acc;
  }, {});

  const catColor = (name) => categories.find((c) => c.name.trim() === (name || '').trim())?.color || null;

  function renderTxRow(tx) {
    const canCheck = actionMode === 'edit' && editSub === 'delete' && ledger?.can_write !== false;
    const selectable = (actionMode === 'edit' && editSub === 'modify') || canCheck;
    const canTapEdit = !selectable && canLedger && ledger?.can_write !== false && tx.type !== 'transfer';
    const isActive = activeId === tx.id;
    return (
      <div
        key={tx.id}
        onClick={canCheck ? () => toggleChecked(tx.id) : selectable ? () => pickTransaction(tx) : canTapEdit ? () => openEdit(tx) : undefined}
        className={`flex items-center justify-between px-4 py-2 text-sm ${selectable || canTapEdit ? 'cursor-pointer' : ''} ${isActive ? 'bg-muted' : selectable || canTapEdit ? 'hover:bg-muted/50' : ''}`}
      >
        {canCheck && (
          <input
            type="checkbox"
            aria-label={t('bulk_select')}
            className="mr-2.5 h-4 w-4 shrink-0 accent-[var(--module-transactions)]"
            checked={checked.includes(tx.id)}
            onClick={(e) => e.stopPropagation()}
            onChange={() => toggleChecked(tx.id)}
          />
        )}
        <div className="min-w-0 flex-1 truncate">
          {tx.category && (
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: catColor(tx.category) || '#9CA3AF' }} />
          )}
          <span className="text-muted-foreground">
            {[accountName(tx.account_id) || t('tx_unspecified_account'), tx.category].filter(Boolean).join(' · ')}
          </span>
          <span className="text-foreground"> - {tx.note ? <NoteText note={tx.note} /> : t('tx_no_note')}</span>
        </div>
        {recorderName(tx.user_id) && <span className="ml-1.5 max-w-[5rem] shrink-0 truncate rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{recorderName(tx.user_id)}</span>}
        <span className={`font-amount shrink-0 pl-2 flex items-baseline ${tx.type === 'income' ? 'text-green-600' : 'text-foreground'}`}>
          <span className="inline-block w-9 text-left">{accountCurrency(tx.account_id)}</span>
          <span className="inline-block w-16 text-right">{tx.type === 'income' ? '+' : '-'}{Number(tx.amount).toLocaleString()}</span>
        </span>
      </div>
    );
  }

  const searchBlock = (
    <TxSearchBlock
      t={t}
      filters={filters}
      setFilters={setFilters}
      accounts={accounts}
      categories={categories}
      hasFilter={hasFilter}
      count={filteredTransactions.length}
      onClose={panel === 'search' && isDesktop ? () => togglePanel('search') : null}
      hintKey={isDesktop ? 'search_default_hint' : 'cal_search_hint'}
    />
  );

  return (
    <div className="mx-auto max-w-xl px-4 py-6 pb-40 md:max-w-5xl md:px-8 md:py-10" style={{ '--primary': 'var(--module-transactions)', '--ring': 'var(--module-transactions)' }}>
      <div className="page-title-row mb-3 flex items-center justify-between">
        <h1 className="page-title text-lg font-semibold">{t('tx_pageTitle')}</h1>
        <div className={SEG_BAR}>
          <button onClick={() => setView('list')} className={`${segBtn(view === 'list')} px-3 py-1`}>{t('tx_view_list')}</button>
          <button onClick={() => setView('calendar')} className={`${segBtn(view === 'calendar')} px-3 py-1`}>{t('tx_view_calendar')}</button>
        </div>
      </div>
      <LedgerSubNav />

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_380px] md:items-start md:gap-6">
      <div className="md:sticky md:top-6 md:order-2">

      {/* 新增/編輯/轉帳 + 查詢/管理分類 同一個功能列,一次只能選一個(再點一次取消) */}
      {/* 方案沒有記帳功能時:只能查看與查詢 */}
      <div className="mb-3 grid grid-cols-6 gap-1 rounded-lg border border-border bg-card p-1 text-sm shadow-sm">
        {(
          <>
            <button onClick={() => selectMobile('add')} className={`col-span-2 px-2 py-1.5 ${segBtn(actionMode === 'add' && panel === 'list')}`}>{t('mode_add')}</button>
            <button onClick={() => selectMobile('edit')} className={`col-span-2 px-2 py-1.5 ${segBtn(actionMode === 'edit' && panel === 'list')}`}>{t('mode_edit')}</button>
            <button onClick={() => selectMobile('transfer')} className={`col-span-2 px-2 py-1.5 ${segBtn(actionMode === 'transfer' && panel === 'list')}`}>{t('mode_transfer')}</button>
          </>
        )}
        {[
          { key: 'search', label: t('search_title') },
          { key: 'categories', label: t('tx_manage_categories') },
        ].map(({ key, label }) => (
          <button key={key} type="button" onClick={() => selectMobile(key)} className={`col-span-3 px-2 py-1.5 ${segBtn(panel === key)}`}>
            {label}
          </button>
        ))}
      </div>

      {/* 網頁版:查詢條件放在右側功能列下方,左側顯示查詢結果 */}
      {panel === 'search' && isDesktop && <div className="mb-3">{searchBlock}</div>}

      {/* 編輯 → 刪除 / 修改 */}
      {actionMode === 'edit' && canLedger && panel === 'list' && (
        <div className={`mb-3 grid ${ledger?.can_write !== false ? 'grid-cols-2' : 'grid-cols-1'} gap-1 rounded-lg border border-border bg-card p-1 text-sm shadow-sm`}>
          {ledger?.can_write !== false && (
            <button type="button" onClick={() => chooseEditSub('delete')} className={`px-2 py-1.5 ${segBtn(editSub === 'delete')}`}>{t('mode_delete')}</button>
          )}
          <button type="button" onClick={() => chooseEditSub('modify')} className={`px-2 py-1.5 ${segBtn(editSub === 'modify')}`}>{t('edit_sub_modify')}</button>
        </div>
      )}

      {pickingMode && canLedger && (
        <p className="mb-3 px-1 text-sm text-muted-foreground">{t('tx_pick_edit')}</p>
      )}

      {/* 刪除:勾選多筆一次刪除 */}
      {actionMode === 'edit' && editSub === 'delete' && canLedger && panel === 'list' && ledger?.can_write !== false && (() => {
        const visible = view === 'calendar' ? (selectedDay ? grouped[selectedDay] || [] : []) : filteredTransactions;
        const allOn = visible.length > 0 && visible.every((tx) => checked.includes(tx.id));
        return (
          <div className="mb-3 space-y-2 rounded-lg border border-border bg-card p-3 text-sm shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">{checked.length ? t('bulk_count').replace('{n}', checked.length) : t('bulk_hint')}</span>
              <span className="ml-auto flex gap-2">
                {visible.length > 0 && (
                  <Button type="button" size="sm" variant="outline" onClick={() => { setBulkConfirm(false); setChecked(allOn ? checked.filter((id) => !visible.some((tx) => tx.id === id)) : [...new Set([...checked, ...visible.map((tx) => tx.id)])]); }}>
                    {allOn ? t('bulk_none') : t('bulk_all')}
                  </Button>
                )}
                {checked.length > 0 && !bulkConfirm && (
                  <Button type="button" size="sm" variant="destructive" onClick={() => setBulkConfirm(true)}>{t('bulk_delete').replace('{n}', checked.length)}</Button>
                )}
              </span>
            </div>
            {bulkConfirm && (
              <div className="space-y-2 rounded-md border border-destructive/40 p-2">
                <p>{t('bulk_confirm').replace('{n}', checked.length)}</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="destructive" className="flex-1" disabled={bulkBusy} onClick={handleBulkDelete}>{bulkBusy ? t('loading') : t('tx_confirm_delete')}</Button>
                  <Button type="button" size="sm" variant="outline" className="flex-1" onClick={() => setBulkConfirm(false)}>{t('cancel')}</Button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 手機版:沒選功能、或選了查詢/管理分類時,收起表單;點選資料前也不顯示表單 */}
      <Card className={`mb-3 ${!canLedger || (actionMode === 'edit' && !activeId) || !actionMode || panel !== 'list' ? 'hidden' : ''}`}>
        <CardContent className="space-y-2 p-4">
          {actionMode === 'transfer' ? (
            <form onSubmit={handleTransfer} className="space-y-2">
              {transferError && <p className="text-sm text-red-500">{transferError}</p>}
              <Select value={transfer.from || 'none'} onValueChange={(v) => setTransfer({ ...transfer, from: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder={t('tx_transfer_from')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('tx_transfer_from')}</SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>{accountLabel(acc)}({acc.currency || 'TWD'} {Number(acc.balance).toLocaleString()})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={transfer.to || 'none'} onValueChange={(v) => setTransfer({ ...transfer, to: v === 'none' ? '' : v })}>
                <SelectTrigger><SelectValue placeholder={t('tx_transfer_to')} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('tx_transfer_to')}</SelectItem>
                  {accounts.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>{accountLabel(acc)}({acc.currency || 'TWD'} {Number(acc.balance).toLocaleString()})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <AmountInput placeholder={t('tx_transfer_amount')} required className="min-w-0 flex-1" value={transfer.amount} onChange={(v) => setTransfer({ ...transfer, amount: v })} />
                <DateInput required className="flex-1" value={transfer.date} onChange={(v) => setTransfer({ ...transfer, date: v })} />
              </div>
              {(() => {
                const fromAcc = accounts.find((a) => a.id === transfer.from);
                const toAcc = accounts.find((a) => a.id === transfer.to);
                const needsRate = fromAcc && toAcc && fromAcc.currency !== toAcc.currency;
                if (!needsRate) return null;
                const converted = transfer.amount && transfer.exchangeRate
                  ? (Number(transfer.amount) * Number(transfer.exchangeRate)).toLocaleString()
                  : null;
                return (
                  <div className="space-y-1">
                    <Input
                      type="number"
                      step="0.0001"
                      placeholder={`${t('tx_exchange_rate')} (1 ${fromAcc.currency} = ? ${toAcc.currency})`}
                      value={transfer.exchangeRate}
                      onChange={(e) => setTransfer({ ...transfer, exchangeRate: e.target.value })}
                    />
                    {converted && (
                      <p className="text-xs text-muted-foreground">
                        {t('tx_exchange_preview')} {toAcc.currency} {converted}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">{t('tx_exchange_rate_hint')}</p>
                  </div>
                );
              })()}
              <Button type="submit" className="w-full">{t('tx_confirm_transfer')}</Button>
            </form>
          ) : pickingMode ? (
            <p className="py-2 text-center text-sm text-muted-foreground">
              {t('tx_pick_edit')}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2">
              {actionMode === 'edit' && activeId && (
                <p className="text-xs font-medium text-muted-foreground">{t('tx_editing')}</p>
              )}
              <div className="flex gap-2">
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v, category: '' })}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="expense">{t('type_expense')}</SelectItem>
                    <SelectItem value="income">{t('type_income')}</SelectItem>
                  </SelectContent>
                </Select>
                <DateInput required className="flex-1" value={form.occurred_at} onChange={(v) => setForm({ ...form, occurred_at: v })} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Select
                  value={form.account_id || 'none'}
                  onValueChange={(v) => setForm({ ...form, account_id: v === 'none' ? '' : v })}
                >
                  <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_account_placeholder')} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('tx_no_account')}</SelectItem>
                    {accounts.map((acc) => (
                      <SelectItem key={acc.id} value={acc.id}>{accountLabel(acc)}({acc.currency || 'TWD'})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={form.category || 'none'}
                  onValueChange={(v) => setForm({ ...form, category: v === 'none' ? '' : v })}
                >
                  <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_category_placeholder')} /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('tx_no_category')}</SelectItem>
                    {relevantCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <NoteField
                  placeholder={t('tx_note_placeholder')}
                  className="flex-[2]"
                  value={form.note}
                  onChange={(v) => setForm({ ...form, note: v })}
                />
                <AmountInput placeholder={`${t('tx_amount')} (${accounts.find((a) => a.id === form.account_id)?.currency || 'TWD'})`} required className="min-w-0 flex-1" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
              </div>
              {actionMode === 'edit' && activeId ? (
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">{t('tx_save_edit')}</Button>
                  <Button type="button" variant="outline" onClick={() => { setActiveId(null); setForm(emptyForm); }}>{t('reselect')}</Button>
                </div>
              ) : (
                <Button type="submit" className="w-full">{t('tx_add_record')}</Button>
              )}
            </form>
          )}
        </CardContent>
      </Card>
      </div>

      <div className={`md:order-1 ${panel === 'list' && (actionMode === 'add' || actionMode === 'transfer') ? 'hidden md:block' : ''}`}>
      {panel !== 'categories' && !(panel === 'search' && hasFilter) && (
        <MonthSwitcher month={month} onChange={(m) => { setMonth(m); setSelectedDay(null); }} t={t} className={`mb-3 ${panel === 'search' ? 'hidden md:flex' : ''}`} />
      )}
      {panel === 'categories' ? (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-medium">{t('tx_manage_categories')}</p>
            <button type="button" onClick={() => setPanel('list')} className="text-xs text-muted-foreground underline">{t('tx_back_to_list')}</button>
          </div>
          <Categories scope="ledger" embedded onChanged={reloadCategories} />
        </div>
      ) : loading ? (
        <Card><div className="p-4"><ListSkeleton rows={6} /></div></Card>
      ) : view === 'list' || panel === 'search' ? (
        <div className="space-y-4">
          {panel === 'search' && !isDesktop && searchBlock}
          {/* 手機版查詢:有設定條件才列出結果 */}
          {!(panel === 'search' && !hasFilter && !isDesktop) && Object.entries(filteredGrouped).map(([day, items]) => (
            <div key={day}>
              <p className="mb-1 text-xs font-medium text-muted-foreground">{day}</p>
              <Card>
                <div className="divide-y divide-border">
                  {items.map(renderTxRow)}
                </div>
              </Card>
            </div>
          ))}
          {filteredTransactions.length === 0 && !(panel === 'search' && !hasFilter && !isDesktop) && <p className="text-sm text-muted-foreground">{t('tx_no_records')}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <CalendarView
            monthDate={month}
            grouped={grouped}
            weekdays={t('cal_weekdays')}
            dayColor={dayColor}
            selectedDay={selectedDay}
            onSelect={(d) => setSelectedDay((prev) => (prev === d ? null : d))}
          />
          {selectedDay && (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">{selectedDay}</p>
              {(grouped[selectedDay] || []).length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('tx_no_records')}</p>
              ) : (
                <Card>
                  <div className="divide-y divide-border">{grouped[selectedDay].map(renderTxRow)}</div>
                </Card>
              )}
            </div>
          )}
        </div>
      )}
      </div>
      </div>
    </div>
  );
}

function CalendarView({ grouped, weekdays, dayColor, selectedDay, onSelect, monthDate }) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  return (
    <Card>
      <CardContent className="p-4">
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
          {weekdays.map((d) => <div key={d}>{d}</div>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {cells.map((day, idx) => {
            if (!day) return <div key={idx} />;
            const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const hasEntries = !!grouped[dateKey];
            const color = dayColor(dateKey);
            return (
              <button
                type="button"
                key={idx}
                onClick={() => onSelect(dateKey)}
                className={`flex flex-col items-center rounded-md py-1 text-xs md:py-2 ${selectedDay === dateKey ? 'ring-2 ring-ring' : 'hover:bg-muted/50'}`}
                style={color ? { backgroundColor: `color-mix(in srgb, ${color} 30%, transparent)` } : undefined}
              >
                <span>{day}</span>
                <span className={`mt-0.5 h-1.5 w-1.5 rounded-full ${hasEntries ? 'bg-foreground' : 'bg-transparent'}`} />
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function TxSearchBlock({ t, filters, setFilters, accounts, categories, hasFilter, count, onClose, hintKey = 'search_default_hint' }) {
  const set = (k) => (v) => setFilters((f) => ({ ...f, [k]: v }));
  const label = 'mb-1 block text-xs text-muted-foreground';
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{t('search_title')}</p>
          <div className="flex gap-3">
            {hasFilter && (
              <button type="button" onClick={() => setFilters(emptyFilters)} className="text-xs text-muted-foreground underline">
                {t('search_clear')}
              </button>
            )}
            {onClose && (
              <button type="button" onClick={onClose} className="text-xs text-muted-foreground underline">
                {t('tx_back_to_list')}
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
          <div>
            <span className={label}>{t('search_date_from')}</span>
            <DateInput value={filters.from} onChange={(v) => set('from')(v)} />
          </div>
          <div>
            <span className={label}>{t('search_date_to')}</span>
            <DateInput value={filters.to} onChange={(v) => set('to')(v)} />
          </div>
          <div>
            <span className={label}>{t('search_type')}</span>
            <Select value={filters.type} onValueChange={set('type')}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('search_all_types')}</SelectItem>
                <SelectItem value="expense">{t('type_expense')}</SelectItem>
                <SelectItem value="income">{t('type_income')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <span className={label}>{t('tx_search_by_account')}</span>
            <Select value={filters.account || 'all'} onValueChange={(v) => set('account')(v === 'all' ? '' : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('search_all_accounts')}</SelectItem>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>{accountLabel(acc)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <span className={label}>{t('tx_search_by_category')}</span>
            <Select value={filters.category || 'all'} onValueChange={(v) => set('category')(v === 'all' ? '' : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('search_all_categories')}</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.name}>
                    <span className="inline-flex items-center gap-2">
                      {cat.color && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cat.color }} />}
                      {cat.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <span className={label}>{t('search_amount_min')}</span>
            <Input type="number" inputMode="decimal" value={filters.min} onChange={(e) => set('min')(e.target.value)} />
          </div>
          <div>
            <span className={label}>{t('search_amount_max')}</span>
            <Input type="number" inputMode="decimal" value={filters.max} onChange={(e) => set('max')(e.target.value)} />
          </div>
          <div className="col-span-2">
            <span className={label}>{t('search_keyword')}</span>
            <Input type="text" placeholder={t('tx_search_note_placeholder')} value={filters.keyword} onChange={(e) => set('keyword')(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {hasFilter ? `${t('search_count_prefix')}${count}${t('search_count_suffix')}` : t(hintKey)}
        </p>
      </CardContent>
    </Card>
  );
}
