"use client";
import {useEffect, useRef, useState} from "react";
import {parseFavorites, pieceRoute} from "../lib/favorites";
import type {Line} from "../lib/catalog";

const storageKey = "avel-favorites";

function loadFavorites(fallback: ReturnType<typeof parseFavorites>) {
  try {
    return parseFavorites(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
  } catch {
    return fallback;
  }
}

export function useFavorites() {
  const [lines, setLines] = useState<Line[]>([]);
  const latest = useRef(parseFavorites([]));
  const memoryOnly = useRef(false);
  useEffect(() => {
    function refresh() {
      latest.current = loadFavorites(latest.current);
      setLines(latest.current.lines);
    }
    refresh();
    function changed(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) refresh();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  function toggle(line: Line) {
    function update() {
      const saved = memoryOnly.current ? latest.current : loadFavorites(latest.current);
      const key = pieceRoute(line);
      const others = saved.lines.filter(item => pieceRoute(item) !== key);
      const next = others.length === saved.lines.length ? [...others, {...line, qty: 1}] : others;
      latest.current = {lines: next, reserved: saved.reserved};
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved.reserved, ...next]));
        memoryOnly.current = false;
      } catch {
        memoryOnly.current = true;
      }
      setLines(next);
    }
    if (navigator.locks) void navigator.locks.request(storageKey, update).catch(update);
    else update();
  }
  return {lines, toggle};
}
