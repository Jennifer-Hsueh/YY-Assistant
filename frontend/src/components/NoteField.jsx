import { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ANNIV_ICONS, NOTE_ICON_MAX, annivIconSrc, joinNote, splitNote } from '../lib/annivIcons';

// 記帳「說明」欄(batch167):右邊的笑臉可以加紀念日圖示(最多 3 個),圖示排在文字前面,點圖示拿掉
export default function NoteField({ value, onChange, placeholder, className = '' }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const { icons, text } = splitNote(value);

  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);

  const add = (k) => {
    if (icons.length >= NOTE_ICON_MAX) return;
    onChange(joinNote([...icons, k], text));
    if (icons.length + 1 >= NOTE_ICON_MAX) setOpen(false);
  };

  return (
    <div ref={boxRef} className={`relative flex h-9 min-w-0 items-center rounded-md border border-input bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring ${className}`}>
      {icons.length > 0 && (
        <span className="flex shrink-0 items-center gap-0.5 pl-1.5">
          {icons.map((k, i) => (
            <button key={`${k}${i}`} type="button" aria-label={t('note_icon_remove')} onClick={() => onChange(joinNote(icons.filter((_, j) => j !== i), text))}>
              <img src={annivIconSrc(k)} alt="" className="h-6 w-6" />
            </button>
          ))}
        </span>
      )}
      <input
        type="text"
        value={text}
        placeholder={icons.length ? '' : placeholder}
        onChange={(e) => onChange(joinNote(icons, e.target.value))}
        className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
      />
      <button
        type="button"
        aria-label={t('note_icon_add')}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-full shrink-0 items-center px-2 ${open ? 'text-primary' : 'text-muted-foreground'} hover:text-primary`}
      >
        <Smile className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 grid w-[17.5rem] grid-cols-8 gap-1 rounded-lg border border-border bg-card p-2 shadow-lg">
          {ANNIV_ICONS.map((k) => (
            <button key={k} type="button" onClick={() => add(k)} disabled={icons.length >= NOTE_ICON_MAX} className="rounded-full disabled:opacity-40">
              <img src={annivIconSrc(k)} alt="" className="h-7 w-7" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
