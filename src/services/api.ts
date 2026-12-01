// Service layer. Each function mirrors a future backend endpoint. The permission checks here are
// for the prototype only: real security must be enforced by the backend (RA 10173, NFR Security).
import { commit, getDB } from './store';
import type { DB, Employee, Ipcr, QET, Role, Target, Dim, PitStop, Section, RatingBand } from '../lib/types';
import { differs } from '../lib/rating';
import { DIM_LABEL } from '../lib/types';

export class ApiError extends Error {}

let actorId: string | null = null;
export const setActor = (id: string | null) => { actorId = id; };
const actor = (db: DB) => {
  const e = db.employees.find((x) => x.id === actorId);
  if (!e) throw new ApiError('Your session has ended. Please sign in again.');
  return e;
};
/** Local date-time without zone, the same form as the stored sample records. */
const now = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
function audit(db: DB, action: string, entity: string, detail: string) {
  db.audit.unshift({ id: uid('A'), at: now(), actorId: actorId!, action, entity, detail });
}
const deny = (msg = 'You are not allowed to do this.') => { throw new ApiError(msg); };

// ---- access rules -----------------------------------------------------------------
export function sectionOf(db: DB, e: Employee) { return db.sections.find((s) => s.id === e.sectionId); }

/** Whose ratings and output a person may see (confidentiality by role, CH-D6). */
export function canSeeRatingsOf(db: DB, viewer: Employee, emp: Employee): boolean {
  if (viewer.id === emp.id) return true;
  if (viewer.role === 'office_head') return true;
  if (emp.supervisorId === viewer.id) return true;
  if (viewer.role === 'slaughter_master') return !!sectionOf(db, emp)?.floor;
  return false; // the system administrator manages accounts, not ratings (it may only print approved IPCRs: recordPrint)
}
export const isRaterOf = (viewer: Employee, emp: Employee) => emp.supervisorId === viewer.id;
export const teamOf = (db: DB, viewer: Employee) => db.employees.filter((e) => e.active && canSeeRatingsOf(db, viewer, e) && e.id !== viewer.id);
export const directReports = (db: DB, viewer: Employee) => db.employees.filter((e) => e.active && e.supervisorId === viewer.id);

// ---- daily output (FR 1.2, FR 1.3) -----------------------------------------------------
export function logOutput(input: { targetId: string; date: string; quantity: number; delayNote: string }) {
  commit((db) => {
    const me = actor(db);
    const t = db.targets.find((x) => x.id === input.targetId);
    if (!t || t.employeeId !== me.id) deny('This target is not assigned to you.');
    if (!Number.isInteger(input.quantity) || input.quantity < 0) deny('Enter a whole number of 0 or more.');
    const period = db.periods.find((p) => p.id === t!.periodId)!;
    if (period.status !== 'Open') deny('The rating period is closed.');
    if (input.date < t!.from || (t!.to && input.date > t!.to) || input.date > now().slice(0, 10)) deny('The date is outside your assignment or in the future.');
    if (db.logs.some((l) => l.targetId === t!.id && l.date === input.date)) deny('Output for this date is already logged. Edit that entry instead.');
    db.logs.push({ id: uid('L'), employeeId: me.id, targetId: t!.id, date: input.date, quantity: input.quantity, delayNote: input.delayNote.trim() || null, status: 'Logged', confirmedBy: null, confirmedAt: null, originalQuantity: null, correctionReason: null, createdAt: now() });
  });
}

export function editOwnLog(id: string, quantity: number, delayNote: string) {
  commit((db) => {
    const me = actor(db);
    const l = db.logs.find((x) => x.id === id);
    if (!l || l.employeeId !== me.id) deny();
    if (l!.status !== 'Logged') deny('This entry was already confirmed by your line leader and can no longer be edited.');
    if (!Number.isInteger(quantity) || quantity < 0) deny('Enter a whole number of 0 or more.');
    l!.quantity = quantity; l!.delayNote = delayNote.trim() || null;
  });
}

