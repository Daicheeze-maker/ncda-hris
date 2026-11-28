import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Printer, Send, Undo2, Lock } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { canSeeRatingsOf, decideIpcr, isRaterOf, reviewIpcr } from '../services/api';
import type { Dim, QET, Score } from '../lib/types';
import { DIM_LABEL } from '../lib/types';
import { empById, logsOf, ratingOf, teamShiftRating } from '../lib/selectors';
import { differs, fmt, lineAverage, quantityLevel } from '../lib/rating';
import { Badge, Button, ConfirmDialog, Dialog, Field, Notice, PageHeader, Panel, RatingBadge, ScoreInput, Textarea, useAction } from '../components/ui';
import { IpcrHeader, IpcrHistory, IpcrLines, IpcrSteps, QetCell, RemarksBlock, Rubric, TargetSummary } from '../components/IpcrParts';
import { Unauthorized, NotFound } from './Misc';

export function IpcrView() {
  const { id } = useParams();
  const db = useDB();
  const me = useMe();
  const nav = useNavigate();
  const run = useAction();
  const ipcr = db.ipcrs.find((i) => i.id === id);
  const emp = empById(db, ipcr?.employeeId);
  const [sup, setSup] = useState<Record<string, { q: QET; reason: string }>>({});
  const [raterRemarks, setRaterRemarks] = useState('');
  const [ask, setAsk] = useState<null | 'send' | 'approve' | 'return'>(null);
  const [decisionRemarks, setDecisionRemarks] = useState('');
  // The rater's review is kept on this device while it is in progress (there is no server draft for a review),
  // so leaving the page or a dropped connection does not lose the scores and reasons.
  const draftKey = ipcr ? `tallyx-review-draft:${me.id}:${ipcr.id}` : '';
  const initial = useRef('');
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [keptAt, setKeptAt] = useState<string | null>(null);
  const timeNow = () => new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
  useEffect(() => {
    if (!ipcr) return;
    const fresh = { sup: Object.fromEntries(ipcr.lines.map((l) => [l.targetId, { q: { ...(l.supervisor ?? l.self) }, reason: l.reason ?? '' }])), raterRemarks: ipcr.raterRemarks ?? '' };
    let start = fresh;
    setRestoredAt(null); setKeptAt(null);
    if (ipcr.status === 'For review') {
      try {
        const saved = JSON.parse(localStorage.getItem(draftKey) || 'null');
        if (saved?.sup) { start = { sup: saved.sup, raterRemarks: saved.raterRemarks ?? '' }; setRestoredAt(saved.at ?? null); }
      } catch { /* no saved draft */ }
    } else {
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
    }
    initial.current = JSON.stringify(fresh);
    setSup(start.sup); setRaterRemarks(start.raterRemarks);
  }, [ipcr?.id, ipcr?.status]);
  useEffect(() => {
    if (!ipcr || ipcr.status !== 'For review' || !initial.current) return;
    const now = JSON.stringify({ sup, raterRemarks });
    if (now === initial.current) return; // nothing changed yet
    const h = window.setTimeout(() => {
      const at = timeNow();
      try { localStorage.setItem(draftKey, JSON.stringify({ sup, raterRemarks, at })); setKeptAt(at); } catch { /* storage full or blocked */ }
    }, 800);
    return () => window.clearTimeout(h);
  }, [sup, raterRemarks]);
  const discardDraft = () => {
    try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
    const fresh = JSON.parse(initial.current);
    setSup(fresh.sup); setRaterRemarks(fresh.raterRemarks); setRestoredAt(null); setKeptAt(null);
  };

  if (!ipcr || !emp) return <NotFound />;
  if (!canSeeRatingsOf(db, me, emp)) return <Unauthorized />;
  const reviewing = ipcr.status === 'For review' && isRaterOf(me, emp);
  const deciding = ipcr.status === 'For approval' && me.role === 'office_head';
  const p = db.periods.find((x) => x.id === ipcr.periodId)!;
  const back = me.id === emp.id ? '/my/ipcr' : reviewing ? '/team/reviews' : deciding ? '/approvals' : '/team';

  const missingReason = reviewing && ipcr.lines.some((l) => differs(l.self, sup[l.targetId]?.q ?? null) && !sup[l.targetId]?.reason.trim());
  const incomplete = reviewing && ipcr.lines.some((l) => { const t = db.targets.find((x) => x.id === l.targetId)!; return t.dims.some((d) => !sup[l.targetId]?.q[d]); });
  const r = ratingOf(db, ipcr);
  const reviewAvg = reviewing ? (() => { const xs = ipcr.lines.map((l) => lineAverage(sup[l.targetId]?.q ?? null, db.targets.find((x) => x.id === l.targetId)!.dims)); return xs.every((x) => x != null) ? (xs as number[]).reduce((a, b) => a + b, 0) / xs.length : null; })() : null;
  const reviewBand = reviewAvg == null ? null : [...db.settings.bands].sort((a, b) => b.min - a.min).find((b) => reviewAvg >= b.min);

  return (
    <>
      <PageHeader title={`IPCR · ${emp.name}`} description={p.label}
        crumbs={[{ label: me.id === emp.id ? 'My IPCR' : reviewing ? 'IPCR reviews' : deciding ? 'Approvals' : 'Team', to: back }, { label: emp.name }]}
        actions={<Button icon={<Printer size={16} />} onClick={() => window.print()} className="no-print">Print</Button>} />
      <div className="print-only mb-4 text-center"><div className="font-semibold">INDIVIDUAL PERFORMANCE COMMITMENT AND REVIEW (IPCR)</div><div className="text-sm">Naga City District Abattoir · {p.label} · generated from sample data</div></div>
      <div className="flex flex-col gap-5">
        {ipcr.status === 'Approved' && <Notice tone="ok" title="Approved and locked">Ratings can no longer be changed.</Notice>}
        <Panel className="no-print"><IpcrSteps ipcr={ipcr} /></Panel>
        <IpcrHeader db={db} ipcr={ipcr} />
        {(emp.role === 'line_leader' || emp.role === 'slaughter_master') && (() => {
          const team = teamShiftRating(db, emp.id, ipcr.periodId);
          return (
            <Notice tone="info" title="Team rating from shifts (the basis for this IPCR)">
              {team.shifts ? <>{(['q', 'e', 't'] as Dim[]).map((k) => `${DIM_LABEL[k]} ${team.avg[k]?.toFixed(1) ?? '—'}`).join(' · ')} → average <b className="num">{fmt(team.overall)}</b>. From {team.shifts} shifts of the {team.workers} workers {emp.name.split(' ')[0]} handles.</> : 'No shift ratings from the team yet.'}
            </Notice>
          );
        })()}
        {reviewing ? (
          <>
            {restoredAt && (
              <Notice tone="ok" title="Your unfinished review was restored">
                Scores and reasons from {restoredAt} are back. <button type="button" className="font-medium underline" onClick={discardDraft}>Start over</button>
              </Notice>
            )}
            <Notice tone="info">Review each output against the descriptors and the output confirmed during the period. The employee's self-rating stays on record. If your rating differs, record the reason; every change is logged.</Notice>
            {ipcr.lines.map((l) => {
              const t = db.targets.find((x) => x.id === l.targetId)!;
              const s = sup[l.targetId] ?? { q: {}, reason: '' };
              const diff = differs(l.self, s.q);
              const logs = logsOf(db, t.id);
              const confirmedTotal = logs.filter((x) => x.status !== 'Logged').reduce((a, x) => a + x.quantity, 0);
              const delays = logs.filter((x) => x.delayNote).length;
              const lvl = t.unit ? quantityLevel(confirmedTotal, t) : null;
              return (
                <Panel key={l.targetId}>
                  <TargetSummary db={db} t={t} />
                  {t.unit && <p className="mt-2 text-[14px] text-ink-soft">Confirmed output <span className="num">{confirmedTotal.toLocaleString()}</span> {t.unit} (efficiency level <span className="num">{lvl}</span> on the matrix) · {delays} night{delays === 1 ? '' : 's'} with a delay note</p>}
                  <p className="mt-1 text-[14px] text-ink-soft">Accomplishment stated: {l.actual}</p>
                  <div className="mt-3 rounded border border-line p-3"><Rubric t={t} /></div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="flex flex-col gap-3">
                      {t.dims.map((k: Dim) => (
                        <div key={k} className="rounded-md border border-line p-3">
                          {/* the rater's own score first; the employee's self-rating stays below, unchanged */}
                          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                            <span className="text-[14px] font-semibold sm:pt-2">{DIM_LABEL[k]} · your rating</span>
                            <ScoreInput label={`${DIM_LABEL[k]} rater rating`} value={s.q[k]} descriptors={t.descriptors[k]} onChange={(v: Score) => setSup((x) => ({ ...x, [l.targetId]: { ...s, q: { ...s.q, [k]: v } } }))} />
                          </div>
                          <p className="mt-2 border-t border-line pt-2 text-[14px] text-ink-soft">
                            Employee’s self-rating (kept): <span className="num font-semibold text-ink">{l.self[k] ?? '—'}</span>{l.self[k] && t.descriptors[k] ? ` · ${t.descriptors[k]![5 - l.self[k]!]}` : ''}
                          </p>
                        </div>
                      ))}
                      {lvl && t.dims.includes('e') && s.q.e !== lvl && (
                        <button type="button" className="self-start text-[14px] font-medium text-brand-700 underline" onClick={() => setSup((x) => ({ ...x, [l.targetId]: { ...s, q: { ...s.q, e: lvl } } }))}>
                          Set efficiency to {lvl}, the level of the confirmed output
                        </button>
                      )}
                    </div>
                    <div>
                      {diff ? (
                        <Field label="Reason for the different rating" htmlFor={`r-${t.id}`} required error={!s.reason.trim() ? 'Required because your rating differs from the self-rating.' : null}>
                          <Textarea id={`r-${t.id}`} value={s.reason} onChange={(e) => setSup((x) => ({ ...x, [l.targetId]: { ...s, reason: e.target.value } }))} />
                        </Field>
                      ) : <p className="text-[14px] text-ink-mute">Same as the self-rating. A reason is needed only if you change a score.</p>}
                    </div>
                  </div>
                </Panel>
              );
            })}
            <Panel>
              <Field label="Remarks to the employee and the approving officer" htmlFor="rr"><Textarea id="rr" value={raterRemarks} onChange={(e) => setRaterRemarks(e.target.value)} placeholder="Strengths, areas to improve, coaching given" /></Field>
              <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">Self <span className="num">{fmt(r.self)}</span> → your rating <span className="num">{fmt(reviewAvg)}</span> {reviewBand && <RatingBadge label={reviewBand.label} score={reviewBand.score} />}</div>
                <Button kind="primary" icon={<Send size={16} />} disabled={missingReason || incomplete} onClick={() => setAsk('send')}>Send for approval</Button>
              </div>
              <p className="mt-2 text-right text-[14px] text-ink-mute" aria-live="polite">
                {keptAt ? `Review kept on this device at ${keptAt}. It is sent only when you press Send for approval.` : 'Your review is kept on this device as you work, until you send it.'}
              </p>
            </Panel>
          </>
        ) : (
          <>
            <IpcrLines db={db} ipcr={ipcr} />
            {deciding && (
              <Panel title="Decision">
                <p className="text-sm text-ink-soft">Self-rating average <span className="num">{fmt(r.self)}</span>; rating after review <span className="num">{fmt(r.final)}</span> <RatingBadge label={r.band?.label} score={r.band?.score} />. {ipcr.lines.some((l) => differs(l.self, l.supervisor)) && <Badge tone="warn">Rater changed {ipcr.lines.filter((l) => differs(l.self, l.supervisor)).length} output rating(s)</Badge>}</p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button kind="secondary" icon={<Undo2 size={16} />} onClick={() => { setDecisionRemarks(''); setAsk('return'); }}>Return for correction</Button>
                  <Button kind="success" icon={<Lock size={16} />} onClick={() => { setDecisionRemarks(''); setAsk('approve'); }}>Approve and lock</Button>
                </div>
              </Panel>
            )}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="flex flex-col gap-5"><RemarksBlock ipcr={ipcr} /></div>
              <IpcrHistory db={db} ipcr={ipcr} />
            </div>
          </>
        )}
      </div>

      <ConfirmDialog open={ask === 'send'} onClose={() => setAsk(null)} title="Send this IPCR for approval?" confirmLabel="Send for approval"
        onConfirm={() => { if (run(() => reviewIpcr(ipcr.id, ipcr.lines.map((l) => ({ targetId: l.targetId, supervisor: sup[l.targetId].q, reason: sup[l.targetId].reason })), raterRemarks), 'Review saved and sent to the office head.')) { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } setAsk(null); nav('/team/reviews'); } }}>
        <p>Your rating: <span className="num">{fmt(reviewAvg)}</span>{reviewBand && ` (${reviewBand.label})`}. {ipcr.lines.filter((l) => differs(l.self, sup[l.targetId]?.q ?? null)).length} output rating(s) differ from the self-rating; each change and its reason is recorded.</p>
        <ul className="mt-2 list-disc pl-5">{ipcr.lines.map((l) => { const t = db.targets.find((x) => x.id === l.targetId)!; return <li key={l.targetId}>Self <QetCell q={l.self} dims={t.dims} /> → <QetCell q={sup[l.targetId]?.q ?? null} dims={t.dims} /></li>; })}</ul>
      </ConfirmDialog>
      <Dialog open={ask === 'approve' || ask === 'return'} onClose={() => setAsk(null)} title={ask === 'approve' ? 'Approve and lock this IPCR?' : 'Return this IPCR for correction?'}
        footer={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button kind={ask === 'approve' ? 'success' : 'danger'} onClick={() => { if (run(() => decideIpcr(ipcr.id, ask === 'approve' ? 'approve' : 'return', decisionRemarks), ask === 'approve' ? 'IPCR approved and locked.' : 'IPCR returned to the employee.')) { setAsk(null); nav('/approvals'); } }}>{ask === 'approve' ? 'Approve and lock' : 'Return'}</Button></>}>
        <p className="mb-3 text-sm text-ink-soft">{ask === 'approve' ? 'After approval the ratings are locked and count in the summary of ratings and the OPCR.' : 'The IPCR goes back to the employee. The rater\'s ratings are cleared so the corrected IPCR is reviewed again; the history keeps every step.'}</p>
        <Field label={ask === 'approve' ? 'Remarks (optional)' : 'What must be corrected'} htmlFor="dr" required={ask === 'return'}><Textarea id="dr" value={decisionRemarks} onChange={(e) => setDecisionRemarks(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}
