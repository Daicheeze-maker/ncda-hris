import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CalendarClock, ClipboardCheck, FileCheck2, Link2Off, ListChecks, PenLine, ShieldOff, Target, TrendingDown, UserCheck, Users } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { directReports, teamOf } from '../services/api';
import type { DB, Employee, IpcrStatus } from '../lib/types';
import { localDate, countedTargets, currentPeriod, empById, flagsFor, fmtDate, fmtDateTime, ipcrOf, nameOf, ratingOf, stopName, targetsOf, today, totalOutput } from '../lib/selectors';
import { fmt, periodProgress } from '../lib/rating';
import { Badge, Button, DataTable, EmptyState, IpcrBadge, LogBadge, Notice, PageHeader, Panel, RatingBadge, Stat, StatRow } from '../components/ui';
import { TargetProgress } from './MyOutput';
import { OtherPages } from '../components/Layout';

const daysLeft = (end: string) => Math.max(0, Math.round((new Date(end + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 864e5));
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return localDate(d); };

export function Dashboard() {
  const db = useDB();
  const me = useMe();
  const p = currentPeriod(db);
  const first = me.name.split(' ')[0];
  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${first}`} description={`${p.label} · ${daysLeft(p.end)} days left in the rating period.`} />
      <div className="stagger flex flex-col gap-5">
        {me.role === 'office_head' && <HeadDashboard db={db} me={me} />}
        {me.role === 'admin' && <AdminDashboard db={db} />}
        {(me.role === 'line_leader' || me.role === 'slaughter_master') && <RaterDashboard db={db} me={me} />}
        {me.role !== 'office_head' && <MyWork db={db} me={me} compact={me.role !== 'employee'} />}
        {(me.role === 'office_head' || me.role === 'admin') && <OtherPages db={db} me={me} />}
      </div>
    </>
  );
}

function MyWork({ db, me, compact }: { db: DB; me: Employee; compact: boolean }) {
  const p = currentPeriod(db);
  const counted = countedTargets(db, me.id, p.id);
  const unconfirmed = targetsOf(db, me.id, p.id).filter((t) => !t.confirmedAt && !t.to);
  const ipcr = ipcrOf(db, me.id, p.id);
  const r = ratingOf(db, ipcr);
  const recent = db.logs.filter((l) => l.employeeId === me.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  const loggedLastNight = counted.length && db.logs.some((l) => l.employeeId === me.id && l.date === yesterday());
  return (
    <>
      {compact && <h2 className="mt-2 text-[15px] font-semibold text-ink">My own IPCR</h2>}
      {unconfirmed.length > 0 && <Notice tone="warn" title="Please confirm your target">You have {unconfirmed.length} target{unconfirmed.length > 1 ? 's' : ''} for {p.label} that you have not confirmed yet. <Link to="/my/targets" className="font-medium underline">Review targets</Link></Notice>}
      {ipcr?.status === 'Returned' && <Notice tone="bad" title="Your IPCR was returned for correction">{ipcr.approverRemarks} <Link to="/my/ipcr" className="font-medium underline">Open IPCR</Link></Notice>}
      {!compact && counted.length > 0 && (
        <div className="flex flex-col gap-3 rounded border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="font-medium">{loggedLastNight ? 'Last night\'s output is logged.' : 'Log last night\'s output'}</div><div className="text-sm text-ink-soft">{counted[0].output}</div></div>
          <Link to="/log"><Button kind="primary" size="lg" className="w-full sm:w-auto" icon={<PenLine size={18} />}>Log output</Button></Link>
        </div>
      )}
      <div className={`grid grid-cols-1 gap-5 ${counted.length ? 'lg:grid-cols-[1fr_360px]' : ''}`}>
        {counted.length > 0 && <Panel title="My output this period" actions={<Link to="/my/output" className="text-[14px] text-brand-700 hover:underline">All entries</Link>}>
          <div className="flex flex-col gap-5">{counted.map((t) => <TargetProgress key={t.id} db={db} t={t} />)}</div>
        </Panel>}
        <Panel title="My IPCR" actions={<Link to="/my/ipcr" className="text-[14px] text-brand-700 hover:underline">Open</Link>}>
          {ipcr ? (
            <dl className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between"><dt className="text-ink-mute">Status</dt><dd><IpcrBadge status={ipcr.status} /></dd></div>
              <div className="flex items-center justify-between"><dt className="text-ink-mute">Self-rating</dt><dd className="num">{ipcr.status === 'Draft' ? '—' : fmt(r.self)}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-ink-mute">Rating after review</dt><dd className="flex items-center gap-2"><span className="num">{ipcr.reviewedAt ? fmt(r.final) : '—'}</span>{ipcr.reviewedAt && <RatingBadge label={r.band?.label} score={r.band?.score} />}</dd></div>
              <div className="flex items-center justify-between"><dt className="text-ink-mute">Rater</dt><dd>{nameOf(db, me.supervisorId)}</dd></div>
              {/* one plain "next step" per status, so the employee knows what happens now */}
              <div className="border-t border-line pt-2.5 text-[14px]">
                <dt className="inline font-semibold text-ink">Next step: </dt>
                <dd className="inline text-ink-soft">{{
                  Draft: `rate yourself after the period ends on ${fmtDate(p.end)}. You can start a draft now; it saves automatically.`,
                  Returned: 'fix what the office head asked for, then submit again.',
                  'For review': `${nameOf(db, me.supervisorId)} reviews your IPCR. Nothing is needed from you.`,
                  Reviewed: 'the office head approves it. Nothing is needed from you.',
                  'For approval': 'the office head approves it. Nothing is needed from you.',
                  Approved: 'done. Your final rating is locked and sent to the City HRMO.',
                }[ipcr.status as string] ?? ''}
                {(ipcr.status === 'Draft' || ipcr.status === 'Returned') && <Link to="/my/ipcr" className="mt-2 block"><Button size="sm" kind={ipcr.status === 'Returned' ? 'primary' : 'secondary'} className="w-full">{ipcr.status === 'Returned' ? 'Fix and resubmit' : 'Open my IPCR'}</Button></Link>}</dd>
              </div>
            </dl>
          ) : <EmptyState title="No IPCR opened yet" />}
          {!compact && recent.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-1.5 text-[14px] font-medium text-ink-mute">Recent entries</div>
              <ul className="flex flex-col gap-1.5">{recent.map((l) => <li key={l.id} className="flex items-center justify-between text-[14px]"><span>{fmtDate(l.date)}</span><span className="flex items-center gap-2"><span className="num">{l.quantity}</span><LogBadge status={l.status} /></span></li>)}</ul>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

function RaterDashboard({ db, me }: { db: DB; me: Employee }) {
  const nav = useNavigate();
  const p = currentPeriod(db);
  const reports = directReports(db, me);
  const ids = new Set(reports.map((e) => e.id));
  const pendingLogs = db.logs.filter((l) => l.status === 'Logged' && ids.has(l.employeeId));
  const reviews = db.ipcrs.filter((i) => i.periodId === p.id && i.status === 'For review' && ids.has(i.employeeId));
  const visible = teamOf(db, me);
  const linePeople = reports.filter((e) => countedTargets(db, e.id, p.id).length);
  const notLogged = linePeople.filter((e) => !db.logs.some((l) => l.employeeId === e.id && l.date === yesterday()));
  const behind = visible.map((e) => {
    const t = countedTargets(db, e.id, p.id)[0];
    if (!t?.quantity) return null;
    const pr = periodProgress(t.from, t.to ?? p.end, today());
    const pace = pr.share ? totalOutput(db, t) / pr.share / t.quantity : 0;
    return pace < 0.9 ? { e, pace } : null;
  }).filter(Boolean) as { e: Employee; pace: number }[];
  const flagged = visible.filter((e) => flagsFor(db, e).some((f) => f.kind !== 'outstanding'));
  return (
    <>
      <StatRow>
        <Stat icon={<ListChecks size={17} />} label="Output to confirm" value={pendingLogs.length} tone={pendingLogs.length ? 'warn' : undefined} note={`from ${new Set(pendingLogs.map((l) => l.employeeId)).size} workers`} to="/team/output" />
        <Stat icon={<ClipboardCheck size={17} />} label="IPCRs to review" value={reviews.length} tone={reviews.length ? 'warn' : undefined} note="waiting for you" to="/team/reviews" />
        <Stat icon={<TrendingDown size={17} />} label="Behind pace" value={behind.length} note="below 90% of the target pace" to="/team" />
        <Stat icon={<AlertTriangle size={17} />} label="Low ratings" value={flagged.length} tone={flagged.length ? 'bad' : undefined} note="reviewed this period" to="/team" />
      </StatRow>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title={`Not logged for the night of ${fmtDate(yesterday())}`} pad={false}>
          {linePeople.length === 0 ? <EmptyState title="No one on your team logs daily output" /> : notLogged.length ? (
            <ul className="divide-y divide-line">{notLogged.map((e) => <li key={e.id} className="flex items-center justify-between px-4 py-2.5 text-sm"><span>{e.name}</span><span className="text-[14px] text-ink-mute">{stopName(db, e.pitStopId)}</span></li>)}</ul>
          ) : <EmptyState title="Everyone has logged">All {linePeople.length} workers logged output for that night.</EmptyState>}
          <p className="border-t border-line px-4 py-2.5 text-[14px] text-ink-mute">A worker may have been off duty. Check the attendance record before following up.</p>
        </Panel>
        <Panel title="Workers behind the target pace" pad={false}>
          <DataTable rows={behind.sort((a, b) => a.pace - b.pace)} rowKey={(x) => x.e.id} pageSize={6} mobileTitle={(x) => x.e.name} onRowClick={(x) => { const i = ipcrOf(db, x.e.id, p.id); if (i) nav(`/ipcr/${i.id}`); }}
            empty={<EmptyState title="Everyone is on pace" />}
            columns={[
              { key: 'n', header: 'Employee', cell: (x) => x.e.name, hideOnMobile: true },
              { key: 's', header: 'Pit stop', cell: (x) => stopName(db, x.e.pitStopId) },
              { key: 'p', header: 'Pace', cell: (x) => <Badge tone={x.pace < 0.8 ? 'bad' : 'warn'}>{Math.round(x.pace * 100)}%</Badge>, className: 'text-right' },
            ]} />
        </Panel>
      </div>
      {me.role === 'slaughter_master' && <LineSummary db={db} me={me} />}
    </>
  );
}

function LineSummary({ db, me }: { db: DB; me: Employee }) {
  const leaders = directReports(db, me).filter((e) => e.role === 'line_leader');
  return (
    <Panel title="Lines" pad={false}>
      <DataTable rows={leaders} rowKey={(e) => e.id} mobileTitle={(e) => e.position} columns={[
        { key: 'l', header: 'Line leader', cell: (e) => <div><div className="font-medium">{e.name}</div><div className="text-[14px] text-ink-mute">{e.position}</div></div>, hideOnMobile: true },
        { key: 'w', header: 'Workers', cell: (e) => <span className="num">{directReports(db, e).length}</span>, className: 'text-right' },
        { key: 'p', header: 'Unconfirmed logs', cell: (e) => { const ids = new Set(directReports(db, e).map((x) => x.id)); const n = db.logs.filter((l) => l.status === 'Logged' && ids.has(l.employeeId)).length; return n ? <Badge tone="warn">{n}</Badge> : <span className="text-ink-mute">0</span>; } },
        { key: 'r', header: 'IPCRs waiting for review', cell: (e) => { const ids = new Set(directReports(db, e).map((x) => x.id)); return <span className="num">{db.ipcrs.filter((i) => i.status === 'For review' && ids.has(i.employeeId)).length}</span>; } },
      ]} />
    </Panel>
  );
}

function HeadDashboard({ db, me }: { db: DB; me: Employee }) {
  const p = currentPeriod(db);
  const ips = db.ipcrs.filter((i) => i.periodId === p.id);
  const by = (s: IpcrStatus) => ips.filter((i) => i.status === s).length;
  const forApproval = ips.filter((i) => i.status === 'For approval');
  const unconfirmed = db.targets.filter((t) => t.periodId === p.id && !t.confirmedAt && !t.to).length;
  const unlinked = db.targets.filter((t) => t.periodId === p.id && !t.opcrProgramId).length;
  const flagged = teamOf(db, me).map((e) => ({ e, f: flagsFor(db, e) })).filter((x) => x.f.length);
  const pipeline: IpcrStatus[] = ['Draft', 'For review', 'For approval', 'Returned', 'Approved'];
  const hrmo = new Date(p.end + 'T00:00:00'); hrmo.setDate(hrmo.getDate() + db.settings.hrmoDeadlineDays);
  const staff = new Set(directReports(db, me).map((e) => e.id));
  const toRate = ips.filter((i) => i.status === 'For review' && staff.has(i.employeeId)).length;
  return (
    <>
      {toRate > 0 && (
        <Link to="/team/reviews" className="flex items-center gap-3 rounded-md border border-warn-600/40 bg-warn-50 px-4 py-3 hover:bg-[#fbe7d3]">
          <ClipboardCheck size={20} className="shrink-0 text-warn-700" aria-hidden />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ink">Rate your staff</span><span className="block text-[14px] text-ink-soft">{toRate} IPCR{toRate === 1 ? '' : 's'} from your office staff {toRate === 1 ? 'is' : 'are'} waiting for your rating.</span></span>
          <ArrowRight size={16} className="shrink-0 text-ink-mute" aria-hidden />
        </Link>
      )}
      <StatRow>
        <Stat icon={<FileCheck2 size={17} />} label="Waiting for approval" value={forApproval.length} tone={forApproval.length ? 'warn' : undefined} note="reviewed by the raters" to="/approvals" />
        <Stat icon={<Target size={17} />} label="Targets not confirmed" value={unconfirmed} tone={unconfirmed ? 'warn' : undefined} note="by the employee" to="/targets" />
        <Stat icon={<Link2Off size={17} />} label="Outputs not in the OPCR" value={unlinked} tone={unlinked ? 'warn' : undefined} note="not linked to a program" to="/targets" />
        <Stat icon={<CalendarClock size={17} />} label="Summary due to HRMO" value={fmtDate(localDate(hrmo))} note={`${db.settings.hrmoDeadlineDays} days after the period`} to="/reports" />
      </StatRow>
      <Panel title={`IPCRs for ${p.label}`}>
        <div className="flex h-3 overflow-hidden rounded-sm bg-canvas" role="img" aria-label={pipeline.map((s) => `${s} ${by(s)}`).join(', ')}>
          {pipeline.map((s) => by(s) ? <div key={s} className={s === 'Approved' ? 'bg-ok-600' : s === 'Returned' ? 'bg-bad-600' : s === 'For approval' ? 'bg-warn-600' : s === 'For review' ? 'bg-brand-600' : 'bg-[#c9ced6]'} style={{ width: `${(by(s) / ips.length) * 100}%`, transition: 'width .7s ease-out' }} /> : null)}
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[14px] sm:grid-cols-5">{pipeline.map((s) => <li key={s} className="flex items-center justify-between gap-2"><IpcrBadge status={s} /><span className="num">{by(s)}</span></li>)}</ul>
        <p className="mt-3 text-[14px] text-ink-mute">Of {ips.length} employees rated this period. Most self-ratings are expected after the period ends on {fmtDate(p.end)}.</p>
      </Panel>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel title="Waiting for your approval" pad={false} actions={<Link to="/approvals" className="text-[14px] text-brand-700 hover:underline">All</Link>}>
          {forApproval.length ? <ul className="divide-y divide-line">{forApproval.slice(0, 6).map((i) => { const r = ratingOf(db, i); return (
            <li key={i.id}><Link to={`/ipcr/${i.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-canvas"><span className="min-w-0"><span className="block truncate text-sm font-medium">{nameOf(db, i.employeeId)}</span><span className="block text-[14px] text-ink-mute">Reviewed by {nameOf(db, empById(db, i.employeeId)?.supervisorId)} · {fmtDate(i.reviewedAt)}</span></span><span className="flex shrink-0 items-center gap-2"><span className="num text-sm">{fmt(r.final)}</span><RatingBadge label={r.band?.label} score={r.band?.score} /><ArrowRight size={15} className="text-ink-mute" /></span></Link></li>); })}</ul>
            : <EmptyState title="Nothing waiting for approval" />}
        </Panel>
        <Panel title="Flagged ratings" pad={false} actions={<Link to="/reports" className="text-[14px] text-brand-700 hover:underline">Summary</Link>}>
          {flagged.length ? <ul className="divide-y divide-line">{flagged.map(({ e, f }) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{e.name}</span><span className="block text-[14px] text-ink-mute">{e.position}</span></span><span className="flex min-w-0 max-w-[60%] flex-col items-end gap-1 text-right [&>span]:whitespace-normal">{f.map((x) => <Badge key={x.kind} tone={x.kind === 'outstanding' ? 'ok' : 'bad'}>{x.text}</Badge>)}</span></li>
          ))}</ul> : <EmptyState title="No flagged ratings">Low ratings, two low ratings in a row, and Outstanding ratings appear here after review.</EmptyState>}
        </Panel>
      </div>
    </>
  );
}

