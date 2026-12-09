"use client";

import {useEffect, useEffectEvent, useState} from "react";
import {Pause, Play} from "lucide-react";
import {l, type Lang} from "../lib/catalog";

export function useSpinPlayback(ready: boolean, advance: (radians: number) => void, autoStart: boolean) {
  const [playing, setPlaying] = useState(false);
  const advanceFrame = useEffectEvent(advance);

  useEffect(() => {
    if (autoStart && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(true);
  }, [autoStart]);

  useEffect(() => {
    if (!ready || !playing) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) advanceFrame(Math.min(now - last, 100) * Math.PI / 4500);
      last = now;
    }, 40);
    return () => window.clearInterval(timer);
  }, [ready, playing]);

  return {playing, pause: () => setPlaying(false), toggle: () => setPlaying(value => !value)};
}

export function SpinPlaybackButton({lang, ready, playing, toggle}: {
  lang: Lang; ready: boolean; playing: boolean; toggle: () => void;
}) {
  const name = playing
    ? l(lang, "Mettre en pause", "השהיית הסיבוב", "Pause rotation")
    : l(lang, "Lancer la rotation", "הפעלת הסיבוב", "Play rotation");
  return <button type="button" className="spin-icon" aria-pressed={playing} aria-label={name}
    title={name} disabled={!ready} onClick={toggle}>
    {playing ? <Pause size={18}/> : <Play size={18}/>}
  </button>;
}
