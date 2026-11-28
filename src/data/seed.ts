// SAMPLE DATA ONLY. Every person, number, and target below is invented for the prototype.
// None of it is a real employee, rating, or record of the Naga City District Abattoir.
// Structure follows the study: 60 employees; the sections in the office's IPCR matrices;
// pit stops from the Nov 5, 2026 interview (still to be confirmed); semestral periods;
// OPCR weights 50/30/20; the office head's example (1,000 hogs = Satisfactory, 1,200 = Very Satisfactory).
import type {
  Account, AuditEntry, DB, Descriptors, Dim, Employee, Ipcr, IpcrLine, OpcrProgram, OutputLog,
  Period, PitStop, QET, Score, Section, ShiftRating, Target,
} from '../lib/types';

export const DB_VERSION = 8;

// deterministic PRNG so every fresh start looks the same
let seed = 20261105;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

const FIRST = ['Ramon', 'Jessa', 'Arnel', 'Marites', 'Rodel', 'Lorna', 'Joel', 'Analyn', 'Ricky', 'Glenda', 'Dennis', 'Rowena', 'Elmer', 'Cherry', 'Noel', 'Jonalyn', 'Rogelio', 'Myrna', 'Alvin', 'Teresita', 'Jerome', 'Liza', 'Ronnie', 'Evelyn', 'Melvin', 'Gina', 'Ariel', 'Nenita', 'Jomar', 'Shiela'];
const LAST = ['Bautista', 'Dela Cruz', 'Abonal', 'Bañares', 'Nacario', 'Llorin', 'Sabado', 'Bermudo', 'Tuazon', 'Olaño', 'Resurreccion', 'Prado', 'Aguilar', 'Belen', 'Cledera', 'Dimaano', 'Espinas', 'Fajardo', 'Imperial', 'Lanuza', 'Mercurio', 'Nuñez', 'Obias', 'Pesino', 'Rosales', 'Sales', 'Tomenio', 'Villanueva', 'Yanson', 'Zantua'];
const used = new Set<string>();
const personName = () => {
  for (;;) {
    const n = `${pick(FIRST)} ${String.fromCharCode(65 + Math.floor(rnd() * 26))}. ${pick(LAST)}`;
    if (!used.has(n)) { used.add(n); return n; }
  }
};

const sections: Section[] = [
  { id: 'hog', name: 'Hog slaughter', floor: true },
  { id: 'large', name: 'Large-animal slaughter', floor: true },
  { id: 'machine', name: 'Machine operation (boiler and dehairing)', floor: true },
  { id: 'pen', name: 'Penholder', floor: true },
  { id: 'security', name: 'Security', floor: true },
  { id: 'wwtf', name: 'Wastewater treatment facility', floor: true },
  { id: 'maint', name: 'Maintenance', floor: true },
  { id: 'finance', name: 'Finance', floor: false },
  { id: 'hr', name: 'Human resources', floor: false },
  { id: 'revenue', name: 'Revenue collection', floor: false },
  { id: 'office', name: 'Office of the head', floor: false },
];

// The office has 12 pit stops (office head, 25 Nov 2026). Only 8 names are known from the interview;
// the other 4 are placeholders until the office gives their names.
const HOG_STOPS = ['Holding pen', 'Stunning', 'Sticking and bleeding', 'Scalding', 'Dehairing', 'Hanging on the rail', 'Evisceration', 'Carcass release',
  'Pit stop 9 (name to be confirmed)', 'Pit stop 10 (name to be confirmed)', 'Pit stop 11 (name to be confirmed)', 'Pit stop 12 (name to be confirmed)'];
const STAFFED_STOPS = HOG_STOPS.slice(0, 8); // sample workers stay on the 8 named stops so the office keeps 60 employees
const LARGE_STOPS = ['Stunning', 'Sticking and bleeding', 'Hanging on the rail', 'Evisceration', 'Carcass release'];
const pitStops: PitStop[] = [
  ...HOG_STOPS.map((n, i) => ({ id: `hog-${i + 1}`, sectionId: 'hog', name: n, order: i + 1 })),
  ...LARGE_STOPS.map((n, i) => ({ id: `large-${i + 1}`, sectionId: 'large', name: n, order: i + 1 })),
];

