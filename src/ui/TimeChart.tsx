/**
 * Zeitverlaufsdiagramm (uPlot): mehrere Kurven über der Zeit, Fadenkreuz mit
 * Werten, Klick setzt den Zeitpunkt für die Anzeige im Schaltbild.
 */
import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { locale, t } from '../i18n';

/** Kategorische Farben in fester Reihenfolge (validiert, siehe Dataviz-Referenz). */
export const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const MAX_CURVES = SERIES_COLORS.length;

export interface Curve {
  id: string;
  label: string;
  color: string;
  values: ArrayLike<number | null>;
  /** Strichmuster, z. B. [6, 4] */
  dash?: number[];
  /** Nur Punkte (Messwerte), keine Linie */
  points?: boolean;
  width?: number;
}

export interface TimeUnit {
  label: string;
  factor: number;
}

/** Sinnvolle Zeiteinheit für die Achse wählen. */
export function timeUnitFor(tEnd: number): TimeUnit {
  if (tEnd >= 2 * 86400) return { label: 'd', factor: 86400 };
  if (tEnd >= 7200) return { label: 'h', factor: 3600 };
  if (tEnd >= 180) return { label: 'min', factor: 60 };
  return { label: 's', factor: 1 };
}

const fmt = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined || !Number.isFinite(v)
    ? '–'
    : v.toLocaleString(locale(), { maximumFractionDigits: digits, minimumFractionDigits: 0 });

interface Props {
  times: Float64Array;
  curves: Curve[];
  yLabel: string;
  unit: TimeUnit;
  /** Markierter Zeitpunkt (Index) */
  marker: number;
  onPick: (index: number) => void;
  height?: number;
  /** Kompakte Vorschau ohne Legende */
  compact?: boolean;
}

export function TimeChart({ times, curves, yLabel, unit, marker, onPick, height = 220, compact = false }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const markerRef = useRef(marker);
  markerRef.current = marker;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const xs = Array.from(times, (t) => t / unit.factor);
    const data: uPlot.AlignedData = [xs, ...curves.map((c) => Array.from(c.values))];
    const opts: uPlot.Options = {
      width: Math.max(200, wrap.clientWidth),
      height,
      legend: { show: !compact, live: true },
      cursor: { drag: { x: true, y: false }, points: { size: 8 } },
      scales: { x: { time: false } },
      axes: [
        {
          label: t('Zeit in {unit}', { unit: unit.label }),
          stroke: '#666666',
          grid: { stroke: '#eeeeee', width: 1 },
          ticks: { stroke: '#dddddd', width: 1 },
          values: (_u, splits) => splits.map((v) => fmt(v, 3)),
        },
        {
          label: yLabel,
          stroke: '#666666',
          grid: { stroke: '#eeeeee', width: 1 },
          ticks: { stroke: '#dddddd', width: 1 },
          size: compact ? 44 : 56,
          values: (_u, splits) => splits.map((v) => fmt(v, 3)),
        },
      ],
      series: [
        { label: `t in ${unit.label}`, value: (_u, v) => fmt(v, 3) },
        ...curves.map((c) => ({
          label: c.label,
          stroke: c.color,
          width: c.points ? 1 : (c.width ?? 2),
          dash: c.dash,
          paths: c.points ? () => null : undefined,
          points: c.points ? { show: true, size: 4, width: 0, fill: c.color } : { show: false },
          value: (_u: uPlot, v: number | null) => fmt(v),
        })),
      ],
      hooks: {
        draw: [
          (u) => {
            // Senkrechte Linie am gewählten Zeitpunkt
            const i = markerRef.current;
            const x = xs[i];
            if (x === undefined) return;
            const px = u.valToPos(x, 'x', true);
            const ctx = u.ctx;
            ctx.save();
            ctx.strokeStyle = '#191919';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px, u.bbox.top);
            ctx.lineTo(px, u.bbox.top + u.bbox.height);
            ctx.stroke();
            ctx.restore();
          },
        ],
      },
    };
    const plot = new uPlot(opts, data, wrap);
    plotRef.current = plot;
    // Klick (ohne Ziehen) setzt den Zeitpunkt
    let downX = 0;
    const over = plot.over;
    const onDown = (e: MouseEvent) => (downX = e.clientX);
    const onUp = (e: MouseEvent) => {
      if (Math.abs(e.clientX - downX) > 3) return;
      const idx = plot.cursor.idx;
      if (idx !== null && idx !== undefined) onPickRef.current(idx);
    };
    over.addEventListener('mousedown', onDown);
    over.addEventListener('mouseup', onUp);
    const ro = new ResizeObserver(() => plot.setSize({ width: Math.max(200, wrap.clientWidth), height }));
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      over.removeEventListener('mousedown', onDown);
      over.removeEventListener('mouseup', onUp);
      plot.destroy();
      plotRef.current = null;
    };
  }, [times, curves, yLabel, unit, height, compact]);

  // Markierung neu zeichnen, ohne das Diagramm neu aufzubauen
  useEffect(() => {
    plotRef.current?.redraw(false, false);
  }, [marker]);

  return <div className="time-chart" ref={wrapRef} />;
}
