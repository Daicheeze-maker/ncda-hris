import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDB } from '../services/store';
import { recordSignIn, setActor } from '../services/api';
import type { Employee } from './types';

const KEY = 'ncda-hris-session';
const IDLE_MS = 30 * 60 * 1000; // sign out after 30 minutes without activity

interface Session { user: Employee | null; signIn: (employeeId: string) => void; signOut: (reason?: string) => void; notice: string | null; }
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const db = useDB();
  const [userId, setUserId] = useState<string | null>(() => {
    // Development only: ?as=<employee id> signs in a sample account, for screenshots of each role.
    // Not present in production builds (import.meta.env.DEV is false there).
    if (import.meta.env.DEV) {
      const as = new URLSearchParams(window.location.search).get('as');
      if (as) { try { sessionStorage.setItem(KEY, as); } catch { /* ignore */ } return as; }
    }
    try { return sessionStorage.getItem(KEY); } catch { return null; }
  });
  const [notice, setNotice] = useState<string | null>(null);
  const user = useMemo(() => {
    const e = db.employees.find((x) => x.id === userId) ?? null;
    const acc = db.accounts.find((a) => a.employeeId === userId);
    return e && e.active && acc?.active ? e : null;
  }, [db, userId]);
  setActor(user?.id ?? null);

  const signOut = (reason?: string) => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } setUserId(null); setNotice(reason ?? null); };
  const signIn = (id: string) => { try { sessionStorage.setItem(KEY, id); } catch { /* ignore */ } setActor(id); recordSignIn(id); setNotice(null); setUserId(id); };

  useEffect(() => {
    if (!user) return;
    let timer = window.setTimeout(() => signOut('You were signed out after 30 minutes without activity.'), IDLE_MS);
    const reset = () => { window.clearTimeout(timer); timer = window.setTimeout(() => signOut('You were signed out after 30 minutes without activity.'), IDLE_MS); };
    const evs = ['pointerdown', 'keydown'];
    evs.forEach((e) => window.addEventListener(e, reset));
    return () => { window.clearTimeout(timer); evs.forEach((e) => window.removeEventListener(e, reset)); };
  }, [user?.id]);

  return <Ctx.Provider value={{ user, signIn, signOut, notice }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider missing');
  return s;
}

/** The signed-in user; only call inside protected routes. */
export function useMe(): Employee {
  const { user } = useSession();
  if (!user) throw new Error('Not signed in');
  return user;
}
