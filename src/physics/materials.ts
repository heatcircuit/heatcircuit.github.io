/**
 * Materialbibliothek: Wärmeleitfähigkeit λ, Dichte ρ und spez. Wärmekapazität c
 * bei Raumtemperatur (typische Richtwerte). Eigene Materialien werden im
 * Browser gespeichert und stehen in allen Projekten zur Verfügung.
 */

import { t, tk } from '../i18n';

export interface Material {
  id: string;
  name: string;
  /** W/(m·K) */
  lambda: number;
  /** kg/m³ */
  rho: number;
  /** J/(kg·K) */
  c: number;
  /** true = vom Nutzer angelegt */
  custom?: boolean;
}

export const BUILTIN_MATERIALS: Material[] = [
  { id: 'cu', name: tk('Kupfer'), lambda: 380, rho: 8930, c: 385 },
  { id: 'al', name: tk('Aluminium'), lambda: 220, rho: 2700, c: 900 },
  { id: 'steel', name: tk('Stahl (unlegiert)'), lambda: 50, rho: 7850, c: 470 },
  { id: 'steel_stainless', name: tk('Edelstahl'), lambda: 15, rho: 7900, c: 500 },
  { id: 'glass', name: tk('Glas (Kalk-Natron)'), lambda: 1.0, rho: 2500, c: 750 },
  { id: 'concrete', name: tk('Beton'), lambda: 2.0, rho: 2400, c: 1000 },
  { id: 'brick', name: tk('Ziegel'), lambda: 0.8, rho: 1800, c: 900 },
  { id: 'wood', name: tk('Holz (Nadelholz)'), lambda: 0.13, rho: 500, c: 1600 },
  { id: 'mineral_wool', name: tk('Mineralwolle'), lambda: 0.035, rho: 50, c: 1000 },
  { id: 'eps', name: tk('Polystyrol (EPS)'), lambda: 0.035, rho: 20, c: 1450 },
  { id: 'pur', name: tk('PU-Hartschaum'), lambda: 0.025, rho: 35, c: 1400 },
  { id: 'air', name: tk('Luft (ruhend, 20 °C)'), lambda: 0.026, rho: 1.2, c: 1007 },
  { id: 'water', name: tk('Wasser (20 °C)'), lambda: 0.6, rho: 998, c: 4182 },
  { id: 'pe', name: tk('Polyethylen (PE)'), lambda: 0.4, rho: 950, c: 1900 },
  { id: 'epdm', name: tk('EPDM / Gummi'), lambda: 0.25, rho: 1150, c: 1500 },
];

const STORAGE_KEY = 'heatcircuit.materials';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadCustomMaterials(): Material[] {
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter(
        (m): m is Material =>
          typeof m === 'object' &&
          m !== null &&
          typeof m.id === 'string' &&
          typeof m.name === 'string' &&
          [m.lambda, m.rho, m.c].every((v) => typeof v === 'number' && v > 0),
      )
      .map((m) => ({ ...m, custom: true }));
  } catch {
    return [];
  }
}

export function saveCustomMaterials(list: Material[]): void {
  storage()?.setItem(STORAGE_KEY, JSON.stringify(list.map(({ custom: _c, ...m }) => m)));
}

export function allMaterials(): Material[] {
  return [...BUILTIN_MATERIALS, ...loadCustomMaterials()];
}

/** Prüft ein neues eigenes Material; gibt Fehlermeldung oder null zurück. */
export function checkMaterial(m: Omit<Material, 'id'>, existing: Material[]): string | null {
  if (m.name.trim() === '') return t('Name fehlt');
  if (existing.some((x) => x.name.toLowerCase() === m.name.trim().toLowerCase())) return t('Name ist schon vergeben');
  if (!(m.lambda > 0 && m.rho > 0 && m.c > 0)) return t('λ, ρ und c müssen größer als 0 sein');
  return null;
}
