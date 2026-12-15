/**
 * Orthogonale Leitungsführung (nur waagerechte/senkrechte Segmente).
 * Reine Funktionen ohne UI – dadurch testbar.
 */
import type { OneTerminalElement, ThermalNode, TwoTerminalElement } from '../model/types';

export interface Point {
  x: number;
  y: number;
}

/** Halbe Länge eines Zweipol-Symbols (Rechteck) bis zum Anschlusspunkt. */
export const TWO_TERMINAL_HALF_LENGTH = 34;
/** Abstand vom Symbolmittelpunkt eines Einpols bis zu seinem Anschlusspunkt (oben). */
export const ONE_TERMINAL_PIN_OFFSET = 22;

/** Die beiden Anschlusspunkte eines Zweipols, abhängig von der Drehung. */
export function twoTerminalPins(e: Pick<TwoTerminalElement, 'x' | 'y' | 'rotation'>): [Point, Point] {
  const h = TWO_TERMINAL_HALF_LENGTH;
  return e.rotation === 90
    ? [{ x: e.x, y: e.y - h }, { x: e.x, y: e.y + h }]
    : [{ x: e.x - h, y: e.y }, { x: e.x + h, y: e.y }];
}

export function oneTerminalPin(e: Pick<OneTerminalElement, 'x' | 'y'>): Point {
  return { x: e.x, y: e.y - ONE_TERMINAL_PIN_OFFSET };
}

function dist(p: Point, q: Point): number {
  return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
}

/**
 * Ordnet die Anschlusspunkte den Knoten a und b so zu, dass sich die
 * Leitungen nicht unnötig kreuzen (kürzere Gesamtlänge gewinnt).
 * Rückgabe: [Pin für a, Pin für b].
 */
export function assignPins(a: Point, b: Point, pins: [Point, Point]): [Point, Point] {
  const straight = dist(a, pins[0]) + dist(b, pins[1]);
  const swapped = dist(a, pins[1]) + dist(b, pins[0]);
  return swapped < straight ? [pins[1], pins[0]] : pins;
}

/**
 * Orthogonaler Weg von einem Punkt zu einem Anschlusspunkt.
 * `axis` gibt an, in welcher Richtung die Leitung am Anschlusspunkt ankommt:
 * 'h' = waagerecht (Z-Form mit Knick in der Mitte), 'v' = senkrecht.
 */
export function orthogonalRoute(fromIn: Point, toIn: Point, axis: 'h' | 'v'): Point[] {
  const from = { x: fromIn.x, y: fromIn.y };
  const to = { x: toIn.x, y: toIn.y };
  if (from.x === to.x || from.y === to.y) return [from, to];
  if (axis === 'h') {
    const mx = (from.x + to.x) / 2;
    return [from, { x: mx, y: from.y }, { x: mx, y: to.y }, to];
  }
  const my = (from.y + to.y) / 2;
  return [from, { x: from.x, y: my }, { x: to.x, y: my }, to];
}

/** Leitungen eines Zweipols: [Weg von Knoten a, Weg von Knoten b]. */
export function routeTwoTerminal(e: TwoTerminalElement, a: ThermalNode, b: ThermalNode): [Point[], Point[]] {
  const [pinA, pinB] = assignPins(a, b, twoTerminalPins(e));
  const axis = e.rotation === 90 ? 'v' : 'h';
  return [orthogonalRoute(a, pinA, axis), orthogonalRoute(b, pinB, axis)];
}

/**
 * Leitung eines Einpols (Kapazität, Quelle): vom Knoten erst waagerecht,
 * dann senkrecht in den oberen Anschluss des Symbols (L-Form).
 */
export function routeOneTerminal(e: OneTerminalElement, node: ThermalNode): Point[] {
  const pin = oneTerminalPin(e);
  if (node.x === pin.x || node.y === pin.y) return [{ x: node.x, y: node.y }, pin];
  return [{ x: node.x, y: node.y }, { x: pin.x, y: node.y }, pin];
}

export function toSvgPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
}
