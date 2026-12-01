import { addDays, days, fmt, fmtSlashLong, wd, weekStart } from './dates';
import { ELLA, FRED, NELSON } from './seed';
import type { Data, LcExtra, Person, PersonView, Service, Slot, SvcType, Task } from './types';

export const SVC_NAME: Record<SvcType, string> = { MGS: 'MGS', LC: 'LC Live' };

/** No longer with Love Cell week to week: stopped coming, or moved to another cell. */
export const gone = (p: Person) => !!(p.left || p.moved);

const WINDOW_DAYS = 56; // first 2 months = 8 weeks
const FLAG_DAYS = 21; // not seen for 3+ weeks
const PRAY_WITH_DAYS = 45; // 1½ months

export interface Computed {
  svcs: Service[];
  /** max(real today, latest recorded service) */
  today: string;
  people: PersonView[];
  sets: Record<string, Set<string>>;
  byId: Record<string, PersonView>;
}

export function compute(S: Data, todayIn: string): Computed {
  const svcs = [...S.services].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const lastDate = svcs.length ? svcs[svcs.length - 1].date : todayIn;
  const today = todayIn > lastDate ? todayIn : lastDate;
  const sets: Record<string, Set<string>> = {};
  svcs.forEach(s => (sets[s.id] = new Set(S.att[s.id] || [])));

  const people = S.people.map((p): PersonView => {
    const visits = svcs.filter(s => sets[s.id].has(p.id));
    const fv = visits.length ? visits[0].date : null;
    const ls = visits.length ? visits[visits.length - 1].date : null;
    const r: PersonView = {
      ...p, visits, firstVisit: fv, firstSvc: visits[0] || null, lastSeen: ls,
      since: ls ? days(ls, today) : null, key: 'none', label: 'Not seen yet', helper: false, flagged: false, lookedAfterBy: null,
    };
    if (p.kind === 'leader') { r.key = 'leader'; r.label = p.role || 'Leader'; }
    else if (p.kind === 'old') { r.key = 'old'; r.label = 'Old member'; }
    else if (fv) {
      const end = addDays(fv, WINDOW_DAYS);
      const win = svcs.filter(s => s.date >= fv && s.date < end);
      r.held = win.length;
      r.attended = win.filter(s => sets[s.id].has(p.id)).length;
      if (today < end) {
        r.week = Math.min(8, Math.floor(days(fv, today) / 7) + 1);
        r.key = 'new';
        r.label = `New · week ${r.week} of 8`;
      } else {
        const pct = r.attended / r.held;
        r.key = pct >= 0.75 ? 'regular' : pct >= 0.4 ? 'onoff' : 'followup';
        r.label = STATUS_LABEL[r.key];
      }
    }
    if (p.moved && p.kind !== 'leader') { r.key = 'moved'; r.label = p.moved.cell ? `Moved to ${p.moved.cell}` : 'Moved to another cell'; }
    else if (p.left && p.kind !== 'leader') { r.key = 'left'; r.label = 'Stopped coming'; }
    else if (p.occasional && p.kind !== 'leader') { r.key = 'occasional'; r.label = 'Comes now and then'; }
    // Ella is a shepherd, so she looks after people too, alongside the helpers.
    r.helper = p.id === ELLA || (!!p.helper && !gone(p) && p.kind !== 'leader');
    r.flagged = p.id !== NELSON && !gone(p) && !p.occasional && !!ls && (r.since ?? 0) >= FLAG_DAYS;
    return r;
  });
  const helpers = new Set(people.filter(p => p.helper).map(p => p.id));
  people.forEach(p => {
    if (p.kind === 'leader' || p.helper || p.helperId === '') return;
    p.lookedAfterBy = p.helperId && helpers.has(p.helperId) ? p.helperId : p.owner === 'Ella' ? ELLA : null;
  });
  const byId: Record<string, PersonView> = {};
  people.forEach(p => (byId[p.id] = p));
  return { svcs, today, people, sets, byId };
}

const STATUS_LABEL: Record<string, string> = {
  regular: 'Coming regularly',
  onoff: 'On and off',
  followup: 'Needs a follow-up',
};

/** The next Sunday (MGS) or Wednesday (LC Live) after the latest recorded service. */
export function nextSlot(svcs: Service[], today: string): Slot {
  let d = svcs.length ? addDays(svcs[svcs.length - 1].date, 1) : today;
  while (wd(d) !== 0 && wd(d) !== 3) d = addDays(d, 1);
  const type: SvcType = wd(d) === 0 ? 'MGS' : 'LC';
  return { id: (type === 'MGS' ? 'M' : 'L') + d.replace(/-/g, ''), type, date: d, isNew: true };
}

