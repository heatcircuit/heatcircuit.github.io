import { describe, expect, it } from 'vitest';
import {
  addNode,
  addOneTerminal,
  addTwoTerminal,
  checkRename,
  deleteItems,
  itemsInRect,
  movedCopy,
  moveItems,
  renameItem,
  rotateItems,
  twoTerminalPlacement,
} from '../src/model/edit';
import { createEmptyProject } from '../src/model/factory';
import { createSampleProject } from '../src/model/sample';
import { isTwoTerminal } from '../src/model/types';
import { validateProject } from '../src/model/validate';

function twoNodes() {
  const p = createEmptyProject();
  const a = addNode(p, { x: 100, y: 100 });
  const b = addNode(p, { x: 300, y: 100 });
  return { p, a, b };
}

describe('Bearbeiten', () => {
  it('neue Knoten bekommen fortlaufende Namen', () => {
    const { p } = twoNodes();
    expect(p.nodes.map((n) => n.name)).toEqual(['N1', 'N2']);
  });

  it('Widerstand liegt mittig und waagerecht zwischen waagerechten Knoten', () => {
    const { p, a, b } = twoNodes();
    const r = addTwoTerminal(p, 'COND', a, b);
    expect(r).toMatchObject({ name: 'R1', x: 200, y: 100, a: a.id, b: b.id, value: null });
    expect(isTwoTerminal(r) && r.rotation).toBe(0);
  });

  it('senkrecht übereinanderliegende Knoten ergeben einen senkrechten Widerstand', () => {
    const p = createEmptyProject();
    const a = addNode(p, { x: 100, y: 0 });
    const b = addNode(p, { x: 100, y: 200 });
    expect(twoTerminalPlacement(p, a, b)).toEqual({ x: 100, y: 100, rotation: 90 });
  });

  it('parallele Bauteile werden abwechselnd nach beiden Seiten versetzt', () => {
    const { p, a, b } = twoNodes();
    const ys = [0, 1, 2, 3].map(() => addTwoTerminal(p, 'CONV', a, b).y);
    expect(ys).toEqual([100, 160, 40, 220]);
  });

  it('Strahlung startet im linearen Modus', () => {
    const { p, a, b } = twoNodes();
    const r = addTwoTerminal(p, 'RAD', a, b);
    expect(isTwoTerminal(r) && r.rad).toEqual({ mode: 'linear' });
  });

  it('Einpole hängen unter dem Knoten, weitere daneben', () => {
    const { p, a } = twoNodes();
    const c = addOneTerminal(p, 'CAP', a);
    const q = addOneTerminal(p, 'QSRC', a);
    expect([c.x, c.y, q.x, q.y]).toEqual([100, 180, 160, 180]);
    expect(c.name).toBe('C1');
    expect(q.name).toBe('Q1');
  });

  it('verschiebt nur die gewählten Objekte', () => {
    const { p, a, b } = twoNodes();
    moveItems(p, [a.id], { x: 20, y: -40 });
    expect(p.nodes.find((n) => n.id === a.id)).toMatchObject({ x: 120, y: 60 });
    expect(p.nodes.find((n) => n.id === b.id)).toMatchObject({ x: 300, y: 100 });
  });

  it('Vorschau-Kopie verändert das Original nicht', () => {
    const { p, a } = twoNodes();
    const copy = movedCopy(p, new Set([a.id]), { x: 10, y: 10 });
    expect(copy.nodes[0].x).toBe(110);
    expect(p.nodes[0].x).toBe(100);
  });

  it('Löschen eines Knotens löscht angeschlossene Bauteile mit', () => {
    const p = createSampleProject();
    const res = deleteItems(p, ['n_abs']);
    expect(res.nodes).toBe(1);
    // R_abs_glas_k, R_abs_glas_s, R_abs_fluid, C_abs, Q_sonne
    expect(res.elements).toBe(5);
    expect(p.elements.some((e) => e.a === 'n_abs' || (isTwoTerminal(e) && e.b === 'n_abs'))).toBe(false);
    expect(validateProject(p).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('Löschen eines Bauteils lässt Knoten stehen', () => {
    const p = createSampleProject();
    expect(deleteItems(p, ['e_r5'])).toEqual({ nodes: 0, elements: 1 });
    expect(p.nodes).toHaveLength(6);
  });

  it('Umbenennen prüft Gültigkeit und Eindeutigkeit', () => {
    const p = createSampleProject();
    expect(checkRename(p, 'n_abs', 'Glas')).toMatch(/vergeben/);
    expect(checkRename(p, 'n_abs', 'Absorber')).toBeNull(); // eigener Name ist ok
    expect(checkRename(p, 'n_abs', 'mit leer')).not.toBeNull();
    renameItem(p, 'n_abs', 'Absorberblech');
    expect(p.nodes.find((n) => n.id === 'n_abs')!.name).toBe('Absorberblech');
  });

  it('Drehen betrifft nur Zweipole', () => {
    const p = createSampleProject();
    expect(rotateItems(p, ['e_r1', 'e_c1', 'n_abs'])).toBe(1);
    const r1 = p.elements.find((e) => e.id === 'e_r1')!;
    expect(isTwoTerminal(r1) && r1.rotation).toBe(90);
  });

  it('Rahmenauswahl findet Objekte im Rechteck (Richtung egal)', () => {
    const { p, a } = twoNodes();
    expect(itemsInRect(p, { x1: 150, y1: 150, x2: 50, y2: 50 })).toEqual([a.id]);
  });
});
