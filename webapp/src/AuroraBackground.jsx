import { useEffect, useRef } from 'react';

// Aurora — glowing bokeh orbs that react to the mouse (drift toward the
// cursor and light up when it is near), twinkling starlight and aurora
// layers. Tuned for low battery/CPU use: capped DPR, ~30 FPS on phones,
// cached sprites, zero allocations inside the frame loop.
// The canvas is marked data-glisse-backdrop so Glisse glass above bends it.

const FOV = 620;

function makeOrbSprite(r, g, b) {
  const s = document.createElement('canvas');
  s.width = s.height = 128;
  const c = s.getContext('2d');
  const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.55)');
  grad.addColorStop(0.55, 'rgba(' + r + ',' + g + ',' + b + ',0.16)');
  grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  return s;
}

// pull = how eagerly the orb follows the cursor; depth varies per orb
const ORB_DEFS = [
  { u: 0.12, v: 0.24, r: 120, ph: 0.0, sp: 0.00021, si: 0, pull: 0.055 },
  { u: 0.84, v: 0.30, r: 150, ph: 1.9, sp: 0.00016, si: 1, pull: 0.032 },
  { u: 0.68, v: 0.78, r: 105, ph: 3.4, sp: 0.00026, si: 0, pull: 0.075 },
  { u: 0.22, v: 0.82, r: 88,  ph: 4.6, sp: 0.00019, si: 1, pull: 0.10 },
  { u: 0.50, v: 0.12, r: 70,  ph: 2.4, sp: 0.00030, si: 0, pull: 0.13 }
];