const periods: Period[] = [
  { id: 'S1-2026', label: 'January to June 2026', start: '2026-01-01', end: '2026-06-30', status: 'Closed' },
  { id: 'S2-2026', label: 'July to December 2026', start: '2026-07-01', end: '2026-12-31', status: 'Open' },
];

const programsFor = (p: string): OpcrProgram[] => [
  { id: `${p}-core-hog`, periodId: p, category: 'core', name: 'Slaughter of hogs', successIndicator: 'Hogs slaughtered and dressed to meat inspection standards' },
  { id: `${p}-core-large`, periodId: p, category: 'core', name: 'Slaughter of cattle and carabaos', successIndicator: 'Large animals slaughtered and dressed to meat inspection standards' },
  { id: `${p}-core-release`, periodId: p, category: 'core', name: 'Release of carcasses on schedule', successIndicator: 'Carcasses released to buyers by the scheduled time' },
  { id: `${p}-sup-facility`, periodId: p, category: 'support', name: 'Operation and upkeep of machines and facilities', successIndicator: 'Boiler, dehairing machine, and facilities kept in working order' },
  { id: `${p}-sup-security`, periodId: p, category: 'support', name: 'Security and holding of animals', successIndicator: 'Premises and animals secured; no unrecorded entry or loss' },
  { id: `${p}-sup-wwtf`, periodId: p, category: 'support', name: 'Wastewater treatment', successIndicator: 'Effluent treated within the permitted limits' },
  { id: `${p}-adm-collect`, periodId: p, category: 'admin', name: 'Collection of fees and receivables', successIndicator: 'Fees collected and remitted on time' },
  { id: `${p}-adm-reports`, periodId: p, category: 'admin', name: 'Financial, inventory, and personnel reports', successIndicator: 'Reports submitted to City Hall before the cut-off' },
];
const programs = [...programsFor('S1-2026'), ...programsFor('S2-2026')];

// ---- employees -------------------------------------------------------------
const employees: Employee[] = [];
let pis = 10231;
const add = (e: Omit<Employee, 'id' | 'pisNo' | 'name' | 'active' | 'source'> & { name?: string }) => {
  const id = `E${String(employees.length + 1).padStart(3, '0')}`;
  employees.push({ id, pisNo: `PIS-${pis++}`, name: e.name ?? personName(), active: true, source: employees.length % 9 === 8 ? 'Encoded' : 'PIS import', ...e } as Employee);
  return id;
};

