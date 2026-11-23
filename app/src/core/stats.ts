// Retention and attendance numbers for the Stats tab. Everything is worked out from attendance; nothing is stored.
import { addDays, weekStart } from './dates';
import { NELSON } from './seed';
import type { Computed } from './rules';
import type { PersonView, Service } from './types';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const firstTimers = (c: Computed) => c.people.filter(p => p.kind === 'first' && !!p.firstVisit);

/**
 * Retention rate: of the first-timers who have had a chance to come back (there has been
 * a service since their first visit), how many came to at least one more.
 */
export function retention(c: Computed) {
  const last = c.svcs[c.svcs.length - 1];
  const hadChance = firstTimers(c).filter(p => last && p.firstVisit! < last.date);
  const back = hadChance.filter(p => p.visits.length > 1);
  return { rate: pct(back.length, hadChance.length), back: back.length, of: hadChance.length };
}

/** Still coming: first-timers seen in the last 3 weeks, out of all first-timers. */
export function stillComing(c: Computed) {
  const all = firstTimers(c);
  const recent = all.filter(p => !p.left && p.since != null && p.since < 21);
  return { rate: pct(recent.length, all.length), n: recent.length, of: all.length };
}

export interface Cohort {
  week: string;
  size: number;
  /** For week 1, 2, 3… after their first: % of the group at any service that week; null if that week hasn't come or had no service. */
  cells: (number | null)[];
}

/** People grouped by the week of their first visit, and how many of them came back in each week after. */
export function cohorts(c: Computed, weeks = 6): Cohort[] {
  const thisWeek = weekStart(c.today);
  const byWeek = new Map<string, PersonView[]>();
  firstTimers(c).forEach(p => {
    const w = weekStart(p.firstVisit!);
    byWeek.set(w, [...(byWeek.get(w) || []), p]);
  });
  const svcsIn = (w: string) => c.svcs.filter(s => weekStart(s.date) === w);
  return [...byWeek.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([week, ppl]) => ({
    week, size: ppl.length,
    cells: Array.from({ length: weeks }, (_, i) => {
      const w = addDays(week, 7 * (i + 1));
      const held = svcsIn(w);
      if (w > thisWeek || !held.length) return null;
      return pct(ppl.filter(p => held.some(s => c.sets[s.id].has(p.id))).length, ppl.length);
    }),
  }));
}

/** The core group: members (not leaders) at 75% or more of the last 6 services. */
export function coreGroup(c: Computed, n = 6) {
  const recent = c.svcs.slice(-n);
  const people = c.people.filter(p => p.kind !== 'leader' && !p.left && recent.length &&
    recent.filter(s => c.sets[s.id].has(p.id)).length / recent.length >= 0.75);
  return { people, services: recent.length };
}

const avg = (l: Service[], c: Computed) => (l.length ? Math.round((l.reduce((a, s) => a + c.sets[s.id].size, 0) / l.length) * 10) / 10 : 0);

/** Average attendance at the last 4 services, against the 4 before. */
export function trend(c: Computed) {
  const now = c.svcs.slice(-4), before = c.svcs.slice(-8, -4);
  const a = avg(now, c), b = avg(before, c);
  return { now: a, before: before.length ? b : null, change: before.length ? Math.round((a - b) * 10) / 10 : null };
}

/** Members who should have a helper but don't yet (not leaders, helpers, Nelson, or people who stopped coming). */
export function withoutHelper(c: Computed) {
  const helpers = new Set(c.people.filter(p => p.helper).map(p => p.id));
  return c.people.filter(p => p.kind !== 'leader' && p.id !== NELSON && !p.left && !p.helper && !(p.helperId && helpers.has(p.helperId)));
}
