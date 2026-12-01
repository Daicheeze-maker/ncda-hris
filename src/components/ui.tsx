// Shared UI components. One design system for every module.
import { createContext, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Inbox, X } from 'lucide-react';
import type { IpcrStatus, LogStatus } from '../lib/types';
import { getDB, restoreDB } from '../services/store';

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ');

// ---- buttons ----------------------------------------------------------------------
type BtnKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const BTN: Record<BtnKind, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 border border-brand-700 shadow-sm hover:shadow',
  secondary: 'bg-white text-ink border border-line hover:bg-canvas',
  ghost: 'bg-transparent text-ink-soft hover:bg-canvas border border-transparent',
  danger: 'bg-bad-600 text-white hover:bg-bad-700 border border-bad-600',
  success: 'bg-ok-600 text-white hover:bg-ok-700 border border-ok-600 shadow-sm hover:shadow',
};
export function Button({ kind = 'secondary', size = 'md', icon, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: BtnKind; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }) {
  return (
    <button {...p} className={cx('inline-flex items-center justify-center gap-2 rounded font-medium whitespace-nowrap transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100', size === 'sm' ? 'h-9 px-3 text-[14px] sm:h-8' : size === 'lg' ? 'h-12 px-5 text-base' : 'h-11 px-4 text-sm sm:h-10', BTN[kind], className)}>
      {icon}{children}
    </button>
  );
}

