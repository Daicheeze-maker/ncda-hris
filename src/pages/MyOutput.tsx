import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Check, Pencil, CheckCircle2, Clock, Circle } from 'lucide-react';
import { useDB } from '../services/store';
import { useMe } from '../lib/session';
import { editOwnLog, logOutput } from '../services/api';
import type { DB, OutputLog, Target } from '../lib/types';
import { localDate, countedTargets, currentPeriod, fmtDate, nameOf, stopName, targetsOf, today, totalOutput } from '../lib/selectors';
import { periodProgress, quantityLevel } from '../lib/rating';
import { cx, useMounted, Button, DataTable, Dialog, EmptyState, Field, FilterBar, Input, LogBadge, Notice, PageHeader, Panel, Select, Textarea, useAction, type Column } from '../components/ui';

/** Slaughter runs overnight (about 10 PM to 6 AM), so before noon the default date is the night that started yesterday. */
const defaultShiftDate = () => {
  const d = new Date();
  if (d.getHours() < 12) d.setDate(d.getDate() - 1);
  return localDate(d);
};

/** Output so far against the period target, with the level it would reach at the current pace (FR 4.3). */
export function TargetProgress({ db, t, compact }: { db: DB; t: Target; compact?: boolean }) {
  const p = db.periods.find((x) => x.id === t.periodId)!;
  const total = totalOutput(db, t);
  const confirmed = totalOutput(db, t, true);
  const end = t.to ?? p.end;
  const prog = periodProgress(t.from, end, today());
  const projected = prog.share > 0 ? Math.round(total / prog.share) : 0;
  const lvl = quantityLevel(projected, t);
  const band = db.settings.bands.find((b) => b.score === lvl);
  const pct = Math.min(100, (total / (t.quantityLevels?.[0] ?? t.quantity ?? 1)) * 100);
  const mounted = useMounted();
  const marks = t.quantityLevels ? t.quantityLevels.map((q, i) => ({ q, s: 5 - i, left: (q / t.quantityLevels![0]) * 100 })) : [];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div><span className="num text-[22px] text-ink">{total.toLocaleString()}</span> <span className="text-sm text-ink-soft">{t.unit} recorded</span></div>
        <div className="text-[14px] text-ink-soft">Target for Satisfactory: <span className="num text-ink">{t.quantity?.toLocaleString()}</span></div>
      </div>
      <div className="relative mt-3 h-2.5 overflow-visible rounded-sm bg-canvas" role="img" aria-label={`${total} of ${t.quantity} ${t.unit}`}>
        <div className="h-full rounded-sm bg-gradient-to-r from-brand-700 to-brand-600 transition-[width] duration-700 ease-out" style={{ width: `${mounted ? pct : 0}%` }} />
        {marks.map((m) => <div key={m.s} className="absolute -top-1 h-[18px] w-px bg-ink-mute" style={{ left: `${m.left}%` }} />)}
      </div>
      {!compact && (
        <div className="relative mt-1 h-4 text-[14px] text-ink-mute">
          {marks.map((m) => <span key={m.s} className="num absolute -translate-x-1/2" style={{ left: `${Math.min(m.left, 96)}%` }}>{m.s}</span>)}
        </div>
      )}
      <dl className={`mt-2 grid gap-x-6 gap-y-1 text-[14px] ${compact ? 'grid-cols-1' : 'sm:grid-cols-3'}`}>
        <div><dt className="inline text-ink-mute">Confirmed by line leader: </dt><dd className="num inline">{confirmed.toLocaleString()}</dd></div>
        <div><dt className="inline text-ink-mute">Days elapsed: </dt><dd className="num inline">{prog.done} of {prog.total}</dd></div>
        <div>{band ? <><dt className="inline">On pace for </dt><dd className="inline"><b>{band.label}</b> <span className="text-ink-mute">(about <span className="num">{projected.toLocaleString()}</span> by {fmtDate(end)})</span></dd></> : <><dt className="inline text-ink-mute">By {fmtDate(end)} at this pace: </dt><dd className="num inline">{projected.toLocaleString()}</dd></>}</div>
      </dl>
    </div>
  );
}

