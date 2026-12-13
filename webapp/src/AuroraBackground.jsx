import { useEffect, useRef } from 'react';

// Aurora Wave — one lightweight 3D scene: a flowing wave-terrain of glowing
// dust fading into the horizon, soft bokeh orbs and twinkling starlight.
// Tuned for low battery/CPU use: capped DPR, ~30 FPS on phones, reused typed
// arrays, cached sprites, zero allocations inside the frame loop.
// The canvas is marked data-glisse-backdrop so Glisse glass above bends it.

const FOV = 620;
const WAVE_Z_NEAR = 190, WAVE_Z_FAR = 2500;

function waveY(x, z, t) {
  return 118 * Math.sin(x * 0.0021 + z * 0.0012 + t * 0.00040)
       + 92 * Math.sin(z * 0.0030 - t * 0.00058 + x * 0.0009)
       + 42 * Math.sin((x - z) * 0.0015 + t * 0.00031);
}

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

const ORB_DEFS = [
  { u: 0.12, v: 0.24, r: 120, ph: 0.0, sp: 0.00021, si: 0 },
  { u: 0.84, v: 0.30, r: 150, ph: 1.9, sp: 0.00016, si: 1 },
  { u: 0.68, v: 0.78, r: 105, ph: 3.4, sp: 0.00026, si: 0 },
  { u: 0.22, v: 0.82, r: 88,  ph: 4.6, sp: 0.00019, si: 1 },
  { u: 0.50, v: 0.12, r: 70,  ph: 2.4, sp: 0.00030, si: 0 }
];

export default function AuroraBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: true });
    let VW = 0, VH = 0, DPR = 1;
    let reduceMotion = false;
    try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

    let waveRows = 0, waveCols = 0;
    let waveXs = null, waveZs = null;
    let waveSX = null, waveSY = null, waveW = null;
    let rowSpacing = 0, waveSpan = 0;
    let orbSprites = [];
    let stardust = [];
    let lastTs = 0;
    let raf = 0;

    const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

    function initWave() {
      const mobile = VW < 700;
      waveRows = reduceMotion ? 10 : (mobile ? 15 : 23);
      waveCols = reduceMotion ? 20 : (mobile ? 28 : 46);
      const X = Math.max(VW, 880) * 0.85;
      waveXs = new Float32Array(waveCols);
      for (let c = 0; c < waveCols; c++) waveXs[c] = (c / (waveCols - 1) - 0.5) * 2 * X;
      rowSpacing = (WAVE_Z_FAR - WAVE_Z_NEAR) / (waveRows - 1);
      waveSpan = WAVE_Z_FAR - WAVE_Z_NEAR + rowSpacing;
      waveZs = new Float32Array(waveRows);
      for (let r = 0; r < waveRows; r++) waveZs[r] = WAVE_Z_NEAR + r * rowSpacing;
      waveSX = new Float32Array(waveCols);
      waveSY = new Float32Array(waveCols);
      waveW = new Float32Array(waveCols);
    }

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
      initWave();
      const dustCount = reduceMotion ? 26 : (VW < 700 ? 44 : 80);
      stardust = Array.from({ length: dustCount }, makeStar);
    }

    function resize() {
      VW = window.innerWidth;
      VH = window.innerHeight;
      DPR = Math.min(window.devicePixelRatio || 1, VW < 700 ? 1.5 : 2);
      canvas.width = Math.floor(VW * DPR);
      canvas.height = Math.floor(VH * DPR);
      canvas.style.width = VW + 'px';
      canvas.style.height = VH + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      initScene();
    }

    function drawWave(dark, ts, speedMul) {
      const t = ts * speedMul;
      const zOff = (t * 0.012) % rowSpacing;
      const baseY = 335;
      for (let r = waveRows - 1; r >= 0; r--) {
        let z = waveZs[r] - zOff;
        if (z < WAVE_Z_NEAR) z += waveSpan;
        const depth = Math.max(0, Math.min(1, 1 - z / (WAVE_Z_FAR + 300)));
        const scale = FOV / (FOV + z);
        for (let c = 0; c < waveCols; c++) {
          const x = waveXs[c];
          const wy = waveY(x, z, t);
          waveW[c] = wy;
          waveSX[c] = x * scale + VW / 2;
          waveSY[c] = (baseY - wy) * scale + VH / 2;
        }
        const lineA = depth * (dark ? 0.15 : 0.10);
        if (lineA > 0.012) {
          ctx.beginPath();
          ctx.moveTo(waveSX[0], waveSY[0]);
          for (let c = 1; c < waveCols; c++) ctx.lineTo(waveSX[c], waveSY[c]);
          ctx.lineWidth = 1;
          ctx.strokeStyle = 'hsla(272, 88%, ' + (dark ? 62 : 48) + '%, ' + lineA + ')';
          ctx.stroke();
        }
        for (let c = 0; c < waveCols; c++) {
          const crestN = Math.max(0, waveW[c]) / 180;
          const a = depth * (dark ? 0.42 : 0.26) * (0.42 + crestN * 0.85);
          if (a < 0.02) continue;
          const size = Math.max(1, Math.round(1 + depth * 1.9 + crestN * 1.2));
          const hue = 262 + crestN * 38;
          ctx.fillStyle = 'hsla(' + hue + ', 92%, ' + (dark ? 66 : 52) + '%, ' + a + ')';
          ctx.fillRect(Math.round(waveSX[c] - size / 2), Math.round(waveSY[c] - size / 2), size, size);
        }
      }
    }

    function drawOrbs(dark, ts, speedMul) {
      const t = ts * speedMul;
      for (let i = 0; i < ORB_DEFS.length; i++) {
        const o = ORB_DEFS[i];
        const x = o.u * VW + Math.sin(t * o.sp + o.ph) * 36;
        const y = o.v * VH + Math.cos(t * o.sp * 0.8 + o.ph) * 26;
        const pulse = 0.62 + 0.38 * Math.sin(t * 0.00042 + o.ph * 1.7);
        const a = pulse * (dark ? 0.5 : 0.34);
        if (a < 0.03) continue;
        const rad = o.r * (0.9 + 0.1 * pulse);
        ctx.globalAlpha = a;
        ctx.drawImage(orbSprites[o.si], x - rad, y - rad, rad * 2, rad * 2);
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

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const frameMin = VW < 700 ? 32 : 15;
      if (ts - lastTs < frameMin) return;
      lastTs = ts;
      const dark = isDark();
      const speedMul = reduceMotion ? 0.3 : 1;
      ctx.clearRect(0, 0, VW, VH);
      drawStars(dark, ts);
      drawWave(dark, ts, speedMul);
      drawOrbs(dark, ts, speedMul);
    }

    const onVisibility = () => { lastTs = 0; };
    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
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