const head = add({ position: 'Office head', sectionId: 'office', pitStopId: null, supervisorId: null, role: 'office_head' });
const master = add({ position: 'Slaughter master', sectionId: 'hog', pitStopId: null, supervisorId: head, role: 'slaughter_master' });
const leaderA = add({ position: 'Line leader, hog line A', sectionId: 'hog', pitStopId: null, supervisorId: master, role: 'line_leader' });
const leaderB = add({ position: 'Line leader, hog line B', sectionId: 'hog', pitStopId: null, supervisorId: master, role: 'line_leader' });
const leaderL = add({ position: 'Line leader, large animals', sectionId: 'large', pitStopId: null, supervisorId: master, role: 'line_leader' });
STAFFED_STOPS.forEach((_, i) => add({ position: 'Slaughterhouse worker (line A)', sectionId: 'hog', pitStopId: `hog-${i + 1}`, supervisorId: leaderA, role: 'employee' }));
STAFFED_STOPS.forEach((_, i) => add({ position: 'Slaughterhouse worker (line B)', sectionId: 'hog', pitStopId: `hog-${i + 1}`, supervisorId: leaderB, role: 'employee' }));
for (let i = 0; i < 3; i++) add({ position: 'Utility worker (reliever)', sectionId: 'hog', pitStopId: null, supervisorId: i < 2 ? leaderA : leaderB, role: 'employee' });
LARGE_STOPS.forEach((_, i) => add({ position: 'Slaughterhouse worker', sectionId: 'large', pitStopId: `large-${i + 1}`, supervisorId: leaderL, role: 'employee' }));
add({ position: 'Slaughterhouse worker (reliever)', sectionId: 'large', pitStopId: null, supervisorId: leaderL, role: 'employee' });
for (let i = 0; i < 3; i++) add({ position: i ? 'Machine operator (dehairing)' : 'Boiler operator', sectionId: 'machine', pitStopId: null, supervisorId: master, role: 'employee' });
for (let i = 0; i < 3; i++) add({ position: 'Penholder', sectionId: 'pen', pitStopId: null, supervisorId: master, role: 'employee' });
for (let i = 0; i < 6; i++) add({ position: 'Security guard', sectionId: 'security', pitStopId: null, supervisorId: master, role: 'employee' });
for (let i = 0; i < 2; i++) add({ position: 'Wastewater treatment operator', sectionId: 'wwtf', pitStopId: null, supervisorId: master, role: 'employee' });
for (let i = 0; i < 4; i++) add({ position: i ? 'Maintenance worker' : 'Electrician', sectionId: 'maint', pitStopId: null, supervisorId: master, role: 'employee' });
for (let i = 0; i < 4; i++) add({ position: i ? 'Bookkeeper' : 'Accounting clerk', sectionId: 'finance', pitStopId: null, supervisorId: head, role: 'employee' });
const admin = add({ position: 'Administrative aide (system administrator)', sectionId: 'hr', pitStopId: null, supervisorId: head, role: 'admin' });
for (let i = 0; i < 2; i++) add({ position: 'Human resource assistant', sectionId: 'hr', pitStopId: null, supervisorId: head, role: 'employee' });
for (let i = 0; i < 5; i++) add({ position: i ? 'Revenue collection clerk' : 'Cashier', sectionId: 'revenue', pitStopId: null, supervisorId: head, role: 'employee' });

// ---- accounts ----------------------------------------------------------------
const uname = (e: Employee) => e.name.toLowerCase().replace(/ñ/g, 'n').replace(/[^a-z ]/g, '').split(' ').filter(Boolean).map((p, i, a) => (i === a.length - 1 ? p : p[0])).join('');
const accounts: Account[] = employees.map((e) => ({ username: uname(e), employeeId: e.id, role: e.role, active: true }));

// ---- targets -----------------------------------------------------------------
const D = (a: string, b: string, c: string, d: string, e: string): Descriptors => [a, b, c, d, e];
const QD = D('No rejects or rework', 'Rejects in 1 to 2 heads', 'Rejects in 3 to 5 heads', 'Rejects in 6 to 9 heads', 'Rejects in 10 or more heads');
const TD = D('Always within the set time', 'Within the set time on most nights', 'Within the set time, with minor delays', 'Often beyond the set time', 'Usually beyond the set time');

