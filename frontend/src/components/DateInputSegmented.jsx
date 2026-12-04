import { useEffect, useRef, useState } from 'react';
import { Input } from './ui/input';
import { WheelDate, useTouch } from './WheelInputs';

function DateInputSegmentedTyped({ value, onChange, required }) {
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  const yearRef = useRef(null);
  const monthRef = useRef(null);
  const dayRef = useRef(null);

  useEffect(() => {
    // 編輯既有資料時,把原本的日期帶進三個欄位
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    setYear(m ? m[1] : '');
    setMonth(m ? m[2] : '');
    setDay(m ? m[3] : '');
  }, [value]);

  function emit(y, m, d) {
    if (y.length === 4 && m.length === 2 && d.length === 2) {
      onChange(`${y}-${m}-${d}`);
    }
  }

  function handleYear(e) {
    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
    setYear(v);
    emit(v, month, day);
    if (v.length === 4) monthRef.current?.focus();
  }

  function handleMonth(e) {
    const v = e.target.value.replace(/\D/g, '').slice(0, 2);
    setMonth(v);
    emit(year, v, day);
    if (v.length === 2) dayRef.current?.focus();
  }

  function handleDay(e) {
    const v = e.target.value.replace(/\D/g, '').slice(0, 2);
    setDay(v);
    emit(year, month, v);
  }

  function handleKeyDown(e, segment) {
    if (e.key !== 'Backspace') return;
    if (segment === 'month' && !month) yearRef.current?.focus();
    if (segment === 'day' && !day) monthRef.current?.focus();
  }

  return (
    <div className="flex items-center gap-1">
      <Input ref={yearRef} type="text" inputMode="numeric" placeholder="西元年" value={year} onChange={handleYear} required={required} className="w-20 text-center" maxLength={4} />
      <span className="text-muted-foreground">/</span>
      <Input ref={monthRef} type="text" inputMode="numeric" placeholder="月" value={month} onChange={handleMonth} onKeyDown={(e) => handleKeyDown(e, 'month')} required={required} className="w-14 text-center" maxLength={2} />
      <span className="text-muted-foreground">/</span>
      <Input ref={dayRef} type="text" inputMode="numeric" placeholder="日" value={day} onChange={handleDay} onKeyDown={(e) => handleKeyDown(e, 'day')} required={required} className="w-14 text-center" maxLength={2} />
    </div>
  );
}

// 手機(手指操作)改用上下滑動的滾輪(batch160),電腦照舊打字
export default function DateInputSegmented(props) {
  const touch = useTouch();
  if (touch) return <WheelDate value={props.value} onChange={props.onChange} required={props.required} min={props.min} />;
  return <DateInputSegmentedTyped {...props} />;
}