export default function AuroraBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: true });
    let VW = 0, VH = 0, DPR = 1;
    let reduceMotion = false;
    try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    let orbSprites = [];
    let stardust = [];
    // smoothed cursor position (0..1 of viewport), plus live orb positions
    let mx = 0.5, my = 0.5, tx = 0.5, ty = 0.5, pointerActive = false;
    let orbX = null, orbY = null;
    let lastTs = 0;
    let raf = 0;

    const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

    function makeStar() {
      return {
        x: (Math.random() - 0.5) * 3200,
        y: -Math.random() * 1500 - 40,
        z: Math.random() * 2200 + 150,
        phase: Math.random() * Math.PI * 2,
        hue: 250 + Math.random() * 40
      };
    }

    function initScene() {
      orbSprites = [makeOrbSprite(168, 85, 247), makeOrbSprite(232, 121, 249)];
      const dustCount = reduceMotion ? 26 : (VW < 700 ? 30 : 80);
      stardust = Array.from({ length: dustCount }, makeStar);
      orbX = new Float32Array(ORB_DEFS.length);
      orbY = new Float32Array(ORB_DEFS.length);
      for (let i = 0; i < ORB_DEFS.length; i++) {
        orbX[i] = ORB_DEFS[i].u * VW;
        orbY[i] = ORB_DEFS[i].v * VH;
      }
    }

    function resize() {
      VW = window.innerWidth;
      VH = window.innerHeight;
      DPR = Math.min(window.devicePixelRatio || 1, VW < 700 ? 1.25 : 2);
      canvas.width = Math.floor(VW * DPR);
      canvas.height = Math.floor(VH * DPR);
      canvas.style.width = VW + 'px';
      canvas.style.height = VH + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      initScene();
    }

    function onPointerMove(e) {
      tx = e.clientX / VW;
      ty = e.clientY / VH;
      pointerActive = true;
    }

    function drawOrbs(dark, ts, speedMul, dt) {
      const t = ts * speedMul;
      // smooth the cursor so orbs glide, never snap
      mx += (tx - mx) * 0.06 * dt;
      my += (ty - my) * 0.06 * dt;
      const cursorX = mx * VW, cursorY = my * VH;
      for (let i = 0; i < ORB_DEFS.length; i++) {
        const o = ORB_DEFS[i];
        // autonomous drift around the home position
        const hx = o.u * VW + Math.sin(t * o.sp + o.ph) * 36;
        const hy = o.v * VH + Math.cos(t * o.sp * 0.8 + o.ph) * 26;
        if (pointerActive && !reduceMotion) {
          // ease toward the cursor at this orb's own eagerness
          orbX[i] += (hx + (cursorX - hx) * o.pull - orbX[i]) * 0.05 * dt;
          orbY[i] += (hy + (cursorY - hy) * o.pull - orbY[i]) * 0.05 * dt;
        } else {
          orbX[i] += (hx - orbX[i]) * 0.05 * dt;
          orbY[i] += (hy - orbY[i]) * 0.05 * dt;
        }
        // proximity glow: the closer the cursor, the brighter the orb
        const dist = pointerActive ? Math.hypot(cursorX - orbX[i], cursorY - orbY[i]) : 1e9;
        const near = Math.max(0, 1 - dist / (o.r * 2.4));
        const pulse = 0.62 + 0.38 * Math.sin(t * 0.00042 + o.ph * 1.7);
        const a = (pulse * 0.62 + near * 0.55) * (dark ? 0.5 : 0.36);
        if (a < 0.03) continue;
        const rad = o.r * (0.9 + 0.1 * pulse + near * 0.3);
        ctx.globalAlpha = Math.min(1, a);
        ctx.drawImage(orbSprites[o.si], orbX[i] - rad, orbY[i] - rad, rad * 2, rad * 2);
      }
      ctx.globalAlpha = 1;
    }

    function drawStars(dark, ts) {
      for (let i = 0; i < stardust.length; i++) {
        const s = stardust[i];
        const scale = FOV / (FOV + s.z);
        const px = s.x * scale + VW / 2;
        const py = s.y * scale + VH / 2;
        if (px < -4 || px > VW + 4 || py < -4 || py > VH + 4) continue;
        const depth = 1 - s.z / 2350;
        const tw = 0.55 + 0.45 * Math.sin(ts * 0.001 + s.phase);
        const a = depth * tw * (dark ? 0.7 : 0.38);
        if (a < 0.03) continue;
        const size = depth > 0.72 ? 2 : 1;
        ctx.fillStyle = 'hsla(' + s.hue + ', 85%, ' + (dark ? 78 : 46) + '%, ' + a + ')';
        ctx.fillRect(Math.round(px), Math.round(py), size, size);
      }
    }

    function drawFrame(ts, dt) {
      const dark = isDark();
      const speedMul = reduceMotion ? 0.3 : 1;
      ctx.clearRect(0, 0, VW, VH);
      drawStars(dark, ts);
      drawOrbs(dark, ts, speedMul, dt);
    }

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const frameMin = VW < 700 ? 40 : 15;
      if (ts - lastTs < frameMin) return;
      const dt = Math.min(3, Math.max(0.25, (ts - lastTs) / 16.67)) || 1;
      lastTs = ts;
      drawFrame(ts, dt);
    }

    // Phones/tablets get a single static frame: animating the canvas makes
    // every glass surface re-frost its backdrop each frame — the main
    // source of mobile lag. The scene is redrawn on resize/theme change.
    const touchLike = () =>
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768 ||
      document.documentElement.dataset.perf === 'low';

    function start() {
      cancelAnimationFrame(raf);
      if (document.documentElement.dataset.perf === 'low') {
        ctx.clearRect(0, 0, VW, VH);   // effects tier says: no backdrop scene
        return;
      }
      if (touchLike()) {
        lastTs = performance.now();
        drawFrame(lastTs, 1);
      } else {
        lastTs = 0;
        raf = requestAnimationFrame(frame);
      }
    }

    const onVisibility = () => { lastTs = 0; };
    const onAttr = () => {
      try {
        if (document.documentElement.dataset.perf === 'low') {
          cancelAnimationFrame(raf);
          ctx.clearRect(0, 0, VW, VH);
        } else if (touchLike()) {
          drawFrame(performance.now(), 1);
        }
      } catch (e) {}
    };
    const themeObserver = new MutationObserver(onAttr);
    try { resize(); start(); } catch (e) { /* the backdrop must never take the app down */ }
    try { themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-perf'] }); } catch (e) {}
    window.addEventListener('resize', () => { try { resize(); start(); } catch (e) {} });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <>
      <div className="bg-base" />
      <div className="bg-aurora" data-glisse-backdrop="">
        <span className="aurora a1" />
        <span className="aurora a2" />
        <span className="aurora a3" />
      </div>
      <div className="horizon-glow" />
      <canvas id="spaceCanvas" ref={canvasRef} data-glisse-backdrop="" />
    </>
  );
}