function targetsFor(e: Employee, period: Period): Target[] {
  const base = { periodId: period.id, employeeId: e.id, from: period.start, to: null, confirmedAt: null as string | null };
  const pid = (k: string) => `${period.id}-${k}`;
  const t = (id: string, rest: Omit<Target, keyof typeof base | 'id'>): Target => ({ id: `${period.id}-${e.id}-${id}`, ...base, ...rest });
  const generic = (out: string, prog: string, dims: Dim[] = ['q', 'e', 't']) =>
    t('1', { pitStopId: null, output: out, unit: null, quantity: null, quantityLevels: null, dims, opcrProgramId: pid(prog),
      descriptors: { q: D('No errors; no findings', 'Minor errors corrected without being returned', 'Errors corrected once returned', 'Repeated errors', 'Not acceptable'), e: D('All assigned items done', '90% done', '80% done', '70% done', 'Below 70% done'), t: D('Ahead of schedule', 'On schedule', 'Up to 1 day late', '2 to 3 days late', 'More than 3 days late') } });
  const stop = pitStops.find((p) => p.id === e.pitStopId);
  switch (e.sectionId) {
    case 'hog':
      if (e.role !== 'employee') return [generic(e.role === 'slaughter_master' ? 'Slaughter operation supervised and carcasses released on schedule' : 'Line operation run and output of the line confirmed daily', 'core-release')];
      return [t('1', { pitStopId: e.pitStopId, output: stop ? `Hogs processed at ${stop.name.toLowerCase()}` : 'Hogs processed at the assigned pit stop (as reliever)', unit: 'heads', quantity: stop ? 1000 : 600, quantityLevels: stop ? [1400, 1200, 1000, 800] : [840, 720, 600, 480], dims: ['q', 'e', 't'], descriptors: { q: QD, e: D('Target exceeded by 40% or more', 'Target exceeded by 20 to 39%', 'Target met', 'Target 80 to 99% met', 'Less than 80% met'), t: TD }, opcrProgramId: pid('core-hog') })];
    case 'large':
      if (e.role !== 'employee') return [generic('Line operation run and output of the line confirmed daily', 'core-release')];
      return [t('1', { pitStopId: e.pitStopId, output: stop ? `Cattle and carabaos processed at ${stop.name.toLowerCase()}` : 'Large animals processed at the assigned pit stop (as reliever)', unit: 'heads', quantity: stop ? 300 : 180, quantityLevels: stop ? [420, 360, 300, 240] : [252, 216, 180, 144], dims: ['q', 'e', 't'], descriptors: { q: QD, e: D('Target exceeded by 40% or more', 'Target exceeded by 20 to 39%', 'Target met', 'Target 80 to 99% met', 'Less than 80% met'), t: TD }, opcrProgramId: pid('core-large') })];
    case 'machine': return [generic(e.position.startsWith('Boiler') ? 'Boiler operated at the required temperature for every slaughter run' : 'Dehairing machine operated and cleaned after every run', 'sup-facility')];
    case 'pen': return [generic('Animals received, recorded, and held in the pens before slaughter', 'sup-security')];
    case 'security': return [generic('Premises secured and entry of vehicles and animals recorded each shift', 'sup-security', ['q', 't'])];
    case 'wwtf': return [generic('Wastewater treated and daily readings recorded', 'sup-wwtf')];
    case 'maint': return [generic('Repair requests completed and preventive maintenance done', 'sup-facility')];
    case 'finance': return [generic('Accounting reports and inventory of supplies prepared', 'adm-reports')];
    case 'hr': return [generic(e.role === 'admin' ? 'Attendance submitted before the payroll cut-off; system accounts kept up to date' : 'Attendance and personnel records submitted before the payroll cut-off', 'adm-reports')];
    case 'revenue': return [generic('Slaughter fees and receivables collected and remitted daily', 'adm-collect')];
    default: return [];
  }
}

const TODAY = iso(new Date());
const targets: Target[] = [];
for (const p of periods) for (const e of employees) if (e.role !== 'office_head') targets.push(...targetsFor(e, p));
// most current targets confirmed by the employee early in the period; a few not yet
targets.forEach((t) => { if (t.periodId === 'S1-2026' || rnd() > 0.12) t.confirmedAt = addDays(periods.find((p) => p.id === t.periodId)!.start, Math.floor(rnd() * 10)) + 'T09:00:00'; });
// one reliever moved to a fixed pit stop mid-period: the old assignment ends, a new one starts
{
  const rel = employees.find((e) => e.position === 'Utility worker (reliever)')!;
  const old = targets.find((t) => t.periodId === 'S2-2026' && t.employeeId === rel.id)!;
  old.to = '2026-09-30';
  targets.push({ ...old, id: old.id.replace(/-1$/, '-2'), pitStopId: 'hog-4', output: 'Hogs processed at scalding', quantity: 500, quantityLevels: [700, 600, 500, 400], from: '2026-10-01', to: null, confirmedAt: '2026-10-02T09:00:00' });
}

