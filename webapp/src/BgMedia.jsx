import React, { useEffect, useState } from 'react';

// Admin-controlled background: an image or video URL set in the admin
// panel (status.bgMediaUrl / status.bgMediaVideo).
//
// The layer only reveals itself after the media has actually decoded
// frames: a broken link, a blocked host or an unsupported video codec
// must never show a black box over the page. If nothing plays within
// 10 seconds the layer removes itself and the plain theme shows.
export default function BgMedia({ status }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = (status && status.bgMediaUrl) || '';
  const isVideo = status.bgMediaVideo === 1 || status.bgMediaVideo === true ||
    /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url);
  const key = url + (isVideo ? '|v' : '|i');

  useEffect(() => {
    if (!url) return;
    setReady(false);
    setFailed(false);
    const giveUp = setTimeout(() => setFailed(true), 10000);
    return () => clearTimeout(giveUp);
  }, [key]);

  if (!url || failed) return null;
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