/** Who was missing from a service: everyone who was already part of the cell by then and hadn't stopped coming. */
export function absentFrom(S: Data, slot: Service): Person[] {
  const set = new Set(S.att[slot.id] || []);
  const cameBefore = (id: string) => S.services.some(s => s.date < slot.date && (S.att[s.id] || []).includes(id));
  return S.people.filter(p => !set.has(p.id) && (p.kind === 'leader' ||
    ((!p.left || p.left > slot.date) && (!p.moved || p.moved.date > slot.date) && !p.occasional && cameBefore(p.id))));
}

/** Ella first, then Nelson's people, then Ella's people, in the order they were added. */
const listOrder = (people: Person[]) => [
  ...people.filter(p => p.id === ELLA),
  ...people.filter(p => p.owner === 'Nelson'),
  ...people.filter(p => p.owner === 'Ella'),
];
const numbered = (people: Person[]) => listOrder(people).map((p, i) => `${i + 1}. ${p.name}`);

/** The attendance list, in the numbered style used in the Oasis WhatsApp group. */
export function reportText(S: Data, slot: Service, withAbsent = false): { text: string; count: number; absent: number } {
  const set = new Set(S.att[slot.id] || []);
  const here = S.people.filter(p => set.has(p.id));
  const L = [
    '*OASIS BACENTA ATTENDANCE*',
    '',
    `${slot.type === 'MGS' ? '🔥 *MGS*' : '💻 *LC LIVE*'} - ${fmtSlashLong(slot.date)}`,
    '',
  ];
  if (set.has(FRED)) L.push('*SS - Fred Adzah*', '');
  if (set.has(NELSON)) L.push('CS - Nelson Ansah');
  L.push(...numbered(here));
  const absent = absentFrom(S, slot);
  if (withAbsent && absent.length) {
    const named = absent.map(p => (p.id === FRED ? { ...p, name: 'Fred Adzah (SS)' } : p.id === NELSON ? { ...p, name: 'Nelson Ansah (CS)' } : p));
    L.push('', `*ABSENT (${absent.length})*`, ...named.filter(p => p.kind === 'leader' && p.id !== ELLA).map(p => '- ' + p.name),
      ...numbered(named.filter(p => p.kind !== 'leader' || p.id === ELLA)));
  }
  return { text: L.join('\n'), count: set.size, absent: absent.length };
}

export interface MgsCounts { shepherds: number; members: number; firstTimers: number; pastors: number; teens: number; total: number; bused?: number; own?: number }

/** The numbers for the Mega Gathering Service report. Pastors and teens aren't in the app, so they're typed in and added to the total. */
export function mgsCounts(S: Data, slot: Service): MgsCounts {
  const set = new Set(S.att[slot.id] || []);
  const here = S.people.filter(p => set.has(p.id));
  const firstVisit = (id: string) => S.services.filter(s => (S.att[s.id] || []).includes(id)).map(s => s.date).sort()[0];
  const shepherds = here.filter(p => p.kind === 'leader').length;
  const firstTimers = here.filter(p => p.kind === 'first' && firstVisit(p.id) === slot.date).length;
  const members = here.length - shepherds - firstTimers;
  const x = slot.mgs || {};
  const pastors = x.pastors || 0, teens = x.teens || 0;
  const total = pastors + shepherds + members + firstTimers + teens;
  return { shepherds, members, firstTimers, pastors, teens, total, bused: x.bused, own: x.bused != null ? Math.max(0, total - x.bused) : undefined };
}

export function mgsReportText(S: Data, slot: Service): string {
  const n = mgsCounts(S, slot);
  const x = slot.mgs || {};
  const v = (k?: number) => (k == null ? '' : String(k));
  return [
    '*OASIS*',
    'MEGA GATHERING SERVICE REPORT',
    `DATE: ${fmtSlashLong(slot.date)}`,
    `MC: ${x.mc || ''}`,
    '',
    '*JOINT SERVICE*',
    `PASTORS - ${n.pastors}`,
    `SHEPHERDS - ${n.shepherds}`,
    `MEMBERS - ${n.members}`,
    `FIRST TIMERS - ${n.firstTimers}`,
    `TEENS - ${n.teens}`,
    '',
    `TOTAL ATTENDANCE - ${n.total}`,
    '',
    '',
    'ORGANIZED BUSING/GATHERING REPORT',
    `Num. OF PEOPLE BUSED TO SERVICE - ${v(n.bused)}`,
    `Num. THAT CAME ON THEIR OWN - ${v(n.own)}`,
    `Num. OF ORGANIZED BUSES - ${v(x.buses)}`,
    `TOTAL COST OF BUSING - ${x.cost || ''}`,
  ].join('\n');
}

