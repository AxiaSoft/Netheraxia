import { useEffect, useRef, useState } from 'react';
import { Glass } from 'glisse';
import { Check, Alert, Bulb } from './icons.jsx';

// Toast has no Glisse counterpart — the project's own, on Glass (per the skill).
export default function Toast({ toast }) {
  const [shown, setShown] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    if (toast && toast.id) {
      setShown(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShown(false), 3600);
    }
    return () => clearTimeout(timer.current);
  }, [toast]);

  const Icon = toast?.kind === 'success' ? Check : toast?.kind === 'error' ? Alert : Bulb;

  return (
    <div className={'nx-toast-wrap' + (shown && toast ? ' show' : '')}>
      <Glass className="nx-toast" style={{ borderRadius: 999 }} tint={toast?.kind === 'error' ? 'rgba(239,68,68,0.16)' : toast?.kind === 'success' ? 'rgba(34,197,94,0.16)' : undefined}>
        {toast ? <><Icon /> {toast.msg}</> : null}
      </Glass>
    </div>
  );
}
