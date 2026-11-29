import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { localToday } from './core/dates';
import { compute, nextSlot, type Computed } from './core/rules';
import { seed } from './core/seed';
import { applyUpdates } from './core/updates';
import { dropEmptyFuture } from './core/actions';
import type { Data, Owner, Slot, Task } from './core/types';

const KEY = 'lovecell-data-v1';

function load(): Data {
  try {
    const S = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (S && S.people && S.services && S.att) return saved(dropEmptyFuture(applyUpdates(S), pretendToday()));
  } catch { /* fall through to seed */ }
  return saved(applyUpdates(seed()));
}

function saved(S: Data): Data {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ }
  return S;
}

export type Tab = 'home' | 'mark' | 'follow' | 'people' | 'stats';
export type PeopleFilter = 'all' | 'missing' | 'back' | 'once' | 'new' | 'regular' | 'onoff' | 'followup' | 'none' | 'old' | 'leaders' | 'occasional' | 'moved' | 'left';
export type OwnerFilter = 'all' | Owner;

export interface UI {
  tab: Tab;
  svcId: string | null;
  mf: OwnerFilter;
  q: string;
  pf: PeopleFilter;
  po: OwnerFilter;
  pq: string;
  pv: 'people' | 'byhelper' | 'helpers';
  /** Follow up tab: who to reach, or the weekly care ticks. */
  fv: 'reach' | 'care';
  /** Stats tab section. */
  sv: 'numbers' | 'helpers';
  careTask: Task;
  co: OwnerFilter;
  ftMode: 'week' | 'service';
  personId: string | null;
  reportId: string | null;
  sheet: 'assign' | 'pick' | 'meeting' | 'move' | null;
  /** Who the Move sheet is for; empty means pick people in the sheet. */
  moveIds: string[];
  assignFor: string | null;
  meetingId: string | null;
  /** null = closed; otherwise the service chosen up front (undefined = default). */
  add: { svcId?: string } | null;
  feedback: boolean;
  /** Home's people-at-each-service chart: split by new vs returning, or by whose people. */
  svcMode: 'back' | 'owner';
}

const initialUI: UI = {
  tab: 'home', svcId: null, mf: 'all', q: '', pf: 'all', po: 'all', pq: '', pv: 'people', fv: 'reach', sv: 'numbers', careTask: 'pray',
  co: 'all', ftMode: 'week', personId: null, reportId: null, sheet: null, assignFor: null, moveIds: [], meetingId: null, add: null, feedback: false, svcMode: 'back',
};

interface Store {
  data: Data;
  c: Computed;
  today: string;
  next: Slot;
  /** False until the day of the next service: it can be seen, but not marked. */
  nextOpen: boolean;
  /** Recorded services, plus the next one once its day has come. */
  slots: Slot[];
  ui: UI;
  set: (patch: Partial<UI>) => void;
  commit: (data: Data) => void;
  go: (tab: Tab | 'care', extra?: Partial<UI>) => void;
  toast: string | null;
  flash: (msg: string) => void;
  scrollRef: RefObject<HTMLDivElement>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

/** "?today=2026-12-13" lets you try later dates against the same data. */
const pretendToday = () => {
  const t = new URLSearchParams(location.search).get('today');
  return t && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : localToday();
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(load);
  const [ui, setUi] = useState<UI>(initialUI);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number>();
  const scrollRef = useRef<HTMLDivElement>(null);

  const commit = useCallback((d: Data) => {
    setData(d);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked */ }
  }, []);
  const set = useCallback((patch: Partial<UI>) => setUi(u => ({ ...u, ...patch })), []);
  const go = useCallback((tab: Tab | 'care', extra?: Partial<UI>) => {
    // Care lives inside the Follow up tab.
    const where: Partial<UI> = tab === 'care' ? { tab: 'follow', fv: 'care' } : tab === 'follow' ? { tab, fv: 'reach' } : { tab };
    setUi(u => ({ ...u, ...where, personId: null, ...extra }));
    scrollRef.current?.scrollTo(0, 0);
  }, []);
  const flash = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const value = useMemo(() => {
    const realToday = pretendToday();
    const c = compute(data, realToday);
    const next = nextSlot(c.svcs, c.today);
    const nextOpen = next.date <= realToday;
    return { data, c, today: c.today, next, nextOpen, slots: nextOpen ? [...c.svcs, next] : c.svcs, ui, set, commit, go, toast, flash, scrollRef };
  }, [data, ui, toast, set, commit, go, flash]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The service picked in Attendance; otherwise the next one if its day has come, or else the latest one. */
export const useCurrentSlot = () => {
  const { slots, next, ui } = useStore();
  return slots.find(s => s.id === ui.svcId) || slots[slots.length - 1] || next;
};
