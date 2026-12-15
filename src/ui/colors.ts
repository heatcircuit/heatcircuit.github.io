/** Farbskala für Temperaturen: kalt (blau) → mittel (gelb) → warm (rot). */
const STOPS: [number, [number, number, number]][] = [
  [0, [37, 99, 235]],
  [0.5, [245, 158, 11]],
  [1, [220, 38, 38]],
];

export function temperatureColor(t: number, min: number, max: number): string {
  const f = max > min ? Math.min(1, Math.max(0, (t - min) / (max - min))) : 0.5;
  let i = 0;
  while (i < STOPS.length - 2 && f > STOPS[i + 1][0]) i++;
  const [f0, c0] = STOPS[i];
  const [f1, c1] = STOPS[i + 1];
  const k = (f - f0) / (f1 - f0);
  const c = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
