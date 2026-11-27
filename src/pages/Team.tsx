import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { addPlusPoint, confirmLogs, correctLog, directReports, removePlusPoint, teamOf } from '../services/api';
import type { Employee, IpcrStatus, OutputLog } from '../lib/types';
import { localDate, currentPeriod, empById, flagsFor, fmtDate, ipcrOf, nameOf, ratingOf, sectionName, stopName, targetsOf, today, totalOutput } from '../lib/selectors';
import { avg, band, fmt, periodProgress, quantityLevel } from '../lib/rating';
import { Badge, Button, ConfirmDialog, DataTable, Dialog, EmptyState, Field, FilterBar, Input, IpcrBadge, LogBadge, Notice, PageHeader, Panel, RatingBadge, Select, Tabs, Textarea, useAction, type Column } from '../components/ui';

// ---- overview ------------------------------------------------------------------------------
interface Row { e: Employee; status: IpcrStatus | null; final: number | null; bandLabel: string | null; bandScore: number | null; pace: number | null; level: number | null; pending: number; unconfirmedTarget: boolean; flags: ReturnType<typeof flagsFor>; ipcrId: string | null }

export function TeamOverview() {
  const db = useDB();
  const me = useMe();
  const nav = useNavigate();
  const p = currentPeriod(db);
  const [q, setQ] = useState('');
  const [section, setSection] = useState('all');
  const [status, setStatus] = useState('all');
  const rows: Row[] = useMemo(() => teamOf(db, me).map((e) => {
    const i = ipcrOf(db, e.id, p.id);
    const r = ratingOf(db, i);
    const ts = targetsOf(db, e.id, p.id);
    const counted = ts.filter((t) => t.unit);
    let pace: number | null = null, level: number | null = null;
    if (counted.length) {
      const t = counted.find((x) => !x.to) ?? counted[0];
      const pr = periodProgress(t.from, t.to ?? p.end, today());
      const projected = pr.share ? totalOutput(db, t) / pr.share : 0;
      pace = t.quantity ? projected / t.quantity : null;
      level = quantityLevel(projected, t);
    }
    return { e, status: i?.status ?? null, final: r.final, bandLabel: r.band?.label ?? null, bandScore: r.band?.score ?? null, pace, level, pending: db.logs.filter((l) => l.employeeId === e.id && l.status === 'Logged').length, unconfirmedTarget: ts.some((t) => !t.confirmedAt && !t.to), flags: flagsFor(db, e), ipcrId: i?.id ?? null };
  }), [db, me, p]);
  const sections = Array.from(new Set(rows.map((r) => r.e.sectionId)));
  const view = rows.filter((r) => (section === 'all' || r.e.sectionId === section) && (status === 'all' || r.status === status) && (!q || r.e.name.toLowerCase().includes(q.toLowerCase()) || r.e.position.toLowerCase().includes(q.toLowerCase())));

  // results compiled by rater (line or section): average of members' current ratings (FR 3.3)
  const byRater = useMemo(() => {
    const m = new Map<string, Row[]>();
    rows.forEach((r) => { const k = r.e.supervisorId ?? '—'; m.set(k, [...(m.get(k) ?? []), r]); });
    return Array.from(m.entries()).map(([rid, rs]) => {
      const rated = rs.filter((r) => r.final != null);
      const a = avg(rated.map((r) => r.final!));
      return { rid, rater: empById(db, rid), members: rs.length, rated: rated.length, approved: rs.filter((r) => r.status === 'Approved').length, avg: a, band: band(a, db.settings.bands) };
    });
  }, [rows, db]);

  const cols: Column<Row>[] = [
    { key: 'name', header: 'Employee', cell: (r) => <div><div className="font-medium">{r.e.name}</div><div className="text-[12.5px] text-ink-mute">{r.e.position}</div></div>, sort: (r) => r.e.name, hideOnMobile: true },
    { key: 'sec', header: 'Section · pit stop', cell: (r) => <span className="text-[13px]">{sectionName(db, r.e.sectionId)}{r.e.pitStopId && <span className="text-ink-mute"> · {stopName(db, r.e.pitStopId)}</span>}</span>, sort: (r) => r.e.sectionId },
    { key: 'pace', header: 'Output pace', cell: (r) => r.pace == null ? <span className="text-ink-mute">Not counted</span> : <span className="num">{Math.round(r.pace * 100)}%<span className="text-ink-mute"> · L{r.level}</span></span>, sort: (r) => r.pace ?? -1 },
    { key: 'pend', header: 'Unconfirmed', cell: (r) => r.pending ? <Badge tone="warn">{r.pending} log{r.pending > 1 ? 's' : ''}</Badge> : <span className="text-ink-mute">—</span>, sort: (r) => r.pending },
    { key: 'st', header: 'IPCR', cell: (r) => <div className="flex flex-col items-start gap-1">{r.status ? <IpcrBadge status={r.status} /> : '—'}{r.unconfirmedTarget && <Badge tone="warn">Target not confirmed</Badge>}</div>, sort: (r) => r.status ?? '' },
    { key: 'rt', header: 'Rating', cell: (r) => <span className="flex items-center gap-2"><span className="num">{fmt(r.final)}</span><RatingBadge label={r.bandLabel} score={r.bandScore ?? undefined} /></span>, sort: (r) => r.final ?? -1 },
    { key: 'fl', header: 'Flags', cell: (r) => r.flags.length ? <div className="flex flex-col items-start gap-1">{r.flags.map((f) => <Badge key={f.kind} tone={f.kind === 'outstanding' ? 'ok' : 'bad'}>{f.kind === 'twoLow' ? 'Two low in a row' : f.kind === 'low' ? 'Low rating' : 'Outstanding'}</Badge>)}</div> : <span className="text-ink-mute">—</span> },
  ];
  const title = me.role === 'slaughter_master' ? 'Floor overview' : me.role === 'office_head' ? 'Office overview' : 'Team overview';
  return (
    <>
      <PageHeader title={title} description={`${p.label}. Output pace compares the output recorded so far with the share of the period that has passed; 100% means on track for the Satisfactory target.`} crumbs={[{ label: 'Team' }, { label: title }]} />
      <div className="flex flex-col gap-5">
        {byRater.length > 1 && (
          <Panel title="Results by line or section" pad={false}>
            <DataTable rows={byRater} rowKey={(x) => x.rid} pageSize={10} mobileTitle={(x) => x.rater?.position ?? '—'} columns={[
              { key: 'r', header: 'Rater', cell: (x) => <div><div className="font-medium">{x.rater?.name ?? '—'}</div><div className="text-[12.5px] text-ink-mute">{x.rater?.position}</div></div>, hideOnMobile: true },
              { key: 'm', header: 'Members', cell: (x) => <span className="num">{x.members}</span>, className: 'text-right' },
              { key: 'rv', header: 'Rated so far', cell: (x) => <span className="num">{x.rated}</span>, className: 'text-right' },
              { key: 'ap', header: 'Approved', cell: (x) => <span className="num">{x.approved}</span>, className: 'text-right' },
              { key: 'a', header: 'Average of ratings', cell: (x) => <span className="flex items-center gap-2"><span className="num">{fmt(x.avg)}</span><RatingBadge label={x.band?.label} score={x.band?.score} /></span> },
            ]} />
            <p className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-mute">Averages use only IPCRs that have been submitted. How the slaughter master's own rating is drawn from the team's ratings is still to be confirmed with the office.</p>
          </Panel>
        )}
        <Panel pad={false}>
          <FilterBar>
            <div className="relative sm:w-64"><Search size={15} className="absolute left-3 top-3 text-ink-mute" /><Input aria-label="Search" placeholder="Search name or position" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            {sections.length > 1 && <Select aria-label="Section" className="sm:w-60" value={section} onChange={(e) => setSection(e.target.value)}><option value="all">All sections</option>{sections.map((s) => <option key={s} value={s}>{sectionName(db, s)}</option>)}</Select>}
            <Select aria-label="IPCR status" className="sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">All IPCR statuses</option>{(['Draft', 'For review', 'For approval', 'Returned', 'Approved'] as IpcrStatus[]).map((s) => <option key={s}>{s}</option>)}</Select>
            <span className="text-[13px] text-ink-mute sm:ml-auto">{view.length} of {rows.length}</span>
          </FilterBar>
          <DataTable rows={view} columns={cols} rowKey={(r) => r.e.id} onRowClick={(r) => r.ipcrId && nav(`/ipcr/${r.ipcrId}`)} mobileTitle={(r) => r.e.name} initialSort={{ key: 'name', dir: 'asc' }} empty={<EmptyState title="No employees match the filters" />} />
        </Panel>
      </div>
    </>
  );
}

