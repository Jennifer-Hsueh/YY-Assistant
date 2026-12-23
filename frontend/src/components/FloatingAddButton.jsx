import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { usePlan } from '../context/PlanContext';
import { askUpgrade } from './PlanNotice';
import { Plus, X, Mic, Square, Keyboard, Sparkles } from 'lucide-react';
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
import { parseSpoken, rememberCategory, splitSpoken } from '../lib/voiceParse';
import { AssistantCard, buildCard, cardReady } from './AssistantCards';
import { todoDuePayload } from './TodoDue';
import { showToast } from '../lib/toast';
import { SpeechRec, startSpeech, speechStatus } from '../lib/speech';
import { useIsDesktop } from '../lib/useIsDesktop';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select';
import { ymd } from '../lib/recurrence';
import { useDraft } from '../lib/useDraft';
import { remindMinutes, endAtIso } from '../lib/eventRemind';
import RemindSelect from './RemindSelect';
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
  // batch182:手動輸入的欄位存成草稿,切換分頁(記一筆/行程/待辦)或不小心關掉都還在,存好才清掉
  const [tx, setTx, clearTx] = useDraft('qa_tx', emptyTx);
  const [ev, setEv, clearEv] = useDraft('qa_ev', emptyEv);
  const [noteDraft, setNoteDraft, clearNote] = useDraft('qa_note', { text: '' });
  const noteText = noteDraft.text;
  const setNoteText = (text) => setNoteDraft({ text });
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const amountRef = useRef(null);
  const [voiceUsed, setVoiceUsed] = useState(false);
  // 手機版(batch182 一句話助理):按 + 直接說一句話 → 判斷是記帳/行程/待辦(可一次說好幾件)→ 確認卡,按確認才存
  const [voice, setVoice] = useState(null); // { text, listening, err }
  const [cards, setCards] = useState(null); // 確認卡;每次重新解析都整組換掉,不留上一次的結果
  const recRef = useRef(null);
  const kbInputRef = useRef(null);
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

  // 在點擊的當下開始聽(iPhone 規定要在點擊時開始)
  function listen(force = false) {
    recRef.current?.abort?.();
    // 沒有網頁語音辨識(App 內),或這台裝置的網頁語音收不到聲音(iOS WebKit 毛病):改用鍵盤上的麥克風
    // 在點擊的當下就把輸入框畫出來並 focus,iPhone 才會跳出鍵盤
    if (!SpeechRec || (speechStatus.broken && !force)) {
      flushSync(() => setVoice({ text: '', listening: false, err: SpeechRec ? 'kb' : 'none' }));
      kbInputRef.current?.focus();
      return;
    }
    if (force) speechStatus.broken = false;
    const rec = startSpeech({
      language,
      onText: (text) => setVoice((v) => (v ? { ...v, text } : v)),
      onEnd: (finalText, reason) => {
        recRef.current = null;
        if (finalText) {
          setVoice((v) => (v ? { ...v, listening: false } : v));
          analyze(finalText);
        } else {
          // 失敗原因分開顯示;收不到聲音就改成鍵盤麥克風
          setVoice((v) => (v ? { ...v, listening: false, err: reason === 'blocked' ? 'kb' : reason } : v));
        }
      },
    });
    recRef.current = rec;
    setVoice({ text: '', listening: !!rec, err: rec ? null : 'other' });
  }
  async function analyze(said) {
    const text = String(said || '').trim();
    if (!text) return;
    recRef.current?.abort?.();
    await loadData();
    const parts = splitSpoken(text);
    setCards((parts.length ? parts : [text]).map((p) => buildCard(p, dataRef.current)));
    setVoice(null);
  }
  function startAssistant() {
    setCards(null);
    loadData();
    listen();
  }
  function typeInstead(kind) {
    recRef.current?.abort?.();
    setVoice(null);
    setCards(null);
    setTab(kind && tabs.includes(kind) ? kind : tabs[0]);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setVoiceUsed(false);
  }

  function done(msg, clear) {
    window.dispatchEvent(new Event('yy:data-changed'));
    clear?.();
    close();
    showToast(msg);
  }

  // ── 確認卡 ──
  const updateCard = (id, patch) => setCards((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const removeCard = (id) => setCards((list) => {
    const next = list.filter((c) => c.id !== id);
    return next.length ? next : null;
  });
  async function saveCard(card) {
    const d = card.data;
    if (card.kind === 'tx') {
      await api.createTransaction({ type: d.type, amount: Number(d.amount), account_id: d.account_id || null, category: d.category || null, note: d.note || null,
        occurred_at: new Date(`${d.date}T12:00:00`).toISOString() });
      rememberCategory(splitNote(d.note).text, d.category);
      return t('qa_tx_saved');
    }
    if (card.kind === 'ev') {
      await api.createEvent({ title: d.title.trim(), start_at: new Date(`${d.date}T${d.time || '00:00'}:00`).toISOString(), end_at: endAtIso(d),
        note: d.note?.trim() || null, remind_before_minutes: remindMinutes(d.remind, !!d.time), color: '#9CA3AF' });
      return t('qa_ev_saved');
    }
    await api.createNote(d.content.trim(), todoDuePayload(d));
    return t('qa_note_saved');
  }
  async function confirmCards(list) {
    const ready = list.filter((c) => cardReady(c) && tabs.includes(c.kind));
    if (!ready.length) return;
    setSaving(true);
    let last = '';
    const okIds = [];
    for (const c of ready) {
      try { last = await saveCard(c); okIds.push(c.id); } catch (err) {
        if (err.code !== 'NEGATIVE_BALANCE') { console.error(err); showToast(t('qa_card_failed'), 'error'); }
      }
    }
    setSaving(false);
    if (!okIds.length) return;
    window.dispatchEvent(new Event('yy:data-changed'));
    showToast(okIds.length > 1 ? t('qa_cards_saved').replace('{n}', okIds.length) : last);
    setCards((cur) => {
      const next = (cur || []).filter((c) => !okIds.includes(c.id));
      return next.length ? next : null;
    });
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
      done(t('qa_tx_saved'), clearTx);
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
      done(t('qa_ev_saved'), clearEv);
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
      done(t('qa_note_saved'), clearNote);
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
          else startAssistant();
        }}
        className={`fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-40 ${pathname === '/' ? 'flex' : 'hidden'} h-12 w-12 items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform active:scale-95 md:right-8 md:bottom-8 md:h-14 md:w-14`}
      >
        <Plus className="h-6 w-6" />
      </button>

      {voice && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => { recRef.current?.abort?.(); setVoice(null); }}>
          <div className="w-full max-w-md rounded-t-2xl bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between">
              <p className="flex items-center gap-1.5 font-medium"><Sparkles className="h-4 w-4 text-primary" />{t('qa_assist_title')}</p>
              <button type="button" aria-label="close" onClick={() => { recRef.current?.abort?.(); setVoice(null); }} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>
            {voice.err === 'none' || voice.err === 'kb' ? (
              <>
                {/* 沒有語音辨識(App 內),或網頁語音收不到聲音:用鍵盤上的麥克風 */}
                <p className="mb-2 text-xs text-muted-foreground">{t(voice.err === 'kb' ? 'qa_voice_err_blocked' : 'qa_voice_kb_hint')}</p>
                <form onSubmit={(e) => { e.preventDefault(); analyze(voice.text); }} className="flex gap-2">
                  <Input ref={kbInputRef} autoFocus value={voice.text} onChange={(e) => setVoice({ ...voice, text: e.target.value })} placeholder={t('qa_assist_ex')} className="min-w-0 flex-1" enterKeyHint="done" />
                  <Button type="submit" disabled={!voice.text.trim()}>{t('qa_voice_fill')}</Button>
                </form>
                {voice.err === 'kb' && (
                  <button type="button" onClick={() => listen(true)} className="mt-3 flex items-center gap-1 text-xs text-primary"><Mic className="h-3.5 w-3.5" />{t('qa_voice_retry')}</button>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 pt-2">
                <button type="button" onClick={() => (voice.listening ? recRef.current?.stop?.() : listen())}
                  aria-label={voice.listening ? t('qa_voice_stop') : t('qa_voice_again')}
                  className={`flex h-20 w-20 items-center justify-center rounded-full text-primary-foreground shadow-lg transition-transform active:scale-95 ${voice.listening ? 'qa-mic-on bg-destructive' : 'bg-primary'}`}>
                  {voice.listening ? <Square className="h-7 w-7" /> : <Mic className="h-8 w-8" />}
                </button>
                <p className="min-h-12 w-full break-words text-center text-lg leading-snug" aria-live="polite">
                  {voice.text || <span className={`text-sm ${voice.err ? 'text-destructive' : 'text-muted-foreground'}`}>{voice.listening ? t('qa_assist_say') : voice.err ? t(`qa_voice_err_${voice.err}`) : t('qa_voice_tap')}</span>}
                </p>
                <p className="text-center text-xs text-muted-foreground">{t('qa_voice_eg')}{t('qa_assist_ex')}</p>
                <div className="flex w-full gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => flushSync(() => setVoice({ text: voice.text, listening: false, err: 'none' })) || recRef.current?.abort?.() || kbInputRef.current?.focus()}>
                    <Keyboard className="mr-1.5 h-4 w-4" />{t('qa_assist_type')}
                  </Button>
                  {!voice.listening && voice.text && <Button type="button" className="flex-1" onClick={() => analyze(voice.text)}>{t('qa_voice_fill')}</Button>}
                </div>
                <button type="button" onClick={() => typeInstead()} className="text-xs text-muted-foreground underline">{t('qa_assist_manual')}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {cards && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setCards(null)}>
          <div className="flex max-h-[88vh] w-full max-w-md flex-col rounded-t-2xl bg-card shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pt-4">
              <p className="font-medium">{cards.length > 1 ? t('qa_cards_title_n').replace('{n}', cards.length) : t('qa_cards_title')}</p>
              <button type="button" aria-label="close" onClick={() => setCards(null)} className="rounded-md p-2 text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>
            <p className="px-4 pb-2 text-xs text-muted-foreground">{t('qa_cards_hint')}</p>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-2">
              {cards.map((c) => (
                <AssistantCard key={c.id} card={c} allowed={tabs} accounts={accounts} categories={categories} saving={saving}
                  onKind={(k) => updateCard(c.id, buildCard(c.text, dataRef.current, k))}
                  onChange={(data) => updateCard(c.id, { data })}
                  onSave={() => confirmCards([c])}
                  onRemove={() => removeCard(c.id)}
                  onUpgrade={() => askUpgrade(c.kind === 'tx' ? 'ledger' : 'calendar')} />
              ))}
            </div>
            <div className="flex gap-2 border-t border-border px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <Button type="button" variant="outline" className="flex-1" onClick={() => { setCards(null); listen(); }}><Mic className="mr-1.5 h-4 w-4" />{t('qa_cards_again')}</Button>
              {cards.length > 1 && (
                <Button type="button" className="flex-1" disabled={saving || !cards.some((c) => cardReady(c) && tabs.includes(c.kind))} onClick={() => confirmCards(cards)}>
                  {t('qa_cards_save_all')}
                </Button>
              )}
            </div>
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
                  <RemindSelect value={ev.remind} hasTime={!!ev.time} onChange={(v) => setEv({ ...ev, remind: v })} />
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