// ---- form fields ----------------------------------------------------------------------
export function Field({ label, hint, error, children, required, htmlFor }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; required?: boolean; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[14px] font-medium text-ink">{label}{required && <span className="text-bad-600" aria-hidden> *</span>}</label>
      {children}
      {error ? <p className="text-[14px] text-bad-700" role="alert">{error}</p> : hint ? <p className="text-[14px] text-ink-mute">{hint}</p> : null}
    </div>
  );
}
const inputCls = 'w-full rounded border border-line bg-white px-3 text-sm text-ink placeholder:text-ink-mute hover:border-[#c5cad2] disabled:bg-canvas disabled:text-ink-mute';
// QA 1 Dec 2026: text fields have a sensible length limit, so a pasted essay cannot break tables or the print layout.
export const Input = ({ className, maxLength = 200, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input maxLength={maxLength} {...p} className={cx(inputCls, 'h-11 sm:h-10', className)} />;
export const Textarea = ({ className, maxLength = 1000, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea maxLength={maxLength} {...p} className={cx(inputCls, 'py-2 min-h-[72px]', className)} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(inputCls, 'h-11 pr-8 sm:h-10', className)}>{children}</select>;

// ---- layout pieces ----------------------------------------------------------------------
export function PageHeader({ title, description, crumbs, actions }: { title: string; description?: ReactNode; crumbs?: { label: string; to?: string }[]; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-[14px] text-ink-mute">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden>/</span>}
                {c.to ? <Link className="hover:text-brand-700 hover:underline" to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-[22px] font-semibold leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-ink-soft">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('rounded-md border border-line bg-white shadow-card', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          {title && <h2 className="text-[14.5px] font-semibold text-ink">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

/** True when the viewer asked the system for less motion. */
export const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** True one frame after mount, so CSS transitions (bars, fills) can animate from zero. */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(r); }, []);
  return m;
}

/** Counts up to a number from records; shows it at once if the viewer prefers less motion. */
// Design system pass (1 Dec 2026): numbers no longer count up. The real value shows at once,
// so readers and screen readers never meet a half-way number.
export function CountUp({ value, decimals }: { value: number; decimals?: number; duration?: number }) {
  const d = decimals ?? (Number.isInteger(value) ? 0 : 2);
  return <>{value.toLocaleString('en-PH', { minimumFractionDigits: d, maximumFractionDigits: d })}</>;
}

/** A plain figure with a label. Used sparingly; every number comes from records. */
export function Stat({ label, value, note, tone, to, icon }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'warn' | 'bad' | 'ok'; to?: string; icon?: ReactNode }) {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;
  const decimals = typeof value === 'string' && value.includes('.') ? value.split('.')[1].length : undefined;
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[14px] font-medium text-ink-soft">{label}</div>
        {icon && <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-md', tone === 'warn' ? 'bg-warn-50 text-warn-700' : tone === 'bad' ? 'bg-bad-50 text-bad-700' : tone === 'ok' ? 'bg-ok-50 text-ok-700' : 'bg-brand-50 text-brand-700')}>{icon}</span>}
      </div>
      <div className={cx('mt-1 font-mono text-[26px] leading-none', tone === 'warn' ? 'text-warn-700' : tone === 'bad' ? 'text-bad-700' : tone === 'ok' ? 'text-ok-700' : 'text-ink')}>
        {numeric != null ? <CountUp value={numeric} decimals={decimals} /> : value}
      </div>
      {note && <div className="mt-1.5 text-[14px] text-ink-mute">{note}</div>}
    </>
  );
  return to
    ? <Link to={to} className="group block border-line px-4 py-3.5 transition-colors duration-150 hover:bg-brand-50/60">{body}</Link>
    : <div className="px-4 py-3.5">{body}</div>;
}
export const StatRow = ({ children }: { children: ReactNode }) => (
  <div className="stagger grid grid-cols-2 divide-line overflow-hidden rounded-md border border-line bg-white shadow-card md:grid-cols-4 [&>*]:border-line [&>*:nth-child(odd)]:border-r md:[&>*]:border-r md:[&>*:last-child]:border-r-0 [&>*:nth-child(n+3)]:border-t md:[&>*:nth-child(n+3)]:border-t-0">{children}</div>
);

// ---- status badges -----------------------------------------------------------------------
type Tone = 'neutral' | 'info' | 'ok' | 'warn' | 'bad';
const TONE: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-soft border-line',
  info: 'bg-[#eef1f5] text-[#33465c] border-[#d9dfe8]', // neutral slate, so green keeps meaning success
  ok: 'bg-ok-50 text-ok-700 border-[#cfe3d6]',
  warn: 'bg-warn-50 text-warn-700 border-[#efdcb4]',
  bad: 'bg-bad-50 text-bad-700 border-[#efcccc]',
};
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex max-w-full items-center gap-1 rounded border sm:whitespace-nowrap px-1.5 py-0.5 text-[14px] font-medium leading-4', TONE[tone])}>{children}</span>
);
const IPCR_TONE: Record<IpcrStatus, Tone> = { Draft: 'neutral', 'For review': 'info', Reviewed: 'info', 'For approval': 'warn', Returned: 'bad', Approved: 'ok' };
export const IpcrBadge = ({ status }: { status: IpcrStatus }) => <Badge tone={IPCR_TONE[status]}>{status === 'Approved' ? 'Approved · locked' : status}</Badge>;
const LOG_TONE: Record<LogStatus, Tone> = { Logged: 'warn', Confirmed: 'ok', Corrected: 'info' };
export const LogBadge = ({ status }: { status: LogStatus }) => <Badge tone={LOG_TONE[status]}>{status === 'Logged' ? 'Awaiting confirmation' : status}</Badge>;
export function RatingBadge({ label, score }: { label: string | null | undefined; score?: number }) {
  if (!label) return null; // the number beside it already shows "—"
  const tone: Tone = score == null ? 'neutral' : score >= 5 ? 'ok' : score <= 2 ? 'bad' : 'neutral';
  return <Badge tone={tone}>{label}</Badge>;
}

// ---- notices -----------------------------------------------------------------------------
export function Notice({ tone = 'info', title, children, onClose }: { tone?: 'info' | 'warn' | 'bad' | 'ok'; title?: string; children?: ReactNode; onClose?: () => void }) {
  const Icon = tone === 'ok' ? CheckCircle2 : AlertTriangle;
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={cx('flex gap-3 rounded border px-3.5 py-3 text-sm', TONE[tone === 'info' ? 'info' : tone])}>
      <Icon size={17} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{title && <div className="font-semibold">{title}</div>}{children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}</div>
      {onClose && <button onClick={onClose} aria-label="Dismiss" className="self-start rounded p-0.5 hover:bg-black/5"><X size={15} /></button>}
    </div>
  );
}