// ---- daily output logs (current period only, counted outputs) --------------------
const logs: OutputLog[] = [];
const cur = periods[1];
const lastDay = TODAY < cur.end ? addDays(TODAY, -1) : cur.end;
const leaderOf = (e: Employee) => e.supervisorId;
const profile = new Map<string, number>();
const DELAYS = ['Scalding vat reheating; line stopped about 20 minutes', 'Power interruption, line stopped', 'Late delivery of animals to the holding pen', 'Dehairing machine jammed; waited for repair'];
let logN = 0;
for (const t of targets.filter((x) => x.periodId === cur.id && x.unit && x.quantity)) {
  const e = employees.find((x) => x.id === t.employeeId)!;
  if (!profile.has(e.id)) profile.set(e.id, 0.82 + rnd() * 0.48);
  const perDay = (t.quantity! / 184) * profile.get(e.id)!;
  for (let d = t.from; d <= (t.to && t.to < lastDay ? t.to : lastDay); d = addDays(d, 1)) {
    if (rnd() < 0.14) continue; // day off
    const q = Math.max(0, Math.round(perDay * (0.6 + rnd() * 0.8)));
    const age = (new Date(TODAY).getTime() - new Date(d).getTime()) / 864e5;
    const pending = age <= 2 && rnd() < 0.8;
    const corrected = !pending && rnd() < 0.03;
    const delay = rnd() < 0.04 ? pick(DELAYS) : null;
    logs.push({
      id: `L${++logN}`, employeeId: e.id, targetId: t.id, date: d, quantity: q, delayNote: delay,
      status: pending ? 'Logged' : corrected ? 'Corrected' : 'Confirmed',
      confirmedBy: pending ? null : leaderOf(e), confirmedAt: pending ? null : addDays(d, 1) + 'T07:30:00',
      originalQuantity: corrected ? q + 2 : null, correctionReason: corrected ? 'Count checked against the line tally; two heads were logged twice' : null,
      createdAt: d + 'T05:40:00',
    });
  }
}

// ---- end-of-shift self-ratings (last 3 weeks). A fixed hash, not rnd(), so the rest of the sample data stays the same.
const shiftRatings: ShiftRating[] = [];
{
  const h = (n: number) => ((n * 9301 + 49297) % 233280) / 233280;
  logs.forEach((l, i) => {
    const age = (new Date(TODAY).getTime() - new Date(l.date).getTime()) / 864e5;
    if (age > 21 || h(i) < 0.15) return;
    const t = targets.find((x) => x.id === l.targetId)!;
    const perDay = (t.quantity! / 184) * (profile.get(l.employeeId) ?? 1);
    const r = l.quantity / Math.max(1, perDay);
    const e = (r > 1.15 ? 5 : r > 0.95 ? 4 : r > 0.75 ? 3 : 2) as Score;
    const q = (h(i + 7) < 0.7 ? 4 : h(i + 7) < 0.9 ? 3 : 5) as Score;
    const tm = (l.delayNote ? 3 : h(i + 13) < 0.75 ? 4 : 3) as Score;
    shiftRatings.push({ id: `SR${i + 1}`, employeeId: l.employeeId, targetId: l.targetId, date: l.date, rating: { q, e, t: tm }, at: l.createdAt });
  });
}

const workerA = employees.filter((e) => e.supervisorId === leaderA && e.pitStopId);

// ---- IPCRs -------------------------------------------------------------------------
const ipcrs: Ipcr[] = [];
const S = (n: number) => Math.max(1, Math.min(5, Math.round(n))) as Score;
const qet = (dims: Dim[], base: number): QET => Object.fromEntries(dims.map((d) => [d, S(base + (rnd() - 0.5) * 1.2)]));
const totalFor = (tid: string) => logs.filter((l) => l.targetId === tid).reduce((s, l) => s + l.quantity, 0);
const actualFor = (t: Target) => (t.unit ? `${totalFor(t.id).toLocaleString()} ${t.unit} recorded` : 'As recorded in the section logbook');

