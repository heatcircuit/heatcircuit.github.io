/**
 * Breite des rechten Bereichs (Tabelle/Eigenschaften): per Ziehen änderbar,
 * im Browser gemerkt. null = Standardbreite aus dem CSS.
 */
import { useState } from 'react';

const KEY = 'heatcircuit.rightWidth';
const MIN = 260;

function read(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v >= MIN ? v : null;
  } catch {
    return null;
  }
}

export function useRightWidth() {
  const [width, setWidth] = useState<number | null>(read);

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const panel = (e.currentTarget as HTMLElement).parentElement!;
    const startW = panel.getBoundingClientRect().width;
    let last = startW;
    const move = (ev: PointerEvent) => {
      const max = Math.max(MIN, window.innerWidth * 0.6);
      last = Math.round(Math.min(max, Math.max(MIN, startW + startX - ev.clientX)));
      setWidth(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        localStorage.setItem(KEY, String(last));
      } catch {
        // ignorieren
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const reset = () => {
    setWidth(null);
    try {
      localStorage.removeItem(KEY);
    } catch {
      // ignorieren
    }
  };

  return { width, startResize, reset };
}