export const dispName = (p: Person) => (p.id === ELLA ? 'Emmanuella Lithur (Ella)' : p.name);

/** Date "Pray with them" opens, or null if it's open already for this kind of person. */
export const readyOn = (p: PersonView) =>
  p.kind === 'old' || !p.firstVisit ? null : addDays(p.firstVisit, PRAY_WITH_DAYS);
export const prayWithReady = (p: PersonView, today: string) =>
  p.kind === 'old' || (!!p.firstVisit && today >= addDays(p.firstVisit, PRAY_WITH_DAYS));

/** Who has a task done this week (plan is a single on/off, not weekly). */
export function doneSet(S: Data, task: Task, today: string): Set<string> {
  const care = S.care || {};
  if (task === 'plan') return new Set(care.plan || []);
  return new Set((care[task] || {})[weekStart(today)] || []);
}

export const TASKS: { k: Task; label: string; short: string; hint: string }[] = [
  { k: 'pray', label: 'Pray for them', short: 'Pray for', hint: 'Every week, for everyone' },
  { k: 'audio', label: 'Send an audio message', short: 'Audio', hint: 'Every week, for everyone' },
  { k: 'prayWith', label: 'Pray with them', short: 'Pray with', hint: 'Starts 1½ months after their first visit' },
  { k: 'plan', label: 'Read a Bible plan together', short: 'Bible plan', hint: 'Tick who is reading a plan with you' },
];

/** The people at Shepherds' meetings: Ella plus all helpers. */
export const meetingPeople = (people: PersonView[]) => people.filter(p => p.id === ELLA || p.helper);

export interface FollowGroup {
  key: 'missed' | 'once' | 'gone' | 'now' | 'moved';
  title: string;
  /** The rule, in plain words. */
  rule: string;
  people: { p: PersonView; reason: string }[];
}

/**
 * Who to reach out to this week, most urgent first. Each person is listed once.
 * - missed: came to the service before last, but not the last one
 * - once: came once, at least a week ago, and hasn't been back
 * - gone: not seen for 3+ weeks
 * - now: people who come now and then, not seen for 4+ weeks (a gentle check-in)
 * - moved: people moved to other cells, once a month (a check-in ticked as reached resets the month)
 * Leaders and people who stopped coming are left out.
 */
export function followUp(c: Computed, S?: Data): FollowGroup[] {
  const { svcs, sets, today } = c;
  const members = c.people.filter(p => p.kind !== 'leader' && !gone(p) && !p.occasional);
  const used = new Set<string>();
  const take = (l: { p: PersonView; reason: string }[]) => l.filter(x => !used.has(x.p.id) && used.add(x.p.id));
  const svcLabel = (s: Service) => `${SVC_NAME[s.type]} ${fmt(s.date)}`;
  const groups: FollowGroup[] = [];

  const [a, b] = svcs.slice(-2);
  if (a && b) {
    groups.push({
      key: 'missed', title: 'Missed the last service',
      rule: `Came to ${svcLabel(a)} but not ${svcLabel(b)}.`,
      people: take(members.filter(p => sets[a.id].has(p.id) && !sets[b.id].has(p.id))
        .map(p => ({ p, reason: `Came ${svcLabel(a)}` }))),
    });
  }
  groups.push({
    key: 'once', title: 'Came once, not back yet',
    rule: 'First-timers who came once, a week or more ago.',
    people: take(members.filter(p => p.kind === 'first' && p.visits.length === 1 && days(p.firstVisit!, today) >= 7 && !p.flagged)
      .map(p => ({ p, reason: `Came once, ${svcLabel(p.firstSvc!)}` }))),
  });
  groups.push({
    key: 'gone', title: 'Not seen for 3+ weeks',
    rule: 'Not marked at any service for 21 days or more.',
    people: take(members.filter(p => p.flagged).sort((x, y) => (y.since || 0) - (x.since || 0))
      .map(p => ({ p, reason: `Last seen ${fmt(p.lastSeen!)} · ${Math.floor(p.since! / 7)} weeks ago` }))),
  });
  groups.push({
    key: 'now', title: 'Comes now and then',
    rule: 'Not seen for 4 weeks or more. A gentle check-in.',
    people: take(c.people.filter(p => p.kind !== 'leader' && !gone(p) && p.occasional && (p.since == null || p.since >= 28))
      .map(p => ({ p, reason: p.lastSeen ? `Last seen ${fmt(p.lastSeen)}` : 'Not seen yet' }))),
  });
  // Moved people: due a month after the move, then a month after each check-in. Kept on the list the week they're ticked.
  const reach = S?.care?.reach || {};
  const week = weekStart(today);
  const lastCheck = (id: string) => Object.keys(reach).filter(w => reach[w].includes(id)).sort().pop() || null;
  groups.push({
    key: 'moved', title: 'Moved to other cells',
    rule: 'A monthly check-in. Their new cell looks after them now.',
    people: take(c.people.filter(p => p.kind !== 'leader' && p.moved && !p.left).filter(p => {
      const last = lastCheck(p.id);
      if (last === week) return true;
      return days(last && last > p.moved!.date ? last : p.moved!.date, today) >= 28;
    }).map(p => {
      const last = lastCheck(p.id);
      const where = p.moved!.cell || 'another cell';
      return { p, reason: last && last > p.moved!.date ? `${where} · last check-in week of ${fmt(last)}` : `${where} · moved ${fmt(p.moved!.date)}` };
    })),
  });
  return groups;
}

