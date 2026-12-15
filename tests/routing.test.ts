import { describe, expect, it } from 'vitest';
import { assignPins, orthogonalRoute, routeOneTerminal, routeTwoTerminal, type Point } from '../src/editor/routing';
import type { OneTerminalElement, ThermalNode, TwoTerminalElement } from '../src/model/types';

function isOrthogonal(points: Point[]): boolean {
  return points.every((p, i) => i === 0 || p.x === points[i - 1].x || p.y === points[i - 1].y);
}

const node = (id: string, x: number, y: number): ThermalNode => ({ id, name: id, x, y, T0: 20 });

describe('Leitungsführung', () => {
  it('gerade Verbindung bei gleicher Höhe', () => {
    expect(orthogonalRoute({ x: 0, y: 0 }, { x: 50, y: 0 }, 'h')).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ]);
  });

  it('Z-Form mit Knick in der Mitte', () => {
    const r = orthogonalRoute({ x: 0, y: 0 }, { x: 100, y: 40 }, 'h');
    expect(r).toEqual([
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 50, y: 40 },
      { x: 100, y: 40 },
    ]);
    expect(isOrthogonal(r)).toBe(true);
  });

  it('ordnet Anschlüsse so zu, dass sich Leitungen nicht kreuzen', () => {
    const left = { x: -34, y: 0 };
    const right = { x: 34, y: 0 };
    // Knoten a liegt rechts, b links -> Pins werden getauscht
    expect(assignPins({ x: 200, y: 0 }, { x: -200, y: 0 }, [left, right])).toEqual([right, left]);
    expect(assignPins({ x: -200, y: 0 }, { x: 200, y: 0 }, [left, right])).toEqual([left, right]);
  });

  it('Leitungen eines Zweipols enden an seinen Anschlüssen und sind orthogonal', () => {
    const a = node('a', 0, 0);
    const b = node('b', 300, 80);
    const el: TwoTerminalElement = { id: 'r', type: 'COND', name: 'R', a: 'a', b: 'b', x: 150, y: 40, rotation: 0, value: 1 };
    const [ra, rb] = routeTwoTerminal(el, a, b);
    expect(ra[0]).toEqual({ x: 0, y: 0 });
    expect(ra[ra.length - 1]).toEqual({ x: 116, y: 40 });
    expect(rb[0]).toEqual({ x: 300, y: 80 });
    expect(rb[rb.length - 1]).toEqual({ x: 184, y: 40 });
    expect(isOrthogonal(ra) && isOrthogonal(rb)).toBe(true);
  });

  it('passt sich an, wenn ein Knoten verschoben wird', () => {
    const el: TwoTerminalElement = { id: 'r', type: 'CONV', name: 'R', a: 'a', b: 'b', x: 150, y: 40, rotation: 0, value: 1 };
    const before = routeTwoTerminal(el, node('a', 0, 0), node('b', 300, 0));
    const after = routeTwoTerminal(el, node('a', 0, 200), node('b', 300, 0));
    expect(after[0]).not.toEqual(before[0]);
    expect(after[0][0]).toEqual({ x: 0, y: 200 });
    expect(isOrthogonal(after[0])).toBe(true);
  });

  it('Einpol: L-Form vom Knoten zum oberen Anschluss', () => {
    const el: OneTerminalElement = { id: 'c', type: 'CAP', name: 'C', a: 'n', x: 100, y: 100, value: 1 };
    const r = routeOneTerminal(el, node('n', 40, 40));
    expect(r).toEqual([
      { x: 40, y: 40 },
      { x: 100, y: 40 },
      { x: 100, y: 78 },
    ]);
  });
});
