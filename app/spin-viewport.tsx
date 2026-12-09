"use client";

import {useEffect, useRef, useState, type ReactNode, type PointerEvent} from "react";
import {Minus, Plus} from "lucide-react";
import {l, type Lang} from "../lib/catalog";
import {fit, maxZoom, reframe, type Framing, type Point} from "../lib/orbit/framing";

type Props = {
  initialFraming?: Framing;
  ready: boolean; lang: Lang; helpId: string;
  rotate: (dx: number, dy: number) => void;
  step: (key: string) => void;
  focusPoint: () => Point;
  onTap?: (point: Point) => void;
  children: (framing: Framing) => ReactNode;
};

const midpoint = (a: Point, b: Point) => ({x: (a.x+b.x)/2, y: (a.y+b.y)/2});
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y);

function localPoint(clientX: number, clientY: number, element: HTMLElement) {
  const box = element.getBoundingClientRect();
  return {x: (clientX-box.left)/box.width-.5, y: (clientY-box.top)/box.height-.5};
}

export default function SpinViewport({initialFraming = fit, ready, lang, helpId, rotate, step, focusPoint, onTap, children}: Props) {
  const surface = useRef<HTMLDivElement>(null);
  const touches = useRef(new Map<number,Point>());
  const tap = useRef<{id:number; x:number; y:number} | null>(null);
  const [framing, setFraming] = useState<Framing>(initialFraming);
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  function zoomBy(factor: number) {
    const focus = focusPoint();
    setFraming(old => {
      const point = {x: focus.x*old.scale+old.x, y: focus.y*old.scale+old.y};
      return reframe(old, factor, point);
    });
  }
  useEffect(() => {
    const el = surface.current!;
    const pointers = touches.current;
    function wheel(e: WheelEvent) {
      if (!ready) return;
      e.preventDefault();
      const unit = e.deltaMode===1 ? 16 : e.deltaMode===2 ? el.clientHeight : 1;
      const factor = Math.exp(Math.max(-1,Math.min(1,-e.deltaY*unit*.003)));
      const at = localPoint(e.clientX,e.clientY,el);
      setFraming(old => reframe(old,factor,at));
    }
    el.addEventListener("wheel", wheel, {passive:false});
    return () => { pointers.clear(); el.removeEventListener("wheel",wheel); };
  }, [ready]);
  function move(e: PointerEvent<HTMLDivElement>) {
    if(tap.current && Math.hypot(e.clientX-tap.current.x,e.clientY-tap.current.y)>7) tap.current=null;
    const pointers = touches.current;
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const next = localPoint(e.clientX,e.clientY,e.currentTarget);
    pointers.set(e.pointerId,next);
    const other = [...pointers].find(([id]) => id!==e.pointerId)?.[1];
    if (other) {
      const before = distance(previous,other);
      const after = distance(next,other);
      if (Math.min(before,after) < .005) return;
      setFraming(old => reframe(old, after/before, midpoint(previous,other), midpoint(next,other)));
    } else if (e.shiftKey) {
      setFraming(old => reframe(old,1,previous,next));
    } else {
      rotate(next.x-previous.x,next.y-previous.y);
    }
  }
  return <div className="spin-framing">
    <div className="spin-surface" ref={surface} tabIndex={0} role="group" aria-describedby={helpId}
      aria-label={t("Vue 360° du bijou","תצוגת התכשיט ב־360°","360° view of the piece")}
      onPointerDown={e => {
        if (!ready || e.button!==0 || touches.current.size>=2) return;
        tap.current=onTap && !touches.current.size ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null;
        e.currentTarget.setPointerCapture(e.pointerId);
        touches.current.set(e.pointerId,localPoint(e.clientX,e.clientY,e.currentTarget));
      }}
      onPointerMove={move} onPointerUp={e => {
        if(tap.current?.id===e.pointerId && touches.current.has(e.pointerId))
          onTap?.(localPoint(e.clientX,e.clientY,e.currentTarget));
        tap.current=null; touches.current.delete(e.pointerId);
      }}
      onPointerCancel={e => touches.current.delete(e.pointerId)} onLostPointerCapture={e => touches.current.delete(e.pointerId)}
      onKeyDown={e => {
        if (!ready) return;
        if (e.key==="+" || e.key==="=") zoomBy(1.4);
        else if (e.key==="-") zoomBy(1/1.4);
        else if (e.key==="0") setFraming(fit);
        else if (e.key.startsWith("Arrow")) step(e.key);
        else return;
        e.preventDefault();
      }}>
      {children(framing)}
    </div>
    <div className="spin-zoom" dir="ltr" role="group" aria-label={t("Zoom","זום","Zoom")}>
      <button type="button" disabled={!ready || framing.scale<=1} aria-label={t("Réduire","הקטנה","Zoom out")} onClick={() => zoomBy(1/1.4)}><Minus size={18}/></button>
      <button type="button" disabled={!ready} aria-label={t("Rétablir la vue entière","חזרה לתצוגה מלאה","Reset zoom")} onClick={() => setFraming(fit)}>{Number(framing.scale.toFixed(1)).toLocaleString(lang)}×</button>
      <button type="button" disabled={!ready || framing.scale>=maxZoom} aria-label={t("Agrandir","הגדלה","Zoom in")} onClick={() => zoomBy(1.4)}><Plus size={18}/></button>
    </div>
  </div>;
}
