import { describe, expect, it } from 'vitest';
import { alignItems, distributeItems } from '../src/model/arrange';
import { copyFragment, parseFragment, pasteFragment, uniqueName } from '../src/model/clipboard';
import { applyFormula, setElementSeries } from '../src/model/edit';
import { createSampleProject } from '../src/model/sample';
import { isTwoTerminal } from '../src/model/types';
import { validateProject } from '../src/model/validate';
import { solveSteady } from '../src/solver/steady';

const pos = (p: ReturnType<typeof createSampleProject>, id: string) => {
  const it = p.nodes.find((n) => n.id === id) ?? p.elements.find((e) => e.id === id)!;
  return { x: it.x, y: it.y };
};

describe('Ausrichten', () => {
  it('links / rechts / oben / unten / mittig', () => {
    const p = createSampleProject();
    const ids = ['n_amb', 'n_sky', 'n_glass'];
    const xs = ids.map((id) => pos(p, id).x);
    alignItems(p, ids, 'left');
    expect(ids.map((id) => pos(p, id).x)).toEqual(ids.map(() => Math.min(...xs)));
    alignItems(p, ids, 'right');
    expect(ids.map((id) => pos(p, id).x)).toEqual(ids.map(() => Math.min(...xs)));
    const ys = ids.map((id) => pos(p, id).y);
    alignItems(p, ids, 'bottom');
    expect(new Set(ids.map((id) => pos(p, id).y))).toEqual(new Set([Math.max(...ys)]));
    alignItems(p, ['n_amb', 'n_out'], 'vcenter');
    expect(pos(p, 'n_amb').y).toBe(pos(p, 'n_out').y);
  });

  it('ändert bei weniger als 2 Objekten nichts', () => {
    const p = createSampleProject();
    const before = pos(p, 'n_amb');
    expect(alignItems(p, ['n_amb'], 'top')).toBe(0);
    expect(pos(p, 'n_amb')).toEqual(before);
  });
});

describe('Verteilen', () => {
  it('gleiche Abstände, äußere Objekte bleiben stehen', () => {
    const p = createSampleProject();
    const ids = ['n_amb', 'n_glass', 'n_abs', 'n_out'];
    p.nodes.find((n) => n.id === 'n_glass')!.x = 50; // Reihenfolge durcheinander
    const xs = ids.map((id) => pos(p, id).x);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    expect(distributeItems(p, ids, 'horizontal')).toBe(4);
    const after = ids.map((id) => pos(p, id).x).sort((a, b) => a - b);
    expect(after[0]).toBe(min);
    expect(after[3]).toBe(max);
    const gaps = after.slice(1).map((x, i) => x - after[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
  });

  it('braucht mindestens 3 Objekte', () => {
    expect(distributeItems(createSampleProject(), ['n_amb', 'n_sky'], 'vertical')).toBe(0);
  });
});

describe('Kopieren und Einfügen', () => {
  it('freie Namen', () => {
    const taken = new Set(['Glas', 'Glas_2', 'N1', 'N2', 'R_10']);
    expect(uniqueName('Neu', taken)).toBe('Neu');
    expect(uniqueName('Glas', taken)).toBe('Glas_3');
    expect(uniqueName('N1', taken)).toBe('N3');
    expect(uniqueName('R_10', taken)).toBe('R_11');
  });

  it('Bauteil allein kopieren nimmt seine Knoten mit', () => {
    const p = createSampleProject();
    const frag = copyFragment(p, ['e_r1'])!;
    expect(frag.elements.map((e) => e.id)).toEqual(['e_r1']);
    const r1 = p.elements.find((e) => e.id === 'e_r1')!;
    expect(frag.nodes.map((n) => n.id).sort()).toEqual([r1.a, isTwoTerminal(r1) ? r1.b : ''].sort());
  });

  it('Einfügen: neue ids und Namen, versetzt, Verbindungen intern, Projekt bleibt gültig', () => {
    const p = createSampleProject();
    applyFormula(p, 'e_r1', { kind: 'conv_h', inputs: { h: 10, A: 2 } }, 0.05);
    setElementSeries(p, 'e_tamb', { t: [0, 10], v: [20, 25] }, '°C');
    const ids = [...p.nodes.map((n) => n.id), ...p.elements.map((e) => e.id)];
    const frag = parseFragment(JSON.stringify(copyFragment(p, ids)))!;
    const nodesBefore = p.nodes.length;
    const created = pasteFragment(p, frag, { x: 40, y: 40 });

    expect(created).toHaveLength(ids.length);
    expect(p.nodes).toHaveLength(nodesBefore * 2);
    expect(new Set(created).size).toBe(created.length);
    expect(created.some((id) => ids.includes(id))).toBe(false);
    // Namen eindeutig → keine Fehler in der Prüfung
    expect(validateProject(p).filter((i) => i.severity === 'error')).toEqual([]);

    const copyR1 = p.elements.find((e) => e.name === 'R_glas_amb_2')!;
    expect(copyR1.formula?.kind).toBe('conv_h');
    const origR1 = p.elements.find((e) => e.id === 'e_r1')!;
    expect(copyR1.x).toBe(origR1.x + 40);
    // Anschlüsse zeigen auf die kopierten Knoten
    const createdSet = new Set(created);
    expect(createdSet.has(copyR1.a)).toBe(true);
    // Zeitreihe ist eine eigene Kopie
    const copyT = p.elements.find((e) => e.name === 'T_amb_2')!;
    expect(copyT.series).not.toBe(p.elements.find((e) => e.id === 'e_tamb')!.series);
    expect(p.series.find((s) => s.id === copyT.series)?.owner).toBe(copyT.id);
    // Die Kopie lässt sich rechnen und liefert dieselben Temperaturen
    const r = solveSteady(p);
    if (!r.ok) throw new Error(r.issues.map((i) => i.message).join('; '));
    const copyAbs = p.nodes.find((n) => n.name === 'Absorber_2')!;
    expect(r.temperatures.get(copyAbs.id)).toBeCloseTo(r.temperatures.get('n_abs')!, 9);
  });

  it('Ausschnitt ist unabhängig vom Original', () => {
    const p = createSampleProject();
    const frag = copyFragment(p, ['n_amb'])!;
    p.nodes.find((n) => n.id === 'n_amb')!.name = 'geaendert';
    expect(frag.nodes[0].name).toBe('Umgebung');
  });

  it('erkennt fremde Texte', () => {
    expect(parseFragment('hallo')).toBeNull();
    expect(parseFragment('{"format":"x"}')).toBeNull();
  });
});
