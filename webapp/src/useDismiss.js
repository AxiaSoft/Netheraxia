import { useEffect, useRef } from 'react';

// useDismiss — tells a deliberate outside-tap dismiss from a stray click
// that merely landed on the modal scrim. On mobile, taps whose target
// moved (menu selects, mis-taps during height animations) deliver their
// click onto the scrim and would close the modal instantly; those are
// ignored here. ESC (no recent pointerdown) always dismisses.
export default function useDismiss() {
  const down = useRef({ at: 0, onScrim: false });
  useEffect(() => {
    const onPointerDown = (e) => {
      const t = e.target;
      down.current = {
        at: Date.now(),
        onScrim: !!(t && t.closest && t.closest('.lg-dialog-scrim, .lg-sheet-scrim')),
        onCloseControl: !!(t && t.closest && t.closest('.lg-sheet-close'))
      };
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, []);
  return () => {
    const d = down.current;
    if (d.onCloseControl) return true;   // the × button is always deliberate
    if (d.at && Date.now() - d.at < 800 && !d.onScrim) return false;
    return true;
  };
}
