import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject } from '../src/model/factory';
import { createSampleProject } from '../src/model/sample';
import { readAutosave, writeAutosave } from '../src/store/autosave';
import { HISTORY_LIMIT, useProjectStore } from '../src/store/projectStore';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('Undo/Redo', () => {
  beforeEach(() => useProjectStore.getState().replaceProject(createEmptyProject('Start')));

  it('macht Änderungen rückgängig und wiederholt sie', () => {
    const s = useProjectStore.getState();
    s.commit((p) => void (p.meta.title = 'A'));
    s.commit((p) => void (p.meta.title = 'B'));
    expect(useProjectStore.getState().project.meta.title).toBe('B');
    s.undo();
    expect(useProjectStore.getState().project.meta.title).toBe('A');
    s.undo();
    expect(useProjectStore.getState().project.meta.title).toBe('Start');
    s.undo(); // nichts mehr da – darf nicht abstürzen
    s.redo();
    expect(useProjectStore.getState().project.meta.title).toBe('A');
  });

  it('neue Änderung verwirft den Redo-Verlauf', () => {
    const s = useProjectStore.getState();
    s.commit((p) => void (p.meta.title = 'A'));
    s.undo();
    s.commit((p) => void (p.meta.title = 'C'));
    expect(useProjectStore.getState().future).toHaveLength(0);
  });

  it('verändert den vorherigen Stand nicht (unveränderliche Kopien)', () => {
    const before = useProjectStore.getState().project;
    useProjectStore.getState().commit((p) => p.nodes.push({ id: 'n', name: 'N1', x: 0, y: 0, T0: 20 }));
    expect(before.nodes).toHaveLength(0);
  });

  it('begrenzt den Verlauf', () => {
    const s = useProjectStore.getState();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) s.commit((p) => void (p.meta.title = `T${i}`));
    expect(useProjectStore.getState().past).toHaveLength(HISTORY_LIMIT);
  });

  it('Laden eines Projekts leert den Verlauf und setzt "ungespeichert" zurück', () => {
    const s = useProjectStore.getState();
    s.commit((p) => void (p.meta.title = 'A'));
    expect(useProjectStore.getState().dirty).toBe(true);
    s.replaceProject(createSampleProject());
    const st = useProjectStore.getState();
    expect(st.past).toHaveLength(0);
    expect(st.dirty).toBe(false);
  });
});

describe('Zwischenspeicherung', () => {
  it('speichert und stellt wieder her', () => {
    const storage = new MemoryStorage();
    const p = createSampleProject();
    writeAutosave(p, true, storage);
    const r = readAutosave(storage);
    expect(r?.dirty).toBe(true);
    expect(r?.project.nodes.map((n) => n.name)).toEqual(p.nodes.map((n) => n.name));
  });

  it('ignoriert beschädigte Daten', () => {
    const storage = new MemoryStorage();
    storage.setItem('heatcircuit.autosave', '{kaputt');
    expect(readAutosave(storage)).toBeNull();
    expect(readAutosave(new MemoryStorage())).toBeNull();
  });
});
