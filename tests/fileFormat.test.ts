import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../src/model/factory';
import { fileNameFor, parseProject, serializeProject } from '../src/model/fileFormat';
import { createSampleProject } from '../src/model/sample';

describe('Dateiformat', () => {
  it('Beispielprojekt übersteht Speichern und Laden unverändert', () => {
    const p = createSampleProject(new Date('2026-12-15T10:00:00Z'));
    const text = serializeProject(p, new Date('2026-12-15T10:00:00Z'));
    const r = parseProject(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Inhalt bleibt erhalten (Parser ergänzt nur leere optionale Felder)
    expect(r.project.nodes).toEqual(p.nodes);
    expect(r.project.elements).toHaveLength(p.elements.length);
    r.project.elements.forEach((e, i) => expect(e).toMatchObject(p.elements[i]));
    // Zweiter Durchlauf ist exakt stabil
    const again = parseProject(serializeProject(r.project, new Date('2026-12-15T10:00:00Z')));
    expect(again.ok && again.project).toEqual(r.project);
  });

  it('setzt beim Speichern das Änderungsdatum', () => {
    const p = createEmptyProject('X', new Date('2026-01-01T00:00:00Z'));
    const r = parseProject(serializeProject(p, new Date('2026-12-15T00:00:00Z')));
    expect(r.ok && r.project.meta.modified).toBe('2026-12-15T00:00:00.000Z');
    expect(r.ok && r.project.meta.created).toBe('2026-01-01T00:00:00.000Z');
  });

  it('lehnt kein JSON ab', () => {
    const r = parseProject('das ist kein json');
    expect(r).toEqual({ ok: false, error: 'Die Datei ist kein gültiges JSON.' });
  });

  it('lehnt fremde JSON-Dateien ab', () => {
    const r = parseProject('{"foo": 1}');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/keine HeatCircuit-Projektdatei/);
  });

  it('lehnt Dateien aus neueren Versionen ab', () => {
    const r = parseProject(JSON.stringify({ format: 'heatcircuit', version: 99 }));
    expect(!r.ok && r.error).toMatch(/neueren HeatCircuit-Version/);
  });

  it('nennt den Pfad bei Strukturfehlern', () => {
    const p = createSampleProject();
    const raw = JSON.parse(serializeProject(p));
    raw.nodes[2].x = 'links';
    const r = parseProject(JSON.stringify(raw));
    expect(!r.ok && r.error).toMatch(/nodes\[2\]\.x: Zahl erwartet/);
  });

  it('lehnt unbekannte Bauteiltypen ab', () => {
    const raw = JSON.parse(serializeProject(createSampleProject()));
    raw.elements[0].type = 'XYZ';
    const r = parseProject(JSON.stringify(raw));
    expect(!r.ok && r.error).toMatch(/elements\[0\]\.type/);
  });

  it('lehnt doppelte interne ids ab', () => {
    const raw = JSON.parse(serializeProject(createSampleProject()));
    raw.nodes[1].id = raw.nodes[0].id;
    const r = parseProject(JSON.stringify(raw));
    expect(!r.ok && r.error).toMatch(/doppelt/);
  });

  it('ergänzt fehlende optionale Felder mit Standardwerten', () => {
    const r = parseProject(
      JSON.stringify({
        format: 'heatcircuit',
        version: 1,
        nodes: [{ id: 'a', name: 'A', x: 0, y: 0 }],
        elements: [],
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.project.nodes[0].T0).toBe(20);
    expect(r.project.simulation.mode).toBe('steady');
    expect(r.project.series).toEqual([]);
  });

  it('bildet einen gültigen Dateinamen aus dem Titel', () => {
    const p = createEmptyProject('Kollektor: Test/1');
    expect(fileNameFor(p)).toBe('Kollektor_ Test_1.heatcircuit.json');
  });
});