/** The worker's end-of-shift self-rating (Quality, Efficiency, Timeliness, 1 to 5) for a night they logged. */
export function rateShift(targetId: string, date: string, rating: QET) {
  commit((db) => {
    const me = actor(db);
    const t = db.targets.find((x) => x.id === targetId);
    if (!t || t.employeeId !== me.id) deny();
    if (!db.logs.some((l) => l.targetId === targetId && l.date === date)) deny('Log the output for this night first, then rate the shift.');
    if ((['q', 'e', 't'] as Dim[]).some((d) => !rating[d])) deny('Choose an answer for Quality, Efficiency and Timeliness.');
    if (!db.shiftRatings) db.shiftRatings = [];
    const old = db.shiftRatings.find((r) => r.targetId === targetId && r.date === date);
    if (old) { old.rating = { ...rating }; old.at = now(); }
    else db.shiftRatings.push({ id: `SR${Date.now()}`, employeeId: me.id, targetId, date, rating: { ...rating }, at: now() });
  });
}

export function confirmLogs(ids: string[]) {
  commit((db) => {
    const me = actor(db);
    let n = 0;
    for (const id of ids) {
      const l = db.logs.find((x) => x.id === id);
      const emp = db.employees.find((e) => e.id === l?.employeeId);
      if (!l || !emp || !isRaterOf(me, emp)) deny('You can confirm only the output of your own line.');
      if (l!.status === 'Logged') { l!.status = 'Confirmed'; l!.confirmedBy = me.id; l!.confirmedAt = now(); n++; }
    }
    audit(db, 'Confirmed daily output', 'Output log', `${n} entr${n === 1 ? 'y' : 'ies'}`);
  });
}

export function correctLog(id: string, quantity: number, reason: string) {
  commit((db) => {
    const me = actor(db);
    const l = db.logs.find((x) => x.id === id);
    const emp = db.employees.find((e) => e.id === l?.employeeId);
    if (!l || !emp || !isRaterOf(me, emp)) deny('You can correct only the output of your own line.');
    if (!reason.trim()) deny('A reason is required for a correction.');
    if (!Number.isInteger(quantity) || quantity < 0) deny('Enter a whole number of 0 or more.');
    if (l!.originalQuantity == null) l!.originalQuantity = l!.quantity;
    audit(db, 'Corrected daily output', `Output log ${l!.date}`, `${emp!.name}: ${l!.quantity} → ${quantity}. Reason: ${reason.trim()}`);
    l!.quantity = quantity; l!.status = 'Corrected'; l!.correctionReason = reason.trim(); l!.confirmedBy = me.id; l!.confirmedAt = now();
  });
}

// ---- targets (FR 1.1) -------------------------------------------------------------------
export function confirmTarget(targetId: string) {
  commit((db) => {
    const me = actor(db);
    const t = db.targets.find((x) => x.id === targetId);
    if (!t || t.employeeId !== me.id) deny();
    t!.confirmedAt = now();
    audit(db, 'Confirmed target', t!.id, t!.output);
  });
}

/** C1 (group, 20 Nov 2026): targets are set by the line leader and the slaughter master.
 *  The employee's own rater sets them; the slaughter master may also set any floor target.
 *  Office staff are rated by the office head, who sets their targets. */
export function canSetTargetFor(db: DB, me: Employee, emp: Employee): boolean {
  if (isRaterOf(me, emp)) return true;
  return me.role === 'slaughter_master' && !!sectionOf(db, emp)?.floor;
}
export function saveTarget(t: Target) {
  commit((db) => {
    const me = actor(db);
    const emp = db.employees.find((e) => e.id === t.employeeId);
    if (!emp || !canSetTargetFor(db, me, emp)) deny("Targets are set by the employee's line leader or the slaughter master.");
    if (!t.output.trim()) deny('Enter the major final output.');
    if (!t.dims.length) deny('Choose at least one rating dimension.');
    if (t.unit && (!t.quantity || !t.quantityLevels)) deny('A counted output needs a period target and level thresholds.');
    if (t.quantityLevels && !(t.quantityLevels[0] > t.quantityLevels[1] && t.quantityLevels[1] > t.quantityLevels[2] && t.quantityLevels[2] > t.quantityLevels[3])) deny('Thresholds must decrease from rating 5 to rating 2.');
    const i = db.targets.findIndex((x) => x.id === t.id);
    if (i >= 0) {
      const changed = JSON.stringify({ ...db.targets[i], confirmedAt: null }) !== JSON.stringify({ ...t, confirmedAt: null });
      db.targets[i] = { ...t, confirmedAt: changed ? null : t.confirmedAt };
      audit(db, 'Updated target', t.id, changed ? `${t.output} (employee must confirm again)` : t.output);
    } else {
      const nt = { ...t, id: uid('T'), confirmedAt: null };
      db.targets.push(nt);
      const ip = db.ipcrs.find((x) => x.employeeId === t.employeeId && x.periodId === t.periodId);
      if (ip && ip.status !== 'Approved') ip.lines.push({ targetId: nt.id, actual: '', self: {}, supervisor: null, reason: null });
      audit(db, 'Added target', nt.id, t.output);
    }
  });
}

