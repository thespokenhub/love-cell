// Pure updates: each takes the saved Data and returns a new copy.
import { addDays, weekStart } from './dates';
import type { Data, LcExtra, Meeting, MgsExtra, Owner, Person, Slot, Task } from './types';

const newId = (prefix: string) => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Adds the slot to the recorded services if it isn't there yet. */
function withSvc(S: Data, slot: Slot): Data {
  const services = S.services.some(s => s.id === slot.id)
    ? S.services
    : [...S.services, { id: slot.id, type: slot.type, date: slot.date }];
  return { ...S, services, att: { ...S.att, [slot.id]: S.att[slot.id] || [] } };
}

export function toggleAttendance(S: Data, slot: Slot, pid: string): Data {
  const T = withSvc(S, slot);
  const l = T.att[slot.id];
  return { ...T, att: { ...T.att, [slot.id]: l.includes(pid) ? l.filter(x => x !== pid) : [...l, pid] } };
}

export function addPerson(S: Data, name: string, owner: Owner, old: boolean, slot: Slot | null): { data: Data; person: Person } {
  const person: Person = { id: newId('p'), name: name.trim(), owner, kind: old ? 'old' : 'first' };
  let T: Data = { ...S, people: [...S.people, person] };
  if (slot) {
    T = withSvc(T, slot);
    T = { ...T, att: { ...T.att, [slot.id]: [...T.att[slot.id], person.id] } };
  }
  return { data: T, person };
}

export const patchPerson = (S: Data, pid: string, patch: Partial<Person>): Data => ({
  ...S,
  people: S.people.map(p => (p.id === pid ? { ...p, ...patch } : p)),
});

const flip = (l: string[], id: string) => (l.includes(id) ? l.filter(x => x !== id) : [...l, id]);

export function tick(S: Data, task: Task, pid: string, today: string): Data {
  const care = { ...(S.care || {}) };
  if (task === 'plan') care.plan = flip(care.plan || [], pid);
  else {
    const week = weekStart(today);
    const m = { ...(care[task] || {}) };
    m[week] = flip(m[week] || [], pid);
    care[task] = m;
  }
  return { ...S, care };
}

export function newMeeting(S: Data, date: string): { data: Data; id: string } {
  const id = newId('sm');
  return { data: { ...S, meetings: [...(S.meetings || []), { id, date, present: [] }] }, id };
}

const patchMeeting = (S: Data, id: string, fn: (m: Meeting) => Meeting): Data => ({
  ...S,
  meetings: (S.meetings || []).map(m => (m.id === id ? fn(m) : m)),
});

export const toggleMeeting = (S: Data, id: string, pid: string) =>
  patchMeeting(S, id, m => ({ ...m, present: flip(m.present, pid) }));
export const shiftMeeting = (S: Data, id: string, n: number) =>
  patchMeeting(S, id, m => ({ ...m, date: addDays(m.date, n) }));
export const deleteMeeting = (S: Data, id: string): Data => ({
  ...S,
  meetings: (S.meetings || []).filter(m => m.id !== id),
});

/** Saves the typed-in MGS report figures on the service (recording the service if it's the next one). */
export function setMgs(S: Data, slot: Slot, patch: MgsExtra): Data {
  const T = withSvc(S, slot);
  return { ...T, services: T.services.map(s => (s.id === slot.id ? { ...s, mgs: { ...s.mgs, ...patch } } : s)) };
}

/** Saves the typed-in LC Live cell report figures on the service. */
export function setLc(S: Data, slot: Slot, patch: LcExtra): Data {
  const T = withSvc(S, slot);
  return { ...T, services: T.services.map(s => (s.id === slot.id ? { ...s, lc: { ...s.lc, ...patch } } : s)) };
}

/**
 * Moves people to another cell (or changes which cell). They stop being helpers, and the cell
 * name is saved so it can be picked next time. Pass cell null to keep it unpicked.
 */
export function moveToCell(S: Data, ids: string[], cell: string | null, date: string): Data {
  const name = cell?.trim() || null;
  const cells = name && !(S.cells || []).some(x => x.toLowerCase() === name.toLowerCase()) ? [...(S.cells || []), name] : S.cells;
  return {
    ...S,
    ...(cells ? { cells } : {}),
    people: S.people.map(p => (ids.includes(p.id) ? { ...p, moved: { cell: name, date: p.moved?.date || date }, helper: false } : p)),
  };
}

export const undoMove = (S: Data, id: string): Data => ({ ...S, people: S.people.map(p => (p.id === id ? { ...p, moved: null } : p)) });

/**
 * Removes services dated after today that nobody was marked at and that have no report figures.
 * They only appear by accident (opening the next service early), and one would make the app think it's already that day.
 */
export function dropEmptyFuture(S: Data, today: string): Data {
  const drop = S.services.filter(s => s.date > today && !(S.att[s.id] || []).length && !s.mgs && !s.lc).map(s => s.id);
  if (!drop.length) return S;
  const att = { ...S.att };
  drop.forEach(id => delete att[id]);
  return { ...S, services: S.services.filter(s => !drop.includes(s.id)), att };
}
