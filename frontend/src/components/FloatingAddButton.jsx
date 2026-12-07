import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { usePlan } from '../context/PlanContext';
import { askUpgrade } from './PlanNotice';
import { Plus, X, Check, Mic, Square, Wallet, CalendarDays, NotebookPen, Keyboard, Lock } from 'lucide-react';
import { api } from '../lib/api';
import { accountLabel } from '../lib/banks';
import { useLanguage } from '../context/LanguageContext';
import { useLedger } from '../context/LedgerContext';
import { Button } from './ui/button';
import { Input } from './ui/input';
import AmountInput from './AmountInput';
import NoteField from './NoteField';
import { splitNote } from '../lib/annivIcons';
import VoiceEntry from './VoiceEntry';
import { parseSpoken, parseEventSpoken, parseNoteSpoken, rememberCategory } from '../lib/voiceParse';
import { startSpeech, speechStatus } from '../lib/speech';
import { useIsDesktop } from '../lib/useIsDesktop';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select';
import { ymd } from '../lib/recurrence';
import { REMIND_TIMED, REMIND_ALL_DAY, normalizeRemind, remindMinutes, endAtIso } from '../lib/eventRemind';
import { DateInput, TimeInput } from './WheelInputs';

// 快速新增:任何頁面右下角的 +,可記一筆帳、新增行程或一筆待辦記事(存到墨箋絮語)
// 存好後發出 'yy:data-changed',讓目前頁面重新載入資料
const emptyTx = () => ({ type: 'expense', amount: '', account_id: '', category: '', note: '', date: ymd(new Date()) });
const emptyEv = () => ({ title: '', date: ymd(new Date()), time: '', end_date: '', end_time: '', remind: 'none', note: '' });

