// Read-only parts of an IPCR, shared by the employee, rater, and approver views.
import type { ReactNode } from 'react';
import type { DB, Dim, Ipcr, QET, Target } from '../lib/types';
import { DIM_LABEL, CATEGORY_LABEL } from '../lib/types';
import { band, differs, finalQET, fmt, lineAverage } from '../lib/rating';
import { fmtDate, fmtDateTime, nameOf, ratingOf, sectionName, stopName, totalOutput, empById } from '../lib/selectors';
import { Badge, IpcrBadge, Panel, RatingBadge } from './ui';

export function QetCell({ q, dims }: { q: QET | null; dims: Dim[] }) {
  if (!q || dims.some((d) => !q[d])) return <span className="text-ink-mute">—</span>;
  return <span className="num whitespace-nowrap">{dims.map((d) => `${d.toUpperCase()}${q[d]}`).join(' ')} <span className="text-ink-mute">·</span> {fmt(lineAverage(q, dims))}</span>;
}

export function IpcrHeader({ db, ipcr, extra }: { db: DB; ipcr: Ipcr; extra?: ReactNode }) {
  const e = empById(db, ipcr.employeeId)!;
  const p = db.periods.find((x) => x.id === ipcr.periodId)!;
  const r = ratingOf(db, ipcr);
  return (
    <div className="grid gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
      {[
        ['Employee', <><div className="font-medium">{e.name}</div><div className="text-[12.5px] text-ink-mute">{e.position} · {sectionName(db, e.sectionId)}</div></>],
        ['Rating period', <><div>{p.label}</div><div className="text-[12.5px] text-ink-mute">Rater: {nameOf(db, e.supervisorId)}</div></>],
        ['Status', <><IpcrBadge status={ipcr.status} />{ipcr.status === 'Approved' && <div className="mt-1 text-[12.5px] text-ink-mute">{fmtDate(ipcr.approvedAt)}</div>}</>],
        ['Rating', ipcr.status === 'Draft' ? <span className="text-sm text-ink-mute">Not yet submitted</span> : <div className="flex flex-wrap items-center gap-2"><span className="num text-lg">{fmt(r.final)}</span><RatingBadge label={r.band?.label} score={r.band?.score} />{ipcr.status !== 'Approved' && <span className="w-full text-[12px] text-ink-mute">Provisional until approved</span>}</div>],
      ].map(([k, v], i) => <div key={i} className="bg-white px-4 py-3"><div className="mb-1 text-[12px] font-medium text-ink-mute">{k}</div><div className="text-sm">{v}</div></div>)}
      {extra}
    </div>
  );
}

