import { useEffect, useRef, useState } from 'react';
import { Check, AlertCircle } from 'lucide-react';

// batch182:全站共用的提示(lib/toast.js 的 showToast)
export default function ToastHost() {
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  useEffect(() => {
    const on = (e) => {
      clearTimeout(timer.current);
      setToast({ ...e.detail, key: Date.now() });
      timer.current = setTimeout(() => setToast(null), 1800);
    };
    window.addEventListener('yy:toast', on);
    return () => { window.removeEventListener('yy:toast', on); clearTimeout(timer.current); };
  }, []);
  if (!toast) return null;
  return (
    <div key={toast.key} role="status" aria-live="polite"
      className={`fixed left-1/2 top-[calc(1.5rem+env(safe-area-inset-top))] z-[60] flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-sm shadow-lg ${toast.kind === 'error' ? 'bg-destructive text-destructive-foreground' : 'bg-foreground text-background'}`}>
      {toast.kind === 'error' ? <AlertCircle className="h-4 w-4" /> : <Check className="h-4 w-4" />}{toast.msg}
    </div>
  );
}
