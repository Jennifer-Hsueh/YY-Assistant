import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { SCARVES, SCARF_COST, OUTFITS, OUTFIT_COST, outfitThumb } from '../../lib/scarf';

// batch189:小河狸的商店(錢包、分頁、購買確認、兌換棒棒糖、小帳本)
// 暫時只用樹枝／棉花糖／棒棒糖,不用真錢。貼紙、紙膠帶、日記封面之後加在分頁裡
export const ICON = { twig: '/beaver/twig.webp', treat: '/beaver/cotton-candy.webp', lollipop: '/beaver/lollipop.webp' };
const STYLES = ['spring', 'seaside', 'autumn', 'night'];
const TABS = ['beaver', 'exchange', 'log'];

const Coin = ({ item, n, className = 'h-4' }) => (
  <span className="inline-flex items-center gap-0.5 font-amount"><img src={ICON[item]} alt="" className={`${className} w-auto`} />{n}</span>
);

export default function Shop({ bv, busy, t, onScarf, onOutfit, onExchange }) {
  const [tab, setTab] = useState('beaver');
  const [ask, setAsk] = useState(null); // { text, item, cost, run }
  const [n, setN] = useState(1);
  const rate = bv.exchange_rate || 5;
  const maxN = Math.max(1, Math.min(20, Math.floor(bv.treats / rate)));

  function buy(text, item, cost, run) {
    setAsk({ text, item, cost, run });
  }
  async function confirm() {
    const a = ask;
    setAsk(null);
    await a.run();
  }

  return (
    <>
      {/* 錢包 */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">🛍️ {t('shop_title')}</span>
        <span className="flex items-center gap-3 text-xs text-muted-foreground">
          <Coin item="twig" n={bv.twigs} className="h-3" />
          <Coin item="treat" n={bv.treats} />
          <Coin item="lollipop" n={bv.lollipops || 0} />
        </span>
      </div>
      <div className="flex gap-1 border-b">
        {TABS.map((k) => (
          <button key={k} type="button" onClick={() => { setTab(k); setAsk(null); }}
            className={`-mb-px border-b-2 px-3 py-1.5 text-xs transition-colors ${tab === k ? 'border-foreground font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
            {t(`shop_tab_${k}`)}
          </button>
        ))}
      </div>

      {/* 購買確認 */}
      {ask && (
        <div className="rounded-lg border bg-muted/50 p-3">
          <p>{ask.text}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            {t('shop_pay')} <Coin item={ask.item} n={ask.cost} className="h-3.5" />
            <span>・{t('shop_left')}</span>
            <Coin item={ask.item} n={(ask.item === 'treat' ? bv.treats : bv.lollipops || 0) - ask.cost} className="h-3.5" />
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setAsk(null)} className="rounded-md border px-3 py-1 text-xs hover:bg-muted">{t('cancel')}</button>
            <button type="button" disabled={busy} onClick={confirm} className="rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground disabled:opacity-50">{t('shop_confirm')}</button>
          </div>
        </div>
      )}

      {tab === 'beaver' && (
        <>
          <p className="text-xs text-muted-foreground">{t('shop_scarves')}</p>
          <div className="flex flex-wrap items-center gap-2.5">
            {SCARVES.map((s) => {
              const owned = (bv.scarves || ['red']).includes(s.id);
              const on = (bv.scarf || 'red') === s.id;
              const poor = !owned && bv.treats < SCARF_COST;
              return (
                <button key={s.id} type="button" aria-label={t(`scarf_${s.id}`)} title={t(`scarf_${s.id}`)}
                  disabled={busy || on || poor}
                  onClick={() => (owned ? onScarf(s.id) : buy(t('shop_ask_scarf').replace('{name}', t(`scarf_${s.id}`)), 'treat', SCARF_COST, () => onScarf(s.id)))}
                  className={`relative h-9 w-9 rounded-full ring-offset-2 ring-offset-card ${on ? 'ring-2 ring-foreground' : ''} ${poor ? 'opacity-40' : ''}`}
                  style={{ background: s.color }}>
                  {!owned && (
                    <span className="absolute -bottom-1.5 -right-1.5 flex items-center gap-px rounded-full bg-card px-1 text-[10px] font-medium shadow">
                      <img src={ICON.treat} alt="" className="h-3 w-auto" />{SCARF_COST}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="pt-1 text-xs text-muted-foreground">{t('shop_outfits')}</p>
          {/* 吊帶衣:買過的點了就換穿;最前面是「不穿」 */}
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {['none', ...OUTFITS].map((o) => {
              const owned = o === 'none' || (bv.outfits || []).includes(o);
              const on = (bv.outfit || 'none') === o;
              const poor = !owned && bv.treats < OUTFIT_COST;
              return (
                <button key={o} type="button" aria-label={t(`outfit_${o}`)} title={t(`outfit_${o}`)}
                  disabled={busy || on || poor}
                  onClick={() => (owned ? onOutfit(o) : buy(t('shop_ask_outfit').replace('{name}', t(`outfit_${o}`)), 'treat', OUTFIT_COST, () => onOutfit(o)))}
                  className={`relative flex flex-col items-center rounded-lg border p-1 ${on ? 'border-foreground bg-muted' : 'border-border'} ${poor ? 'opacity-40' : 'hover:bg-muted'}`}>
                  {o === 'none'
                    ? <span className="flex aspect-square w-full items-center justify-center text-lg">🚫</span>
                    : <img src={outfitThumb(o)} alt="" loading="lazy" className="aspect-square w-full object-contain" />}
                  <span className="w-full truncate text-center text-[10px] leading-4">{t(`outfit_${o}`)}</span>
                  {!owned && (
                    <span className="absolute -right-1 -top-1.5 flex items-center gap-px rounded-full bg-card px-1 text-[10px] font-medium shadow">
                      <img src={ICON.treat} alt="" className="h-3 w-auto" />{OUTFIT_COST}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === 'exchange' && (
        <>
          <p className="flex items-center gap-1.5"><Coin item="treat" n={rate} /> → <Coin item="lollipop" n={1} /></p>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="-" disabled={n <= 1} onClick={() => setN((v) => Math.max(1, v - 1))} className="h-7 w-7 rounded-md border disabled:opacity-40">−</button>
            <span className="w-16 text-center"><Coin item="lollipop" n={Math.min(n, maxN)} /></span>
            <button type="button" aria-label="+" disabled={n >= maxN} onClick={() => setN((v) => Math.min(maxN, v + 1))} className="h-7 w-7 rounded-md border disabled:opacity-40">+</button>
            <button type="button" disabled={busy || bv.treats < rate}
              onClick={() => { const k = Math.min(n, maxN); buy(t('shop_ask_exchange').replace('{n}', k), 'treat', k * rate, async () => { await onExchange(k); setN(1); }); }}
              className="ml-auto rounded-md bg-primary px-3 py-1 text-xs text-primary-foreground disabled:opacity-40">
              {t('shop_exchange')}
            </button>
          </div>
          {bv.treats < rate && <p className="text-xs text-muted-foreground">{t('shop_need_treats').replace('{n}', rate - bv.treats)}</p>}
          <p className="text-xs text-muted-foreground">{t('lolli_how')}</p>
        </>
      )}

      {tab === 'log' && <Ledger t={t} key={`${bv.twigs}-${bv.treats}-${bv.lollipops}`} />}
    </>
  );
}

// 小帳本:每一筆進出(日期、+/−、原因、剩餘)
function Ledger({ t }) {
  const [item, setItem] = useState('');
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    setRows(null);
    setErr(false);
    api.beaverLog({ item }).then((r) => { if (alive) { setRows(r.log); setMore(r.more); } }).catch(() => alive && setErr(true));
    return () => { alive = false; };
  }, [item]);
  async function loadMore() {
    const last = rows[rows.length - 1];
    const r = await api.beaverLog({ item, before: last.created_at });
    setRows((x) => [...x, ...r.log]);
    setMore(r.more);
  }
  const reason = (x) => {
    const base = t(`log_${x.reason}`);
    if (base === `log_${x.reason}`) return x.reason;
    let ref = x.ref || '';
    if (x.reason === 'scarf') ref = t(`scarf_${x.ref}`);
    if (x.reason === 'outfit') ref = t(`outfit_${x.ref}`);
    if (x.reason === 'place') ref = t(`room_style_${STYLES[Number(x.ref) - 1] || STYLES[0]}`);
    return base.replace('{ref}', ref).replace('{n}', x.balance);
  };
  const when = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {['', 'twig', 'treat', 'lollipop'].map((k) => (
          <button key={k || 'all'} type="button" onClick={() => setItem(k)}
            className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${item === k ? 'border-primary bg-primary/10' : 'border-border text-muted-foreground hover:bg-muted'}`}>
            {k ? <img src={ICON[k]} alt="" className="h-3.5 w-auto" /> : null}{t(k ? `log_item_${k}` : 'log_all')}
          </button>
        ))}
      </div>
      {err ? <p className="text-muted-foreground">{t('load_failed')}</p> : !rows ? <p className="text-muted-foreground">{t('loading')}</p> : rows.length === 0 ? <p className="text-muted-foreground">{t('log_empty')}</p> : (
        <ul className="divide-y">
          {rows.map((x) => (
            <li key={x.id} className="flex items-center gap-2 py-1.5">
              <span className="w-[4.5rem] shrink-0 font-amount text-[11px] text-muted-foreground">{when(x.created_at)}</span>
              <img src={ICON[x.item]} alt="" className="h-4 w-5 shrink-0 object-contain" />
              <span className="min-w-0 flex-1 leading-snug">{reason(x)}</span>
              <span className={`w-10 shrink-0 text-right font-amount ${x.delta > 0 ? 'text-emerald-700' : x.delta < 0 ? 'text-rose-700' : 'text-muted-foreground'}`}>{x.delta > 0 ? `+${x.delta}` : x.delta < 0 ? `−${-x.delta}` : ''}</span>
              <span className="w-12 shrink-0 text-right text-[11px] text-muted-foreground">{t('log_left').replace('{n}', x.balance)}</span>
            </li>
          ))}
        </ul>
      )}
      {more && <button type="button" onClick={loadMore} className="w-full text-center text-xs text-muted-foreground underline">{t('log_more')}</button>}
    </>
  );
}