/** The output lines with the self-rating, the rater's rating, the reason, and the rating that counts. */
export function IpcrLines({ db, ipcr }: { db: DB; ipcr: Ipcr }) {
  const showRater = ipcr.lines.some((l) => l.supervisor);
  return (
    <Panel title="Outputs and ratings" pad={false}>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line bg-[#f8f9fa] text-left text-[12.5px] text-ink-soft">
            <th className="px-3 py-2.5 font-semibold">Output and success indicator</th><th className="px-3 py-2.5 font-semibold">Actual accomplishment</th>
            <th className="px-3 py-2.5 font-semibold">Self-rating</th>{showRater && <th className="px-3 py-2.5 font-semibold">Rater</th>}<th className="px-3 py-2.5 font-semibold">Counts</th>
          </tr></thead>
          <tbody>
            {ipcr.lines.map((l) => {
              const t = db.targets.find((x) => x.id === l.targetId)!;
              return (
                <tr key={l.targetId} className="border-b border-line align-top last:border-0">
                  <td className="px-3 py-3"><TargetSummary db={db} t={t} /></td>
                  <td className="px-3 py-3 text-ink-soft">{l.actual || '—'}</td>
                  <td className="px-3 py-3"><QetCell q={l.self} dims={t.dims} /></td>
                  {showRater && <td className="px-3 py-3"><QetCell q={l.supervisor} dims={t.dims} />{l.reason && <div className="mt-1 max-w-[260px] text-[12.5px] text-ink-soft">Reason: {l.reason}</div>}</td>}
                  <td className="px-3 py-3"><QetCell q={ipcr.status === 'Draft' ? null : finalQET(l)} dims={t.dims} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {ipcr.lines.map((l) => {
          const t = db.targets.find((x) => x.id === l.targetId)!;
          return (
            <li key={l.targetId} className="px-4 py-3 text-sm">
              <TargetSummary db={db} t={t} />
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
                <dt className="text-ink-mute">Actual</dt><dd>{l.actual || '—'}</dd>
                <dt className="text-ink-mute">Self-rating</dt><dd><QetCell q={l.self} dims={t.dims} /></dd>
                {l.supervisor && <><dt className="text-ink-mute">Rater</dt><dd><QetCell q={l.supervisor} dims={t.dims} />{l.reason && <div className="text-ink-soft">Reason: {l.reason}</div>}</dd></>}
                <dt className="text-ink-mute">Counts</dt><dd><QetCell q={ipcr.status === 'Draft' ? null : finalQET(l)} dims={t.dims} /></dd>
              </dl>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-mute">Q quality · E efficiency · T timeliness. Each output is the average of its scores; the IPCR rating is the average of the outputs. The self-rating is kept as submitted; the rater's rating counts once the IPCR is reviewed.</div>
    </Panel>
  );
}

export function TargetSummary({ db, t }: { db: DB; t: Target }) {
  const prog = t.opcrProgramId ? db.programs.find((p) => p.id === t.opcrProgramId) : null;
  return (
    <div>
      <div className="font-medium text-ink">{t.output}</div>
      <div className="mt-0.5 text-[12.5px] text-ink-mute">
        {t.unit ? <>Target <span className="num">{t.quantity?.toLocaleString()}</span> {t.unit} · recorded <span className="num">{totalOutput(db, t).toLocaleString()}</span></> : 'Rated from section records'}
        {t.pitStopId && <> · {stopName(db, t.pitStopId)}</>}
        {(t.to || t.from !== db.periods.find((p) => p.id === t.periodId)?.start) && <> · {fmtDate(t.from)} to {fmtDate(t.to ?? db.periods.find((p) => p.id === t.periodId)?.end)}</>}
      </div>
      {prog ? <div className="mt-0.5 text-[12px] text-ink-mute">OPCR: {prog.name} ({CATEGORY_LABEL[prog.category]})</div> : <div className="mt-1"><Badge tone="warn">Not linked to an OPCR program</Badge></div>}
    </div>
  );
}

/** The five-level descriptors of an output (the rubric shown while rating, FR 2.1). */
export function Rubric({ t }: { t: Target }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-[12.5px]">
        <thead><tr className="text-left text-ink-mute"><th className="w-24 py-1.5 pr-3 font-medium">Dimension</th>{[5, 4, 3, 2, 1].map((n) => <th key={n} className="py-1.5 pr-3 font-medium"><span className="num">{n}</span></th>)}</tr></thead>
        <tbody>
          {t.dims.map((d) => (
            <tr key={d} className="border-t border-line align-top">
              <td className="py-1.5 pr-3 font-medium text-ink">{DIM_LABEL[d]}</td>
              {(d === 'e' && t.quantityLevels
                ? [`${t.quantityLevels[0].toLocaleString()}+`, `${t.quantityLevels[1].toLocaleString()} to ${(t.quantityLevels[0] - 1).toLocaleString()}`, `${t.quantityLevels[2].toLocaleString()} to ${(t.quantityLevels[1] - 1).toLocaleString()}`, `${t.quantityLevels[3].toLocaleString()} to ${(t.quantityLevels[2] - 1).toLocaleString()}`, `Below ${t.quantityLevels[3].toLocaleString()}`].map((x, i) => `${x} ${t.unit}${t.descriptors.e ? ` (${t.descriptors.e[i]})` : ''}`)
                : t.descriptors[d] ?? ['—', '—', '—', '—', '—']
              ).map((x, i) => <td key={i} className="py-1.5 pr-3 text-ink-soft">{x}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function IpcrHistory({ db, ipcr }: { db: DB; ipcr: Ipcr }) {
  return (
    <Panel title="History">
      {ipcr.history.length ? (
        <ol className="stagger relative ml-1.5 border-l border-line">
          {[...ipcr.history].reverse().map((h, i) => (
            <li key={i} className="mb-3 ml-4 last:mb-0">
              <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-600" />
              <div className="text-sm font-medium">{h.action}</div>
              <div className="text-[12.5px] text-ink-mute">{nameOf(db, h.by)} · {fmtDateTime(h.at)}</div>
              {h.remarks && <div className="mt-1 text-[13px] text-ink-soft">“{h.remarks}”</div>}
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-ink-mute">Nothing has been submitted yet.</p>}
    </Panel>
  );
}

export function RemarksBlock({ ipcr }: { ipcr: Ipcr }) {
  const rows = [['Employee', ipcr.employeeRemarks], ['Rater', ipcr.raterRemarks], ['Approving officer', ipcr.approverRemarks]].filter(([, v]) => v);
  if (!rows.length) return null;
  return (
    <Panel title="Remarks"><dl className="flex flex-col gap-2 text-sm">{rows.map(([k, v]) => <div key={k}><dt className="text-[12.5px] text-ink-mute">{k}</dt><dd>{v}</dd></div>)}</dl></Panel>
  );
}

export function PlusPointList({ db, employeeId, periodId }: { db: DB; employeeId: string; periodId: string }) {
  const pts = db.plusPoints.filter((p) => p.employeeId === employeeId && p.periodId === periodId);
  return (
    <Panel title="Plus points for added roles">
      {pts.length ? (
        <ul className="flex flex-col gap-2.5 text-sm">{pts.map((p) => <li key={p.id}><div className="font-medium">{p.addedRole} <span className="font-normal text-ink-mute">· {p.dates}</span></div><div className="text-ink-soft">{p.description}</div><div className="text-[12px] text-ink-mute">Recorded by {nameOf(db, p.recordedBy)}</div></li>)}</ul>
      ) : <p className="text-sm text-ink-mute">None recorded this period.</p>}
      <p className="mt-3 border-t border-line pt-2.5 text-[12px] text-ink-mute">How plus points change the rating follows the office's rules and is applied by the rater; the system does not add them automatically.</p>
    </Panel>
  );
}

export const diffCount = (ipcr: Ipcr) => ipcr.lines.filter((l) => differs(l.self, l.supervisor)).length;
export const bandOf = (db: DB, n: number | null) => band(n, db.settings.bands);

/** Where the IPCR is in its workflow and who acts next (Zeigarnik and goal-gradient effects). */
const STEPS = [
  { key: 'self', label: 'Self-rating', who: 'Employee' },
  { key: 'review', label: 'Review', who: 'Rater' },
  { key: 'approve', label: 'Approval', who: 'Office head' },
  { key: 'done', label: 'Approved and locked', who: '' },
] as const;
export function IpcrSteps({ ipcr }: { ipcr: Ipcr }) {
  const at = ipcr.status === 'Draft' || ipcr.status === 'Returned' ? 0 : ipcr.status === 'For review' ? 1 : ipcr.status === 'For approval' || ipcr.status === 'Reviewed' ? 2 : 3;
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="IPCR workflow">
      {STEPS.map((s, i) => (
        <li key={s.key} aria-current={i === at ? 'step' : undefined} className="min-w-0">
          <div className={`h-1.5 rounded-full transition-colors duration-500 ${i < at || at === 3 ? 'bg-brand-600' : i === at ? 'bg-gold-400' : 'bg-line'}`} />
          <div className={`mt-1.5 truncate text-[12px] ${i === at ? 'font-semibold text-ink' : 'text-ink-mute'}`}>{s.label}</div>
          {s.who && <div className="hidden truncate text-[11.5px] text-ink-mute sm:block">{i === at && at < 3 ? `Waiting for: ${s.who}` : s.who}</div>}
        </li>
      ))}
    </ol>
  );
}
