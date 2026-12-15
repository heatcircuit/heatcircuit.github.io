import { useState } from 'react';

const TABS = [
  { id: 'sim', label: 'Simulation', text: 'Stationäre und dynamische Simulation – in Vorbereitung.' },
  { id: 'results', label: 'Ergebnisse', text: 'Temperaturverläufe und Wärmeströme – in Vorbereitung.' },
  { id: 'fit', label: 'Fitting', text: 'Parameteranpassung an Messdaten – in Vorbereitung.' },
] as const;

export function BottomPanel() {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('sim');
  const current = TABS.find((t) => t.id === tab)!;
  return (
    <section className={`bottom-panel${open ? '' : ' collapsed'}`}>
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab}
            className={t.id === tab && open ? 'active' : ''}
            onClick={() => {
              setTab(t.id);
              setOpen(true);
            }}
          >
            {t.label}
          </button>
        ))}
        <button type="button" className="collapse" onClick={() => setOpen(!open)} title={open ? 'Einklappen' : 'Ausklappen'}>
          {open ? '▾' : '▴'}
        </button>
      </div>
      {open && (
        <div className="tab-body" role="tabpanel">
          <p className="muted">{current.text}</p>
        </div>
      )}
    </section>
  );
}
