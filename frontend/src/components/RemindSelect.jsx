import { useLanguage } from '../context/LanguageContext';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select';
import { normalizeRemind, remindChoices, remindLabel } from '../lib/eventRemind';

// batch182:提醒下拉選單(行程新增、編輯、快速新增、一句話助理、待辦共用同一組選項與文字)
export default function RemindSelect({ value, hasTime, onChange, className = 'flex-1' }) {
  const { t } = useLanguage();
  return (
    <Select value={normalizeRemind(value ?? 'none', hasTime)} onValueChange={onChange}>
      <SelectTrigger className={className}><SelectValue /></SelectTrigger>
      <SelectContent>
        {remindChoices(hasTime, value).map((v) => <SelectItem key={v} value={v}>{remindLabel(v, t)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