// previous period: all approved and locked
for (const e of employees.filter((x) => x.role !== 'office_head')) {
  const ts = targets.filter((t) => t.periodId === 'S1-2026' && t.employeeId === e.id);
  const base = 3.2 + rnd() * 1.5;
  const lines: IpcrLine[] = ts.map((t) => {
    const self = qet(t.dims, base + 0.3);
    const sup = rnd() < 0.35 ? qet(t.dims, base) : null;
    return { targetId: t.id, actual: t.unit ? `${Math.round(t.quantity! * (0.85 + rnd() * 0.45)).toLocaleString()} ${t.unit} recorded` : 'As recorded in the section logbook', self, supervisor: sup, reason: sup ? 'Rated against the recorded output for the period' : null };
  });
  ipcrs.push({ id: `IPCR-S1-2026-${e.id}`, employeeId: e.id, periodId: 'S1-2026', status: 'Approved', lines, employeeRemarks: null, raterRemarks: null, approverRemarks: null, submittedAt: '2026-07-03T09:00:00', reviewedAt: '2026-07-06T09:00:00', approvedAt: '2026-07-10T09:00:00', history: [{ at: '2026-07-10T09:00:00', by: head, action: 'Approved and locked', remarks: null }] });
}
// a worker with a low rating last period (to show the "two in a row" flag)
const lowWorker = workerA[6];
const lowPrev = ipcrs.find((i) => i.employeeId === lowWorker.id && i.periodId === 'S1-2026')!;
lowPrev.lines.forEach((l) => { l.self = { q: 3, e: 2, t: 2 }; l.supervisor = { q: 2, e: 2, t: 2 }; l.reason = 'Output below 80% of the target for the period'; });

// current period
for (const e of employees.filter((x) => x.role !== 'office_head')) {
  const ts = targets.filter((t) => t.periodId === cur.id && t.employeeId === e.id);
  ipcrs.push({ id: `IPCR-S2-2026-${e.id}`, employeeId: e.id, periodId: cur.id, status: 'Draft', lines: ts.map((t) => ({ targetId: t.id, actual: actualFor(t), self: {}, supervisor: null, reason: null })), employeeRemarks: null, raterRemarks: null, approverRemarks: null, submittedAt: null, reviewedAt: null, approvedAt: null, history: [] });
}
const curOf = (id: string) => ipcrs.find((i) => i.employeeId === id && i.periodId === cur.id)!;
const ev = (i: Ipcr, at: string, by: string, action: string, remarks: string | null = null) => i.history.push({ at, by, action, remarks });
// line A: four submitted for review early (sample of the workflow)
workerA.slice(0, 4).forEach((w, k) => {
  const i = curOf(w.id);
  i.lines.forEach((l) => { const t = targets.find((x) => x.id === l.targetId)!; l.self = qet(t.dims, 3.6 + k * 0.25); });
  i.status = 'For review'; i.submittedAt = `2026-11-1${k + 2}T06:10:00`; ev(i, i.submittedAt, w.id, 'Self-rating submitted');
});
// two reviewed and sent for approval
[workerA[4], lowWorker].forEach((w, k) => {
  const i = curOf(w.id);
  i.lines.forEach((l) => {
    const t = targets.find((x) => x.id === l.targetId)!;
    l.self = k ? { q: 3, e: 3, t: 3 } : qet(t.dims, 4.4);
    l.supervisor = k ? { q: 2, e: 2, t: 2 } : { ...l.self };
    l.reason = k ? 'Recorded output is 74% of the target; delays noted were not enough to explain the shortfall' : null;
  });
  i.status = 'For approval'; i.submittedAt = '2026-11-10T06:00:00'; i.reviewedAt = '2026-11-11T08:00:00';
  i.raterRemarks = k ? 'Retraining at the evisceration pit stop recommended' : 'Consistent output and no rejects';
  ev(i, i.submittedAt, w.id, 'Self-rating submitted'); ev(i, i.reviewedAt, leaderA, 'Reviewed and sent for approval', i.raterRemarks);
});
// one draft with two scores saved (the employee started the self-rating and saved a draft)
{ const i = curOf(workerA[5].id); i.lines.forEach((l) => { l.self = { q: 4, e: 3 }; }); }
// line B: six reviewed by the line leader without changes and sent for approval
employees.filter((e) => e.supervisorId === leaderB && e.pitStopId).slice(0, 6).forEach((w, k) => {
  const i = curOf(w.id);
  i.lines.forEach((l) => { const t = targets.find((x) => x.id === l.targetId)!; l.self = qet(t.dims, 3.7 + (k % 3) * 0.3); l.supervisor = { ...l.self }; });
  i.status = 'For approval'; i.submittedAt = `2026-11-1${k % 5}T06:20:00`; i.reviewedAt = `2026-11-1${(k % 5) + 1}T07:40:00`;
  ev(i, i.submittedAt, w.id, 'Self-rating submitted'); ev(i, i.reviewedAt, leaderB, 'Reviewed and sent for approval');
});
// one returned for correction
{
  const w = workerA[7]; const i = curOf(w.id);
  i.lines.forEach((l) => { const t = targets.find((x) => x.id === l.targetId)!; l.self = qet(t.dims, 4.2); l.supervisor = { ...l.self }; });
  i.status = 'Returned'; i.submittedAt = '2026-11-05T06:00:00'; i.reviewedAt = '2026-11-06T08:00:00';
  i.approverRemarks = 'The accomplishment does not match the confirmed output for October. Please recheck and resubmit.';
  ev(i, i.submittedAt, w.id, 'Self-rating submitted'); ev(i, i.reviewedAt, leaderA, 'Reviewed and sent for approval'); ev(i, '2026-11-08T10:00:00', head, 'Returned for correction', i.approverRemarks);
}
// an Outstanding, already approved
{
  const w = employees.find((e) => e.sectionId === 'revenue' && e.role === 'employee')!; const i = curOf(w.id);
  i.lines.forEach((l) => { l.self = { q: 5, e: 5, t: 5 }; l.supervisor = { q: 5, e: 5, t: 5 }; l.reason = null; });
  i.status = 'Approved'; i.submittedAt = '2026-11-03T09:00:00'; i.reviewedAt = '2026-11-04T09:00:00'; i.approvedAt = '2026-11-06T09:00:00';
  ev(i, i.submittedAt, w.id, 'Self-rating submitted'); ev(i, i.reviewedAt, head, 'Reviewed and sent for approval'); ev(i, i.approvedAt, head, 'Approved and locked');
}