export function LogOutput() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const p = currentPeriod(db);
  const targets = countedTargets(db, me.id, p.id);
  const [targetId, setTargetId] = useState(targets[0]?.id ?? '');
  const t = targets.find((x) => x.id === targetId);
  // Postel's law: accept the worker's situation instead of rejecting it. The last 7 nights are shown,
  // the form starts on the latest night with no entry, and a night already logged opens for editing.
  const nights = useMemo(() => {
    const out: string[] = [];
    const d = new Date(defaultShiftDate() + 'T00:00:00');
    for (let i = 0; i < 7; i++) { const s = localDate(d); if (!t || s >= t.from) out.push(s); d.setDate(d.getDate() - 1); }
    return out.reverse();
  }, [t?.id, t?.from]);
  const logFor = (d: string) => db.logs.find((l) => l.targetId === targetId && l.date === d);
  const [date, setDate] = useState(() => [...nights].reverse().find((d) => !logFor(d)) ?? defaultShiftDate());
  const [qty, setQty] = useState('');
  const [hasDelay, setHasDelay] = useState(false);
  const [delay, setDelay] = useState('');
  const [error, setError] = useState<string | null>(null);
  const existing = logFor(date);
  const locked = !!existing && existing.status !== 'Logged';
  useEffect(() => {
    setError(null);
    if (existing) { setQty(String(existing.quantity)); setHasDelay(!!existing.delayNote); setDelay(existing.delayNote ?? ''); }
    else { setQty(''); setHasDelay(false); setDelay(''); }
  }, [date, targetId]);
  const recent = useMemo(() => db.logs.filter((l) => l.employeeId === me.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5), [db, me.id]);

  if (!targets.length) return (<><PageHeader title="Log output" /><Panel><EmptyState title="No counted target is assigned to you today">Your outputs are not logged daily. They are rated from the section records at the end of the period.</EmptyState></Panel></>);

  const n = qty === '' ? NaN : Number(qty);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (locked) return;
    if (qty === '' || !Number.isInteger(n) || n < 0) return setError('Enter the number of heads as a whole number.');
    if (hasDelay && !delay.trim()) return setError('Describe the delay, or turn off the delay note.');
    setError(null);
    if (existing) {
      run(() => editOwnLog(existing.id, n, hasDelay ? delay : ''), `Updated the entry for ${fmtDate(date)} to ${n} ${t?.unit}.`);
      return;
    }
    if (run(() => logOutput({ targetId, date, quantity: n, delayNote: hasDelay ? delay : '' }), `Logged ${n} ${t?.unit} for ${fmtDate(date)}. Your line leader will confirm it.`)) {
      const next = [...nights].reverse().find((d) => d !== date && !logFor(d));
      if (next) setDate(next); else { setQty(''); setDelay(''); setHasDelay(false); }
    }
  };
  const step = (d: number) => setQty(String(Math.max(0, (Number.isFinite(n) ? n : 0) + d)));
  // the latest earlier entry for this output, offered as a one-tap starting value
  const lastLog = db.logs.filter((l) => l.targetId === targetId && l.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
  // status shown by icon shape as well as colour (WCAG 1.4.1)
  const StatusIcon = ({ l, sel }: { l?: (typeof db.logs)[number]; sel?: boolean }) => !l
    ? <Circle size={13} aria-hidden className={sel ? 'text-white/60' : 'text-ink-mute'} />
    : l.status === 'Logged'
      ? <Clock size={13} aria-hidden className={sel ? 'text-gold-300' : 'text-warn-600'} />
      : <CheckCircle2 size={13} aria-hidden className={sel ? 'text-white' : 'text-ok-600'} />;
  const dayName = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { weekday: 'short' });
  const dayNum = (d: string) => new Date(d + 'T00:00:00').getDate();

  return (
    <>
      <PageHeader title="Log output" description="Record what you finished at your pit stop. Your line leader confirms or corrects it the next day." crumbs={[{ label: 'My work' }, { label: 'Log output' }]} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,480px)_1fr]">
        <form onSubmit={submit} className="rounded-md border border-line bg-white shadow-card" noValidate>
          <div className="flex flex-col gap-4 p-4">
            {error && <Notice tone="bad">{error}</Notice>}
            {targets.length > 1 ? (
              <Field label="Output" htmlFor="t"><Select id="t" value={targetId} onChange={(e) => setTargetId(e.target.value)}>{targets.map((x) => <option key={x.id} value={x.id}>{x.output}</option>)}</Select></Field>
            ) : (
              <div><div className="text-[14px] text-ink-mute">Output</div><div className="text-sm font-medium">{t?.output}</div><div className="text-[14px] text-ink-mute">Pit stop: {stopName(db, t?.pitStopId ?? null)}</div></div>
            )}
            <fieldset>
              <legend className="mb-1.5 text-[14px] font-medium">Night of</legend>
              <div className="grid grid-cols-7 gap-1.5">
                {nights.map((d) => {
                  const l = logFor(d);
                  const sel = d === date;
                  return (
                    <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={sel}
                      className={cx('flex flex-col items-center rounded-md border py-1.5 transition-[background-color,border-color,transform] duration-150 active:scale-95', sel ? 'border-brand-700 bg-brand-700 text-white shadow-sm' : 'border-line bg-white hover:border-brand-600 hover:bg-brand-50')}>
                      <span className={cx('text-[14px]', sel ? 'text-brand-100' : 'text-ink-mute')}>{dayName(d)}</span>
                      <span className="num text-[16px] leading-tight">{dayNum(d)}</span>
                      <span className="mt-0.5"><StatusIcon l={l} sel={sel} /></span>
                      {/* spoken name starts with the visible text (WCAG 2.5.3), then the date and status */}
                      <span className="sr-only">{`, ${fmtDate(d)}${l ? `, ${l.quantity} logged, ${l.status === 'Logged' ? 'awaiting confirmation' : l.status.toLowerCase()}` : ', not logged yet'}`}</span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] text-ink-soft">
                <span className="inline-flex items-center gap-1"><StatusIcon /> not logged</span>
                <span className="inline-flex items-center gap-1"><StatusIcon l={{ status: 'Logged' } as (typeof db.logs)[number]} /> waiting for line leader</span>
                <span className="inline-flex items-center gap-1"><StatusIcon l={{ status: 'Confirmed' } as (typeof db.logs)[number]} /> confirmed</span>
                <label className="ml-auto inline-flex items-center gap-1.5">Other date <Input type="date" aria-label="Pick another date" className="h-9 w-[160px] text-[14px] sm:h-9" value={date} max={today()} min={t?.from} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
              </div>
            </fieldset>
            {existing && !locked && <Notice tone="info">You already logged <b className="num">{existing.quantity}</b> {t?.unit} for {fmtDate(date)}. Saving will update that entry.</Notice>}
            {locked && <Notice tone="ok" title={`Confirmed by ${nameOf(db, existing!.confirmedBy)}`}>{existing!.quantity} {t?.unit} for {fmtDate(date)}. If it is wrong, ask your line leader to correct it.</Notice>}
            <Field label={`Number of ${t?.unit}`} htmlFor="q" required>
              <div className="flex items-stretch gap-2">
                <Button type="button" size="lg" aria-label="Decrease by one" disabled={locked} onClick={() => step(-1)} icon={<Minus size={18} />} />
                <Input id="q" inputMode="numeric" pattern="[0-9]*" disabled={locked} className="h-12 flex-1 text-center text-xl num" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" />
                <Button type="button" size="lg" aria-label="Increase by one" disabled={locked} onClick={() => step(1)} icon={<Plus size={18} />} />
              </div>
              {!locked && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={() => step(5)}>+5</Button>
                  <Button type="button" size="sm" onClick={() => step(10)}>+10</Button>
                  {lastLog && !existing && qty === '' && (
                    <Button type="button" size="sm" kind="ghost" onClick={() => setQty(String(lastLog.quantity))}>Same as {fmtDate(lastLog.date)} ({lastLog.quantity})</Button>
                  )}
                </div>
              )}
            </Field>
            <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" disabled={locked} className="h-5 w-5 accent-brand-700" checked={hasDelay} onChange={(e) => setHasDelay(e.target.checked)} /> The line was delayed by something outside my pit stop</label>
            {hasDelay && <Field label="What caused the delay" htmlFor="dl"><Textarea id="dl" disabled={locked} value={delay} onChange={(e) => setDelay(e.target.value)} placeholder="For example: power interruption, line stopped 30 minutes" /></Field>}
          </div>
          <div className="border-t border-line p-4"><Button kind="primary" size="lg" type="submit" disabled={locked} className="w-full" icon={<Check size={18} />}>{existing ? 'Update entry' : 'Save output'}</Button></div>
        </form>
        <div className="flex flex-col gap-5">
          {t && <Panel title="Progress this period"><TargetProgress db={db} t={t} /></Panel>}
          <Panel title="Recent entries" actions={<Link to="/my/output" className="text-[14px] text-brand-700 hover:underline">All entries</Link>} pad={false}>
            {recent.length ? (
              <ul className="divide-y divide-line">{recent.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span>{fmtDate(l.date)}</span><span className="flex items-center gap-3"><span className="num">{l.quantity}</span><LogBadge status={l.status} /></span></li>
              ))}</ul>
            ) : <EmptyState title="Nothing logged yet" />}
          </Panel>
        </div>
      </div>
    </>
  );
}

