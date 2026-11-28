import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { rateShift } from '../services/api';
import type { Dim, QET, Score } from '../lib/types';
import { countedTargets, currentPeriod, fmtDate, localDate, stopName } from '../lib/selectors';
import { cx, Button, EmptyState, Notice, PageHeader, Panel, ScoreChoices, Select, useAction } from '../components/ui';
import { defaultShiftDate } from './MyOutput';

/**
 * End-of-shift self-rating, 1 to 5 on Quality, Efficiency and Timeliness. The choices are about ONE shift,
 * in plain words; the period descriptors used for the IPCR stay on My IPCR.
 * Wording is the group's draft for the office to confirm.
 */
const SHIFT: Record<Dim, { label: string; hint: string; choices: string[] }> = {
  q: { label: 'Quality', hint: 'How well was your work done this shift?', choices: ['No mistakes and no rework', 'Small mistakes, I fixed them myself', 'Some mistakes, fixed after I was told', 'Many mistakes', 'Work had to be done again'] },
  e: { label: 'Efficiency', hint: 'How much did you finish this shift?', choices: ['Much more than my usual share', 'More than my usual share', 'My usual share', 'Less than my usual share', 'Much less than my usual share'] },
  t: { label: 'Timeliness', hint: 'Did you keep up with the line?', choices: ['Always ahead; never held up the line', 'Kept up the whole shift', 'Kept up, with small delays', 'Often fell behind', 'Held up the line'] },
};
const DIMS: Dim[] = ['q', 'e', 't'];
const words = (r?: QET) => (r ? DIMS.map((d) => `${SHIFT[d].label} ${r[d]}`).join(' · ') : '');