/** Change of assigned station during the period (FR 1.1, added). */
export function changeStation(targetId: string, pitStopId: string, from: string) {
  commit((db) => {
    const me = actor(db);
    const t = db.targets.find((x) => x.id === targetId)!;
    const owner = db.employees.find((e) => e.id === t.employeeId)!;
    if (!canSetTargetFor(db, me, owner)) deny('Only the line leader or the slaughter master can change this station.');
    if (from <= t.from) deny('The new assignment must start after the current one began.');
    const stop = db.pitStops.find((p) => p.id === pitStopId)!;
    const end = new Date(from + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() - 1);
    t.to = end.toISOString().slice(0, 10);
    const nt: Target = { ...t, id: uid('T'), pitStopId, from, to: null, confirmedAt: null, output: t.output.replace(/ at .*$/, ` at ${stop.name.toLowerCase()}`) };
    db.targets.push(nt);
    const emp = db.employees.find((e) => e.id === t.employeeId)!;
    emp.pitStopId = pitStopId;
    const ip = db.ipcrs.find((x) => x.employeeId === t.employeeId && x.periodId === t.periodId);
    if (ip && ip.status !== 'Approved') ip.lines.push({ targetId: nt.id, actual: '', self: {}, supervisor: null, reason: null });
    audit(db, 'Changed assigned station', emp.name, `From ${t.from} to ${t.to}: previous pit stop; from ${from}: ${stop.name}`);
  });
}

// ---- IPCR workflow (FR 2.1, 2.2, 3.1, 3.4) -------------------------------------------------------
const editableBySelf = (i: Ipcr) => i.status === 'Draft' || i.status === 'Returned';

export function saveSelfRating(ipcrId: string, lines: { targetId: string; actual: string; self: QET }[], remarks: string, submit: boolean) {
  commit((db) => {
    const me = actor(db);
    const i = db.ipcrs.find((x) => x.id === ipcrId);
    if (!i || i.employeeId !== me.id) deny();
    if (!editableBySelf(i!)) deny('This IPCR is already with your rater.');
    for (const l of lines) {
      const line = i!.lines.find((x) => x.targetId === l.targetId);
      if (line) { line.actual = l.actual; line.self = l.self; }
    }
    i!.employeeRemarks = remarks.trim() || null;
    if (submit) {
      for (const line of i!.lines) {
        const t = db.targets.find((x) => x.id === line.targetId)!;
        if (t.dims.some((d) => !line.self[d])) deny('Rate every output on each dimension before submitting.');
        if (!line.actual.trim()) deny('Enter the actual accomplishment for every output.');
      }
      const wasReturned = i!.status === 'Returned';
      i!.status = 'For review'; i!.submittedAt = now(); i!.reviewedAt = null; i!.approverRemarks = wasReturned ? i!.approverRemarks : null;
      i!.history.push({ at: now(), by: me.id, action: wasReturned ? 'Corrected and resubmitted' : 'Self-rating submitted', remarks: null });
      audit(db, wasReturned ? 'Resubmitted IPCR' : 'Submitted self-rating', i!.id, 'Self-rating: ' + i!.lines.map((l) => (['q', 'e', 't'] as Dim[]).filter((d) => l.self[d]).map((d) => `${DIM_LABEL[d]} ${l.self[d]}`).join(', ')).join('; '));
    }
  });
}

