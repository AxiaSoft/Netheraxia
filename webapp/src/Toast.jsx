import { useEffect, useRef, useState } from 'react';
import { Glass } from 'glisse';
import { Check, Alert, Bulb, Sparkles } from './icons.jsx';

// Liquid-glass notifications on Glass (per the skill). A titled card for
// real notifications (welcome, success, …), a compact row when there is
// only a message. Duration stays 3.6s. No emoji — SVG icons only.
export default function Toast({ toast }) {
  const [shown, setShown] = useState(false);
  const [alive, setAlive] = useState(false);
  const timer = useRef(null);
  const aliveTimer = useRef(null);

  useEffect(() => {
    if (toast && toast.id) {
      setShown(true);
      setAlive(true);
      clearTimeout(timer.current);
      clearTimeout(aliveTimer.current);
      timer.current = setTimeout(() => setShown(false), 3600);
    }
    return () => clearTimeout(timer.current);
  }, [toast]);

  // A hidden toast must not linger in the DOM: once its fade-out is done the
  // card unmounts, so nothing invisible can sit over the bottom navbar and
  // swallow its taps (and no stale backdrop-filter keeps compositing).
  useEffect(() => {
    if (shown) return;
    clearTimeout(aliveTimer.current);
    aliveTimer.current = setTimeout(() => setAlive(false), 450);
    return () => clearTimeout(aliveTimer.current);
  }, [shown]);

  const kind = toast?.kind || 'info';
  const Icon = kind === 'success' ? Check : kind === 'error' ? Alert : kind === 'welcome' ? Sparkles : Bulb;

  return (
    <div className={'nx-toast-wrap' + (shown && toast ? ' show' : '')} aria-live="polite">
      {toast && alive ? (
        <Glass className={'nx-toast' + (toast.title ? ' titled' : '') + ' is-' + kind}>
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
