import type { DB, Dim, Employee, Ipcr, Target } from './types';
import { band, ipcrAverage, isLow } from './rating';

/** Local calendar date (YYYY-MM-DD); toISOString would give the UTC date. */
export const localDate = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const today = () => localDate(new Date());
export const currentPeriod = (db: DB) => db.periods.find((p) => p.id === db.settings.currentPeriodId)!;
export const empById = (db: DB, id: string | null | undefined) => db.employees.find((e) => e.id === id);
export const nameOf = (db: DB, id: string | null | undefined) => empById(db, id)?.name ?? '—';
export const sectionName = (db: DB, id: string) => db.sections.find((s) => s.id === id)?.name ?? '—';
export const stopName = (db: DB, id: string | null) => (id ? db.pitStops.find((p) => p.id === id)?.name ?? '—' : '—');

export const targetsOf = (db: DB, employeeId: string, periodId: string) => db.targets.filter((t) => t.employeeId === employeeId && t.periodId === periodId);
export const activeTargets = (db: DB, employeeId: string, periodId: string, on = today()) =>
  targetsOf(db, employeeId, periodId).filter((t) => t.from <= on && (!t.to || t.to >= on));
export const countedTargets = (db: DB, employeeId: string, periodId: string) => activeTargets(db, employeeId, periodId).filter((t) => t.unit);

export const logsOf = (db: DB, targetId: string) => db.logs.filter((l) => l.targetId === targetId);
/** Average of the worker's end-of-shift self-ratings for one output, per dimension. */
export function shiftAverages(db: DB, targetId: string): { n: number; avg: Partial<Record<Dim, number>> } {
  const rs = (db.shiftRatings ?? []).filter((r) => r.targetId === targetId);
  const avg: Partial<Record<Dim, number>> = {};
  for (const d of ['q', 'e', 't'] as Dim[]) { const xs = rs.map((r) => r.rating[d]).filter(Boolean) as number[]; if (xs.length) avg[d] = xs.reduce((a, b) => a + b, 0) / xs.length; }
  return { n: rs.length, avg };
}

export const totalOutput = (db: DB, t: Target, onlyConfirmed = false) =>
  logsOf(db, t.id).filter((l) => !onlyConfirmed || l.status !== 'Logged').reduce((s, l) => s + l.quantity, 0);

export const ipcrOf = (db: DB, employeeId: string, periodId: string) => db.ipcrs.find((i) => i.employeeId === employeeId && i.periodId === periodId);

export function ratingOf(db: DB, i: Ipcr | undefined) {
  if (!i) return { self: null, final: null, band: null, selfBand: null };
  const self = ipcrAverage(i, db.targets, 'self');
  const final = i.status === 'Draft' ? null : ipcrAverage(i, db.targets, 'final');
  return { self, final, band: band(final, db.settings.bands), selfBand: band(self, db.settings.bands) };
}

export interface Flag { kind: 'low' | 'twoLow' | 'outstanding'; text: string }
/** Flags for low ratings, two in a row, and Outstanding (FR 4.2). Only approved or reviewed ratings count. */
export function flagsFor(db: DB, e: Employee): Flag[] {
  const sorted = [...db.periods].sort((a, b) => a.start.localeCompare(b.start));
  const idx = sorted.findIndex((p) => p.id === db.settings.currentPeriodId);
  const cur = ratingOf(db, ipcrOf(db, e.id, sorted[idx].id));
  const prevP = sorted[idx - 1];
  const prevI = prevP ? ipcrOf(db, e.id, prevP.id) : undefined;
  const prev = prevI?.status === 'Approved' ? ratingOf(db, prevI) : null;
  const out: Flag[] = [];
  if (isLow(cur.band) && prev && isLow(prev.band)) out.push({ kind: 'twoLow', text: `Low two periods in a row (${prev.band!.label}, then ${cur.band!.label})` });
  else if (isLow(cur.band)) out.push({ kind: 'low', text: `${cur.band!.label} this period` });
  if (cur.band?.score === 5) out.push({ kind: 'outstanding', text: 'Outstanding this period' });
  return out;
}

export const fmtDate = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
export const fmtDateTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