export function reviewIpcr(ipcrId: string, lines: { targetId: string; supervisor: QET; reason: string }[], remarks: string) {
  commit((db) => {
    const me = actor(db);
    const i = db.ipcrs.find((x) => x.id === ipcrId);
    const emp = db.employees.find((e) => e.id === i?.employeeId);
    if (!i || !emp || !isRaterOf(me, emp)) deny('Only the employee\'s rater can review this IPCR.');
    if (i!.status !== 'For review') deny('This IPCR is not waiting for your review.');
    const changes: string[] = [];
    for (const l of lines) {
      const line = i!.lines.find((x) => x.targetId === l.targetId)!;
      const t = db.targets.find((x) => x.id === l.targetId)!;
      if (t.dims.some((d) => !l.supervisor[d])) deny('Give a rating on every dimension.');
      if (differs(line.self, l.supervisor) && !l.reason.trim()) deny('Record the reason for every rating that differs from the self-rating.');
      line.supervisor = l.supervisor; // the self-rating stays as submitted
      line.reason = differs(line.self, l.supervisor) ? l.reason.trim() : null;
      if (differs(line.self, l.supervisor)) changes.push(t.dims.filter((d) => line.self[d] !== l.supervisor[d]).map((d) => `${DIM_LABEL[d]} ${line.self[d]} → ${l.supervisor[d]}`).join(', ') + `. Reason: ${l.reason.trim()}`);
    }
    i!.raterRemarks = remarks.trim() || null;
    i!.status = 'For approval'; i!.reviewedAt = now();
    i!.history.push({ at: now(), by: me.id, action: 'Reviewed and sent for approval', remarks: i!.raterRemarks });
    audit(db, changes.length ? 'Changed rating' : 'Reviewed IPCR', i!.id, changes.length ? changes.join(' | ') : 'Self-rating accepted without change');
  });
}

export function decideIpcr(ipcrId: string, decision: 'approve' | 'return', remarks: string) {
  commit((db) => {
    const me = actor(db);
    if (me.role !== 'office_head') deny('Only the office head approves IPCRs.');
    const i = db.ipcrs.find((x) => x.id === ipcrId);
    if (!i || i.status !== 'For approval') deny('This IPCR is not waiting for approval.');
    if (decision === 'return' && !remarks.trim()) deny('State what must be corrected.');
    if (decision === 'approve') {
      i!.status = 'Approved'; i!.approvedAt = now();
      i!.history.push({ at: now(), by: me.id, action: 'Approved and locked', remarks: remarks.trim() || null });
      audit(db, 'Approved IPCR', i!.id, 'Locked');
    } else {
      i!.status = 'Returned'; i!.approverRemarks = remarks.trim();
      i!.lines.forEach((l) => { l.supervisor = null; l.reason = null; });
      i!.history.push({ at: now(), by: me.id, action: 'Returned for correction', remarks: remarks.trim() });
      audit(db, 'Returned IPCR', i!.id, remarks.trim());
    }
  });
}

/** C5: approved IPCRs are printed and submitted to the City HRMO; the office head records the date. */
export function markSubmittedToHrmo(ids: string[]) {
  commit((db) => {
    const me = actor(db);
    if (me.role !== 'office_head') deny('Only the office head records the submission to the City HRMO.');
    let n = 0;
    for (const id of ids) {
      const i = db.ipcrs.find((x) => x.id === id);
      if (!i || i.status !== 'Approved') deny('Only approved IPCRs can be submitted.');
      if (!i!.hrmoSubmittedAt) { i!.hrmoSubmittedAt = now(); i!.history.push({ at: now(), by: me.id, action: 'Printed copy submitted to the City HRMO', remarks: null }); n++; }
    }
    audit(db, 'Submitted IPCRs to the City HRMO', 'IPCR', `${n} printed IPCR${n === 1 ? '' : 's'}`);
  });
}

/**
 * Printing approved IPCRs (group decision, 1 Dec 2026): the office head or the system administrator may print.
 * The administrator sees ratings only here, and only once the office head has approved and locked the IPCR.
 * Every print is written to the IPCR's history and to the record of changes.
 */
export const canPrintApproved = (me: Employee) => me.role === 'office_head' || me.role === 'admin';
export function recordPrint(ids: string[]) {
  commit((db) => {
    const me = actor(db);
    if (!canPrintApproved(me)) deny('Only the office head or the system administrator can print approved IPCRs.');
    for (const id of ids) {
      const i = db.ipcrs.find((x) => x.id === id);
      if (!i || i.status !== 'Approved') deny('Only approved IPCRs can be printed.');
      i!.history.push({ at: now(), by: me.id, action: 'Printed for the City HRMO', remarks: null });
    }
    audit(db, 'Printed approved IPCRs', 'IPCR', `${ids.length} IPCR${ids.length === 1 ? '' : 's'}`);
  });
}

