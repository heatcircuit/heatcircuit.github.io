/**
 * Einrasthilfe: Raster, Ausrichtung an anderen Objekten und gleicher Abstand.
 *
 * Priorität je Achse: gleicher Abstand > Ausrichtung > Raster.
 * Reine Funktionen ohne UI – dadurch testbar.
 */
import type { Point } from './routing';

export interface Guide {
  kind: 'align' | 'spacing';
  from: Point;
  to: Point;
  /** Beschriftung für Abstandsmaße, z. B. "120". */
  label?: string;
}

export interface SnapOptions {
  grid: number;
  /** Fangbereich in Zeichenflächen-Einheiten. */
  threshold: number;
  enabled: boolean;
}

export interface SnapResult {
  point: Point;
  guides: Guide[];
}

const EPS = 0.5;

function snapGrid(v: number, grid: number): number {
  return Math.round(v / grid) * grid;
}

/** Nächstgelegener Wert innerhalb des Fangbereichs, sonst null. */
function nearestWithin(values: number[], target: number, threshold: number): number | null {
  let best: number | null = null;
  let bestDist = threshold + EPS;
  for (const v of values) {
    const d = Math.abs(v - target);
    if (d < bestDist) {
      best = v;
      bestDist = d;
    }
  }
  return best;
}

interface SpacingHit {
  pos: number;
  /** Bestehendes Paar mit Abstand d … */
  pairA: number;
  pairB: number;
  /** … und der Nachbar, von dem aus d erneut abgetragen wird. */
  anchor: number;
  d: number;
}

/**
 * Sucht auf einer Linie (Reihe oder Spalte) eine Position, die den Abstand
 * zweier benachbarter Objekte wiederholt.
 */
function findSpacing(coords: number[], target: number, threshold: number, minGap: number): SpacingHit | null {
  const sorted = [...new Set(coords)].sort((p, q) => p - q);
  const occupied = (pos: number) => sorted.some((c) => Math.abs(c - pos) < EPS);
  let best: SpacingHit | null = null;
  let bestDist = threshold + EPS;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const d = b - a;
    if (d < minGap) continue;
    const candidates: SpacingHit[] = [
      { pos: b + d, pairA: a, pairB: b, anchor: b, d },
      { pos: a - d, pairA: a, pairB: b, anchor: a, d },
    ];
    for (const c of candidates) {
      if (occupied(c.pos)) continue;
      const dist = Math.abs(c.pos - target);
      if (dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
  }
  return best;
}

function fmt(d: number): string {
  return String(Math.round(Math.abs(d)));
}

export function snapPoint(raw: Point, others: Point[], opts: SnapOptions): SnapResult {
  if (!opts.enabled) return { point: { x: raw.x, y: raw.y }, guides: [] };
  const { grid, threshold } = opts;
  const guides: Guide[] = [];

  // 1) Ausrichtung an anderen Objekten
  const alignX = nearestWithin(others.map((o) => o.x), raw.x, threshold);
  const alignY = nearestWithin(others.map((o) => o.y), raw.y, threshold);
  const baseX = alignX ?? snapGrid(raw.x, grid);
  const baseY = alignY ?? snapGrid(raw.y, grid);

  // 2) Gleicher Abstand in der Reihe (waagerecht) …
  const row = others.filter((o) => Math.abs(o.y - baseY) < EPS).map((o) => o.x);
  const hx = findSpacing(row, raw.x, threshold, grid);
  const x = hx ? hx.pos : baseX;
  // … und in der Spalte (senkrecht), bezogen auf die endgültige x-Position
  const col = others.filter((o) => Math.abs(o.x - x) < EPS).map((o) => o.y);
  const hy = findSpacing(col, raw.y, threshold, grid);
  const y = hy ? hy.pos : baseY;

  if (hx) {
    guides.push({ kind: 'spacing', from: { x: hx.pairA, y }, to: { x: hx.pairB, y }, label: fmt(hx.d) });
    guides.push({ kind: 'spacing', from: { x: hx.anchor, y }, to: { x, y }, label: fmt(hx.d) });
  }
  if (hy) {
    guides.push({ kind: 'spacing', from: { x, y: hy.pairA }, to: { x, y: hy.pairB }, label: fmt(hy.d) });
    guides.push({ kind: 'spacing', from: { x, y: hy.anchor }, to: { x, y }, label: fmt(hy.d) });
  }

  // Ausrichtungslinien zum nächstgelegenen Objekt auf gleicher Höhe/Spalte
  if (!hy) {
    const sameX = others.filter((o) => Math.abs(o.x - x) < EPS && Math.abs(o.y - y) > EPS);
    if (sameX.length > 0 && (alignX !== null || hx)) {
      const n = sameX.reduce((p, q) => (Math.abs(q.y - y) < Math.abs(p.y - y) ? q : p));
      guides.push({ kind: 'align', from: { x, y: n.y }, to: { x, y } });
    }
  }
  if (!hx) {
    const sameY = others.filter((o) => Math.abs(o.y - y) < EPS && Math.abs(o.x - x) > EPS);
    if (sameY.length > 0 && (alignY !== null || hy)) {
      const n = sameY.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p));
      guides.push({ kind: 'align', from: { x: n.x, y }, to: { x, y } });
    }
  }

  return { point: { x, y }, guides };
}
