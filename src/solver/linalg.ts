/**
 * Kleine lineare Algebra für dichte Matrizen: LU-Zerlegung mit
 * Spaltenpivotisierung. Für Netze bis einige hundert Knoten völlig ausreichend.
 *
 * Matrizen werden zeilenweise in einem Float64Array gespeichert (n×n).
 */

export class Matrix {
  readonly n: number;
  readonly data: Float64Array;

  constructor(n: number, data?: Float64Array) {
    this.n = n;
    this.data = data ?? new Float64Array(n * n);
  }

  get(i: number, j: number): number {
    return this.data[i * this.n + j];
  }

  set(i: number, j: number, v: number): void {
    this.data[i * this.n + j] = v;
  }

  add(i: number, j: number, v: number): void {
    this.data[i * this.n + j] += v;
  }

  clone(): Matrix {
    return new Matrix(this.n, new Float64Array(this.data));
  }

  /** y = A·x */
  multiply(x: ArrayLike<number>): Float64Array {
    const { n, data } = this;
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = i * n;
      for (let j = 0; j < n; j++) s += data[row + j] * x[j];
      y[i] = s;
    }
    return y;
  }
}

export class SingularMatrixError extends Error {
  /** Zeile/Spalte, an der die Zerlegung scheiterte (Index der Unbekannten). */
  readonly index: number;
  constructor(index: number) {
    super(`Matrix ist singulär (Unbekannte ${index})`);
    this.index = index;
  }
}

export interface LU {
  n: number;
  lu: Float64Array;
  perm: Int32Array;
}

/**
 * LU-Zerlegung PA = LU mit Spaltenpivotisierung.
 * Wirft SingularMatrixError, wenn ein Pivot (relativ) zu klein ist.
 */
export function luDecompose(a: Matrix, relTol = 1e-12): LU {
  const n = a.n;
  const lu = new Float64Array(a.data);
  const perm = new Int32Array(n);
  for (let i = 0; i < n; i++) perm[i] = i;

  let scale = 0;
  for (let k = 0; k < n * n; k++) scale = Math.max(scale, Math.abs(lu[k]));
  const tol = relTol * (scale || 1);

  for (let k = 0; k < n; k++) {
    // Pivot suchen
    let p = k;
    let max = Math.abs(lu[k * n + k]);
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(lu[i * n + k]);
      if (v > max) {
        max = v;
        p = i;
      }
    }
    if (max <= tol) throw new SingularMatrixError(perm[k]);
    if (p !== k) {
      for (let j = 0; j < n; j++) {
        const t = lu[k * n + j];
        lu[k * n + j] = lu[p * n + j];
        lu[p * n + j] = t;
      }
      const t = perm[k];
      perm[k] = perm[p];
      perm[p] = t;
    }
    const pivot = lu[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = (lu[i * n + k] /= pivot);
      if (f === 0) continue;
      for (let j = k + 1; j < n; j++) lu[i * n + j] -= f * lu[k * n + j];
    }
  }
  return { n, lu, perm };
}

/** Löst A·x = b mit einer vorhandenen LU-Zerlegung. */
export function luSolve({ n, lu, perm }: LU, b: ArrayLike<number>): Float64Array {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = b[perm[i]];
  // Vorwärts (L hat Einsen auf der Diagonalen)
  for (let i = 0; i < n; i++) {
    let s = x[i];
    for (let j = 0; j < i; j++) s -= lu[i * n + j] * x[j];
    x[i] = s;
  }
  // Rückwärts
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let j = i + 1; j < n; j++) s -= lu[i * n + j] * x[j];
    x[i] = s / lu[i * n + i];
  }
  return x;
}

export function solve(a: Matrix, b: ArrayLike<number>): Float64Array {
  return luSolve(luDecompose(a), b);
}
