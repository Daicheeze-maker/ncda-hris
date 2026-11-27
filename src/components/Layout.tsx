import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Building2, CalendarRange, CheckSquare, ClipboardCheck, ClipboardList, FileCheck2, FileText, Gauge, History,
  LogOut, Menu, PenLine, Settings2, ShieldCheck, Star, Target as TargetIcon, User, Users, X, ChevronDown,
} from 'lucide-react';
import { useDB } from '../services/store';
import { useMe, useSession } from '../lib/session';
import { ROLE_LABEL, type DB, type Employee } from '../lib/types';
import { countedTargets, currentPeriod, sectionName } from '../lib/selectors';
import { directReports } from '../services/api';
import { cx } from './ui';
import { Logo } from './Logo';

interface Item { to: string; label: string; icon: ReactNode; count?: number }
interface Group { title: string; items: Item[] }

export function navFor(db: DB, me: Employee): Group[] {
  const p = currentPeriod(db);
  const groups: Group[] = [{ title: '', items: [{ to: '/', label: 'Dashboard', icon: <Gauge size={17} /> }] }];
  const reports = directReports(db, me);
  if (me.role !== 'office_head') {
    const counted = countedTargets(db, me.id, p.id).length > 0;
    groups.push({ title: 'My work', items: [
      ...(counted ? [{ to: '/log', label: 'Log output', icon: <PenLine size={17} /> }] : []),
      ...(counted ? [{ to: '/my/output', label: 'My output', icon: <ClipboardList size={17} /> }] : []),
      { to: '/my/targets', label: 'My targets', icon: <TargetIcon size={17} />, count: db.targets.filter((t) => t.employeeId === me.id && t.periodId === p.id && !t.confirmedAt && (!t.to || t.to >= p.start)).length || undefined },
      { to: '/my/ipcr', label: 'My IPCR', icon: <FileText size={17} /> },
    ] });
  }
  // Serial Position Effect: the office head's most frequent task (Approvals) opens the menu and the
  // end-of-period output (Summary of ratings) closes it; the middle holds what is used less often.
  if (me.role === 'office_head') {
    groups.push({ title: 'Office', items: [
      { to: '/approvals', label: 'Approvals', icon: <FileCheck2 size={17} />, count: db.ipcrs.filter((i) => i.status === 'For approval').length || undefined },
      { to: '/targets', label: 'Targets', icon: <TargetIcon size={17} /> },
      { to: '/opcr', label: 'OPCR', icon: <Building2 size={17} /> },
      { to: '/audit', label: 'Record of changes', icon: <History size={17} /> },
    ] });
  }
  if (reports.length) {
    const ids = new Set(reports.map((r) => r.id));
    const pendingLogs = db.logs.filter((l) => l.status === 'Logged' && ids.has(l.employeeId)).length;
    const pendingReviews = db.ipcrs.filter((i) => i.status === 'For review' && ids.has(i.employeeId)).length;
    const hasCounted = db.targets.some((t) => ids.has(t.employeeId) && t.unit && t.periodId === p.id);
    groups.push({ title: me.role === 'office_head' ? 'Direct reports' : 'My team', items: [
      { to: '/team', label: me.role === 'slaughter_master' ? 'Floor overview' : me.role === 'office_head' ? 'Office overview' : 'Team overview', icon: <Users size={17} /> },
      ...(hasCounted ? [{ to: '/team/output', label: 'Confirm output', icon: <CheckSquare size={17} />, count: pendingLogs || undefined }] : []),
      { to: '/team/reviews', label: 'IPCR reviews', icon: <ClipboardCheck size={17} />, count: pendingReviews || undefined },
      ...(me.role !== 'office_head' ? [{ to: '/targets', label: 'Targets', icon: <TargetIcon size={17} />, count: db.targets.filter((t) => ids.has(t.employeeId) && t.periodId === p.id && !t.confirmedAt && !t.to).length || undefined }] : []),
      { to: '/team/plus-points', label: 'Plus points', icon: <Star size={17} /> },
    ] });
  }
  if (me.role === 'office_head') {
    groups.push({ title: 'For the City HRMO', items: [
      { to: '/reports', label: 'Summary of ratings', icon: <BarChart3 size={17} /> },
    ] });
  }
  if (me.role === 'admin') {
    groups.push({ title: 'Administration', items: [
      { to: '/admin/employees', label: 'Employee list', icon: <Users size={17} /> },
      { to: '/admin/accounts', label: 'Accounts and roles', icon: <ShieldCheck size={17} /> },
      { to: '/admin/structure', label: 'Sections and pit stops', icon: <Building2 size={17} /> },
      { to: '/admin/periods', label: 'Periods and rating rules', icon: <CalendarRange size={17} /> },
      { to: '/admin/audit', label: 'Activity log', icon: <History size={17} /> },
    ] });
  }
  return groups;
}

const initials = (name: string) => name.split(' ').filter((w) => /^[A-Z][a-z]/.test(w)).map((w) => w[0]).slice(0, 2).join('');

