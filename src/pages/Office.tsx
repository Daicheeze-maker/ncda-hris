import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Lock, Pencil, Plus, Printer, Search, Shuffle } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { canSetTargetFor, changeStation, decideIpcr, markSubmittedToHrmo, rateProgram, saveTarget } from '../services/api';
import type { Descriptors, Dim, Employee, IpcrStatus, OpcrCategory, OpcrProgram, QET, Target } from '../lib/types';
import { CATEGORY_LABEL, DIM_LABEL } from '../lib/types';
import { today, currentPeriod, empById, flagsFor, fmtDate, fmtDateTime, ipcrOf, nameOf, ratingOf, sectionName, stopName } from '../lib/selectors';
import { avg, band, differs, fmt, lineAverage, opcrOverall } from '../lib/rating';
import { useMounted, Badge, Button, ConfirmDialog, DataTable, Dialog, EmptyState, Field, FilterBar, Input, IpcrBadge, Notice, PageHeader, Panel, RatingBadge, ScoreInput, Select, Stat, StatRow, Tabs, Textarea, useAction, type Column } from '../components/ui';

// ---- approvals (FR 3.4) ----------------------------------------------------------------------------
export function Approvals() {
  const db = useDB();
  const nav = useNavigate();
  const p = currentPeriod(db);
  const [tab, setTab] = useState<IpcrStatus>('For approval');
  const all = db.ipcrs.filter((i) => i.periodId === p.id);
  const rows = all.filter((i) => i.status === tab);
  const count = (s: IpcrStatus) => all.filter((i) => i.status === s).length;
  const run = useAction();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState(false);
  const unsent = rows.filter((i) => !i.hrmoSubmittedAt);
  // Pareto principle: most IPCRs come back from the rater unchanged and unflagged. Those can be
  // approved together, leaving the office head's attention for the few that changed or are flagged.
  const clean = tab === 'For approval' ? rows.filter((i) => !i.lines.some((l) => differs(l.self, l.supervisor)) && !flagsFor(db, empById(db, i.employeeId)!).length) : [];
  const [askClean, setAskClean] = useState(false);
  const chosen = [...sel].filter((id) => unsent.some((i) => i.id === id));
  return (
    <>
      <PageHeader title="Approvals" description={`IPCRs reviewed by the raters and waiting for your approval, ${p.label}. Approval locks the ratings; approved IPCRs are printed and submitted to the City HRMO.`} crumbs={[{ label: 'Office' }, { label: 'Approvals' }]}
        actions={tab === 'Approved' && rows.length ? <>
          <Button icon={<Printer size={16} />} onClick={() => nav(`/print/ipcrs?period=${p.id}${chosen.length ? `&ids=${chosen.join(',')}` : ''}`)}>Print {chosen.length ? `${chosen.length} selected` : 'all approved'}</Button>
          <Button kind="primary" disabled={!chosen.length} onClick={() => setAsk(true)}>Mark submitted to HRMO ({chosen.length})</Button>
        </> : undefined} />
      <Panel pad={false}>
        <div className="px-3"><Tabs tabs={(['For approval', 'Returned', 'Approved'] as IpcrStatus[]).map((s) => ({ id: s, label: s === 'For approval' ? 'Waiting for approval' : s, count: count(s) }))} value={tab} onChange={(t) => { setTab(t); setSel(new Set()); }} /></div>
        {clean.length > 0 && (
          <div className="flex flex-col gap-3 border-b border-line bg-ok-50/70 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <div className="font-semibold text-ink"><span className="num">{clean.length}</span> of <span className="num">{rows.length}</span> IPCRs need no closer look</div>
              <div className="text-[14px] text-ink-soft">The rater kept the employee's self-rating and there are no low or Outstanding flags. The {rows.length - clean.length} highlighted below need your review.</div>
            </div>
            <Button kind="success" icon={<Lock size={15} />} onClick={() => setAskClean(true)}>Approve these {clean.length}</Button>
          </div>
        )}
        <DataTable rows={rows} rowKey={(i) => i.id} onRowClick={(i) => nav(`/ipcr/${i.id}`)} mobileTitle={(i) => nameOf(db, i.employeeId)}
          selectable={tab === 'Approved' ? { selected: sel, onChange: setSel, isSelectable: (i) => !i.hrmoSubmittedAt } : undefined}
          rowClassName={(i) => (clean.includes(i) ? '' : tab === 'For approval' ? 'bg-warn-50/40' : '')}
          empty={<EmptyState title={tab === 'For approval' ? 'No IPCR is waiting for approval' : 'No IPCRs here'} />}
          columns={[
            { key: 'e', header: 'Employee', cell: (i) => { const e = empById(db, i.employeeId)!; return <div><div className="font-medium">{e.name}</div><div className="text-[14px] text-ink-mute">{e.position}</div></div>; }, sort: (i) => nameOf(db, i.employeeId), hideOnMobile: true },
            { key: 'r', header: 'Rater', cell: (i) => nameOf(db, empById(db, i.employeeId)?.supervisorId), hideOnMobile: true },
            { key: 'd', header: tab === 'Approved' ? 'Approved' : 'Reviewed', cell: (i) => fmtDate(tab === 'Approved' ? i.approvedAt : i.reviewedAt), sort: (i) => (tab === 'Approved' ? i.approvedAt : i.reviewedAt) ?? '' },
            { key: 's', header: 'Self', cell: (i) => <span className="num">{fmt(ratingOf(db, i).self)}</span> },
            { key: 'f', header: 'After review', cell: (i) => { const r = ratingOf(db, i); return tab === 'Returned' ? <span className="text-ink-mute">—</span> : <span className="flex items-center gap-2"><span className="num">{fmt(r.final)}</span><RatingBadge label={r.band?.label} score={r.band?.score} /></span>; } },
            { key: 'c', header: 'Changes', cell: (i) => { const n = i.lines.filter((l) => differs(l.self, l.supervisor)).length; return n ? <Badge tone="warn">{n} changed</Badge> : <span className="text-ink-mute">None</span>; } },
            { key: 'fl', header: 'Flags', cell: (i) => { const f = flagsFor(db, empById(db, i.employeeId)!); return f.length ? f.map((x) => <Badge key={x.kind} tone={x.kind === 'outstanding' ? 'ok' : 'bad'}>{x.kind === 'twoLow' ? 'Two low in a row' : x.kind === 'low' ? 'Low' : 'Outstanding'}</Badge>) : <span className="text-ink-mute">—</span>; } },
            ...(tab === 'Approved' ? [{ key: 'h', header: 'City HRMO', cell: (i: (typeof rows)[number]) => (i.hrmoSubmittedAt ? <Badge tone="ok">Submitted {fmtDate(i.hrmoSubmittedAt)}</Badge> : <Badge tone="warn">Not yet submitted</Badge>), sort: (i: (typeof rows)[number]) => i.hrmoSubmittedAt ?? '' }] : []),
          ]} />
      </Panel>
      <ConfirmDialog open={askClean} onClose={() => setAskClean(false)} title={`Approve and lock ${clean.length} IPCRs?`} confirmLabel={`Approve ${clean.length}`} tone="success"
        onConfirm={() => { if (run(() => clean.forEach((i) => decideIpcr(i.id, 'approve', '')), `${clean.length} IPCRs approved and locked.`, { undo: true })) setAskClean(false); }}>
        <p>Each of these was reviewed by the rater without any change to the self-rating, and none is flagged:</p>
        <ul className="mt-2 max-h-48 list-disc overflow-y-auto pl-5">{clean.map((i) => <li key={i.id}>{nameOf(db, i.employeeId)} · <span className="num">{fmt(ratingOf(db, i).final)}</span> {ratingOf(db, i).band?.label}</li>)}</ul>
        <p className="mt-2">Approval locks them. Each one's history records that you approved it.</p>
      </ConfirmDialog>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} title={`Record ${chosen.length} IPCR${chosen.length === 1 ? '' : 's'} as submitted?`} confirmLabel="Record submission" tone="success"
        onConfirm={() => { if (run(() => markSubmittedToHrmo(chosen), 'Submission to the City HRMO recorded.')) { setAsk(false); setSel(new Set()); } }}>
        Confirm that the printed and signed IPCRs were handed to the City HRMO. Today's date is recorded on each IPCR and in the record of changes. The office's OPCR commits to submitting consolidated ratings within {db.settings.hrmoDeadlineDays} days after the period.
      </ConfirmDialog>
    </>
  );
}

