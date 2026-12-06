// 紀念日圖示(public/anniv-icons),也用在記帳「說明」裡(batch167)
// 選單只列這 16 個;舊的 a02～a06、a09、a11、a12、a14 不再列出,選過的照樣顯示
export const ANNIV_ICONS = ['a17', 'a18', 'a08', 'a19', 'a07', 'a20', 'a21', 'a22', 'a23', 'a13', 'a01', 'a24', 'a10', 'a25', 'a15', 'a16'];
export const annivIconSrc = (key) => (key ? `/anniv-icons/${key}.png` : null);

// 說明裡的圖示存成文字 :a17: (資料庫不用改);顯示時換成圖
const TOKEN_RE = /:(a(?:0[1-9]|1\d|2[0-5])):/g;
const LEAD_RE = /^(?::a(?:0[1-9]|1\d|2[0-5]):)+/;
export const NOTE_ICON_MAX = 3;
export const iconToken = (key) => `:${key}:`;

// 開頭的圖示 → 圖示清單;後面 → 文字
export function splitNote(note) {
  const s = note || '';
  const lead = s.match(LEAD_RE)?.[0] || '';
  return { icons: [...lead.matchAll(TOKEN_RE)].map((m) => m[1]), text: s.slice(lead.length) };
}
export const joinNote = (icons, text) => icons.map(iconToken).join('') + (text || '');
export const hasNoteIcon = (note) => new RegExp(TOKEN_RE.source).test(note || '');

// 只能放文字的地方(Excel)換成表情符號
const ICON_EMOJI = {
  a01: '📷', a02: '📅', a03: '🗺️', a04: '🧭', a05: '⛰️', a06: '☕', a07: '🐾', a08: '❤️', a09: '✨', a10: '🌱', a11: '🌊', a12: '⛺', a13: '✈️',
  a14: '☀️', a15: '⭐', a16: '🦫', a17: '🎂', a18: '💍', a19: '🍼', a20: '🎓', a21: '💼', a22: '🏠', a23: '🥂', a24: '🏆', a25: '🌼',
};
export const noteToText = (note) => String(note || '').replace(TOKEN_RE, (_, k) => ICON_EMOJI[k] || '');

// 把 :a17: 換成小圖示
export function NoteText({ note, className = 'mx-px inline-block h-[1.15em] w-[1.15em] align-[-0.2em]' }) {
  const s = note || '';
  if (!hasNoteIcon(s)) return s;
  const out = [];
  let last = 0;
  for (const m of s.matchAll(TOKEN_RE)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(<img key={m.index} src={annivIconSrc(m[1])} alt="" className={className} />);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
