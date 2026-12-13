import React, { useState } from 'react';

// Admin-controlled background: an image or video URL set in the admin
// panel (status.bgMediaUrl / status.bgMediaVideo). Renders as a
// full-viewport layer behind the content with a readability scrim.
// Empty URL → plain theme background, nothing rendered.
export default function BgMedia({ status }) {
  const [failed, setFailed] = useState(false);
  const url = (status && status.bgMediaUrl) || '';
  if (!url || failed) return null;
  const isVideo = status.bgMediaVideo === 1 || status.bgMediaVideo === true ||
    /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url);
  return (
    <div className="bg-media" aria-hidden="true">
      {isVideo ? (
        <video className="bg-media-el" src={url} autoPlay muted loop playsInline
          preload="auto" onError={() => setFailed(true)} />
      ) : (
        <img className="bg-media-el" src={url} alt=""
          onError={() => setFailed(true)} />
      )}
      <div className="bg-media-scrim" />
    </div>
  );
}