export default function FloatingAddButton() {
  const { t, language } = useLanguage();
  const isDesktop = useIsDesktop();
  const { pathname } = useLocation();
  const { ledgers, current } = useLedger();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('tx');
  // 依方案只顯示能用的分頁(待辦記事一律可用)
  const { can } = usePlan();
  const tabs = [can('ledger') && 'tx', can('calendar') && 'ev', 'note'].filter(Boolean);
  const [tx, setTx] = useState(emptyTx);
  const [ev, setEv] = useState(emptyEv);
  const [noteText, setNoteText] = useState('');
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const amountRef = useRef(null);
  const [voiceUsed, setVoiceUsed] = useState(false);
  // 手機版(batch162):按 + 先選記帳/行事曆/待辦記事 → 直接用說的 → 帶入欄位讓使用者確認
  const [picking, setPicking] = useState(false);
  const [voice, setVoice] = useState(null); // { kind, text, listening, err }
  const recRef = useRef(null);
  const dataRef = useRef({ accounts: [], categories: [] });
  dataRef.current = { accounts, categories };
  const loadRef = useRef(null);

  function loadData() {
    if (!loadRef.current) {
      loadRef.current = Promise.all([api.listAccounts(), api.listCategories()])
        .then(([{ accounts: a }, { categories: c }]) => { setAccounts(a); setCategories(c); dataRef.current = { accounts: a, categories: c }; })
        .catch((err) => console.error(err))
        .finally(() => { setTimeout(() => { loadRef.current = null; }, 30000); });
    }
    return loadRef.current;
  }

  useEffect(() => {
    if (!open) return;
    loadData();
    if (!voiceUsed) setTimeout(() => amountRef.current?.focus(), 50); // 用說的帶入後不要自動跳出計算機
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => recRef.current?.abort?.(), []);

  // 選了要記什麼:在點擊的當下開始聽(iPhone 規定要在點擊時開始)
  function choose(kind) {
    setPicking(false);
    setTab(kind);
    loadData();
    listen(kind);
  }
  function listen(kind, force = false) {
    recRef.current?.abort?.();
    // 這個頁面的語音已經壞了(第一次聽得到、之後收不到):直接改用鍵盤上的麥克風
    if (speechStatus.broken && !force) {
      setVoice({ kind, text: '', listening: false, err: 'kb' });
      return;
    }
    if (force) speechStatus.broken = false;
    const rec = startSpeech({
      language,
      onText: (text) => setVoice((v) => (v ? { ...v, text } : v)),
      onError: (err) => setVoice((v) => (v ? { ...v, listening: false, err: err === 'not-allowed' || err === 'service-not-allowed' ? 'denied' : err === 'no-speech' ? 'nospeech' : 'other' } : v)),
      onEnd: (finalText) => {
        recRef.current = null;
        if (finalText) {
          setVoice((v) => (v ? { ...v, listening: false } : v));
          applyVoice(kind, finalText);
        } else {
          setVoice((v) => (v ? { ...v, listening: false, err: speechStatus.broken ? 'kb' : v.err } : v));
        }
      },
    });
    recRef.current = rec;
    setVoice({ kind, text: '', listening: !!rec, err: rec ? null : 'none' });
  }
  async function applyVoice(kind, said) {
    if (!said.trim()) return;
    if (kind === 'tx') {
      await loadData();
      const { accounts: a, categories: c } = dataRef.current;
      const p = parseSpoken(said, { categories: c, accounts: a });
      setTx({ ...emptyTx(), type: p.type, amount: p.amount, date: p.date, category: p.category, account_id: p.account_id, note: p.note });
    } else if (kind === 'ev') {
      const p = parseEventSpoken(said);
      setEv({ ...emptyEv(), title: p.title, date: p.date, time: p.time, end_time: p.end_time, remind: p.remind });
    } else {
      setNoteText(parseNoteSpoken(said));
    }
    recRef.current?.abort?.();
    setVoice(null);
    setVoiceUsed(true);
    setTab(kind);
    setOpen(true);
  }
  function typeInstead() {
    recRef.current?.abort?.();
    const kind = voice?.kind || tab;
    setVoice(null);
    setTab(kind);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setTx(emptyTx());
    setVoiceUsed(false);
    setEv(emptyEv());
    setNoteText('');
  }

  function done(msg) {
    window.dispatchEvent(new Event('yy:data-changed'));
    close();
    setToast(msg);
    setTimeout(() => setToast(''), 1800);
  }

  async function saveTx(e) {
    e.preventDefault();
    if (!(Number(tx.amount) > 0)) return;
    setSaving(true);
    try {
      await api.createTransaction({
        type: tx.type,
        amount: Number(tx.amount),
        account_id: tx.account_id || null,
        category: tx.category || null,
        note: tx.note || null,
        occurred_at: new Date(`${tx.date}T12:00:00`).toISOString(),
      });
      if (voiceUsed) rememberCategory(splitNote(tx.note).text, tx.category); // 下次說同一個詞,直接帶這個分類
      done(t('qa_tx_saved'));
    } catch (err) {
      if (err.code !== 'NEGATIVE_BALANCE') console.error(err); // 會變負數時由提醒視窗說明
    } finally {
      setSaving(false);
    }
  }

  async function saveEv(e) {
    e.preventDefault();
    if (!ev.title.trim()) return;
    setSaving(true);
    try {
      const start = new Date(`${ev.date}T${ev.time || '00:00'}:00`).toISOString();
      await api.createEvent({
        title: ev.title.trim(),
        start_at: start,
        end_at: endAtIso(ev),
        note: ev.note.trim() || null,
        remind_before_minutes: remindMinutes(ev.remind, !!ev.time),
        color: '#9CA3AF',
      });
      done(t('qa_ev_saved'));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function saveNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    try {
      await api.createNote(noteText);
      done(t('qa_note_saved'));
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  const txCategories = categories.filter((c) => c.type !== 'event' && (c.type === tx.type || c.type === 'general'));
  const currency = accounts.find((a) => a.id === tx.account_id)?.currency || 'TWD';
  const seg = (on) => `flex-1 whitespace-nowrap rounded-md px-2 py-1.5 text-sm transition-colors ${on ? 'bg-muted font-medium' : 'text-muted-foreground'}`;

  return (
    <>
      <button
        type="button"
        aria-label={t('qa_open')}
        onClick={() => {
          if (!tabs.includes(tab)) setTab(tabs[0]);
          if (isDesktop) setOpen(true);
          else { setPicking(true); loadData(); }
        }}
        className={`fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-40 ${pathname === '/' ? 'flex' : 'hidden'} h-12 w-12 items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform active:scale-95 md:right-8 md:bottom-8 md:h-14 md:w-14`}
      >
        <Plus className="h-6 w-6" />
      </button>

      {toast && (
        <div className="fixed left-1/2 top-6 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg">
          <Check className="h-4 w-4" />{toast}
        </div>
      )}

      {picking && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setPicking(false)}>
          <div className="w-full max-w-md rounded-t-2xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-medium">{t('qa_pick_title')}</p>
              <button type="button" aria-label="close" onClick={() => setPicking(false)} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[['tx', Wallet, 'qa_pick_tx', 'ledger', 'var(--module-transactions)'], ['ev', CalendarDays, 'qa_pick_ev', 'calendar', 'var(--module-calendar)'], ['note', NotebookPen, 'qa_tab_note', null, 'var(--module-notes)']].map(([k, Icon, label, feat, color]) => {
                const ok = tabs.includes(k);
                return (
                  <button key={k} type="button" onClick={() => (ok ? choose(k) : askUpgrade(feat))}
                    className="relative flex flex-col items-center gap-2 rounded-xl border border-border bg-background py-4 text-sm active:scale-[.97]">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}><Icon className="h-5 w-5" /></span>
                    {t(label)}
                    {ok ? <Mic className="absolute right-2 top-2 h-3.5 w-3.5 text-muted-foreground" /> : <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-muted-foreground" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {voice && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => { recRef.current?.abort?.(); setVoice(null); }}>
          <div className="w-full max-w-md rounded-t-2xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between">
              <p className="font-medium">{t(voice.kind === 'tx' ? 'qa_pick_tx' : voice.kind === 'ev' ? 'qa_pick_ev' : 'qa_tab_note')}</p>
              <button type="button" aria-label="close" onClick={() => { recRef.current?.abort?.(); setVoice(null); }} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>
            {voice.err === 'none' || voice.err === 'kb' ? (
              <>
                {/* 沒有語音辨識(例如 App 內),或這個頁面的語音壞了:用鍵盤上的麥克風 */}
                <p className="mb-2 text-xs text-muted-foreground">{t(voice.err === 'kb' ? 'qa_voice_kb_broken' : 'qa_voice_kb_hint')}</p>
                <form onSubmit={(e) => { e.preventDefault(); applyVoice(voice.kind, voice.text); }} className="flex gap-2">
                  <Input autoFocus value={voice.text} onChange={(e) => setVoice({ ...voice, text: e.target.value })} placeholder={t(`qa_voice_ex_${voice.kind}`)} className="min-w-0 flex-1" enterKeyHint="done" />
                  <Button type="submit" disabled={!voice.text.trim()}>{t('qa_voice_fill')}</Button>
                </form>
                {voice.err === 'kb' && (
                  <div className="mt-3 flex items-center justify-between">
                    <button type="button" onClick={() => listen(voice.kind, true)} className="flex items-center gap-1 text-xs text-primary">
                      <Mic className="h-3.5 w-3.5" />{t('qa_voice_retry')}
                    </button>
                    {/* 暫時的診斷碼,確認原因後拿掉 */}
                    <span className="text-[10px] text-muted-foreground/60">{speechStatus.trace}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 pt-2">
                <button type="button" onClick={() => (voice.listening ? recRef.current?.stop?.() : listen(voice.kind))}
                  aria-label={voice.listening ? t('qa_voice_stop') : t('qa_voice_again')}
                  className={`flex h-20 w-20 items-center justify-center rounded-full text-primary-foreground shadow-lg transition-transform active:scale-95 ${voice.listening ? 'qa-mic-on bg-destructive' : 'bg-primary'}`}>
                  {voice.listening ? <Square className="h-7 w-7" /> : <Mic className="h-8 w-8" />}
                </button>
                <p className="min-h-12 w-full break-words text-center text-lg leading-snug">
                  {voice.text || <span className="text-sm text-muted-foreground">{voice.listening ? t('qa_voice_say') : voice.err === 'denied' ? t('qa_voice_denied') : voice.err ? t('qa_voice_none') : t('qa_voice_tap')}</span>}
                </p>
                <p className="text-xs text-muted-foreground">{t('qa_voice_eg')}{t(`qa_voice_ex_${voice.kind}`)}</p>
                {/* 暫時的診斷碼,確認原因後拿掉 */}
                {!voice.listening && voice.err && <span className="text-[10px] text-muted-foreground/60">{speechStatus.trace || voice.err}</span>}
                <div className="flex w-full gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={typeInstead}><Keyboard className="mr-1.5 h-4 w-4" />{t('qa_voice_type')}</Button>
                  {!voice.listening && voice.text && <Button type="button" className="flex-1" onClick={() => applyVoice(voice.kind, voice.text)}>{t('qa_voice_fill')}</Button>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={close}>
          <div
            className="w-full max-w-md rounded-t-2xl bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl md:rounded-2xl md:pb-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2">
              <div className="flex flex-1 rounded-lg border border-border bg-card p-1 shadow-sm">
                <button type="button" onClick={() => (tabs.includes('tx') ? setTab('tx') : askUpgrade('ledger'))} className={seg(tab === 'tx')}>{t('qa_tab_tx')}</button>
                <button type="button" onClick={() => (tabs.includes('ev') ? setTab('ev') : askUpgrade('calendar'))} className={seg(tab === 'ev')}>{t('qa_tab_ev')}</button>
                <button type="button" onClick={() => setTab('note')} className={seg(tab === 'note')}>{t('qa_tab_note')}</button>
              </div>
              <button type="button" aria-label="close" onClick={close} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>

            {voiceUsed && !isDesktop && <p className="mb-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">🎙️ {t('qa_voice_check')}</p>}
            {tab === 'tx' ? (
              <form onSubmit={saveTx} className="space-y-2">
                {ledgers.length > 1 && current && <p className="text-xs text-muted-foreground">📒 {current.name}</p>}
                {isDesktop && <VoiceEntry onParse={(said) => {
                  // 一句話帶入:沒聽出來的欄位保留原本的值;使用者確認後才按「新增」
                  const p = parseSpoken(said, { categories, accounts });
                  setTx((prev) => ({ ...prev, type: p.type, amount: p.amount || prev.amount, date: p.date,
                    category: p.category || (p.type === prev.type ? prev.category : ''), account_id: p.account_id || prev.account_id, note: p.note || prev.note }));
                  setVoiceUsed(true);
                }} />}
                <div className="flex gap-2">
                  <div className="flex rounded-lg border border-border p-1">
                    {['expense', 'income'].map((ty) => (
                      <button key={ty} type="button" onClick={() => setTx({ ...tx, type: ty, category: '' })} className={seg(tx.type === ty)}>
                        {t(`type_${ty}`)}
                      </button>
                    ))}
                  </div>
                  <AmountInput
                    ref={amountRef}
                    placeholder={`${t('tx_amount')} (${currency})`}
                    value={tx.amount}
                    onChange={(v) => setTx({ ...tx, amount: v })}
                    className="min-w-0 flex-1"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <Select value={tx.account_id || 'none'} onValueChange={(v) => setTx({ ...tx, account_id: v === 'none' ? '' : v })}>
                    <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_account_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('tx_no_account')}</SelectItem>
                      {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{accountLabel(a)}({a.currency || 'TWD'})</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={tx.category || 'none'} onValueChange={(v) => setTx({ ...tx, category: v === 'none' ? '' : v })}>
                    <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_category_placeholder')} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('tx_no_category')}</SelectItem>
                      {txCategories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-2">
                  <NoteField placeholder={t('tx_note_placeholder')} value={tx.note} onChange={(v) => setTx({ ...tx, note: v })} className="flex-[2]" />
                  <DateInput value={tx.date} onChange={(v) => setTx({ ...tx, date: v })} className="min-w-0 flex-1" required />
                </div>
                <Button type="submit" className="w-full" disabled={saving || !(Number(tx.amount) > 0)}>{t('tx_add_record')}</Button>
              </form>
            ) : tab === 'ev' ? (
              <form onSubmit={saveEv} className="space-y-2">
                <Input autoFocus placeholder={t('cal_title_placeholder')} value={ev.title} onChange={(e) => setEv({ ...ev, title: e.target.value })} required />
                <div className="flex gap-2">
                  <DateInput value={ev.date} onChange={(v) => setEv({ ...ev, date: v, end_date: ev.end_date > v ? ev.end_date : '' })} className="min-w-0 flex-1" required />
                  <TimeInput value={ev.time} onChange={(v) => setEv({ ...ev, time: v })} className="w-32" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-9 shrink-0 text-xs text-muted-foreground">{t('cal_end')}</span>
                  <DateInput value={ev.end_date || ev.date} min={ev.date || undefined} onChange={(v) => setEv({ ...ev, end_date: v })} className="min-w-0 flex-1" />
                  <TimeInput value={ev.end_time} onChange={(v) => setEv({ ...ev, end_time: v })} className="w-32" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-xs text-muted-foreground">🔔 {t('cal_remind')}</span>
                  <Select value={normalizeRemind(ev.remind, !!ev.time)} onValueChange={(v) => setEv({ ...ev, remind: v })}>
                    <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(ev.time ? REMIND_TIMED : REMIND_ALL_DAY).map((v) => (
                        <SelectItem key={v} value={v}>{t(`cal_remind_${v.replace('-', 'm')}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <textarea
                  placeholder={t('qa_ev_content')}
                  value={ev.note}
                  onChange={(e) => setEv({ ...ev, note: e.target.value })}
                  rows={2}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                />
                <Button type="submit" className="w-full" disabled={saving || !ev.title.trim()}>{t('cal_add_event')}</Button>
              </form>
            ) : (
              <form onSubmit={saveNote} className="space-y-2">
                <textarea
                  autoFocus
                  placeholder={t('notes_add_placeholder')}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                />
                <Button type="submit" className="w-full" disabled={saving || !noteText.trim()}>{t('notes_add')}</Button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