function AdminDashboard({ db }: { db: DB }) {
  const active = db.employees.filter((e) => e.active);
  const noRater = active.filter((e) => !e.supervisorId && e.role !== 'office_head');
  const off = db.accounts.filter((a) => !a.active).length;
  return (
    <>
      <StatRow>
        <Stat icon={<Users size={17} />} label="Active employees" value={active.length} note={`${db.employees.length - active.length} inactive`} to="/admin/employees" />
        <Stat icon={<UserCheck size={17} />} label="From the PIS" value={db.employees.filter((e) => e.source === 'PIS import').length} note={`${db.employees.filter((e) => e.source === 'Encoded').length} encoded by hand`} to="/admin/employees" />
        <Stat icon={<AlertTriangle size={17} />} label="Without a rater" value={noRater.length} tone={noRater.length ? 'warn' : undefined} note="cannot be reviewed" to="/admin/employees" />
        <Stat icon={<ShieldOff size={17} />} label="Deactivated accounts" value={off} to="/admin/accounts" />
      </StatRow>
      {noRater.length > 0 && <Notice tone="warn" title="Employees without a rater">{noRater.map((e) => e.name).join(', ')}. Assign a rater on the employee list.</Notice>}
      <Panel title="Recent activity" pad={false} actions={<Link to="/admin/audit" className="text-[14px] text-brand-700 hover:underline">Activity log</Link>}>
        <ul className="divide-y divide-line">{db.audit.slice(0, 8).map((a) => (
          <li key={a.id} className="grid gap-0.5 px-4 py-2.5 text-sm sm:grid-cols-[170px_1fr]"><span className="text-[14px] text-ink-mute">{fmtDateTime(a.at)}</span><span><span className="font-medium">{a.action}</span> <span className="text-ink-soft">· {nameOf(db, a.actorId)}</span></span></li>
        ))}</ul>
      </Panel>
    </>
  );
}
