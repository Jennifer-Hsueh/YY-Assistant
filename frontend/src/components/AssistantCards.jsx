import { X, Lock, HelpCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Button } from './ui/button';
import { Input } from './ui/input';
import AmountInput from './AmountInput';
import NoteField from './NoteField';
import RemindSelect from './RemindSelect';
import { TodoDueFields } from './TodoDue';
import { DateInput, TimeInput } from './WheelInputs';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select';
import { accountLabel } from '../lib/banks';
import { parseSpoken, parseEventSpoken, parseTodoSpoken, classifySpoken } from '../lib/voiceParse';

// batch182:一句話助理的確認卡。一句話可能拆成好幾張卡,每張都可以改、換種類,按「確認」才存
let seq = 0;
export function buildCard(text, { accounts = [], categories = [] } = {}, forceKind = null) {
  const c = forceKind ? { kind: forceKind, sure: true } : classifySpoken(text);
  let data;
  if (c.kind === 'tx') {
    const p = parseSpoken(text, { categories, accounts });
    data = { type: p.type, amount: p.amount, date: p.date, category: p.category, account_id: p.account_id, note: p.note };
  } else if (c.kind === 'ev') {
    const p = parseEventSpoken(text);
    data = { title: p.title, date: p.date, time: p.time, end_date: '', end_time: p.end_time, remind: p.remind, note: '' };
  } else {
    data = parseTodoSpoken(text);
  }
  seq += 1;
  return { id: `c${Date.now()}_${seq}`, text, kind: c.kind, sure: c.sure, data };
}

export const cardReady = (card) => (card.kind === 'tx' ? Number(card.data.amount) > 0 : card.kind === 'ev' ? !!card.data.title.trim() : !!card.data.content.trim());

const KINDS = [['tx', 'qa_kind_tx', 'var(--module-transactions)'], ['ev', 'qa_kind_ev', 'var(--module-calendar)'], ['note', 'qa_kind_note', 'var(--module-notes)']];

export function AssistantCard({ card, allowed, accounts, categories, saving, onKind, onChange, onSave, onRemove, onUpgrade }) {
  const { t } = useLanguage();
  const d = card.data;
  const set = (patch) => onChange({ ...d, ...patch });
  const locked = !allowed.includes(card.kind);
  const txCategories = categories.filter((c) => c.type !== 'event' && (c.type === d.type || c.type === 'general'));
  const currency = accounts.find((a) => a.id === d.account_id)?.currency || 'TWD';
  const seg = (on) => `flex-1 whitespace-nowrap rounded-md px-2 py-1 text-xs transition-colors ${on ? 'bg-muted font-medium' : 'text-muted-foreground'}`;

  return (
    <div className="rounded-xl border border-border bg-background p-3" data-testid="assistant-card">
      <div className="mb-2 flex items-start gap-2">
        <p className="min-w-0 flex-1 break-words text-xs text-muted-foreground">「{card.text}」</p>
        <button type="button" aria-label={t('qa_card_remove')} onClick={onRemove} className="-m-1 rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      </div>
      {!card.sure && (
        <p className="mb-1.5 flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300"><HelpCircle className="h-3.5 w-3.5" />{t('qa_card_unsure')}</p>
      )}
      <div className={`mb-2 flex gap-1 rounded-lg border p-1 ${card.sure ? 'border-border' : 'border-amber-500/60'}`} role="radiogroup" aria-label={t('qa_card_kind')}>
        {KINDS.map(([k, label, color]) => (
          <button key={k} type="button" role="radio" aria-checked={card.kind === k} onClick={() => onKind(k)}
            className={`${seg(card.kind === k)} flex items-center justify-center gap-1`} style={card.kind === k ? { color } : undefined}>
            {!allowed.includes(k) && <Lock className="h-3 w-3" />}{t(label)}
          </button>
        ))}
      </div>

      {locked ? (
        <div className="space-y-2 rounded-md bg-muted/60 p-3 text-center text-sm">
          <p className="text-muted-foreground">{t('qa_card_locked')}</p>
          <Button type="button" size="sm" variant="outline" onClick={onUpgrade}>{t('plan_upgrade')}</Button>
        </div>
      ) : card.kind === 'tx' ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <div className="flex rounded-lg border border-border p-1">
              {['expense', 'income'].map((ty) => (
                <button key={ty} type="button" onClick={() => set({ type: ty, category: '' })} className={seg(d.type === ty)}>{t(`type_${ty}`)}</button>
              ))}
            </div>
            <AmountInput placeholder={`${t('tx_amount')} (${currency})`} value={d.amount} onChange={(v) => set({ amount: v })} className="min-w-0 flex-1" />
          </div>
          <div className="flex gap-2">
            <Select value={d.account_id || 'none'} onValueChange={(v) => set({ account_id: v === 'none' ? '' : v })}>
              <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_account_placeholder')} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('tx_no_account')}</SelectItem>
                {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{accountLabel(a)}({a.currency || 'TWD'})</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={d.category || 'none'} onValueChange={(v) => set({ category: v === 'none' ? '' : v })}>
              <SelectTrigger className="min-w-0 flex-1"><SelectValue placeholder={t('tx_category_placeholder')} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('tx_no_category')}</SelectItem>
                {txCategories.map((c) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-2">
            <NoteField placeholder={t('tx_note_placeholder')} value={d.note} onChange={(v) => set({ note: v })} className="flex-[2]" />
            <DateInput value={d.date} onChange={(v) => set({ date: v })} className="min-w-0 flex-1" />
          </div>
        </div>
      ) : card.kind === 'ev' ? (
        <div className="space-y-2">
          <Input placeholder={t('cal_title_placeholder')} value={d.title} onChange={(e) => set({ title: e.target.value })} />
          <div className="flex gap-2">
            <DateInput value={d.date} onChange={(v) => set({ date: v, end_date: d.end_date > v ? d.end_date : '' })} className="min-w-0 flex-1" />
            <TimeInput value={d.time} onChange={(v) => set({ time: v })} className="w-28" />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-9 shrink-0 text-xs text-muted-foreground">{t('cal_end')}</span>
            <DateInput value={d.end_date || d.date} min={d.date || undefined} onChange={(v) => set({ end_date: v })} className="min-w-0 flex-1" />
            <TimeInput value={d.end_time} onChange={(v) => set({ end_time: v })} className="w-28" />
          </div>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-xs text-muted-foreground">🔔 {t('cal_remind')}</span>
            <RemindSelect value={d.remind} hasTime={!!d.time} onChange={(v) => set({ remind: v })} />
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <textarea value={d.content} onChange={(e) => set({ content: e.target.value })} rows={2} maxLength={2000} placeholder={t('notes_add_placeholder')}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" />
          <TodoDueFields value={d} onChange={(v) => onChange({ ...d, ...v })} />
        </div>
      )}

      {!locked && (
        <Button type="button" className="mt-2 w-full" disabled={saving || !cardReady(card)} onClick={onSave}>{t('qa_card_save')}</Button>
      )}
    </div>
  );
}

