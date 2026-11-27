// Rating rules. Kept in one place so they can be checked against the SPMS (CSC MC No. 6, s. 2012)
// and the office's own rules. No rating is ever generated automatically: the system only
// averages ratings that people entered, and suggests a quantity level from the documented thresholds.
import type { Dim, Ipcr, IpcrLine, QET, RatingBand, Score, Settings, Target, OpcrCategory } from './types';

export const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export const fmt = (n: number | null | undefined, d = 2) => (n == null ? '—' : n.toFixed(d));

/** Average of the Q, E, T scores that apply to an output. */
export function lineAverage(q: QET | null, dims: Dim[]): number | null {
  if (!q) return null;
  const xs = dims.map((d) => q[d]).filter((x): x is Score => x != null);
  return xs.length === dims.length ? avg(xs) : null;
}

/** The rating that counts: the rater's when the line was reviewed, otherwise the self-rating. */
export function finalQET(line: IpcrLine): QET {
  return line.supervisor ?? line.self;
}

export function ipcrAverage(ipcr: Ipcr, targets: Target[], which: 'self' | 'final'): number | null {
  const xs: number[] = [];
  for (const l of ipcr.lines) {
    const t = targets.find((x) => x.id === l.targetId);
    if (!t) continue;
    const a = lineAverage(which === 'self' ? l.self : finalQET(l), t.dims);
    if (a == null) return null; // incomplete
    xs.push(a);
  }
  return avg(xs);
}

export function band(n: number | null, bands: RatingBand[]): RatingBand | null {
  if (n == null) return null;
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  return sorted.find((b) => n >= b.min - 1e-9) ?? sorted[sorted.length - 1];
}

export const isLow = (b: RatingBand | null) => !!b && b.score <= 2;

/** Suggested efficiency level from counted output and the target's thresholds (shown, never applied). */
export function quantityLevel(total: number, t: Target): Score | null {
  if (!t.quantityLevels) return null;
  const [l5, l4, l3, l2] = t.quantityLevels;
  if (total >= l5) return 5;
  if (total >= l4) return 4;
  if (total >= l3) return 3;
  if (total >= l2) return 2;
  return 1;
}

/** Days elapsed in the period (inclusive), capped at the period length. */
export function periodProgress(start: string, end: string, today: string) {
  const d = (s: string) => new Date(s + 'T00:00:00').getTime();
  const total = Math.round((d(end) - d(start)) / 864e5) + 1;
  const done = Math.max(0, Math.min(total, Math.round((d(today) - d(start)) / 864e5) + 1));
  return { total, done, share: done / total };
}

/** OPCR overall rating: weighted mean of the category averages (weights from the office's OPCR). */
export function opcrOverall(catAvgs: Partial<Record<OpcrCategory, number | null>>, s: Settings): number | null {
  let sum = 0, w = 0;
  (Object.keys(s.opcrWeights) as OpcrCategory[]).forEach((c) => {
    const v = catAvgs[c];
    if (v != null) { sum += v * s.opcrWeights[c]; w += s.opcrWeights[c]; }
  });
  return w ? sum / w : null;
}

export function differs(a: QET, b: QET | null): boolean {
  if (!b) return false;
  return (['q', 'e', 't'] as Dim[]).some((d) => a[d] != null && b[d] != null && a[d] !== b[d]);
}