// ---- targets (FR 1.1) --------------------------------------------------------------------------------
const blankD = (): Descriptors => ['', '', '', '', ''];
export function Targets() {
  const db = useDB();
  const run = useAction();
  const p = currentPeriod(db);
  const [q, setQ] = useState('');
  const [section, setSection] = useState('all');
  const [filter, setFilter] = useState<'all' | 'unconfirmed' | 'unlinked'>('all');
  const [edit, setEdit] = useState<Target | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [move, setMove] = useState<Target | null>(null);
  const [mv, setMv] = useState({ stop: '', from: '' });
  const me = useMe();
  const canSet = (empId: string) => { const e = empById(db, empId); return !!e && canSetTargetFor(db, me, e); };
  const ts = db.targets.filter((t) => t.periodId === p.id && (me.role === 'office_head' || canSet(t.employeeId)));
  const rows = ts.filter((t) => {
    const e = empById(db, t.employeeId)!;
    return (section === 'all' || e.sectionId === section) && (filter === 'all' || (filter === 'unconfirmed' ? !t.confirmedAt && !t.to : !t.opcrProgramId)) && (!q || e.name.toLowerCase().includes(q.toLowerCase()) || t.output.toLowerCase().includes(q.toLowerCase()));
  });
  const programs = db.programs.filter((x) => x.periodId === p.id);
  const ratedEmployees = db.employees.filter((e) => e.active && canSetTargetFor(db, me, e));
  const newTarget = (): Target => ({ id: '', periodId: p.id, employeeId: ratedEmployees[0]?.id ?? '', pitStopId: null, output: '', unit: null, quantity: null, quantityLevels: null, dims: ['q', 'e', 't'], descriptors: { q: blankD(), e: blankD(), t: blankD() }, opcrProgramId: null, from: p.start, to: null, confirmedAt: null });
  const cols: Column<Target>[] = [
    { key: 'e', header: 'Employee', cell: (t) => { const e = empById(db, t.employeeId)!; return <div><div className="font-medium">{e.name}</div><div className="text-[14px] text-ink-mute">{sectionName(db, e.sectionId)}</div></div>; }, sort: (t) => nameOf(db, t.employeeId), hideOnMobile: true },
    { key: 'o', header: 'Output', cell: (t) => <div className="max-w-[340px]"><div>{t.output}</div>{(t.to || t.from !== p.start) && <div className="text-[14px] text-ink-mute">{fmtDate(t.from)} to {fmtDate(t.to ?? p.end)}</div>}</div>, sort: (t) => t.output },
    { key: 'q', header: 'Target', cell: (t) => (t.unit ? <span className="num">{t.quantity?.toLocaleString()} {t.unit}</span> : <span className="text-ink-mute">Descriptors only</span>) },
    { key: 'p', header: 'OPCR program', cell: (t) => (t.opcrProgramId ? <span className="text-[14px]">{programs.find((x) => x.id === t.opcrProgramId)?.name}</span> : <Badge tone="warn">Not linked</Badge>), hideOnMobile: true },
    { key: 'c', header: 'Employee confirmed', cell: (t) => (t.to ? <Badge>Ended</Badge> : t.confirmedAt ? <Badge tone="ok">{fmtDate(t.confirmedAt)}</Badge> : <Badge tone="warn">Not yet</Badge>), sort: (t) => t.confirmedAt ?? '' },
    { key: 'a', header: <span className="sr-only">Actions</span>, className: 'text-right', cell: (t) => (
      <div className="flex justify-end gap-1">
        {canSet(t.employeeId) && t.pitStopId && !t.to && <Button size="sm" kind="ghost" icon={<Shuffle size={14} />} onClick={() => { setMove(t); setMv({ stop: '', from: today() }); }}>Change pit stop</Button>}
        {canSet(t.employeeId) && !t.to && <Button size="sm" kind="ghost" icon={<Pencil size={14} />} onClick={() => { setIsNew(false); setEdit(JSON.parse(JSON.stringify(t))); }}>Edit</Button>}
      </div>) },
  ];
  const moveEmp = move ? empById(db, move.employeeId) : null;
  return (
    <>
      <PageHeader title="Targets" description={me.role === 'office_head'
          ? `All IPCR outputs for ${p.label}. Floor targets are set by the line leaders and the slaughter master; you set the targets of the office staff you rate.`
          : `IPCR outputs, success indicators, and rating levels for your ${me.role === 'slaughter_master' ? 'floor sections' : 'line'}, ${p.label}. Link each output to the OPCR program it supports; the employee must confirm the target.`}
        crumbs={[{ label: me.role === 'office_head' ? 'Office' : 'Team' }, { label: 'Targets' }]} actions={ratedEmployees.length ? <Button kind="primary" icon={<Plus size={16} />} onClick={() => { setIsNew(true); setEdit(newTarget()); }}>Add target</Button> : undefined} />
      <Panel pad={false}>
        <FilterBar>
          <div className="relative sm:w-64"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search employee or output" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {new Set(ts.map((t) => empById(db, t.employeeId)?.sectionId)).size > 1 && <Select aria-label="Section" className="sm:w-60" value={section} onChange={(e) => setSection(e.target.value)}><option value="all">All sections</option>{db.sections.filter((s) => ts.some((t) => empById(db, t.employeeId)?.sectionId === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}
          <Select aria-label="Show" className="sm:w-56" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}><option value="all">All targets</option><option value="unconfirmed">Not confirmed by employee</option><option value="unlinked">Not linked to OPCR</option></Select>
          <span className="text-[14px] text-ink-mute sm:ml-auto">{rows.length} targets</span>
        </FilterBar>
        <DataTable rows={rows} columns={cols} rowKey={(t) => t.id} mobileTitle={(t) => nameOf(db, t.employeeId)} initialSort={{ key: 'e', dir: 'asc' }} empty={<EmptyState title="No targets match the filters" />} />
      </Panel>
      {edit && <TargetDialog key={edit.id || 'new'} initial={edit} isNew={isNew} employees={ratedEmployees} onClose={() => setEdit(null)} onSave={(t) => run(() => saveTarget(t), isNew ? 'Target added. The employee must confirm it.' : 'Target saved.') && setEdit(null)} />}
      <Dialog open={!!move} onClose={() => setMove(null)} title={`Change pit stop · ${moveEmp?.name ?? ''}`}
        footer={<><Button onClick={() => setMove(null)}>Cancel</Button><Button kind="primary" disabled={!mv.stop || !mv.from} onClick={() => move && run(() => changeStation(move.id, mv.stop, mv.from), 'Pit stop changed. The new target needs the employee\'s confirmation.') && setMove(null)}>Change pit stop</Button></>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">Current: {stopName(db, move?.pitStopId ?? null)}, since {fmtDate(move?.from)}. The current target ends the day before the new assignment, and output logged so far stays with it.</p>
          <Field label="New pit stop" htmlFor="ms" required><Select id="ms" value={mv.stop} onChange={(e) => setMv((m) => ({ ...m, stop: e.target.value }))}><option value="">Choose</option>{db.pitStops.filter((s) => s.sectionId === moveEmp?.sectionId && s.id !== move?.pitStopId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          <Field label="Starting on" htmlFor="mf" required><Input id="mf" type="date" min={move?.from} max={p.end} value={mv.from} onChange={(e) => setMv((m) => ({ ...m, from: e.target.value }))} /></Field>
        </div>
      </Dialog>
    </>
  );
}

function TargetDialog({ initial, isNew, employees, onClose, onSave }: { initial: Target; isNew: boolean; employees: Employee[]; onClose: () => void; onSave: (t: Target) => void }) {
  const db = useDB();
  const [t, setT] = useState<Target>(initial);
  const counted = !!t.unit;
  const emp = empById(db, t.employeeId);
  const programs = db.programs.filter((x) => x.periodId === t.periodId);
  const upd = (patch: Partial<Target>) => setT((x) => ({ ...x, ...patch }));
  const setLevel = (i: number, v: string) => { const l = [...(t.quantityLevels ?? [0, 0, 0, 0])] as [number, number, number, number]; l[i] = Number(v) || 0; upd({ quantityLevels: l, quantity: i === 2 ? Number(v) || 0 : t.quantity }); };
  const setDesc = (d: Dim, i: number, v: string) => { const cur = [...(t.descriptors[d] ?? blankD())] as Descriptors; cur[i] = v; upd({ descriptors: { ...t.descriptors, [d]: cur } }); };
  return (
    <Dialog open onClose={onClose} wide title={isNew ? 'Add target' : 'Edit target'} footer={<><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={() => onSave(t)}>Save target</Button></>}>
      <div className="flex flex-col gap-4">
        {!isNew && initial.confirmedAt && <Notice tone="warn">Changing the target clears the employee's confirmation; the employee must confirm again.</Notice>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Employee" htmlFor="te" required><Select id="te" disabled={!isNew} value={t.employeeId} onChange={(e) => upd({ employeeId: e.target.value, pitStopId: null })}>{employees.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.position}</option>)}</Select></Field>
          <Field label="OPCR program it supports" htmlFor="tp"><Select id="tp" value={t.opcrProgramId ?? ''} onChange={(e) => upd({ opcrProgramId: e.target.value || null })}><option value="">Not linked</option>{(['core', 'support', 'admin'] as OpcrCategory[]).map((c) => <optgroup key={c} label={CATEGORY_LABEL[c]}>{programs.filter((x) => x.category === c).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}</Select></Field>
        </div>
        <Field label="Major final output" htmlFor="to" required><Input id="to" value={t.output} onChange={(e) => upd({ output: e.target.value })} placeholder="For example: Hogs processed at stunning" /></Field>
        {db.pitStops.some((s) => s.sectionId === emp?.sectionId) && <Field label="Pit stop" htmlFor="ts"><Select id="ts" value={t.pitStopId ?? ''} onChange={(e) => upd({ pitStopId: e.target.value || null })}><option value="">None (reliever or not on the line)</option>{db.pitStops.filter((s) => s.sectionId === emp?.sectionId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
        <fieldset className="flex flex-col gap-2"><legend className="mb-1 text-[14px] font-medium">Rating dimensions</legend>
          <div className="flex flex-wrap gap-4">{(['q', 'e', 't'] as Dim[]).map((d) => <label key={d} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={t.dims.includes(d)} onChange={(e) => upd({ dims: e.target.checked ? (['q', 'e', 't'] as Dim[]).filter((x) => x === d || t.dims.includes(x)) : t.dims.filter((x) => x !== d) })} />{DIM_LABEL[d]}</label>)}</div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={counted} onChange={(e) => upd(e.target.checked ? { unit: 'heads', quantity: 1000, quantityLevels: [1400, 1200, 1000, 800] } : { unit: null, quantity: null, quantityLevels: null })} /> Output is counted daily (logged by the employee, confirmed by the line leader)</label>
        {counted && (
          <div className="rounded border border-line p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <Field label="Unit" htmlFor="tu"><Input id="tu" value={t.unit ?? ''} onChange={(e) => upd({ unit: e.target.value })} /></Field>
              {['5 from', '4 from', '3 from (target)', '2 from'].map((lab, i) => <Field key={i} label={`Rating ${lab}`} htmlFor={`lv${i}`}><Input id={`lv${i}`} inputMode="numeric" className="num" value={t.quantityLevels?.[i] ?? ''} onChange={(e) => setLevel(i, e.target.value.replace(/[^0-9]/g, ''))} /></Field>)}
            </div>
            <p className="mt-2 text-[14px] text-ink-mute">Below the rating-2 threshold is rated 1. These levels are shown to the employee and the rater; they do not set the rating by themselves.</p>
          </div>
        )}
        {t.dims.map((d) => (
          <fieldset key={d}><legend className="mb-1.5 text-[14px] font-medium">{DIM_LABEL[d]} descriptors</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">{[5, 4, 3, 2, 1].map((n, i) => <Input key={n} aria-label={`${DIM_LABEL[d]} rating ${n}`} placeholder={`${n}`} value={t.descriptors[d]?.[i] ?? ''} onChange={(e) => setDesc(d, i, e.target.value)} />)}</div>
          </fieldset>
        ))}
      </div>
    </Dialog>
  );
}

// ---- OPCR matrix (FR 3.3, as answered by the office head on 25 Nov 2026) -----------------------------------
// Each program, project, or activity (PPA) is rated directly against its success indicators and the office's
// targets and mandate; it is not computed from the IPCRs. Linked IPCR outputs are shown for reference only.
const DIMS3: Dim[] = ['q', 'e', 't'];
export function Opcr() {
  const db = useDB();
  const run = useAction();
  const p = currentPeriod(db);
  const [edit, setEdit] = useState<OpcrProgram | null>(null);
  const [actual, setActual] = useState('');
  const [rating, setRating] = useState<QET>({});
  const programs = db.programs.filter((x) => x.periodId === p.id);
  const progAvg = (pr: OpcrProgram) => lineAverage(pr.rating ?? null, DIMS3);
  const cats = (['core', 'support', 'admin'] as OpcrCategory[]).map((c) => {
    const ps = programs.filter((x) => x.category === c);
    return { c, ps, weight: db.settings.opcrWeights[c], avg: avg(ps.map(progAvg).filter((x): x is number => x != null)) };
  });
  const rated = programs.filter((x) => progAvg(x) != null).length;
  const partial = rated < programs.length;
  const overall = opcrOverall(Object.fromEntries(cats.map((x) => [x.c, x.avg])), db.settings);
  const b = band(overall, db.settings.bands);
  const open = (pr: OpcrProgram) => { setEdit(pr); setActual(pr.actual ?? ''); setRating({ ...(pr.rating ?? {}) }); };
  return (
    <>
      <PageHeader title="OPCR" description={`Office Performance Commitment and Review, ${p.label}. Rate each program, project, or activity against its success indicators. Weights: core ${db.settings.opcrWeights.core}%, support ${db.settings.opcrWeights.support}%, administration ${db.settings.opcrWeights.admin}%.`}
        crumbs={[{ label: 'Office' }, { label: 'OPCR' }]} actions={<Button icon={<Printer size={16} />} onClick={() => window.print()} className="no-print">Print</Button>} />
      <div className="print-only mb-4 text-center"><div className="font-semibold">OFFICE PERFORMANCE COMMITMENT AND REVIEW (OPCR)</div><div className="text-sm">Naga City District Abattoir · {p.label} · sample data</div></div>
      <div className="flex flex-col gap-5">
        <StatRow>
          <Stat label={partial ? 'Overall rating (partial)' : 'Overall rating'} value={fmt(overall)} tone={partial && rated ? 'warn' : undefined} note={!b ? 'No program rated yet' : partial ? `${b.label} on ${rated} of ${programs.length} programs; not final` : b.label} />
          <Stat label="Programs rated" value={rated} note={`of ${programs.length} programs, projects, and activities`} />
          <Stat label="Linked IPCR outputs" value={db.targets.filter((t) => t.periodId === p.id && t.opcrProgramId).length} note="For reference only" />
          <Stat label="Due to the City HRMO" value={`${db.settings.hrmoDeadlineDays} days`} note={`after ${fmtDate(p.end)}`} />
        </StatRow>
        {cats.map(({ c, ps, weight, avg: a }) => (
          <Panel key={c} title={<>{CATEGORY_LABEL[c]} <span className="font-normal text-ink-mute">· weight {weight}% · average <span className="num">{fmt(a)}</span></span></>} pad={false}>
            <DataTable rows={ps} rowKey={(x) => x.id} mobileTitle={(x) => x.name} columns={[
              { key: 'n', header: 'Program, project, or activity', cell: (x) => <div><div className="font-medium">{x.name}</div><div className="text-[14px] text-ink-mute">{x.successIndicator}</div></div>, hideOnMobile: true },
              { key: 'ac', header: 'Actual accomplishment', cell: (x) => <span className="text-[14px] text-ink-soft">{x.actual || '—'}</span> },
              { key: 'q', header: 'Scores', cell: (x) => x.rating ? <span className="text-[14px]">Quality <b className="num">{x.rating.q}</b> · Efficiency <b className="num">{x.rating.e}</b> · Timeliness <b className="num">{x.rating.t}</b></span> : <span className="text-ink-mute">—</span> },
              { key: 'a', header: 'Rating', cell: (x) => { const v = progAvg(x); const bb = band(v, db.settings.bands); return v == null ? <span className="text-ink-mute">Not yet rated</span> : <span className="flex items-center gap-2"><span className="num">{fmt(v)}</span><RatingBadge label={bb?.label} score={bb?.score} /></span>; } },
              { key: 'o', header: 'IPCR outputs', cell: (x) => <span className="num">{db.targets.filter((t) => t.opcrProgramId === x.id).length}</span>, className: 'text-right', hideOnMobile: true },
              { key: 'r', header: <span className="sr-only">Rate</span>, className: 'no-print text-right', cell: (x) => <Button size="sm" kind={x.rating ? 'ghost' : 'secondary'} icon={<Pencil size={14} />} onClick={(e) => { e.stopPropagation(); open(x); }}>{x.rating ? 'Edit' : 'Rate'}</Button> },
            ]} />
          </Panel>
        ))}
        <p className="text-[14px] text-ink-mute">The office rates each program directly against its success indicators and the office's targets and mandate; it is not computed from the IPCRs (office head, 25 Nov 2026). The linked IPCR outputs are shown only as reference. The overall rating applies the OPCR weights (50/30/20) to the category averages; the office has not yet confirmed this step.</p>
      </div>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={`Rate · ${edit?.name ?? ''}`}
        footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button kind="primary" disabled={!actual.trim() || DIMS3.some((d) => !rating[d])} onClick={() => edit && run(() => rateProgram(edit.id, actual, rating), 'OPCR rating saved.') && setEdit(null)}>Save rating</Button></>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">Success indicator: {edit?.successIndicator}</p>
          <Field label="Actual accomplishment" htmlFor="opa" required><Textarea id="opa" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="What the office accomplished for this program in the period" /></Field>
          {DIMS3.map((d) => (
            <div key={d} className="flex flex-wrap items-center justify-between gap-3">
              <span className="w-24 text-[14px] font-medium">{DIM_LABEL[d]}</span>
              <ScoreInput label={`${DIM_LABEL[d]} rating`} value={rating[d]} onChange={(v) => setRating((r) => ({ ...r, [d]: v }))} />
            </div>
          ))}
        </div>
      </Dialog>
    </>
  );
}

// ---- summary of ratings and flags (FR 4.1, FR 4.2) ---------------------------------------------------------------
export function Reports() {
  const db = useDB();
  const [periodId, setPeriodId] = useState(db.settings.currentPeriodId);
  const [section, setSection] = useState('all');
  const [adj, setAdj] = useState('all');
  const [tab, setTab] = useState<'all' | 'flags'>('all');
  const [q, setQ] = useState('');
  const period = db.periods.find((x) => x.id === periodId)!;
  const rows = useMemo(() => db.employees.filter((e) => e.role !== 'office_head').map((e) => {
    const i = ipcrOf(db, e.id, periodId);
    const r = ratingOf(db, i);
    return { e, i, r, flags: periodId === db.settings.currentPeriodId ? flagsFor(db, e) : [] };
  }), [db, periodId]);
  const view = rows.filter((x) => (section === 'all' || x.e.sectionId === section) && (adj === 'all' || x.r.band?.label === adj) && (tab === 'all' || x.flags.length) && (!q || x.e.name.toLowerCase().includes(q.toLowerCase())));
  const approved = rows.filter((x) => x.i?.status === 'Approved');
  const dist = db.settings.bands.map((b) => ({ b, n: approved.filter((x) => x.r.band?.score === b.score).length }));
  const maxN = Math.max(1, ...dist.map((d) => d.n));
  const mounted = useMounted();

  const exportCsv = () => {
    const head = ['PIS number', 'Name', 'Position', 'Section', 'IPCR status', 'Self-rating average', 'Final rating', 'Adjectival rating', 'Flags'];
    const lines = view.map((x) => [x.e.pisNo, x.e.name, x.e.position, sectionName(db, x.e.sectionId), x.i?.status ?? '', fmt(x.r.self), fmt(x.r.final), x.r.band?.label ?? '', x.flags.map((f) => f.text).join('; ')]);
    const csv = [head, ...lines].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `NCDA_Summary_of_Ratings_${periodId}_SAMPLE.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <>
      <PageHeader title="Summary of ratings" description="Final ratings of every employee for the period, with low and Outstanding ratings flagged. Print it or export it for the City HRMO." crumbs={[{ label: 'Office' }, { label: 'Summary of ratings' }]}
        actions={<div className="no-print flex gap-2"><Button icon={<Download size={16} />} onClick={exportCsv}>Export CSV</Button><Button icon={<Printer size={16} />} onClick={() => window.print()}>Print</Button></div>} />
      <div className="print-only mb-4 text-center"><div className="font-semibold">SUMMARY OF PERFORMANCE RATINGS</div><div className="text-sm">Naga City District Abattoir · {period.label} · sample data</div></div>
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
          <StatRow>
            <Stat label="Employees rated" value={rows.length} note={period.label} />
            <Stat label="Approved" value={approved.length} note={`${rows.length - approved.length} not yet approved`} />
            <Stat label="Low ratings" value={rows.filter((x) => x.flags.some((f) => f.kind !== 'outstanding')).length} tone="bad" note={`${rows.filter((x) => x.flags.some((f) => f.kind === 'twoLow')).length} two in a row`} />
            <Stat label="Outstanding" value={rows.filter((x) => x.flags.some((f) => f.kind === 'outstanding')).length} tone="ok" note="Possible year-end reward" />
          </StatRow>
          <Panel title="Approved ratings by adjectival rating">
            <ul className="flex flex-col gap-1.5">{dist.map(({ b, n }) => (
              <li key={b.score} className="grid grid-cols-[120px_1fr_28px] items-center gap-2 text-[14px]"><span>{b.label}</span><span className="h-3 rounded-sm bg-canvas"><span className={`block h-full rounded-sm ${b.score >= 5 ? 'bg-ok-600' : b.score <= 2 ? 'bg-bad-600' : 'bg-brand-600'}`} style={{ width: `${mounted ? (n / maxN) * 100 : 0}%`, transition: 'width .7s ease-out' }} /></span><span className="num text-right">{n}</span></li>
            ))}</ul>
          </Panel>
        </div>
        <Panel pad={false}>
          <div className="no-print px-3"><Tabs tabs={[{ id: 'all', label: 'All employees', count: rows.length }, { id: 'flags', label: 'Flagged', count: rows.filter((x) => x.flags.length).length }]} value={tab} onChange={setTab} /></div>
          <div className="no-print"><FilterBar>
            <Select aria-label="Period" className="sm:w-56" value={periodId} onChange={(e) => setPeriodId(e.target.value)}>{db.periods.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
            <Select aria-label="Section" className="sm:w-60" value={section} onChange={(e) => setSection(e.target.value)}><option value="all">All sections</option>{db.sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
            <Select aria-label="Adjectival rating" className="sm:w-48" value={adj} onChange={(e) => setAdj(e.target.value)}><option value="all">All ratings</option>{db.settings.bands.map((b) => <option key={b.score}>{b.label}</option>)}</Select>
            <div className="relative sm:w-56"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search name" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </FilterBar></div>
          <DataTable rows={view} rowKey={(x) => x.e.id} pageSize={60} mobileTitle={(x) => x.e.name} initialSort={{ key: 'n', dir: 'asc' }} empty={<EmptyState title="No employees match the filters" />}
            columns={[
              { key: 'n', header: 'Employee', cell: (x) => <div><div className="font-medium">{x.e.name}</div><div className="text-[14px] text-ink-mute">{x.e.position}</div></div>, sort: (x) => x.e.name, hideOnMobile: true },
              { key: 's', header: 'Section', cell: (x) => <span className="text-[14px]">{sectionName(db, x.e.sectionId)}</span>, sort: (x) => sectionName(db, x.e.sectionId) },
              { key: 'st', header: 'IPCR status', cell: (x) => (x.i ? <IpcrBadge status={x.i.status} /> : '—'), sort: (x) => x.i?.status ?? '' },
              { key: 'sf', header: 'Self', cell: (x) => <span className="num">{fmt(x.r.self)}</span>, className: 'text-right', sort: (x) => x.r.self ?? -1 },
              { key: 'f', header: 'Final', cell: (x) => <span className="num">{fmt(x.r.final)}</span>, className: 'text-right', sort: (x) => x.r.final ?? -1 },
              { key: 'a', header: 'Adjectival', cell: (x) => <RatingBadge label={x.r.band?.label} score={x.r.band?.score} />, sort: (x) => x.r.final ?? -1 },
              { key: 'fl', header: 'Flags', cell: (x) => x.flags.length ? <div className="flex flex-col items-start gap-1">{x.flags.map((f) => <Badge key={f.kind} tone={f.kind === 'outstanding' ? 'ok' : 'bad'}>{f.text}</Badge>)}</div> : <span className="text-ink-mute">—</span> },
            ]} />
        </Panel>
        <p className="text-[14px] text-ink-mute">Ratings that are not yet approved are provisional. Two successive Unsatisfactory or Poor ratings can lead to separation despite retraining. For a low rating, the office head arranges the retraining and prepares a Training Needs Assessment; the City HRMO keeps the record in the employee's 201 file (office head, 25 Nov 2026).</p>
      </div>
    </>
  );
}

// ---- record of changes (NFR Security) --------------------------------------------------------------------------
const RATING_ACTIONS = /rating|IPCR|OPCR|target|output|station|period|settings/i;
export function AuditLog({ scope }: { scope: 'ratings' | 'all' }) {
  const db = useDB();
  const me = useMe();
  const [q, setQ] = useState('');
  const [actor, setActor] = useState('all');
  const [action, setAction] = useState('all');
  const base = db.audit.filter((a) => scope === 'all' || RATING_ACTIONS.test(a.action));
  const actions = Array.from(new Set(base.map((a) => a.action))).sort();
  const actors = Array.from(new Set(base.map((a) => a.actorId)));
  const rows = base.filter((a) => (actor === 'all' || a.actorId === actor) && (action === 'all' || a.action === action) && (!q || `${a.entity} ${a.detail}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title={scope === 'all' ? 'Activity log' : 'Record of changes'} description={scope === 'all' ? 'Every recorded action in the system, including sign-ins and account changes. Entries cannot be edited or deleted.' : 'Who changed a rating, a target, or an output record, when, and why. Entries cannot be edited or deleted.'}
        crumbs={[{ label: me.role === 'admin' ? 'Administration' : 'Office' }, { label: scope === 'all' ? 'Activity log' : 'Record of changes' }]} />
      <Panel pad={false}>
        <FilterBar>
          <div className="relative sm:w-64"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search record or detail" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Action" className="sm:w-56" value={action} onChange={(e) => setAction(e.target.value)}><option value="all">All actions</option>{actions.map((a) => <option key={a}>{a}</option>)}</Select>
          <Select aria-label="Person" className="sm:w-56" value={actor} onChange={(e) => setActor(e.target.value)}><option value="all">Everyone</option>{actors.map((a) => <option key={a} value={a}>{nameOf(db, a)}</option>)}</Select>
          <span className="text-[14px] text-ink-mute sm:ml-auto">{rows.length} entries</span>
        </FilterBar>
        <DataTable rows={rows} rowKey={(a) => a.id} pageSize={25} mobileTitle={(a) => a.action} initialSort={{ key: 'at', dir: 'desc' }} empty={<EmptyState title="No entries match the filters" />}
          columns={[
            { key: 'at', header: 'When', cell: (a) => <span className="whitespace-nowrap text-[14px]">{fmtDateTime(a.at)}</span>, sort: (a) => a.at },
            { key: 'who', header: 'Who', cell: (a) => nameOf(db, a.actorId), sort: (a) => nameOf(db, a.actorId) },
            { key: 'act', header: 'Action', cell: (a) => <span className="font-medium">{a.action}</span>, hideOnMobile: true },
            { key: 'ent', header: 'Record', cell: (a) => <span className="text-[14px]">{a.entity.startsWith('IPCR-') ? nameOf(db, a.entity.split('-').pop()) + ' · ' + a.entity.split('-').slice(1, 3).join('-') : a.entity}</span> },
            { key: 'd', header: 'Detail', cell: (a) => <span className="text-[14px] text-ink-soft">{a.detail || '—'}</span> },
          ]} />
      </Panel>
    </>
  );
}

