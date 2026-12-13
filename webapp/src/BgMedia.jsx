import React, { useEffect, useState } from 'react';

// Admin-controlled background.
//
// Per theme (dark/light) — or one background for both — the admin picks
// either a built-in 2D scene (subtle motion, pure CSS) or a custom
// image/video URL. Custom media only reveals after it has actually
// decoded frames: a broken link or an unsupported codec must never show
// a black box. If nothing plays within 10s the layer removes itself.
const PRESETS = ['aurora', 'waves', 'stars', 'mesh', 'particles'];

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
    video: !!(status && (status['bg' + k + 'MediaVideo'] === 1 || status['bg' + k + 'MediaVideo'] === true))
  };
}

export default function BgMedia({ status, theme }) {
  const cfg = sceneCfg(status, theme);
  const isPreset = PRESETS.includes(cfg.preset);

  if (isPreset) {
    return (
      <div className={'bg-preset bg-' + cfg.preset} aria-hidden="true">
        <i /><i /><i /><i /><i /><i />
      </div>
    );
  }
  if (!cfg.url) return null;
  return <BgMediaFile key={cfg.url + (cfg.video ? '|v' : '|i')} url={cfg.url} video={cfg.video} />;
}

function BgMediaFile({ url, video }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setReady(false);
    setFailed(false);
    const giveUp = setTimeout(() => setFailed(true), 10000);
    return () => clearTimeout(giveUp);
  }, [url, video]);

  if (failed) return null;
  const isVideo = video || /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url);
  return (
    <div className={'bg-media' + (ready ? ' ready' : '')} aria-hidden="true">
      {isVideo ? (
        <video className="bg-media-el" src={url} autoPlay muted loop playsInline
          preload="auto" onCanPlay={() => setReady(true)} onError={() => setFailed(true)} />
      ) : (
        <img className="bg-media-el" src={url} alt=""
          onLoad={() => setReady(true)} onError={() => setFailed(true)} />
      )}
      <div className="bg-media-scrim" />
    </div>
  );
}