export function MyOutput() {
  const db = useDB();
  const me = useMe();
  const run = useAction();
  const p = currentPeriod(db);
  const mine = targetsOf(db, me.id, p.id).filter((t) => t.unit);
  const [status, setStatus] = useState<'all' | OutputLog['status']>('all');
  const [month, setMonth] = useState('all');
  const [edit, setEdit] = useState<OutputLog | null>(null);
  const [eq, setEq] = useState(''); const [ed, setEd] = useState('');
  const rows = useMemo(() => db.logs.filter((l) => l.employeeId === me.id && (status === 'all' || l.status === status) && (month === 'all' || l.date.startsWith(month))), [db, me.id, status, month]);
  const months = Array.from(new Set(db.logs.filter((l) => l.employeeId === me.id).map((l) => l.date.slice(0, 7)))).sort().reverse();
  const cols: Column<OutputLog>[] = [
    { key: 'date', header: 'Night of', cell: (l) => fmtDate(l.date), sort: (l) => l.date },
    { key: 'qty', header: 'Quantity', cell: (l) => <span className="num">{l.quantity}{l.originalQuantity != null && <span className="ml-1.5 text-ink-mute line-through">{l.originalQuantity}</span>}</span>, sort: (l) => l.quantity, className: 'text-right' },
    { key: 'status', header: 'Status', cell: (l) => <LogBadge status={l.status} />, sort: (l) => l.status },
    { key: 'by', header: 'Confirmed by', cell: (l) => (l.confirmedBy ? nameOf(db, l.confirmedBy) : '—'), hideOnMobile: true },
    { key: 'note', header: 'Note', cell: (l) => <span className="text-[14px] text-ink-soft">{l.correctionReason ? `Corrected: ${l.correctionReason}` : l.delayNote ? `Delay: ${l.delayNote}` : '—'}</span> },
    { key: 'act', header: <span className="sr-only">Actions</span>, cell: (l) => l.status === 'Logged' ? <Button size="sm" kind="ghost" icon={<Pencil size={14} />} onClick={(e) => { e.stopPropagation(); setEdit(l); setEq(String(l.quantity)); setEd(l.delayNote ?? ''); }}>Edit</Button> : null, className: 'text-right' },
  ];
  return (
    <>
      <PageHeader title="My output" description="Every entry you logged this period. Entries can be edited until your line leader confirms them." crumbs={[{ label: 'My work' }, { label: 'My output' }]} actions={<Link to="/log"><Button kind="primary">Log output</Button></Link>} />
      <div className="flex flex-col gap-5">
        {mine.map((t) => <Panel key={t.id} title={<>{t.output} <span className="font-normal text-ink-mute">· {fmtDate(t.from)} to {fmtDate(t.to ?? p.end)}</span></>}><TargetProgress db={db} t={t} /></Panel>)}
        <Panel pad={false}>
          <FilterBar>
            <Select aria-label="Status" className="sm:w-56" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="all">All statuses</option><option value="Logged">Awaiting confirmation</option><option value="Confirmed">Confirmed</option><option value="Corrected">Corrected</option></Select>
            <Select aria-label="Month" className="sm:w-48" value={month} onChange={(e) => setMonth(e.target.value)}><option value="all">All months</option>{months.map((m) => <option key={m} value={m}>{new Date(m + '-01T00:00:00').toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</option>)}</Select>
            <span className="text-[14px] text-ink-mute sm:ml-auto">{rows.length} entries · <span className="num">{rows.reduce((s, l) => s + l.quantity, 0).toLocaleString()}</span> total</span>
          </FilterBar>
          <DataTable rows={rows} columns={cols} rowKey={(l) => l.id} initialSort={{ key: 'date', dir: 'desc' }} mobileTitle={(l) => fmtDate(l.date)} empty={<EmptyState title="No entries match the filters" />} />
        </Panel>
      </div>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={`Edit entry for ${fmtDate(edit?.date)}`} footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button kind="primary" onClick={() => edit && run(() => editOwnLog(edit.id, Number(eq), ed), 'Entry updated.') && setEdit(null)}>Save</Button></>}>
        <div className="flex flex-col gap-4">
          <Field label="Quantity" htmlFor="eq"><Input id="eq" inputMode="numeric" value={eq} onChange={(e) => setEq(e.target.value.replace(/[^0-9]/g, ''))} /></Field>
          <Field label="Delay note" htmlFor="ed" hint="Leave blank if there was no delay."><Textarea id="ed" value={ed} onChange={(e) => setEd(e.target.value)} /></Field>
        </div>
      </Dialog>
    </>
  );
}