/** The LC Live figures for one service. Venue, times and offering carry over from the last LC Live that had them. */
export function lcExtra(S: Data, slot: Service): LcExtra {
  const prev = [...S.services].filter(s => s.type === 'LC' && s.date < slot.date && s.lc).sort((a, b) => (a.date < b.date ? -1 : 1)).pop()?.lc || {};
  const own = S.services.find(s => s.id === slot.id)?.lc || slot.lc || {};
  return { venue: prev.venue, start: prev.start, end: prev.end, offering: prev.offering, ...own };
}

export interface LcCounts { pastors: number; ss: number; cs: number; shepherds: number; members: number; firstTimers: number; total: number }

export function lcCounts(S: Data, slot: Service): LcCounts {
  const set = new Set(S.att[slot.id] || []);
  const here = S.people.filter(p => set.has(p.id));
  const firstVisit = (id: string) => S.services.filter(s => (S.att[s.id] || []).includes(id)).map(s => s.date).sort()[0];
  const ss = set.has(FRED) ? 1 : 0, cs = set.has(NELSON) ? 1 : 0;
  const shepherds = here.filter(p => p.kind === 'leader' && p.id !== FRED && p.id !== NELSON).length;
  const firstTimers = here.filter(p => p.kind === 'first' && firstVisit(p.id) === slot.date).length;
  const members = here.length - ss - cs - shepherds - firstTimers;
  const pastors = lcExtra(S, slot).pastors || 0;
  return { pastors, ss, cs, shepherds, members, firstTimers, total: pastors + here.length };
}

/** The cell report sent after LC Live, in the format the church uses. */
export function lcReportText(S: Data, slot: Service): string {
  const x = lcExtra(S, slot);
  const n = lcCounts(S, slot);
  const v = (k?: number) => (k == null ? '0' : String(k));
  const time = x.start || x.end ? `${x.start || ''} to ${x.end || ''}` : '';
  return [
    '*Name of cell:* Love Cell',
    `*Name of MC:* ${x.mc || ''}`,
    '*Name of cell shepherd:* Nelson Ansah',
    `*Venue cell meeting was held:* ${x.venue || ''}`,
    '',
    'Starting and closing time:',
    time,
    '',
    `*Attendance*: ${n.total}`,
    `1. Pastors: ${n.pastors}`,
    `2. Senior Shepherd: ${n.ss}`,
    `3. Cell Shepherd: ${n.cs}`,
    `4. Shepherds: ${n.shepherds}`,
    `5. Members: ${n.members}`,
    `6. First timers: ${n.firstTimers}`,
    '',
    `*Offering:* ${x.offering || ''}`,
    `1. Midweek offering: ${x.midweek || ''}`,
    `2. Bus offering: ${x.bus || ''}`,
    '',
    '*Message:*',
    `* Preacher: ${x.preacher || ''}`,
    `* Message title: ${x.title || ''}`,
    `* Communion?: ${x.communion ? 'Yes' : 'No'}`,
    '',
    ' *Soul winning report* ',
    `* Altar Call: ${v(x.altar)}`,
    `* Cell Evangelism: ${v(x.evangelism)}`,
    '',
    `*Spectacular events*: ${x.events || 'N/A'}`,
  ].join('\n');
}
