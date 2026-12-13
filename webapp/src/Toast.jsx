import { useEffect, useRef, useState } from 'react';
import { Glass } from 'glisse';
import { Check, Alert, Bulb, Sparkles } from './icons.jsx';

// Liquid-glass notifications on Glass (per the skill). A titled card for
// real notifications (welcome, success, …), a compact row when there is
// only a message. Duration stays 3.6s. No emoji — SVG icons only.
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

  const kind = toast?.kind || 'info';
  const Icon = kind === 'success' ? Check : kind === 'error' ? Alert : kind === 'welcome' ? Sparkles : Bulb;

  return (
    <div className={'nx-toast-wrap' + (shown && toast ? ' show' : '')} aria-live="polite">
      {toast ? (
        <Glass
          className={'nx-toast' + (toast.title ? ' titled' : '') + ' is-' + kind}
          tint={kind === 'error' ? 'rgba(239,68,68,0.16)'
            : kind === 'success' ? 'rgba(34,197,94,0.16)'
            : kind === 'welcome' ? 'rgba(168,85,247,0.18)'
            : undefined}
        >
          <span className="nx-toast-icon"><Icon /></span>
          <span className="nx-toast-body">
            {toast.title ? <b className="nx-toast-title">{toast.title}</b> : null}
            <span className="nx-toast-msg">{toast.msg}</span>
          </span>
        </Glass>
      ) : null}
    </div>
  );
}
