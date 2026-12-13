import { useEffect, useRef } from 'react';

// HeightBox — animates a container's height whenever its content grows or
// shrinks, using Glisse's motion token (--lg-ease). The outer div always
// keeps an explicit pixel height (so the previous height is known and CSS
// can transition to the new one); the inner div defines the natural height,
// measured with ResizeObserver. Honors prefers-reduced-motion via CSS.
export default function HeightBox({ children, className, style }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const apply = () => {
      const target = inner.offsetHeight;
      // jsdom / zero-layout guards: never collapse real content to 0
      if (target > 0) outer.style.height = target + 'px';
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outerRef} className={'height-box' + (className ? ' ' + className : '')} style={style}>
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