// ---- confirm daily output (FR 1.3) -------------------------------------------------------------
export function TeamOutput() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const team = directReports(db, me);
  const ids = useMemo(() => new Set(team.map((e) => e.id)), [team]);
  const [tab, setTab] = useState<'pending' | 'recent'>('pending');
  const [stop, setStop] = useState('all');
  const [askIds, setAskIds] = useState<string[] | null>(null);
  const [fix, setFix] = useState<OutputLog | null>(null);
  const [fq, setFq] = useState(''); const [fr, setFr] = useState('');
  const since = new Date(); since.setDate(since.getDate() - 14);
  const sinceS = localDate(since);
  const all = db.logs.filter((l) => ids.has(l.employeeId));
  const pending = all.filter((l) => l.status === 'Logged');
  const rows = (tab === 'pending' ? pending : all.filter((l) => l.date >= sinceS)).filter((l) => stop === 'all' || empById(db, l.employeeId)?.pitStopId === stop);
  const stops = Array.from(new Set(team.map((e) => e.pitStopId).filter(Boolean))) as string[];
  // Law of Common Region: pending entries are grouped by night, each night in its own card with its total,
  // so the line leader checks one night's tally at a time and confirms it with one action.
  const byNight = Array.from(rows.filter((l) => l.status === 'Logged').reduce((m, l) => m.set(l.date, [...(m.get(l.date) ?? []), l]), new Map<string, OutputLog[]>()).entries())
    .sort((a, b) => b[0].localeCompare(a[0]));
  const asked = askIds ? pending.filter((l) => askIds.includes(l.id)) : [];
  const cols: Column<OutputLog>[] = [
    { key: 'date', header: 'Night of', cell: (l) => fmtDate(l.date), sort: (l) => l.date },
    { key: 'emp', header: 'Employee', cell: (l) => <div><div className="font-medium">{nameOf(db, l.employeeId)}</div><div className="text-[12.5px] text-ink-mute">{stopName(db, empById(db, l.employeeId)?.pitStopId ?? null)}</div></div>, sort: (l) => nameOf(db, l.employeeId), hideOnMobile: true },
    { key: 'q', header: 'Quantity', cell: (l) => <span className="num">{l.quantity}{l.originalQuantity != null && <span className="ml-1.5 text-ink-mute line-through">{l.originalQuantity}</span>}</span>, className: 'text-right', sort: (l) => l.quantity },
    { key: 'note', header: 'Note', cell: (l) => <span className="text-[13px] text-ink-soft">{l.correctionReason ? `Corrected: ${l.correctionReason}` : l.delayNote ? `Delay: ${l.delayNote}` : '—'}</span> },
    { key: 's', header: 'Status', cell: (l) => <LogBadge status={l.status} /> },
  ];
  const openFix = (l: OutputLog) => { setFix(l); setFq(String(l.quantity)); setFr(''); };
  return (
    <>
      <PageHeader title="Confirm output" description="Check each night's entries against the line tally. Confirm the night, or correct an entry with a reason. Corrections keep the original figure." crumbs={[{ label: 'Team' }, { label: 'Confirm output' }]}
        actions={tab === 'pending' && byNight.length > 1 ? <Button kind="primary" icon={<Check size={16} />} onClick={() => setAskIds(byNight.flatMap(([, ls]) => ls.map((l) => l.id)))}>Confirm all nights ({byNight.reduce((n, [, ls]) => n + ls.length, 0)})</Button> : undefined} />
      <Panel pad={false}>
        <div className="px-3"><Tabs tabs={[{ id: 'pending', label: 'Awaiting confirmation', count: pending.length }, { id: 'recent', label: 'Last 14 days' }]} value={tab} onChange={setTab} /></div>
        {stops.length > 1 && <FilterBar><Select aria-label="Pit stop" className="sm:w-60" value={stop} onChange={(e) => setStop(e.target.value)}><option value="all">All pit stops</option>{stops.map((s) => <option key={s} value={s}>{stopName(db, s)}</option>)}</Select></FilterBar>}
        {tab === 'pending' ? (byNight.length ? (
          <div className="stagger flex flex-col gap-4 p-3 sm:p-4">
            {byNight.map(([night, ls]) => {
              const total = ls.reduce((n, l) => n + l.quantity, 0);
              const delays = ls.filter((l) => l.delayNote).length;
              return (
                <section key={night} aria-label={`Night of ${fmtDate(night)}`} className="overflow-hidden rounded-md border border-line bg-white shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-brand-50/60 px-4 py-3">
                    <div>
                      <div className="text-[14.5px] font-semibold">Night of {fmtDate(night)}</div>
                      <div className="text-[12.5px] text-ink-soft">{ls.length} worker{ls.length > 1 ? 's' : ''} · <span className="num font-medium text-ink">{total}</span> heads logged{delays ? ` · ${delays} delay note${delays > 1 ? 's' : ''}` : ''}</div>
                    </div>
                    <Button size="sm" kind="success" icon={<Check size={15} />} onClick={() => setAskIds(ls.map((l) => l.id))}>Confirm this night</Button>
                  </div>
                  <ul className="divide-y divide-line">
                    {ls.map((l) => (
                      <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{nameOf(db, l.employeeId)}</span>
                          <span className="block truncate text-[12.5px] text-ink-mute">{stopName(db, empById(db, l.employeeId)?.pitStopId ?? null)}{l.delayNote && <span className="text-warn-700"> · Delay: {l.delayNote}</span>}</span>
                        </span>
                        <span className="num w-12 text-right text-[15px]">{l.quantity}</span>
                        <Button size="sm" kind="ghost" icon={<Pencil size={14} />} onClick={() => openFix(l)}>Correct</Button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        ) : <EmptyState title="All output is confirmed">New entries appear here after the workers log them.</EmptyState>) : (
          <DataTable rows={rows} columns={cols} rowKey={(l) => l.id} pageSize={20} initialSort={{ key: 'date', dir: 'desc' }} mobileTitle={(l) => nameOf(db, l.employeeId)}
            empty={<EmptyState title="No output in the last 14 days" />} />
        )}
      </Panel>
      <ConfirmDialog open={!!askIds} onClose={() => setAskIds(null)} title={`Confirm ${asked.length} entr${asked.length === 1 ? 'y' : 'ies'}?`} confirmLabel="Confirm" tone="success"
        onConfirm={() => { if (askIds && run(() => confirmLogs(askIds), `${asked.length} entr${asked.length === 1 ? 'y' : 'ies'} confirmed.`)) setAskIds(null); }}>
        Total of <span className="num">{asked.reduce((s, l) => s + l.quantity, 0)}</span> heads. Check that this matches the line tally. Confirmed entries can no longer be edited by the workers.
      </ConfirmDialog>
      <Dialog open={!!fix} onClose={() => setFix(null)} title={`Correct output · ${nameOf(db, fix?.employeeId)}`} footer={<><Button onClick={() => setFix(null)}>Cancel</Button><Button kind="primary" onClick={() => fix && run(() => correctLog(fix.id, Number(fq), fr), 'Correction saved and recorded.') && setFix(null)}>Save correction</Button></>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-soft">Night of {fmtDate(fix?.date)} · logged <span className="num">{fix?.originalQuantity ?? fix?.quantity}</span>{fix?.delayNote && <> · delay: {fix.delayNote}</>}</p>
          <Field label="Correct quantity" htmlFor="fq" required><Input id="fq" inputMode="numeric" value={fq} onChange={(e) => setFq(e.target.value.replace(/[^0-9]/g, ''))} /></Field>
          <Field label="Reason" htmlFor="fr" required hint="Shown to the worker and kept in the record of changes."><Textarea id="fr" value={fr} onChange={(e) => setFr(e.target.value)} placeholder="For example: count checked against the line tally" /></Field>
        </div>
      </Dialog>
    </>
  );
}

// ---- IPCR reviews (FR 2.2) ----------------------------------------------------------------------
export function TeamReviews() {
  const db = useDB();
  const me = useMe();
  const nav = useNavigate();
  const p = currentPeriod(db);
  const [tab, setTab] = useState<'review' | 'done' | 'open'>('review');
  const items = directReports(db, me).map((e) => ({ e, i: ipcrOf(db, e.id, p.id) })).filter((x) => x.i) as { e: Employee; i: NonNullable<ReturnType<typeof ipcrOf>> }[];
  const groups = {
    review: items.filter((x) => x.i.status === 'For review'),
    done: items.filter((x) => x.i.status === 'For approval' || x.i.status === 'Approved'),
    open: items.filter((x) => x.i.status === 'Draft' || x.i.status === 'Returned'),
  };
  const rows = groups[tab];
  return (
    <>
      <PageHeader title="IPCR reviews" description={`IPCRs of the employees you rate, ${p.label}. Open one to review it against the descriptors and the confirmed output.`} crumbs={[{ label: 'Team' }, { label: 'IPCR reviews' }]} />
      <Panel pad={false}>
        <div className="px-3"><Tabs tabs={[{ id: 'review', label: 'Waiting for my review', count: groups.review.length }, { id: 'done', label: 'Reviewed', count: groups.done.length }, { id: 'open', label: 'Not yet submitted', count: groups.open.length }]} value={tab} onChange={setTab} /></div>
        <DataTable rows={rows} rowKey={(x) => x.i.id} onRowClick={(x) => nav(`/ipcr/${x.i.id}`)} mobileTitle={(x) => x.e.name} initialSort={{ key: 'sub', dir: 'asc' }}
          empty={<EmptyState title={tab === 'review' ? 'Nothing waiting for your review' : 'No IPCRs here'} />}
          columns={[
            { key: 'n', header: 'Employee', cell: (x) => <div><div className="font-medium">{x.e.name}</div><div className="text-[12.5px] text-ink-mute">{x.e.position}</div></div>, sort: (x) => x.e.name, hideOnMobile: true },
            { key: 'st', header: 'Status', cell: (x) => <IpcrBadge status={x.i.status} /> },
            { key: 'sub', header: 'Submitted', cell: (x) => fmtDate(x.i.submittedAt), sort: (x) => x.i.submittedAt ?? '9' },
            { key: 'self', header: 'Self-rating', cell: (x) => { const r = ratingOf(db, x.i); return <span className="num">{x.i.status === 'Draft' ? '—' : fmt(r.self)}</span>; } },
            { key: 'fin', header: 'After review', cell: (x) => { const r = ratingOf(db, x.i); return x.i.reviewedAt ? <span className="flex items-center gap-2"><span className="num">{fmt(r.final)}</span><RatingBadge label={r.band?.label} score={r.band?.score} /></span> : <span className="text-ink-mute">—</span>; } },
            { key: 'go', header: <span className="sr-only">Open</span>, cell: (x) => <span className="text-[13px] font-medium text-brand-700">{x.i.status === 'For review' ? 'Review' : 'View'}</span>, className: 'text-right' },
          ]} />
      </Panel>
    </>
  );
}

// ---- plus points (FR 2.3) ---------------------------------------------------------------------------
export function PlusPoints() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const p = currentPeriod(db);
  const team = directReports(db, me);
  const ids = new Set(team.map((e) => e.id));
  const rows = db.plusPoints.filter((x) => ids.has(x.employeeId) && x.periodId === p.id);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ employeeId: '', addedRole: '', description: '', dates: '' });
  const [del, setDel] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <>
      <PageHeader title="Plus points" description="Record added roles, such as driver or trainer, that can earn plus points. They appear on the employee's IPCR for the rater and the approving officer." crumbs={[{ label: 'Team' }, { label: 'Plus points' }]}
        actions={<Button kind="primary" icon={<Plus size={16} />} onClick={() => { setForm({ employeeId: team[0]?.id ?? '', addedRole: '', description: '', dates: '' }); setOpen(true); }}>Record added role</Button>} />
      <Panel pad={false}>
        <DataTable rows={rows} rowKey={(x) => x.id} mobileTitle={(x) => nameOf(db, x.employeeId)} empty={<EmptyState title="No added roles recorded this period" />}
          columns={[
            { key: 'e', header: 'Employee', cell: (x) => nameOf(db, x.employeeId), sort: (x) => nameOf(db, x.employeeId), hideOnMobile: true },
            { key: 'r', header: 'Added role', cell: (x) => <Badge tone="info">{x.addedRole}</Badge> },
            { key: 'd', header: 'Work done', cell: (x) => <span className="text-[13px]">{x.description}</span> },
            { key: 'dt', header: 'Dates', cell: (x) => x.dates },
            { key: 'by', header: 'Recorded', cell: (x) => <span className="text-[13px] text-ink-soft">{nameOf(db, x.recordedBy)} · {fmtDate(x.recordedAt)}</span>, hideOnMobile: true },
            { key: 'a', header: <span className="sr-only">Remove</span>, cell: (x) => x.recordedBy === me.id || me.role === 'office_head' ? <Button size="sm" kind="ghost" aria-label="Remove" icon={<Trash2 size={14} />} onClick={() => setDel(x.id)} /> : null, className: 'text-right' },
          ]} />
      </Panel>
      <Dialog open={open} onClose={() => setOpen(false)} title="Record an added role"
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button kind="primary" onClick={() => run(() => addPlusPoint(form), 'Added role recorded.') && setOpen(false)}>Save</Button></>}>
        <div className="flex flex-col gap-4">
          {!team.length && <Notice tone="warn">You have no employees to rate.</Notice>}
          <Field label="Employee" htmlFor="pe" required><Select id="pe" value={form.employeeId} onChange={set('employeeId')}>{team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.position}</option>)}</Select></Field>
          <Field label="Added role" htmlFor="pr" required><Input id="pr" list="roles" value={form.addedRole} onChange={set('addedRole')} placeholder="Driver, trainer, …" /><datalist id="roles"><option value="Driver" /><option value="Trainer" /></datalist></Field>
          <Field label="Work done" htmlFor="pd" required><Textarea id="pd" value={form.description} onChange={set('description')} /></Field>
          <Field label="Dates" htmlFor="pt" required><Input id="pt" value={form.dates} onChange={set('dates')} placeholder="For example: Oct 1 to Oct 14, 2026" /></Field>
        </div>
      </Dialog>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Remove this record?" confirmLabel="Remove" tone="danger" onConfirm={() => { if (del && run(() => removePlusPoint(del), 'Record removed.')) setDel(null); }}>
        The removal is kept in the record of changes.
      </ConfirmDialog>
    </>
  );
}
