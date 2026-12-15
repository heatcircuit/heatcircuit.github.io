import { describe, expect, it } from 'vitest';
import { snapPoint } from '../src/editor/snap';

const opts = { grid: 20, threshold: 8, enabled: true };

describe('Einrasthilfe', () => {
  it('rastet ohne Nachbarn auf das Raster ein', () => {
    expect(snapPoint({ x: 47, y: 112 }, [], opts).point).toEqual({ x: 40, y: 120 });
  });

  it('ist mit enabled=false aus', () => {
    expect(snapPoint({ x: 47, y: 112 }, [], { ...opts, enabled: false }).point).toEqual({ x: 47, y: 112 });
  });

  it('richtet sich an der Höhe eines anderen Knotens aus (auch außerhalb des Rasters)', () => {
    const r = snapPoint({ x: 300, y: 105 }, [{ x: 100, y: 103 }], opts);
    expect(r.point).toEqual({ x: 300, y: 103 });
    expect(r.guides).toEqual([{ kind: 'align', from: { x: 100, y: 103 }, to: { x: 300, y: 103 } }]);
  });

  it('richtet sich an der Spalte eines anderen Knotens aus', () => {
    const r = snapPoint({ x: 205, y: 400 }, [{ x: 203, y: 100 }], opts);
    expect(r.point.x).toBe(203);
    expect(r.guides[0].kind).toBe('align');
  });

  it('schlägt in einer Reihe den gleichen Abstand vor', () => {
    const others = [
      { x: 100, y: 200 },
      { x: 230, y: 200 },
    ];
    // Abstand 130 → nächste Position 360 (liegt nicht auf dem 20er-Raster)
    const r = snapPoint({ x: 356, y: 203 }, others, opts);
    expect(r.point).toEqual({ x: 360, y: 200 });
    expect(r.guides.filter((g) => g.kind === 'spacing')).toHaveLength(2);
    expect(r.guides[0].label).toBe('130');
  });

  it('gleicher Abstand auch nach links', () => {
    const others = [
      { x: 200, y: 0 },
      { x: 300, y: 0 },
    ];
    expect(snapPoint({ x: 104, y: 2 }, others, opts).point).toEqual({ x: 100, y: 0 });
  });

  it('gleicher Abstand senkrecht in einer Spalte', () => {
    const others = [
      { x: 50, y: 0 },
      { x: 50, y: 90 },
    ];
    expect(snapPoint({ x: 52, y: 176 }, others, opts).point).toEqual({ x: 50, y: 180 });
  });

  it('schlägt keine bereits belegte Position vor', () => {
    const others = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 200, y: 0 },
    ];
    // 200 ist belegt → kein Abstandsvorschlag dort; Ausrichtung trotzdem
    const r = snapPoint({ x: 205, y: 3 }, others, opts);
    expect(r.point.y).toBe(0);
    expect(r.guides.some((g) => g.kind === 'spacing' && g.to.x === 200)).toBe(false);
  });

  it('außerhalb des Fangbereichs gilt nur das Raster', () => {
    const r = snapPoint({ x: 300, y: 130 }, [{ x: 100, y: 103 }], opts);
    expect(r.point).toEqual({ x: 300, y: 140 });
    expect(r.guides).toEqual([]);
  });
});