/** The office head rates each OPCR program directly against its success indicators (office head, 25 Nov 2026). */
export function rateProgram(id: string, actual: string, rating: QET) {
  commit((db) => {
    const me = actor(db);
    if (me.role !== 'office_head') deny('Only the office head rates the OPCR.');
    const pr = db.programs.find((x) => x.id === id);
    if (!pr) deny('This program no longer exists.');
    if ((['q', 'e', 't'] as Dim[]).some((d) => !rating[d])) deny('Give a rating on quality, efficiency, and timeliness.');
    if (!actual.trim()) deny('Enter the actual accomplishment.');
    const before = pr!.rating ? `Quality ${pr!.rating.q}, Efficiency ${pr!.rating.e}, Timeliness ${pr!.rating.t} → ` : '';
    pr!.actual = actual.trim(); pr!.rating = rating; pr!.ratedAt = now();
    audit(db, 'Rated OPCR program', pr!.name, `${before}Quality ${rating.q}, Efficiency ${rating.e}, Timeliness ${rating.t}`);
  });
}

// ---- administration (FR 5.1, NFR Security) ----------------------------------------------------
const requireAdmin = (db: DB) => { const me = actor(db); if (me.role !== 'admin') deny('Only the system administrator can do this.'); return me; };
/** Next free employee id (E001, E002, …). Counting rows could reuse an id if a number were ever skipped. */
const nextEmployeeId = (db: DB) => `E${String(Math.max(0, ...db.employees.map((x) => Number(x.id.slice(1)) || 0)) + 1).padStart(3, '0')}`;

export function saveEmployee(e: Employee, isNew: boolean) {
  commit((db) => {
    const me = requireAdmin(db);
    if (!e.name.trim() || !e.position.trim() || !e.pisNo.trim()) deny('Name, position, and PIS number are required.');
    if (!isNew && e.id === me.id && (!e.active || e.role !== 'admin')) deny('You cannot deactivate your own account or remove your own administrator role.');
    if (db.employees.some((x) => x.pisNo === e.pisNo && x.id !== e.id)) deny('Another employee already has this PIS number.');
    if (e.supervisorId === e.id) deny('An employee cannot be his or her own rater.');
    if (isNew) {
      const id = nextEmployeeId(db);
      db.employees.push({ ...e, id, source: 'Encoded' });
      db.accounts.push({ username: e.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) + id.slice(-3), employeeId: id, role: e.role, active: true });
      audit(db, 'Encoded employee', e.name, `${e.position}; account created`);
    } else {
      const i = db.employees.findIndex((x) => x.id === e.id);
      db.employees[i] = e;
      const acc = db.accounts.find((a) => a.employeeId === e.id);
      if (acc) { acc.role = e.role; acc.active = e.active; }
      audit(db, 'Updated employee record', e.name, `${e.position}; role ${e.role}; ${e.active ? 'active' : 'inactive'}`);
    }
  });
}

/** Import rows exported from the PIS (pisNo, name, position, section). Existing PIS numbers are updated. */
export function importEmployees(rows: { pisNo: string; name: string; position: string; sectionId: string }[]) {
  let added = 0, updated = 0;
  commit((db) => {
    requireAdmin(db);
    for (const r of rows) {
      const ex = db.employees.find((e) => e.pisNo === r.pisNo);
      if (ex) { ex.name = r.name; ex.position = r.position; ex.sectionId = r.sectionId; updated++; }
      else {
        const id = nextEmployeeId(db);
        db.employees.push({ id, pisNo: r.pisNo, name: r.name, position: r.position, sectionId: r.sectionId, pitStopId: null, supervisorId: null, role: 'employee', active: true, source: 'PIS import' });
        db.accounts.push({ username: r.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12) + id.slice(-3), employeeId: id, role: 'employee', active: true });
        added++;
      }
    }
    audit(db, 'Imported employee list', 'Employees', `${added} added, ${updated} updated from the PIS file`);
  });
  return { added, updated };
}

