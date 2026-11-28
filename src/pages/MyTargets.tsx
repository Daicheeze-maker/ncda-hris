import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { confirmTarget } from '../services/api';
import type { Target } from '../lib/types';
import { DIM_LABEL } from '../lib/types';
import { periodProgress, quantityLevel } from '../lib/rating';
import { currentPeriod, fmtDate, fmtDateTime, targetsOf, today, totalOutput } from '../lib/selectors';
import { Badge, Button, ConfirmDialog, EmptyState, Notice, PageHeader, Panel, useAction } from '../components/ui';
import { Rubric, TargetSummary } from '../components/IpcrParts';

export function MyTargets() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const p = currentPeriod(db);
  const ts = targetsOf(db, me.id, p.id).sort((a, b) => b.from.localeCompare(a.from));
  const [confirm, setConfirm] = useState<Target | null>(null);
  const pending = ts.filter((t) => !t.confirmedAt && !t.to);
  return (
    <>
      <PageHeader title="My targets" description={`Your IPCR outputs and success indicators for ${p.label}. Confirm each target so the office has a record that you received it.`} crumbs={[{ label: 'My work' }, { label: 'My targets' }]} />
      <div className="flex flex-col gap-5">
        {pending.length > 0 && <Notice tone="warn" title={`${pending.length} target${pending.length > 1 ? 's' : ''} waiting for your confirmation`}>Check the target below, then confirm. If a target does not fit your work, tell your line leader before confirming.</Notice>}
        {!ts.length && <Panel><EmptyState title="No targets yet">The office has not set your targets for this period.</EmptyState></Panel>}
        {ts.map((t) => (
          <Panel key={t.id} title={<span className="flex flex-wrap items-center gap-2">{t.output}{t.to ? <Badge>Ended {fmtDate(t.to)}</Badge> : t.confirmedAt ? <Badge tone="ok">Confirmed</Badge> : <Badge tone="warn">Not confirmed</Badge>}</span>}
            actions={!t.to && !t.confirmedAt ? <Button kind="primary" size="sm" icon={<CheckCircle2 size={15} />} onClick={() => setConfirm(t)}>Confirm target</Button> : undefined}>
            <PlainTarget t={t} />
            <details className="group mt-4 rounded-md border border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[14px] font-medium text-brand-700 hover:bg-canvas">
                See all five rating levels and the OPCR program
                <span className="text-ink-mute transition-transform duration-200 group-open:rotate-180">▾</span>
              </summary>
              <div className="border-t border-line p-3.5"><TargetSummary db={db} t={t} /><div className="mt-3"><Rubric t={t} /></div></div>
            </details>
            {t.confirmedAt && <p className="mt-3 text-[14px] text-ink-mute">You confirmed this target on {fmtDateTime(t.confirmedAt)}.</p>}
          </Panel>
        ))}
      </div>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} title="Confirm this target?" confirmLabel="Confirm target"
        onConfirm={() => { if (confirm && run(() => confirmTarget(confirm.id), 'Target confirmed.')) setConfirm(null); }}>
        You are confirming that you received and understood the target “{confirm?.output}” for {p.label}. The date of your confirmation is recorded.
      </ConfirmDialog>
    </>
  );
}

/** Paradox of the Active User: workers confirm without reading a five-level table, so the page first
 *  says the target in one plain sentence, what it means per night, and where they stand now. */
function PlainTarget({ t }: { t: Target }) {
  const db = useDB();
  const p = db.periods.find((x) => x.id === t.periodId)!;
  const end = t.to ?? p.end;
  if (t.unit && t.quantity && t.quantityLevels) {
    const pr = periodProgress(t.from, end, today());
    const total = totalOutput(db, t);
    const perNight = Math.ceil(t.quantity / pr.total);
    const projected = pr.share ? Math.round(total / pr.share) : 0;
    const lvl = quantityLevel(projected, t);
    const band = db.settings.bands.find((b) => b.score === lvl);
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-md bg-brand-50 p-3.5 sm:col-span-2">
          <div className="text-[14px] font-medium uppercase tracking-wide text-brand-700">Your target</div>
          <p className="mt-1 text-[17px] leading-snug text-ink">Finish <b className="num">{t.quantity.toLocaleString()}</b> {t.unit} by {fmtDate(end)} to be rated <b>Satisfactory</b>.</p>
          <p className="mt-1 text-sm text-ink-soft">That is about <b className="num text-ink">{perNight}</b> {t.unit} a night. <span className="num">{t.quantityLevels[1].toLocaleString()}</span> earns Very Satisfactory and <span className="num">{t.quantityLevels[0].toLocaleString()}</span> earns Outstanding.</p>
        </div>
        <div className="rounded-md border border-line p-3.5">
          <div className="text-[14px] font-medium uppercase tracking-wide text-ink-mute">So far</div>
          <div className="num mt-1 text-2xl text-ink">{total.toLocaleString()}</div>
          <div className="text-[14px] text-ink-soft">{band ? <>On pace for <b className="text-ink">{band.label}</b></> : 'No output logged yet'}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-md bg-brand-50 p-3.5">
      <div className="text-[14px] font-medium uppercase tracking-wide text-brand-700">To be rated Satisfactory</div>
      <ul className="mt-1.5 flex flex-col gap-1 text-[15px] text-ink">
        {t.dims.map((d) => <li key={d}><b>{DIM_LABEL[d]}:</b> {t.descriptors[d]?.[2] ?? '—'}</li>)}
      </ul>
    </div>
  );
}
