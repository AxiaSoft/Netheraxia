import React, { useEffect, useRef, useState } from 'react';

// Admin-controlled background — two-layer swap engine.
//
// The rules (they are the whole point of this file):
//   • the current background stays visible until the new one is fully
//     ready — no empty frame, no black box, ever;
//   • images preload off-screen and are awaited with HTMLImageElement.decode()
//     where the browser supports it; videos wait for canplay;
//   • once ready the new layer crossfades in; the old one is only dropped
//     afterwards (it actually stays mounted underneath until the next swap);
//   • stale loads never win: each desired change bumps a generation counter
//     and only the latest generation may swap in;
//   • if the new source fails, the current background is kept;
//   • with nothing valid to show at all, the plain site background is the
//     stable fallback.
//
// Nothing here remounts on React keys — layers move between two fixed
// slots (prev / cur), so a theme switch or a login re-render can never
// tear the background down.

const PRESETS = ['aurora', 'waves', 'stars', 'mesh', 'particles', 'depth3d'];

function sceneCfg(status, theme) {
  const single = !(status && (status.bgSingle === 0 || status.bgSingle === false));
  if (single) {
    return {
      preset: (status && status.bgPreset) || '',
      url: (status && status.bgMediaUrl) || '',
      video: !!(status && (status.bgMediaVideo === 1 || status.bgMediaVideo === true))
    };
  }
  const k = theme === 'light' ? 'Light' : 'Dark';
  return {
    preset: (status && status['bg' + k + 'Preset']) || '',
    url: (status && status['bg' + k + 'MediaUrl']) || '',
    video: !!(status && status['bg' + k + 'MediaVideo'] === 1 || status['bg' + k + 'MediaVideo'] === true)
  };
}

function layerOf(cfg) {
  const preset = (cfg && cfg.preset) || '';
  if (PRESETS.includes(preset)) return { id: 'scene:' + preset, kind: 'scene', preset };
  const url = (cfg && cfg.url) || '';
  // nothing configured → the site's own lightweight 3D skin (depth3d)
  if (!url) return { id: 'scene:depth3d', kind: 'scene', preset: 'depth3d' };
  const video = !!(cfg && cfg.video) || /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url);
  return { id: (video ? 'video:' : 'img:') + url, kind: video ? 'video' : 'img', url };
}

// Preload away from the shown layers. Resolves with the layer plus the
// live media element (reused on reveal → no re-fetch, no black first
// frame). Rejects only on a real load error; there is no give-up timer —
// a slow-but-valid source simply swaps in whenever it is ready, and the
// background the visitor already has keeps showing until then.
function preloadLayer(layer, cache) {
  return new Promise((resolve, reject) => {
    const cached = layer.kind !== 'none' && cache && cache.get(layer.id);
    if (cached) {
      resolve({ ...layer, el: cached });
      return;
    }
    if (layer.kind === 'img') {
      const img = new Image();
      img.onload = () => {
        const done = () => resolve({ ...layer, el: img });
        if (typeof img.decode === 'function') {
          // decode() pre-warms the bitmap — but on large images (multi-MB
          // data-URLs) WebKit can leave it pending forever. The image is
          // already loaded here, so stop waiting at the latest after a
          // moment and reveal it; a slow decode never blocks the swap.
          let settled = false;
          const finish = () => { if (!settled) { settled = true; done(); } };
          img.decode().then(finish, finish);
          setTimeout(finish, 1200);
        } else done();
      };
      img.onerror = () => reject(new Error('bg image failed'));
      img.src = layer.url;
    } else if (layer.kind === 'video') {
      const v = document.createElement('video');
      v.muted = true;
      v.preload = 'auto';
      v.oncanplay = () => resolve({ ...layer, el: v });
      v.onerror = () => reject(new Error('bg video failed'));
      v.src = layer.url;
      try { v.load(); } catch (e) { reject(e); }
    } else {
      resolve({ ...layer, el: null }); // scene / none — pure CSS, always ready
    }
  });
}

// The preloaded element is appended as-is (it already decoded), so the
// layer paints its first frame instantly when the fade starts.
function MediaHolder({ layer, className }) {
  const hostRef = useRef(null);
  useEffect(() => {
    const host = hostRef.current;
    const el = layer && layer.el;
    if (!host || !el) return;
    el.className = 'bg-media-el';
    if (layer.kind === 'video') {
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.autoplay = true;
      try { const p = el.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    host.appendChild(el);
    return () => { try { host.removeChild(el); } catch (e) {} };
  }, [layer]);
  return <div ref={hostRef} className={className} aria-hidden="true" />;
}

function LayerView({ layer, fade }) {
  // fade: the incoming layer rises 0 → 1; a layer that was already
  // showing (kept underneath) is mounted visible and never re-fades.
  const [shown, setShown] = useState(!fade);
  useEffect(() => {
    if (!fade) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setShown(true));
    });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [fade]);

  const cls = 'bg-layer' + (shown ? ' in' : '');
  if (layer.kind === 'scene') {
    return (
      <div className={cls + ' bg-preset bg-' + layer.preset} aria-hidden="true">
        <i /><i /><i /><i /><i /><i />
      </div>
    );
  }
  return (
    <div
      className={cls}
      style={layer.kind === 'none' ? { background: 'var(--bg)' } : undefined}
    >
      <MediaHolder layer={layer} className="bg-media" />
    </div>
  );
}

export default function BgMedia({ status, theme }) {
  const cfg = sceneCfg(status, theme);
  const desired = layerOf(cfg);

  // Two slots: `cur` is what the visitor sees (revealed or fading in),
  // `prev` is the previous one kept mounted underneath until the next swap.
  const [layers, setLayers] = useState({ prev: null, cur: null });
  const layersRef = useRef(layers);
  layersRef.current = layers;
  const genRef = useRef(0);
  const timersRef = useRef([]);
  const cacheRef = useRef(new Map()); // warm media elements for instant swaps back

  useEffect(() => {
    const want = desired;
    const st = layersRef.current;
    // a new desired setting invalidates any in-flight load
    const gen = ++genRef.current;

    if (st.cur && st.cur.id === want.id) return;      // already showing
    if (st.prev && st.prev.id === want.id) {
      // flip back to the layer still mounted underneath (fast theme or
      // settings toggling) — bring it forward again, no reload
      setLayers({ prev: st.cur, cur: st.prev });
      return;
    }

    let alive = true;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    preloadLayer(want, cacheRef.current).then((ready) => {
      if (!alive || genRef.current !== gen) return;   // stale — drop
      setLayers((L) => ({ prev: L.cur, cur: ready }));
      // once the crossfade has finished, drop the covered layer from the
      // DOM (mission rule) and keep its element warm for instant return
      const t = setTimeout(() => {
        setLayers((s) => {
          if (!s.prev || (s.cur && s.cur.id !== ready.id)) return s;
          if (s.prev.el && s.prev.id) {
            const map = cacheRef.current;
            map.set(s.prev.id, s.prev.el);
            if (map.size > 4) map.delete(map.keys().next().value);
          }
          return { prev: null, cur: s.cur };
        });
      }, 700);
      timersRef.current.push(t);
    }).catch(() => {
      // failed: keep whatever is showing; with nothing shown the plain
      // site background is the stable fallback
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desired.id]);

  const { prev, cur } = layers;
  return (
    <div className="bg-stack" aria-hidden="true">
      {prev ? <LayerView layer={prev} /> : null}
      {cur ? <LayerView key={cur.id} layer={cur} fade /> : null}
    </div>
  );
}
