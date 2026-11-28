import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Save, Send } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { saveSelfRating } from '../services/api';
import type { Dim, QET, Score } from '../lib/types';
import { DIM_LABEL } from '../lib/types';
import { currentPeriod, fmtDate, ipcrOf, nameOf, ratingOf, shiftAverages, teamShiftRating, totalOutput } from '../lib/selectors';
import type { Ipcr } from '../lib/types';
import { fmt, lineAverage, quantityLevel } from '../lib/rating';
import { Button, ConfirmDialog, DataTable, EmptyState, Field, IpcrBadge, Notice, PageHeader, Panel, RatingBadge, ScoreChoices, Textarea, useAction } from '../components/ui';
import { IpcrHeader, IpcrHistory, IpcrLines, IpcrSteps, RemarksBlock, TargetSummary } from '../components/IpcrParts';

// one plain question under each dimension name
const DIM_HINT: Record<Dim, string> = { q: 'How well was the work done?', e: 'How much of the target did you finish?', t: 'Was the work done on time?' };

export function MyIpcr() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const p = currentPeriod(db);
  const ipcr = ipcrOf(db, me.id, p.id);
  const editable = ipcr && (ipcr.status === 'Draft' || ipcr.status === 'Returned');
  const [draft, setDraft] = useState<Record<string, { actual: string; self: QET }>>({});
  const [remarks, setRemarks] = useState('');
  const [ask, setAsk] = useState(false);
  const [prefilled, setPrefilled] = useState<Record<string, { n: number; avg: Partial<Record<Dim, number>>; team?: boolean }>>({});
  useEffect(() => {
    if (!ipcr) return;
    // Reuse the end-of-shift ratings: an empty self-rating starts from their rounded average.
    const filled: Record<string, { n: number; avg: Partial<Record<Dim, number>>; team?: boolean }> = {};
    const isRater = me.role === 'line_leader' || me.role === 'slaughter_master';
    setDraft(Object.fromEntries(ipcr.lines.map((l) => {
      const self = { ...l.self };
      const t = db.targets.find((x) => x.id === l.targetId);
      if (t && (ipcr.status === 'Draft' || ipcr.status === 'Returned') && t.dims.some((d) => !self[d])) {
        // a line leader's or slaughter master's own output is rated from the shifts of the people they handle
        const team = isRater && !t.unit ? teamShiftRating(db, me.id, ipcr.periodId) : null;
        const sa = team ? { n: team.shifts, avg: team.avg, team: true } : shiftAverages(db, l.targetId);
        let any = false;
        if (sa.n) t.dims.forEach((d) => { if (!self[d] && sa.avg[d]) { self[d] = Math.min(5, Math.max(1, Math.round(sa.avg[d]!))) as Score; any = true; } });
        if (any) filled[l.targetId] = sa;
      }
      return [l.targetId, { actual: l.actual, self }];
    })));
    setPrefilled(filled);
    setRemarks(ipcr.employeeRemarks ?? '');
  }, [ipcr?.id, ipcr?.status]);
  const history = useMemo(() => db.ipcrs.filter((i) => i.employeeId === me.id && i.periodId !== p.id), [db, me.id, p.id]);
  // auto-save the draft about a second after the last change, so nothing is lost if the page is closed
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty || !ipcr || !editable) return;
    const h = window.setTimeout(() => {
      try {
        saveSelfRating(ipcr.id, ipcr.lines.map((l) => ({ targetId: l.targetId, actual: draft[l.targetId]?.actual ?? '', self: draft[l.targetId]?.self ?? {} })), remarks, false);
        setSavedAt(new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }));
        setDirty(false);
      } catch { /* the manual Save draft button still shows any error */ }
    }, 1000);
    return () => window.clearTimeout(h);
  }, [dirty, draft, remarks]);

  if (!ipcr) return (<><PageHeader title="My IPCR" /><Panel><EmptyState title="No IPCR for this period">The office has not opened your IPCR for {p.label}.</EmptyState></Panel></>);

  const lines = () => ipcr.lines.map((l) => ({ targetId: l.targetId, actual: draft[l.targetId]?.actual ?? '', self: draft[l.targetId]?.self ?? {} }));
  const complete = ipcr.lines.every((l) => { const t = db.targets.find((x) => x.id === l.targetId)!; const d = draft[l.targetId]; return d && d.actual.trim() && t.dims.every((k) => d.self[k]); });
  const needed = ipcr.lines.reduce((s, l) => s + db.targets.find((x) => x.id === l.targetId)!.dims.length, 0);
  const given = ipcr.lines.reduce((s, l) => { const t = db.targets.find((x) => x.id === l.targetId)!; return s + t.dims.filter((k) => draft[l.targetId]?.self[k]).length; }, 0);
  const selfAvg = (() => { const xs = ipcr.lines.map((l) => lineAverage(draft[l.targetId]?.self ?? null, db.targets.find((x) => x.id === l.targetId)!.dims)); return xs.every((x) => x != null) ? (xs as number[]).reduce((a, b) => a + b, 0) / xs.length : null; })();
  const team = me.role === 'line_leader' || me.role === 'slaughter_master' ? teamShiftRating(db, me.id, ipcr.periodId) : null;
  const levels = Object.fromEntries(db.settings.bands.map((b) => [b.score, b.label]));
  const selfBand = selfAvg == null ? null : [...db.settings.bands].sort((a, b) => b.min - a.min).find((b) => selfAvg >= b.min);

  return (
    <>
      <PageHeader title="My IPCR" description={`Individual Performance Commitment and Review for ${p.label}.`} crumbs={[{ label: 'My work' }, { label: 'My IPCR' }]} />
      <div className="flex flex-col gap-5">
        <Panel><IpcrSteps ipcr={ipcr} /></Panel>
        {editable ? (
          <>
            {ipcr.status === 'Returned' && <Notice tone="bad" title="Returned for correction">{ipcr.approverRemarks}</Notice>}
            <Notice tone="info" title="How to rate yourself">For each output, pick the sentence that best describes your work for <b>Quality</b>, <b>Efficiency</b> and <b>Timeliness</b>. Your answers are kept on record, even if your rater gives a different rating later.</Notice>
            {ipcr.lines.map((l, idx) => {
              const t = db.targets.find((x) => x.id === l.targetId)!;
              const d = draft[l.targetId] ?? { actual: '', self: {} };
              const total = t.unit ? totalOutput(db, t) : 0;
              const lvl = t.unit ? quantityLevel(total, t) : null;
              const set = (patch: Partial<typeof d>) => { setDraft((x) => ({ ...x, [l.targetId]: { ...d, ...patch } })); setDirty(true); };
              const doneHere = t.dims.filter((k) => d.self[k]).length;
              return (
                <Panel key={l.targetId}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[14px] font-medium text-brand-700">Output {idx + 1} of {ipcr.lines.length}</span>
                    <span className="text-[14px] text-ink-mute"><span className="num text-ink">{doneHere}</span> of {t.dims.length} rated</span>
                  </div>
                  <div className="mt-2"><TargetSummary db={db} t={t} /></div>
                  <div className="mt-4">
                    <Field label="Step 1 · What did you accomplish?" htmlFor={`a-${t.id}`} required hint={t.unit ? `Filled in from your logged output (${total.toLocaleString()} ${t.unit}). Change it only if something is missing.` : 'Write what you finished this period, in a few words.'}>
                      <Textarea id={`a-${t.id}`} value={d.actual} onChange={(e) => set({ actual: e.target.value })} />
                    </Field>
                  </div>
                  <h2 className="mt-5 text-[16px] font-semibold text-ink">Step 2 · Rate yourself</h2>
                  {team && !t.unit && (
                    <div className="mt-2 rounded-md border border-brand-600/30 bg-brand-50 px-3 py-2.5 text-[14px] text-ink">
                      <b>Your team’s rating this period:</b> {(['q', 'e', 't'] as Dim[]).map((k) => `${DIM_LABEL[k]} ${team.avg[k]?.toFixed(1) ?? '—'}`).join(' · ')}
                      <span className="block text-ink-soft">From {team.shifts} shifts of the {team.workers} workers you handle. Your rating depends on how they did each shift.</span>
                    </div>
                  )}
                  {prefilled[t.id] && (
                    <p className="mt-1 rounded-md bg-gold-100 px-3 py-2 text-[14px] text-ink">
                      Empty answers were filled in from {prefilled[t.id].team ? <>your team’s ratings (<b>{prefilled[t.id].n} shifts</b>)</> : <>your <b>{prefilled[t.id].n} end-of-shift ratings</b></>} (average {t.dims.map((k) => `${DIM_LABEL[k]} ${prefilled[t.id].avg[k]?.toFixed(1) ?? '—'}`).join(', ')}). Change any answer that does not fit.
                    </p>
                  )}
                  {lvl && t.dims.includes('e') && <p className="mt-1 text-[14px] text-ink-soft">Tip: your logged output matches <b>Efficiency {lvl}</b>.</p>}
                  <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-3">
                    {t.dims.map((k: Dim) => (
                      <ScoreChoices key={k} label={DIM_LABEL[k]} hint={DIM_HINT[k]} value={d.self[k]} descriptors={t.descriptors[k]} levels={levels}
                        onChange={(v: Score) => set({ self: { ...d.self, [k]: v } })} />
                    ))}
                  </div>
                </Panel>
              );
            })}
            <Panel>
              <Field label="Remarks (optional)" htmlFor="rm"><Textarea id="rm" value={remarks} onChange={(e) => { setRemarks(e.target.value); setDirty(true); }} placeholder="Anything your rater should know, such as delays or new tasks you were given" /></Field>
              <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm"><span className="mr-3 text-ink-mute"><span className="num text-ink">{given}</span> of <span className="num">{needed}</span> ratings given</span>Self-rating average: <span className="num">{fmt(selfAvg)}</span> {selfBand && <RatingBadge label={selfBand.label} score={selfBand.score} />}</div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button icon={<Save size={16} />} onClick={() => run(() => saveSelfRating(ipcr.id, lines(), remarks, false), 'Draft saved.')}>Save draft</Button>
                  <Button kind="primary" icon={<Send size={16} />} disabled={!complete} onClick={() => setAsk(true)}>Submit to rater</Button>
                </div>
              </div>
              <p className="mt-2 text-right text-[14px] text-ink-mute" aria-live="polite">
                {dirty ? 'Saving…' : savedAt ? `Draft saved automatically at ${savedAt}.` : 'Your draft saves automatically as you type.'}
                {!complete && ' Enter the accomplishment and all ratings to submit.'}
              </p>
            </Panel>
          </>
        ) : (
          <>
            {(ipcr.status === 'For review' || ipcr.status === 'For approval') && <SubmittedCard ipcr={ipcr} rater={nameOf(db, me.supervisorId)} self={ratingOf(db, ipcr).self} selfBand={ratingOf(db, ipcr).selfBand?.label ?? null} />}
            <IpcrHeader db={db} ipcr={ipcr} />
            <IpcrLines db={db} ipcr={ipcr} />
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="flex flex-col gap-5"><RemarksBlock ipcr={ipcr} /></div>
              <IpcrHistory db={db} ipcr={ipcr} />
            </div>
          </>
        )}
        <Panel title="Earlier periods" pad={false}>
          <DataTable rows={history} rowKey={(i) => i.id} empty={<EmptyState title="No earlier IPCRs" />} mobileTitle={(i) => db.periods.find((x) => x.id === i.periodId)?.label}
            columns={[
              { key: 'p', header: 'Period', cell: (i) => <Link className="text-brand-700 hover:underline" to={`/ipcr/${i.id}`}>{db.periods.find((x) => x.id === i.periodId)?.label}</Link>, hideOnMobile: true },
              { key: 's', header: 'Status', cell: (i) => <IpcrBadge status={i.status} /> },
              { key: 'r', header: 'Final rating', cell: (i) => { const r = ratingOf(db, i); return <span className="flex items-center gap-2"><span className="num">{fmt(r.final)}</span><RatingBadge label={r.band?.label} score={r.band?.score} /></span>; } },
              { key: 'v', header: <span className="sr-only">Open</span>, cell: (i) => <Link className="text-[14px] text-brand-700 hover:underline" to={`/ipcr/${i.id}`}>View</Link>, className: 'text-right' },
            ]} />
        </Panel>
      </div>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} title="Submit your IPCR?" confirmLabel="Submit" onConfirm={() => { if (run(() => saveSelfRating(ipcr.id, lines(), remarks, true), 'Submitted to your rater.')) setAsk(false); }}>
        After submitting you can no longer change your self-rating unless the IPCR is returned to you. Self-rating average: <span className="num">{fmt(selfAvg)}</span>{selfBand && ` (${selfBand.label})`}.
      </ConfirmDialog>
    </>
  );
}

