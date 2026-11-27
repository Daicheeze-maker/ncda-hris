import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ClipboardCheck, Eye, EyeOff, FileCheck2, Lock, ShieldCheck, User } from 'lucide-react';
import { useDB, resetSampleData } from '../services/store';
import { useSession } from '../lib/session';
import { ROLE_LABEL, type Role } from '../lib/types';
import { SAMPLE_PASSWORD } from '../data/seed';
import { Button, Field, Input, Notice, cx } from '../components/ui';
import { Logo, LogoMark } from '../components/Logo';

const DEMO_ORDER: Role[] = ['employee', 'line_leader', 'slaughter_master', 'office_head', 'admin'];
const FEATURES = [
  { icon: <ClipboardCheck size={18} />, title: 'Output recorded every night', text: 'Logged by the worker, confirmed by the line leader.' },
  { icon: <FileCheck2 size={18} />, title: 'IPCR filled in for you', text: 'Averages and adjectival ratings computed from the record.' },
  { icon: <ShieldCheck size={18} />, title: 'Ratings kept private', text: 'Seen only by the employee, the rater, and the office head.' },
];
const initials = (name: string) => name.split(' ').filter((w) => /^[A-Z][a-z]/.test(w)).map((w) => w[0]).slice(0, 2).join('');

export function Login() {
  const db = useDB();
  const { user, signIn, notice } = useSession();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (user) return <Navigate to={loc.state?.from ?? '/'} replace />;

  const samples = DEMO_ORDER.map((r) => {
    const list = db.accounts.filter((a) => a.role === r && a.active);
    // prefer a hog-line worker with a counted target for the employee sample
    const acc = r === 'employee' ? list.find((a) => db.employees.find((e) => e.id === a.employeeId)?.pitStopId?.startsWith('hog')) ?? list[0] : list[0];
    return acc ? { role: r, acc, emp: db.employees.find((e) => e.id === acc.employeeId)! } : null;
  }).filter(Boolean) as { role: Role; acc: (typeof db.accounts)[number]; emp: (typeof db.employees)[number] }[];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const acc = db.accounts.find((a) => a.username === username.trim().toLowerCase());
    if (!username.trim() || !password) return setError('Enter your username and password.');
    if (!acc || password !== SAMPLE_PASSWORD) return setError('The username or password is incorrect.');
    if (!acc.active) return setError('This account is deactivated. Contact the system administrator.');
    signIn(acc.employeeId);
    nav(loc.state?.from ?? '/', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:flex-row">
      {/* brand panel */}
      <div className="bg-grid relative overflow-hidden bg-brand-900 px-6 py-8 text-white lg:flex lg:w-[44%] lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-400/10 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-brand-600/40 blur-3xl" />
        <div className="relative animate-page-in"><Logo size={40} subtitle="Naga City District Abattoir" /></div>
        <div className="relative mt-8 lg:mt-0">
          <div className="mb-6 hidden lg:block"><LogoMark size={88} animated rim className="drop-shadow-[0_10px_30px_rgba(242,200,50,.25)]" /></div>
          <h1 className="animate-page-in text-[26px] font-semibold leading-tight lg:text-[34px]" style={{ animationDelay: '80ms' }}>
            Performance evaluation,<br className="hidden lg:block" /> <span className="text-gold-400">from nightly output to IPCR.</span>
          </h1>
          <p className="mt-3 max-w-md animate-page-in text-sm leading-relaxed text-brand-100/80" style={{ animationDelay: '140ms' }}>
            The proposed Human Resource Information System for the IPCR and OPCR under the CSC Strategic Performance Management System.
          </p>
          <ul className="stagger mt-8 hidden max-w-md flex-col gap-3 lg:flex">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-3 rounded-md border border-white/10 bg-white/[0.04] p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gold-400/15 text-gold-400">{f.icon}</span>
                <span><span className="block text-sm font-medium">{f.title}</span><span className="block text-[13px] text-brand-100/70">{f.text}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-8 hidden max-w-md text-[12px] leading-relaxed text-brand-100/50 lg:block">Prototype from the GRP35 needs and feasibility study (UNC BSIT). All names, targets, and ratings are sample data, not records of the office.</p>
      </div>

      {/* sign-in */}
      <div className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-md">
          <form onSubmit={submit} className="animate-page-in rounded-lg border border-line bg-white p-6 shadow-lift sm:p-7" noValidate>
            <h2 className="text-xl font-semibold">Welcome back</h2>
            <p className="mt-1 text-sm text-ink-soft">Sign in with the account given by the system administrator.</p>
            <div className="mt-6 flex flex-col gap-4">
              {notice && <Notice tone="warn">{notice}</Notice>}
              {error && <div className="animate-scale-in"><Notice tone="bad">{error}</Notice></div>}
              <Field label="Username" htmlFor="u">
                <div className="relative"><User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" /><Input id="u" className="pl-9" autoComplete="username" value={username} onChange={(e) => { setUsername(e.target.value); setPicked(null); }} /></div>
              </Field>
              <Field label="Password" htmlFor="p">
                <div className="relative">
                  <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
                  <Input id="p" className="pl-9 pr-10" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-mute transition-colors hover:bg-canvas hover:text-ink">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
              </Field>
              <Button kind="primary" size="lg" type="submit" className="group mt-1">Sign in <ArrowRight size={17} className="transition-transform duration-200 group-hover:translate-x-0.5" /></Button>
            </div>
          </form>

          <div className="mt-5 animate-page-in rounded-lg border border-line bg-white shadow-card" style={{ animationDelay: '100ms' }}>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <span className="text-[13px] font-semibold">Try a sample account</span>
              <span className="text-[12px] text-ink-mute">password <span className="num rounded bg-canvas px-1.5 py-0.5 text-ink">{SAMPLE_PASSWORD}</span></span>
            </div>
            <ul className="stagger divide-y divide-line">
              {samples.map(({ role, acc, emp }) => (
                <li key={role}>
                  <button type="button" aria-label={`Use the sample ${ROLE_LABEL[role]} account`}
                    onClick={() => { setUsername(acc.username); setPassword(SAMPLE_PASSWORD); setPicked(acc.username); setError(null); }}
                    className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150', picked === acc.username ? 'bg-brand-50' : 'hover:bg-canvas')}>
                    <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold transition-colors', picked === acc.username ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-700')}>{initials(emp.name)}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{ROLE_LABEL[role]}</span><span className="block truncate text-[12.5px] text-ink-mute">{emp.name} · {emp.position}</span></span>
                    <span className="num shrink-0 text-[12px] text-ink-soft">{acc.username}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-line px-4 py-2.5 text-right"><button type="button" className="text-[12.5px] text-ink-soft underline-offset-2 hover:text-ink hover:underline" onClick={() => { resetSampleData(); setError(null); }}>Reset sample data</button></div>
          </div>
        </div>
      </div>
    </div>
  );
}
