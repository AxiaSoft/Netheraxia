import { useEffect, useRef } from 'react';

// HeightBox — animates a container's height whenever its content grows or
// shrinks, using Glisse's motion token (--lg-ease). The inner div defines
// the natural height (measured with ResizeObserver); the outer div lerps
// to it and returns to `auto` when the transition settles, so nothing is
// ever left constrained. Honors prefers-reduced-motion via CSS.
export default function HeightBox({ children, className, style }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const startedRef = useRef(false);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const apply = () => {
      const target = inner.offsetHeight;
      if (!startedRef.current) {
        startedRef.current = true;
        outer.style.height = 'auto';
        return;
      }
      // freeze the currently rendered height (works mid-transition too)
      if (outer.style.height === 'auto' || outer.style.height === '') {
        outer.style.height = outer.offsetHeight + 'px';
        void outer.offsetHeight; // reflow so the next set transitions
      }
      outer.style.height = target + 'px';
    };

    const onEnd = (e) => {
      if (e.target === outer && e.propertyName === 'height') outer.style.height = 'auto';
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(inner);
    outer.addEventListener('transitionend', onEnd);
    return () => {
      ro.disconnect();
      outer.removeEventListener('transitionend', onEnd);
    };
  }, []);

  return (
    <div ref={outerRef} className={'height-box' + (className ? ' ' + className : '')} style={style}>
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