export function SelfRate() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const [params] = useSearchParams();
  const p = currentPeriod(db);
  const targets = countedTargets(db, me.id, p.id);
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const t = targets.find((x) => x.id === targetId);
  const nights = useMemo(() => {
    const out: string[] = [];
    const d = new Date(defaultShiftDate() + 'T00:00:00');
    for (let i = 0; i < 7; i++) { const s = localDate(d); if (!t || s >= t.from) out.push(s); d.setDate(d.getDate() - 1); }
    return out.reverse();
  }, [t?.id, t?.from]);
  const logFor = (d: string) => db.logs.find((l) => l.targetId === targetId && l.date === d);
  const ratingFor = (d: string) => (db.shiftRatings ?? []).find((r) => r.targetId === targetId && r.date === d);
  // open on the night asked for, else the latest logged night that is not rated yet, else the latest night
  const [date, setDate] = useState(() => params.get('date') ?? [...nights].reverse().find((d) => logFor(d) && !ratingFor(d)) ?? nights[nights.length - 1]);
  const [rating, setRating] = useState<QET>({});
  useEffect(() => { setRating({ ...(ratingFor(date)?.rating ?? {}) }); }, [date, targetId]);

  if (!targets.length) return (<><PageHeader title="Self rate" /><Panel><EmptyState title="No nightly output to rate">You are rated from the section records at the end of the period. Your self-rating is on My IPCR.</EmptyState></Panel></>);

  const log = logFor(date);
  const saved = ratingFor(date);
  const levels = Object.fromEntries(db.settings.bands.map((b) => [b.score, b.label]));
  const done = DIMS.every((d) => rating[d]);
  const save = () => {
    if (run(() => rateShift(targetId, date, rating), `Shift of ${fmtDate(date)} rated. Thank you!`)) {
      const next = [...nights].reverse().find((d) => d !== date && logFor(d) && !ratingFor(d));
      if (next) setDate(next);
    }
  };

  return (
    <>
      <PageHeader title="Rate your shift" description="At the end of each shift, rate your own work from 1 to 5. It takes less than a minute." crumbs={[{ label: 'My work' }, { label: 'Self rate' }]} />
      <div className="flex flex-col gap-5">
        <Panel>
          {targets.length > 1 && (
            <div className="mb-3"><Select aria-label="Output" value={targetId} onChange={(e) => setTargetId(e.target.value)}>{targets.map((x) => <option key={x.id} value={x.id}>{x.output}</option>)}</Select></div>
          )}
          <fieldset>
            <legend className="mb-1.5 text-[14px] font-medium">Which shift?</legend>
            <div className="grid grid-cols-7 gap-1.5">
              {nights.map((d) => {
                const sel = d === date; const r = ratingFor(d); const l = logFor(d);
                const dt = new Date(d + 'T00:00:00');
                return (
                  <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={sel}
                    className={cx('flex flex-col items-center rounded-md border py-1.5 transition-colors duration-150', sel ? 'border-brand-700 bg-brand-700 text-white' : 'border-line bg-white hover:border-brand-600 hover:bg-brand-50')}>
                    <span className={cx('text-[12px]', sel ? 'text-brand-100' : 'text-ink-mute')}>{dt.toLocaleDateString('en-PH', { weekday: 'short' })}</span>
                    <span className="num text-[16px] leading-tight">{dt.getDate()}</span>
                    <span className="mt-0.5" aria-hidden>{r ? <CheckCircle2 size={13} className={sel ? 'text-white' : 'text-ok-600'} /> : l ? <CircleDot size={13} className={sel ? 'text-gold-300' : 'text-warn-600'} /> : <Circle size={13} className={sel ? 'text-white/60' : 'text-ink-mute'} />}</span>
                    <span className="sr-only">{`, ${fmtDate(d)}, ${r ? 'rated' : l ? 'logged, not rated yet' : 'not logged'}`}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink-soft">
              <span className="inline-flex items-center gap-1"><CheckCircle2 size={13} aria-hidden className="text-ok-600" /> rated</span>
              <span className="inline-flex items-center gap-1"><CircleDot size={13} aria-hidden className="text-warn-600" /> logged, not rated yet</span>
              <span className="inline-flex items-center gap-1"><Circle size={13} aria-hidden className="text-ink-mute" /> not logged</span>
            </div>
          </fieldset>
        </Panel>

        {!log ? (
          <Notice tone="warn" title={`No output logged for ${fmtDate(date)}`}>Log the night’s output first, then come back to rate the shift. <Link to="/log" className="font-medium underline">Log output</Link></Notice>
        ) : (
          <Panel>
            <p className="text-[14px] text-ink-soft">Shift of <b className="text-ink">{fmtDate(date)}</b> · <span className="num">{log.quantity}</span> {t?.unit} at {stopName(db, t?.pitStopId ?? null)}{saved && <> · <span className="text-ok-700">already rated; you can change it</span></>}</p>
            <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {DIMS.map((k) => (
                <ScoreChoices key={k} label={SHIFT[k].label} hint={SHIFT[k].hint} descriptors={SHIFT[k].choices} levels={levels} value={rating[k]}
                  onChange={(v: Score) => setRating((r) => ({ ...r, [k]: v }))} />
              ))}
            </div>
            <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[14px] text-ink-soft">{done ? 'All three answered.' : `${DIMS.filter((d) => rating[d]).length} of 3 answered.`}</span>
              <Button kind="primary" size="lg" icon={<Check size={18} />} disabled={!done} onClick={save} className="w-full sm:w-auto">{saved ? 'Update my rating' : 'Save my rating'}</Button>
            </div>
          </Panel>
        )}

        <Panel title="Your recent shifts" pad={false}>
          <ul className="divide-y divide-line">
            {[...nights].reverse().map((d) => {
              const l = logFor(d); const r = ratingFor(d);
              return (
                <li key={d} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[14px]">
                  <span className="min-w-0"><span className="block font-medium text-ink">{fmtDate(d)}</span><span className="block text-ink-soft">{r ? words(r.rating) : l ? 'Not rated yet' : 'No output logged'}</span></span>
                  {l && !r && <Button size="sm" onClick={() => setDate(d)}>Rate</Button>}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </>
  );
}