export function Layout() {
  const db = useDB();
  const me = useMe();
  const { signOut } = useSession();
  const nav = useMemo(() => navFor(db, me), [db, me]);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  const go = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen(false); setMenu(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    const sc = () => setScrolled(window.scrollY > 4);
    document.addEventListener('mousedown', h);
    window.addEventListener('scroll', sc, { passive: true });
    return () => { document.removeEventListener('mousedown', h); window.removeEventListener('scroll', sc); };
  }, []);
  const p = currentPeriod(db);
  const today = new Date().toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="flex h-16 items-center border-b border-white/10 px-5">
        <Logo size={34} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {nav.map((g, gi) => (
          <div key={gi} className="mb-4">
            {g.title && <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-100/45">{g.title}</div>}
            {g.items.map((it) => (
              <NavLink key={it.to} to={it.to} end={it.to === '/' || it.to === '/team'}
                className={({ isActive }) => cx(
                  'group relative mb-0.5 flex h-11 items-center gap-3 rounded-md px-3 text-[13.5px] transition-colors duration-150 lg:h-10',
                  'before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:origin-center before:rounded-full before:bg-gold-400 before:transition-transform before:duration-200',
                  isActive ? 'bg-white/[0.11] font-medium text-white before:scale-y-100' : 'text-brand-100/75 before:scale-y-0 hover:bg-white/[0.06] hover:text-white',
                )}>
                {({ isActive }) => (
                  <>
                    <span className={cx('shrink-0 transition-colors duration-150', isActive ? 'text-gold-400' : 'text-brand-100/60 group-hover:text-brand-100')}>{it.icon}</span>
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.count != null && <span className="min-w-[20px] rounded-full bg-gold-400 px-1.5 text-center font-mono text-[11px] font-medium leading-[19px] text-brand-900">{it.count}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-md bg-white/[0.05] px-3 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-400 text-[12.5px] font-semibold text-brand-900">{initials(me.name)}</span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium text-white">{me.name}</span>
            <span className="block truncate text-[11.5px] text-brand-100/60">{ROLE_LABEL[me.role]}</span>
          </span>
          <button onClick={() => signOut()} aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 text-brand-100/60 transition-colors hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
        </div>
        <p className="mt-2.5 px-1 text-[11px] leading-relaxed text-brand-100/45">Prototype with sample data. Not connected to the city PIS.</p>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-brand-900 lg:block" style={{ backgroundImage: 'radial-gradient(120% 50% at 0% 0%, rgba(242,200,50,.09), transparent 60%)' }}>{sidebar}</aside>
      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-drawer-in bg-brand-900 shadow-pop">
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="absolute right-2 top-4 z-10 rounded-md p-1.5 text-white/80 hover:bg-white/10"><X size={20} /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className={cx('sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-white/95 px-3 transition-shadow duration-200 sm:px-6', scrolled ? 'border-line shadow-card' : 'border-transparent')}>
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-2 text-ink-soft hover:bg-canvas lg:hidden"><Menu size={20} /></button>
          <div className="lg:hidden"><Logo size={28} onDark={false} subtitle="HRIS" /></div>
          <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
            <span className="inline-flex min-w-0 items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] shadow-sm">
              <span className="relative flex h-2 w-2 shrink-0">
                {p.status === 'Open' && <span className="absolute inline-flex h-full w-full animate-ping-soft rounded-full bg-ok-600" />}
                <span className={cx('relative inline-flex h-2 w-2 rounded-full', p.status === 'Open' ? 'bg-ok-600' : 'bg-ink-mute')} />
              </span>
              <span className="hidden text-ink-soft md:inline">Rating period</span>
              <span className="truncate font-medium text-ink">{p.label}</span>
              <span className={cx('text-[11.5px] font-medium', p.status === 'Open' ? 'text-ok-700' : 'text-ink-mute')}>{p.status}</span>
            </span>
            <span className="hidden text-[12.5px] text-ink-mute xl:inline">{today}</span>
          </div>
          <div className="flex-1 sm:hidden" />
          <div ref={menuRef} className="relative">
            <button onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-canvas">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-700 text-[12.5px] font-semibold text-white ring-2 ring-gold-400/70">{initials(me.name)}</span>
              <span className="hidden text-left leading-tight md:block">
                <span className="block text-[13px] font-medium text-ink">{me.name}</span>
                <span className="block text-[11.5px] text-ink-mute">{ROLE_LABEL[me.role]}</span>
              </span>
              <ChevronDown size={15} className={cx('text-ink-mute transition-transform duration-200', menu && 'rotate-180')} />
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 mt-2 w-64 origin-top-right animate-scale-in overflow-hidden rounded-md border border-line bg-white py-1 shadow-lift">
                <div className="border-b border-line px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-soft"><span className="font-medium text-ink">{me.position}</span><br />{sectionName(db, me.sectionId)}</div>
                <button role="menuitem" onClick={() => go('/profile')} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors hover:bg-canvas"><User size={15} /> My profile</button>
                {me.role === 'admin' && <button role="menuitem" onClick={() => go('/admin/periods')} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors hover:bg-canvas"><Settings2 size={15} /> Rating rules</button>}
                <button role="menuitem" onClick={() => signOut()} className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-bad-700 transition-colors hover:bg-bad-50"><LogOut size={15} /> Sign out</button>
              </div>
            )}
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1240px] px-4 py-5 sm:px-6 sm:py-7">
          <div key={loc.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