const audit: AuditEntry[] = [
  { id: 'A1', at: '2026-07-01T08:00:00', actorId: admin, action: 'Imported employee list', entity: 'Employees', detail: '53 records from the PIS export; 7 encoded by hand' },
  { id: 'A2', at: '2026-07-01T08:30:00', actorId: head, action: 'Opened rating period', entity: 'Period S2-2026', detail: 'July to December 2026' },
  { id: 'A3', at: '2026-11-08T10:00:00', actorId: head, action: 'Returned IPCR', entity: `IPCR-S2-2026-${workerA[7].id}`, detail: 'Accomplishment does not match confirmed output' },
  { id: 'A4', at: '2026-11-11T08:00:00', actorId: leaderA, action: 'Changed rating', entity: `IPCR-S2-2026-${lowWorker.id}`, detail: 'Quality 3 → 2, Efficiency 3 → 2, Timeliness 3 → 2. Reason: recorded output is 74% of the target' },
];

export function buildSeed(): DB {
  return {
    version: DB_VERSION, sections, pitStops, employees, accounts, periods, programs, targets, logs, shiftRatings, ipcrs, audit,
    settings: {
      currentPeriodId: 'S2-2026',
      // Lowest average for each rating, as given by the office head (25 Nov 2026). How an average
      // between two levels (for example 4.6) is converted is still to be confirmed.
      bands: [
        { score: 5, label: 'Outstanding', min: 5 },
        { score: 4, label: 'Very Satisfactory', min: 4 },
        { score: 3, label: 'Satisfactory', min: 3 },
        { score: 2, label: 'Unsatisfactory', min: 2 },
        { score: 1, label: 'Poor', min: 1 },
      ],
      opcrWeights: { core: 50, support: 30, admin: 20 },
      hrmoDeadlineDays: 15,
    },
  };
}

export const SAMPLE_PASSWORD = 'ncda2026';
