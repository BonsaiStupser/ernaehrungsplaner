import { type MouseEvent, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';

/** So lange muss der Finger stillhalten, bis das Ziehen beginnt (vorher scrollt die Seite ganz normal). */
const HOLD_MS = 300;
/** Bewegt sich der Finger vorher weiter als das, ist es ein Wisch zum Scrollen. */
const SLOP = 10;
/** Randbereich oben und unten, in dem die Seite beim Ziehen mitscrollt. */
const EDGE = 56;

interface Gesture {
  from: string;
  pointerId: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  timer: number;
  active: boolean;
  /** Unterkante des sichtbaren Bereichs (über der Tab-Leiste) */
  bottom: number;
}

/**
 * Ziehen und Ablegen mit Finger oder Maus über Pointer Events (die Drag-Events des Browsers
 * funktionieren auf Handys nicht verlässlich). Elemente starten mit `handle(key)`, Ziele tragen
 * `data-drop={key}`. Auf Touch beginnt das Ziehen erst nach kurzem Gedrückthalten, mit der Maus
 * schon beim Bewegen.
 */
export function useLongPressDrag({
  canDrop,
  onDrop,
}: {
  canDrop: (from: string, to: string) => boolean;
  onDrop: (from: string, to: string) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const overRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const lastDrop = useRef(0);
  const detach = useRef(() => {});
  const callbacks = useRef({ canDrop, onDrop });
  useEffect(() => {
    callbacks.current = { canDrop, onDrop };
  });

  // Solange gezogen wird, darf die Seite nicht unter dem Finger wegscrollen. Der Listener muss
  // schon vor der Berührung hängen und darf nicht passiv sein, sonst lässt sich das nicht verhindern.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if (gesture.current?.active) e.preventDefault();
    };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, []);

  useEffect(
    () => () => {
      detach.current();
      cancelAnimationFrame(frame.current);
      if (gesture.current) clearTimeout(gesture.current.timer);
    },
    [],
  );

  const place = (x: number, y: number) => {
    const g = ghostRef.current;
    if (!g) return;
    g.style.left = `${x}px`;
    g.style.top = `${y}px`;
  };

  const hitTest = () => {
    const g = gesture.current;
    if (!g) return;
    const key = document.elementFromPoint(g.x, g.y)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null;
    const next = key && callbacks.current.canDrop(g.from, key) ? key : null;
    if (next !== overRef.current) {
      overRef.current = next;
      setOver(next);
    }
  };

  const autoScroll = () => {
    const g = gesture.current;
    if (!g?.active) return;
    const dy = g.y < EDGE ? g.y - EDGE : g.y > g.bottom - EDGE ? g.y - (g.bottom - EDGE) : 0;
    if (dy) {
      window.scrollBy(0, Math.max(-16, Math.min(16, dy / 3)));
      hitTest();
    }
    frame.current = requestAnimationFrame(autoScroll);
  };

  const activate = () => {
    const g = gesture.current;
    if (!g || g.active) return;
    g.active = true;
    g.bottom = window.innerHeight - (document.querySelector('.tabbar')?.getBoundingClientRect().height ?? 0);
    navigator.vibrate?.(12);
    window.getSelection()?.removeAllRanges();
    setDragging(g.from);
    place(g.x, g.y);
    hitTest();
    frame.current = requestAnimationFrame(autoScroll);
  };

  const end = (drop: boolean) => {
    const g = gesture.current;
    if (!g) return;
    clearTimeout(g.timer);
    cancelAnimationFrame(frame.current);
    detach.current();
    detach.current = () => {};
    if (g.active) {
      // der Klick nach dem Loslassen soll nicht noch die Mahlzeit öffnen
      lastDrop.current = Date.now();
      if (drop && overRef.current) callbacks.current.onDrop(g.from, overRef.current);
      setDragging(null);
      setOver(null);
    }
    overRef.current = null;
    gesture.current = null;
  };

  const handle = (from: string) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (gesture.current || !e.isPrimary || e.button !== 0) return;
      const g: Gesture = {
        from,
        pointerId: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(activate, HOLD_MS),
        active: false,
        bottom: window.innerHeight,
      };
      gesture.current = g;
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== g.pointerId) return;
        g.x = ev.clientX;
        g.y = ev.clientY;
        if (!g.active) {
          if (Math.hypot(g.x - g.x0, g.y - g.y0) <= SLOP) return;
          if (ev.pointerType === 'mouse') activate();
          else end(false);
          return;
        }
        ev.preventDefault();
        place(g.x, g.y);
        hitTest();
      };
      const up = (ev: PointerEvent) => ev.pointerId === g.pointerId && end(true);
      const cancel = (ev: PointerEvent) => ev.pointerId === g.pointerId && end(false);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      detach.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
      };
    },
    // Langes Drücken öffnet sonst auf Android das Kontextmenü
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  });

  const onClickCapture = (e: MouseEvent) => {
    if (Date.now() - lastDrop.current < 400) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  return { dragging, over, handle, containerRef, ghostRef, onClickCapture };
}
