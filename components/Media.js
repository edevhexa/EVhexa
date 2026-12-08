"use client";
import { useEffect, useRef, useState } from "react";

export const ytId = (u = "") => (u.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
const isShort = (u = "") => /youtube\.com\/shorts\//.test(u);

// Only one video may play at a time: starting a new one pauses the previous one.
let current = null; // { key, pause }
const claim = (key, pause) => { if (current && current.key !== key) current.pause(); current = { key, pause }; };
const release = (key) => { if (current && current.key === key) current = null; };

// Reels / Vertical mode ke liye 9:16 full frame, warna media ke ratio ke hisaab se
function Frame({ ratio, reel = false, children }) {
  const effectiveRatio = reel ? 9 / 16 : ratio || 16 / 9;
  const isVertical = effectiveRatio < 1;

  return (
    <div
      className={`relative overflow-hidden bg-black ${
        reel
          ? "mx-auto h-[82vh] max-h-[720px] w-auto aspect-[9/16] rounded-2xl"
          : isVertical
          ? "mx-auto w-full max-w-[340px] aspect-[9/16]"
          : "w-full"
      }`}
      style={!reel && !isVertical ? { aspectRatio: effectiveRatio, maxHeight: "340px" } : undefined}
    >
      {children}
    </div>
  );
}

function FileVideo({ src, reel, onRatio }) {
  const ref = useRef(null);
  useEffect(() => { const v = ref.current; return () => release(v); }, []);
  return (
    <video
      ref={ref}
      className={`absolute inset-0 h-full w-full bg-black ${reel ? "object-cover" : "object-contain"}`}
      src={src}
      controls
      autoPlay={reel}
      playsInline
      preload="metadata"
      onLoadedMetadata={(e) => onRatio(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
      onPlay={(e) => { const v = e.currentTarget; claim(v, () => v.pause()); }}
      onEnded={(e) => release(e.currentTarget)}
    />
  );
}

function YouTube({ id, alt, autoplay = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const f = ref.current;
    const listen = () => f.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    const onMsg = (e) => {
      if (e.source !== f.contentWindow || !/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
      let d = e.data; try { if (typeof d === "string") d = JSON.parse(d); } catch { return; }
      if (d?.event === "onStateChange" && d.info === 1)
        claim(f, () => f.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "pauseVideo", args: [] }), "*"));
      if (d?.event === "onStateChange" && (d.info === 0 || d.info === 2)) release(f);
    };
    f.addEventListener("load", listen); window.addEventListener("message", onMsg);
    return () => { f.removeEventListener("load", listen); window.removeEventListener("message", onMsg); release(f); };
  }, []);
  return (
    <iframe
      ref={ref}
      className="absolute inset-0 h-full w-full border-0"
      src={`https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&rel=0&modestbranding=1${autoplay ? "&autoplay=1" : ""}`}
      title={alt}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      loading="lazy"
    />
  );
}

export default function Media({ src, type, alt = "", w, h, reel = false, onMeta }) {
  const [r, setR] = useState(w && h ? w / h : null);
  useEffect(() => { setR(w && h ? w / h : null); }, [w, h, src]);
  const onRatio = (W, H) => { if (W && H) { setR(W / H); onMeta?.(W, H); } };

  if (!src) {
    return (
      <Frame ratio={16 / 9} reel={reel}>
        <div className="absolute inset-0 bg-gradient-to-br from-panel to-[#2a1250]" />
      </Frame>
    );
  }

  const y = ytId(src);
  if (y) {
    return (
      <Frame ratio={reel || isShort(src) ? 9 / 16 : 16 / 9} reel={reel}>
        <YouTube id={y} alt={alt} autoplay={reel} />
      </Frame>
    );
  }

  if (type === "video" || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(src)) {
    return (
      <Frame ratio={r} reel={reel}>
        <FileVideo src={src} reel={reel} onRatio={onRatio} />
      </Frame>
    );
  }

  return (
    <Frame ratio={r} reel={reel}>
      <img
        src={src}
        alt={alt}
        className="absolute inset-0 h-full w-full object-cover"
        loading="lazy"
        onLoad={(e) => onRatio(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
      />
    </Frame>
  );
}