export function EmptyState({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">{icon ?? <Inbox size={26} strokeWidth={1.6} />}</div>
      <div className="text-sm font-semibold text-ink">{title}</div>
      {children && <div className="mt-1 max-w-md text-sm text-ink-soft">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---- tabs --------------------------------------------------------------------------------
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="-mb-px flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cx('whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors duration-150', value === t.id ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-soft hover:text-ink')}>
          {t.label}{t.count != null && <span className={cx('ml-1.5 rounded px-1.5 py-px font-mono text-[14px]', value === t.id ? 'bg-brand-50' : 'bg-canvas')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---- data table ----------------------------------------------------------------------------
export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
  hideOnMobile?: boolean;
}

/** Sortable, paginated table; on phones each row becomes a stacked item. */
export function DataTable<T>({ rows, columns, rowKey, pageSize = 15, empty, onRowClick, mobileTitle, initialSort, selectable, rowClassName }: {
  rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; pageSize?: number; empty?: ReactNode; onRowClick?: (r: T) => void;
  mobileTitle?: (r: T) => ReactNode; initialSort?: { key: string; dir: 'asc' | 'desc' };
  selectable?: { selected: Set<string>; onChange: (s: Set<string>) => void; isSelectable?: (r: T) => boolean };
  rowClassName?: (r: T) => string;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);
  const col = columns.find((c) => c.key === sort?.key);
  const sorted = col?.sort ? [...rows].sort((a, b) => { const x = col.sort!(a), y = col.sort!(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort!.dir === 'asc' ? 1 : -1); }) : rows;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages - 1);
  const view = sorted.slice(p * pageSize, p * pageSize + pageSize);
  useEffect(() => { setPage(0); }, [rows.length]);
  if (!rows.length) return <>{empty ?? <EmptyState title="No records" />}</>;
  const selectableRows = selectable ? view.filter((r) => selectable.isSelectable?.(r) ?? true) : [];
  const allOn = selectable && selectableRows.length > 0 && selectableRows.every((r) => selectable.selected.has(rowKey(r)));
  const toggleAll = () => { const s = new Set(selectable!.selected); selectableRows.forEach((r) => (allOn ? s.delete(rowKey(r)) : s.add(rowKey(r)))); selectable!.onChange(s); };
  const toggle = (r: T) => { const s = new Set(selectable!.selected); const k = rowKey(r); s.has(k) ? s.delete(k) : s.add(k); selectable!.onChange(s); };
  // Rows that open on click also open with Enter or Space, so keyboard users can reach them (WCAG 2.1.1).
  const rowKeys = (r: T) => onRowClick ? {
    tabIndex: 0,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRowClick(r); } },
  } : {};

  return (
    <div>
      {/* desktop / tablet */}
      <div className="relative hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-[#f8f9fa] text-left">
              {selectable && <th className="w-10 px-3 py-2.5"><input type="checkbox" aria-label="Select all on this page" checked={!!allOn} onChange={toggleAll} className="h-4 w-4 accent-brand-700" /></th>}
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cx('px-3 py-2.5 text-[14px] font-semibold text-ink-soft', c.className)} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sort ? (
                    <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ key: c.key, dir: s?.key === c.key && s.dir === 'asc' ? 'desc' : 'asc' }))}>
                      {c.header}{sort?.key === c.key ? (sort.dir === 'asc' ? <ChevronUp size={13} /> : <ChevronDown size={13} />) : <ChevronDown size={13} className="opacity-30" />}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r) => (
              <tr key={rowKey(r)} {...rowKeys(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cx('border-b border-line transition-colors duration-100 last:border-0', rowClassName?.(r), onRowClick && 'cursor-pointer hover:bg-brand-50/50 focus-visible:bg-brand-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600')}>
                {selectable && <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>{(selectable.isSelectable?.(r) ?? true) && <input type="checkbox" aria-label="Select row" checked={selectable.selected.has(rowKey(r))} onChange={() => toggle(r)} className="h-4 w-4 accent-brand-700" />}</td>}
                {columns.map((c) => <td key={c.key} className={cx('px-3 py-2.5 align-middle text-ink', c.className)}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* phones */}
      <ul className="divide-y divide-line md:hidden">
        {view.map((r) => (
          <li key={rowKey(r)} {...rowKeys(r)} className={cx('flex gap-3 px-4 py-3', rowClassName?.(r), onRowClick && 'cursor-pointer active:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
            {selectable && (selectable.isSelectable?.(r) ?? true) && <input type="checkbox" aria-label="Select row" checked={selectable.selected.has(rowKey(r))} onChange={() => toggle(r)} onClick={(e) => e.stopPropagation()} className="mt-1 h-5 w-5 shrink-0 accent-brand-700" />}
            <div className="min-w-0 flex-1">
              {mobileTitle && <div className="mb-1 font-medium text-ink">{mobileTitle(r)}</div>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
                {columns.filter((c) => !c.hideOnMobile).map((c) => (
                  <div key={c.key} className="contents"><dt className="text-ink-mute">{c.header}</dt><dd className="min-w-0 text-ink">{c.cell(r)}</dd></div>
                ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-line px-3 py-2.5 text-[14px] text-ink-soft">
          <span>{p * pageSize + 1}–{Math.min(sorted.length, p * pageSize + pageSize)} of {sorted.length}</span>
          <div className="flex items-center gap-1">
            <Button size="sm" kind="ghost" aria-label="Previous page" disabled={p === 0} onClick={() => setPage(p - 1)} icon={<ChevronLeft size={15} />} />
            <span className="px-1 font-mono">{p + 1} / {pages}</span>
            <Button size="sm" kind="ghost" aria-label="Next page" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} icon={<ChevronRight size={15} />} />
          </div>
        </div>
      )}
    </div>
  );
}

// ---- filters ------------------------------------------------------------------------------
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}

// ---- dialog -------------------------------------------------------------------------------
export function Dialog({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll<HTMLElement>('button,input,select,textarea,a[href]');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-ink/45 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={cx('flex max-h-[92vh] w-full animate-sheet-in flex-col rounded-t-lg bg-white shadow-pop sm:animate-scale-in sm:rounded-md', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={id} className="text-[15px] font-semibold text-ink">{title}</h2>
          <button data-close onClick={onClose} aria-label="Close" className="rounded p-1 text-ink-mute hover:bg-canvas hover:text-ink"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-4 py-3 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, tone = 'primary' }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; children: ReactNode; confirmLabel: string; tone?: 'primary' | 'danger' | 'success' }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} footer={<><Button onClick={onClose}>Cancel</Button><Button kind={tone} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <div className="text-sm text-ink-soft">{children}</div>
    </Dialog>
  );
}

// ---- toasts --------------------------------------------------------------------------------
type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; tone: 'ok' | 'bad'; text: string; action?: ToastAction };
const ToastCtx = createContext<(tone: Toast['tone'], text: string, action?: ToastAction) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const drop = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const push = (tone: Toast['tone'], text: string, action?: ToastAction) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, tone, text, action }]);
    window.setTimeout(() => drop(id), action ? 10000 : 4500); // longer when it can be undone
  };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 pb-24 sm:items-end lg:pb-4">
        {items.map((t) => (
          <div key={t.id} className={cx('pointer-events-auto flex max-w-sm animate-toast-in items-start gap-2 rounded-md border border-l-4 bg-white px-3.5 py-2.5 text-sm shadow-lift', t.tone === 'ok' ? 'border-[#cfe3d6] border-l-ok-600' : 'border-[#efcccc] border-l-bad-600')}>
            {t.tone === 'ok' ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok-600" /> : <AlertTriangle size={17} className="mt-0.5 shrink-0 text-bad-600" />}
            <span className="text-ink">{t.text}</span>
            {t.action && <button type="button" className="-my-0.5 ml-1 shrink-0 rounded px-2 py-0.5 font-semibold text-brand-700 underline-offset-2 hover:bg-brand-50 hover:underline" onClick={() => { t.action!.onClick(); drop(t.id); }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Run an API call, show its error or a success toast. Returns true on success. */
export function useAction() {
  const toast = useToast();
  return (fn: () => void, ok?: string, opts?: { undo?: boolean }) => {
    const before = opts?.undo ? getDB() : null; // the store is immutable, so this is a safe snapshot
    try {
      fn();
      if (ok) toast('ok', ok, before ? { label: 'Undo', onClick: () => { restoreDB(before); toast('ok', 'Undone. Nothing was changed.'); } } : undefined);
      return true;
    }
    catch (e) { toast('bad', e instanceof Error ? e.message : 'Something went wrong.'); return false; }
  };
}

// ---- rating input (1 to 5) ----------------------------------------------------------------------
/** Working memory: the meaning of the hovered or chosen score is printed under the buttons,
 *  so the rater does not have to remember the descriptor table while scoring. */
export function ScoreInput({ value, onChange, label, disabled, descriptors }: { value: number | undefined; onChange: (v: 1 | 2 | 3 | 4 | 5) => void; label: string; disabled?: boolean; descriptors?: string[] }) {
  const name = useId();
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <div className="flex gap-1" onMouseLeave={() => setHover(null)}>
        {[5, 4, 3, 2, 1].map((n, i) => (
          <label key={n} title={descriptors?.[i]} onMouseEnter={() => setHover(n)} className={cx('flex h-11 w-11 cursor-pointer items-center justify-center rounded border font-mono text-sm transition-[background-color,border-color,transform] duration-150 active:scale-95 sm:h-9 sm:w-9', value === n ? 'border-brand-700 bg-brand-700 text-white shadow-sm' : 'border-line bg-white text-ink hover:border-brand-600 hover:bg-brand-50', disabled && 'cursor-default opacity-60')}>
            <input type="radio" className="sr-only" name={name} value={n} checked={value === n} onChange={() => onChange(n as 1 | 2 | 3 | 4 | 5)} />
            {n}
          </label>
        ))}
      </div>
      {descriptors && (
        <p aria-live="polite" className="mt-1 min-h-[17px] w-[236px] text-[14px] leading-snug sm:w-[196px]">
          {shown
            ? <><span className="num font-medium text-brand-700">{shown}</span><span className="text-ink-soft"> · {descriptors[5 - shown]}</span></>
            : <span className="text-ink-mute">Point at a score to see what it means</span>}
        </p>
      )}
    </fieldset>
  );
}

/**
 * Self-rating for people who are not used to computers: the five choices are written out as sentences,
 * largest first, and the whole row is the tap target (no hovering needed on a phone).
 */
export function ScoreChoices({ value, onChange, label, hint, descriptors, levels }: {
  value: number | undefined; onChange: (v: 1 | 2 | 3 | 4 | 5) => void; label: string; hint?: string; descriptors?: string[]; levels?: Partial<Record<number, string>>;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-[16px] font-semibold text-ink">{label}</legend>
      {hint && <p className="text-[14px] text-ink-soft">{hint}</p>}
      <div className="mt-2 flex flex-col gap-2">
        {[5, 4, 3, 2, 1].map((n, i) => {
          const on = value === n;
          return (
            <label key={n} className={cx('flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-brand-600',
              on ? 'border-brand-700 bg-brand-50' : 'border-line bg-white hover:border-brand-600 hover:bg-brand-50/60')}>
              <input type="radio" className="sr-only" name={name} value={n} checked={on} onChange={() => onChange(n as 1 | 2 | 3 | 4 | 5)} />
              <span aria-hidden className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-[16px] font-semibold', on ? 'bg-brand-700 text-white' : 'bg-canvas text-ink')}>{n}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-snug text-ink">{descriptors?.[i] ?? `Score ${n}`}</span>
                {levels?.[n] && <span className="block text-[14px] text-ink-mute">{n} · {levels[n]}</span>}
              </span>
              {on && <Check size={20} aria-hidden className="shrink-0 text-brand-700" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export const SampleTag = () => <Badge tone="warn">Sample data</Badge>;
