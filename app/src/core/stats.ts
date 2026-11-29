// Retention and attendance numbers for the Stats tab. Everything is worked out from attendance; nothing is stored.
import { NELSON } from './seed';
import { gone, type Computed } from './rules';
import type { Owner, Service } from './types';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const firstTimers = (c: Computed) => c.people.filter(p => p.kind === 'first' && !!p.firstVisit);

/**
 * Retention rate: of the first-timers who have had a chance to come back (there has been
 * a service since their first visit), how many came to at least one more.
 */
export function retention(c: Computed, owner?: Owner) {
  const last = c.svcs[c.svcs.length - 1];
  const hadChance = firstTimers(c).filter(p => last && p.firstVisit! < last.date && (!owner || p.owner === owner));
  const back = hadChance.filter(p => p.visits.length > 1);
  return { rate: pct(back.length, hadChance.length), back: back.length, of: hadChance.length };
}

/** Still coming: first-timers seen in the last 3 weeks, out of all first-timers (leaving out those moved to other cells). */
export function stillComing(c: Computed) {
  const all = firstTimers(c).filter(p => !p.moved);
  const recent = all.filter(p => !gone(p) && p.since != null && p.since < 21);
  return { rate: pct(recent.length, all.length), n: recent.length, of: all.length };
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
  return c.people.filter(p => p.kind !== 'leader' && p.id !== NELSON && !gone(p) && !p.helper && !(p.helperId && helpers.has(p.helperId)));
}

/** People moved to other cells, by cell. */
export function sentOut(c: Computed) {
  const moved = c.people.filter(p => p.moved && p.kind !== 'leader');
  const byCell = new Map<string, number>();
  moved.forEach(p => byCell.set(p.moved!.cell || 'Cell not picked yet', (byCell.get(p.moved!.cell || 'Cell not picked yet') || 0) + 1));
  return { total: moved.length, byCell: [...byCell.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}