export function saveSection(s: Section) {
  commit((db) => {
    requireAdmin(db);
    if (!s.name.trim()) deny('Enter a name.');
    const i = db.sections.findIndex((x) => x.id === s.id);
    if (i >= 0) db.sections[i] = s; else db.sections.push({ ...s, id: uid('S') });
    audit(db, i >= 0 ? 'Updated section' : 'Added section', s.name, s.floor ? 'Slaughter floor' : 'Office');
  });
}
export function savePitStop(p: PitStop) {
  commit((db) => {
    requireAdmin(db);
    if (!p.name.trim()) deny('Enter a name.');
    const i = db.pitStops.findIndex((x) => x.id === p.id);
    if (i >= 0) db.pitStops[i] = p; else db.pitStops.push({ ...p, id: uid('PS') });
    audit(db, i >= 0 ? 'Updated pit stop' : 'Added pit stop', p.name, db.sections.find((s) => s.id === p.sectionId)?.name ?? '');
  });
}
export function removePitStop(id: string) {
  commit((db) => {
    requireAdmin(db);
    if (db.targets.some((t) => t.pitStopId === id) || db.employees.some((e) => e.pitStopId === id)) deny('This pit stop is used by targets or employees and cannot be removed.');
    const p = db.pitStops.find((x) => x.id === id)!;
    db.pitStops = db.pitStops.filter((x) => x.id !== id);
    audit(db, 'Removed pit stop', p.name, '');
  });
}

export function saveSettings(bands: RatingBand[], weights: DB['settings']['opcrWeights']) {
  commit((db) => {
    requireAdmin(db);
    const sorted = [...bands].sort((a, b) => b.score - a.score);
    for (let k = 0; k < sorted.length - 1; k++) if (!(sorted[k].min > sorted[k + 1].min)) deny('Each band must start above the band below it.');
    if (sorted[sorted.length - 1].min !== 1) deny('The lowest band must start at 1.00.');
    const total = weights.core + weights.support + weights.admin;
    if (total !== 100) deny(`OPCR weights must total 100 (now ${total}).`);
    db.settings.bands = sorted; db.settings.opcrWeights = weights;
    audit(db, 'Changed rating settings', 'Settings', `Bands ${sorted.map((b) => `${b.label} ≥ ${b.min}`).join(', ')}; weights ${weights.core}/${weights.support}/${weights.admin}`);
  });
}

export function setPeriodStatus(id: string, status: 'Open' | 'Closed') {
  commit((db) => {
    requireAdmin(db);
    const p = db.periods.find((x) => x.id === id)!;
    // Only one period can be open: opening one closes the others (QA 1 Dec 2026).
    if (status === 'Open') { db.periods.forEach((x) => { if (x.id !== id) x.status = 'Closed'; }); db.settings.currentPeriodId = id; }
    p.status = status;
    audit(db, status === 'Open' ? 'Opened rating period' : 'Closed rating period', p.id, p.label);
  });
}

export function addPeriod() {
  commit((db) => {
    requireAdmin(db);
    const last = [...db.periods].sort((a, b) => a.start.localeCompare(b.start)).pop()!;
    const y = Number(last.start.slice(0, 4));
    const first = last.start.slice(5, 7) === '07';
    const ny = first ? y + 1 : y;
    const p = first
      ? { id: `S1-${ny}`, label: `January to June ${ny}`, start: `${ny}-01-01`, end: `${ny}-06-30`, status: 'Closed' as const }
      : { id: `S2-${ny}`, label: `July to December ${ny}`, start: `${ny}-07-01`, end: `${ny}-12-31`, status: 'Closed' as const };
    if (db.periods.some((x) => x.id === p.id)) deny('That period already exists.');
    db.periods.push(p);
    audit(db, 'Added rating period', p.id, p.label);
  });
}

export function setAccount(employeeId: string, patch: { active?: boolean; role?: Role }) {
  commit((db) => {
    const me = requireAdmin(db);
    if (employeeId === me.id && patch.active === false) deny('You cannot deactivate your own account.');
    if (employeeId === me.id && patch.role && patch.role !== 'admin') deny('You cannot remove your own administrator role.');
    const a = db.accounts.find((x) => x.employeeId === employeeId)!;
    const e = db.employees.find((x) => x.id === employeeId)!;
    Object.assign(a, patch);
    if (patch.role) e.role = patch.role;
    audit(db, 'Changed account', a.username, Object.entries(patch).map(([k, v]) => `${k}: ${v}`).join(', '));
  });
}

export function recordSignIn(employeeId: string) {
  commit((db) => {
    const e = db.employees.find((x) => x.id === employeeId)!;
    db.audit.unshift({ id: uid('A'), at: now(), actorId: employeeId, action: 'Signed in', entity: 'Session', detail: e.name });
  });
}

export const getSnapshot = getDB;
