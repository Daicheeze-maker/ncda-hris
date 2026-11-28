// Centralized client-side store. In production this is replaced by the backend; the UI only
// talks to services/api.ts, so swapping the store for HTTP calls does not touch the pages.
import { useSyncExternalStore } from 'react';
import type { DB } from '../lib/types';
import { buildSeed, DB_VERSION } from '../data/seed';

const KEY = 'ncda-hris-sample-db';
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as DB;
      if (db.version === DB_VERSION) return db;
    }
  } catch { /* storage unavailable: start from the sample data */ }
  return clone(buildSeed());
}

let db: DB = load();
const listeners = new Set<() => void>();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignore quota or privacy mode */ }
}

export function getDB(): DB { return db; }

/** Apply a change immutably and notify subscribers. */
export function commit(mutator: (draft: DB) => void) {
  const next = clone(db);
  mutator(next);
  db = next;
  persist();
  listeners.forEach((l) => l());
}

/** Put back an earlier state (used by Undo after a bulk action). */
export function restoreDB(snapshot: DB) {
  db = snapshot;
  persist();
  listeners.forEach((l) => l());
}

export function resetSampleData() {
  db = clone(buildSeed());
  persist();
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
/** Returns the whole (immutable) database; derive views with useMemo in the page. */
export function useDB(): DB {
  return useSyncExternalStore(subscribe, () => db);
}