/** Peak-End Rule: the semester's IPCR ends on a clear, positive screen that says it is done,
 *  shows the result the employee gave, and what happens next, instead of a status line. */
function SubmittedCard({ ipcr, rater, self, selfBand }: { ipcr: Ipcr; rater: string; self: number | null; selfBand: string | null }) {
  const reviewed = ipcr.status === 'For approval';
  const steps = [
    { label: 'You rated yourself', note: `Submitted ${fmtDate(ipcr.submittedAt)}`, state: 'done' },
    { label: `${rater} reviews it`, note: reviewed ? `Reviewed ${fmtDate(ipcr.reviewedAt)}` : 'Your rater may give a different score, with a reason', state: reviewed ? 'done' : 'now' },
    { label: 'The office head approves it', note: 'Approval locks the IPCR', state: reviewed ? 'now' : 'next' },
    { label: 'You see your final rating here', note: 'Printed and sent to the City HRMO', state: 'next' },
  ];
  return (
    <section className="overflow-hidden rounded-md border border-[#cfe3d6] bg-white shadow-card">
      <div className="flex flex-col gap-4 bg-ok-50 px-5 py-5 sm:flex-row sm:items-center">
        <span className="flex h-14 w-14 shrink-0 animate-scale-in items-center justify-center rounded-full bg-ok-600 text-white shadow-lift"><Check size={30} strokeWidth={2.6} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-ink">{reviewed ? 'Reviewed. Waiting for approval' : 'Your IPCR is submitted'}</h2>
          <p className="text-sm text-ink-soft">{reviewed ? `${rater} has reviewed it and sent it to the office head.` : `Sent to ${rater}. Nothing more is needed from you for now.`}</p>
        </div>
        {self != null && (
          <div className="rounded-md border border-[#cfe3d6] bg-white px-4 py-2.5 text-center">
            <div className="text-[14px] font-medium text-ink-mute">Your self-rating</div>
            <div className="num text-2xl text-ink">{self.toFixed(2)}</div>
            {selfBand && <div className="text-[14px] font-medium text-ok-700">{selfBand}</div>}
          </div>
        )}
      </div>
      <ol className="stagger grid gap-0 sm:grid-cols-4">
        {steps.map((st, i) => (
          <li key={i} className="flex gap-3 border-t border-line px-5 py-3.5 sm:border-l sm:first:border-l-0">
            <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold ${st.state === 'done' ? 'bg-ok-600 text-white' : st.state === 'now' ? 'bg-gold-400 text-brand-900' : 'bg-canvas text-ink-mute'}`}>{st.state === 'done' ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
            <span><span className={`block text-sm ${st.state === 'next' ? 'text-ink-soft' : 'font-medium text-ink'}`}>{st.label}</span><span className="block text-[14px] text-ink-mute">{st.note}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
