import { describe, expect, it } from 'vitest';
import { weekStart } from './dates';
import { addPerson, dropEmptyFuture, moveToCell, tick, toggleAttendance, undoMove } from './actions';
import { compute, followUp, lcReportText, mgsReportText, nextSlot, reportText } from './rules';
import { retention, sentOut, stillComing, trend, withoutHelper } from './stats';
import { applyUpdates } from './updates';
import { seed } from './seed';

const TODAY = '2026-10-23';

describe('seed data', () => {
  const S = seed();
  const c = compute(S, TODAY);
  const firsts = c.people.filter(p => p.kind === 'first' && p.firstVisit);

  it('has 47 people', () => expect(S.people).toHaveLength(47));

  it('matches the expected totals per service', () => {
    expect(Object.fromEntries(c.svcs.map(s => [s.id, c.sets[s.id].size]))).toEqual({ M11: 17, L14: 25, M18: 28, L21: 15 });
  });

  it('counts 40 first-timers: 26 Nelson, 14 Ella', () => {
    expect(firsts).toHaveLength(40);
    expect(firsts.filter(p => p.owner === 'Nelson')).toHaveLength(26);
    expect(firsts.filter(p => p.owner === 'Ella')).toHaveLength(14);
  });

  it('has 17 who came back', () => expect(firsts.filter(p => p.visits.length > 1)).toHaveLength(17));

  it('counts first-timers per week as people', () => {
    const by = (w: string) => firsts.filter(p => weekStart(p.firstVisit!) === w).length;
    expect(by('2026-10-11')).toBe(26);
    expect(by('2026-10-18')).toBe(14);
  });

  it('puts Vickybel with Ella', () => expect(S.people.find(p => p.name === 'Vickybel')!.owner).toBe('Ella'));

  it('shows new people in their week', () => {
    const kezia = c.people.find(p => p.name === 'Kezia')!;
    expect(kezia.label).toBe('New · week 2 of 8');
    expect([kezia.attended, kezia.held]).toEqual([3, 4]);
  });

  it('flags nobody yet', () => expect(c.people.filter(p => p.flagged)).toHaveLength(0));
});

describe('later dates', () => {
  it('flags people not seen for 3+ weeks', () => {
    const c = compute(seed(), '2026-11-01');
    const derrick = c.people.find(p => p.name === 'Derrick')!;
    expect(derrick.flagged).toBe(true);
    expect(c.people.find(p => p.name === 'Nelson Ansah')!.flagged).toBe(false);
  });

  it('gives after-8-weeks statuses', () => {
    const c = compute(seed(), '2026-12-13');
    expect(c.people.find(p => p.name === 'Benedicta')!.label).toBe('Coming regularly');
    expect(c.people.find(p => p.name === 'Kezia')!.label).toBe('Coming regularly');
    expect(c.people.find(p => p.name === 'Collins')!.label).toBe('Coming regularly');
    expect(c.people.find(p => p.name === 'Hannah')!.label).toBe('On and off');
    expect(c.people.find(p => p.name === 'Derrick')!.label).toBe('Needs a follow-up');
  });
});

describe('report', () => {
  it('writes the numbered list for LC Live 21 Oct', () => {
    const S = seed();
    const r = reportText(S, S.services[3]);
    const lines = r.text.split('\n');
    expect(lines.slice(0, 8)).toEqual([
      '*OASIS BACENTA ATTENDANCE*', '', '💻 *LC LIVE* - 21/10/2026', '', '*SS - Fred Adzah*', '', 'CS - Nelson Ansah', '1. Emmanuella Lithur',
    ]);
    expect(lines[8]).toBe('2. Josephine');
    expect(lines.at(-1)).toBe('13. Arnold');
    expect(r.count).toBe(15);
  });
});

describe('absent list', () => {
  it('lists who was missing, leaving out people who had not come yet', () => {
    const S = seed();
    const r = reportText(S, S.services[3], true);
    const lines = r.text.split('\n');
    const i = lines.indexOf('*ABSENT (32)*');
    expect(i).toBeGreaterThan(0);
    const absent = lines.slice(i + 1);
    expect(absent[0]).toBe('1. Kezia');
    expect(absent).toContain('22. Theresa');
    expect(absent.join('\n')).not.toMatch(/Joy|Arnold/); // both came for the first time at this service
    expect(r.absent).toBe(32);
  });

  it('counts only Ella absent at the very first service', () => {
    const S = seed();
    expect(reportText(S, S.services[0], true).absent).toBe(1);
  });

  it('leaves the report as it was unless asked', () => {
    const S = seed();
    expect(reportText(S, S.services[3]).text).not.toContain('ABSENT');
  });
});

describe('update 1: full names and November', () => {
  const S = applyUpdates(seed());
  const at = (date: string) => S.att[S.services.find(s => s.date === date)!.id];
  const named = (n: string) => S.people.filter(p => p.name === n);

  it('runs once', () => {
    expect(S.v).toBe(6);
    expect(applyUpdates(S)).toBe(S);
  });

  it('matches the November reports (plus Fred and Nelson)', () => {
    expect(at('2026-11-01')).toHaveLength(24);
    expect(at('2026-11-04')).toHaveLength(20);
    expect(at('2026-11-08')).toHaveLength(25);
    expect(at('2026-11-11')).toHaveLength(15);
    expect(at('2026-11-15')).toHaveLength(24);
  });

  it('keeps the October totals (L14 is 24 once the two Josephines are one person; M11 is 18 with Sarah)', () => {
    expect(['M11', 'L14', 'M18', 'L21'].map(id => S.att[id].length)).toEqual([18, 24, 28, 15]);
  });

  it('gives full names without making copies', () => {
    expect(named('Deborah Amoakoah')).toHaveLength(1);
    expect(named('Debbie')).toHaveLength(0);
    expect(named('Abigail Ewusie')).toHaveLength(1);
    expect(named('Vivian Tetteh')).toHaveLength(1);
    expect(named('Gloria Vieira')[0].kind).toBe('old');
    expect(named('Linda Ansomah')[0].owner).toBe('Ella');
    expect(named('Judith Fafali')).toHaveLength(1);
    expect(named('Judith Sowada')).toHaveLength(1);
  });

  it('marks the helpers and who they look after', () => {
    const helpers = S.people.filter(p => p.helper).map(p => p.name);
    expect(helpers).toHaveLength(11); // 12, less Gloria Ayoola who moved to another cell (update 6)
    expect(helpers).toContain('Benedicta Dorvi');
    expect(named('Benedicta Dorvi')[0].kind).toBe('first');
    expect(named('Courage')[0].helperId).toBe(named('Lois Larbi')[0].id);
    expect(named('Cecelia')[0].helperId).toBe(named('Abigail Ewusie')[0].id);
  });

  it('merges people added under short names, and the two Josephines (update 3)', () => {
    // As on the phone: update 1 done, then people added by hand under short names on 25 Oct.
    const S1 = applyUpdates({ ...seed(), v: 0 });
    const base = { ...S1, v: 2 };
    const m25 = { id: 'M20261025', type: 'MGS' as const, date: '2026-10-25' };
    const extra = [
      { id: 'x1', name: 'Justine 300', owner: 'Nelson' as const, kind: 'first' as const },
      { id: 'x2', name: 'Vivian', owner: 'Nelson' as const, kind: 'first' as const },
      { id: 'x3', name: 'Amariana', owner: 'Nelson' as const, kind: 'first' as const, helperId: null },
    ];
    const lois = base.people.find(p => p.name === 'Lois Larbi')!.id;
    const phone = {
      ...base,
      people: [...base.people, ...extra, { id: 'x4', name: 'Kid', owner: 'Nelson' as const, kind: 'first' as const, helperId: 'x3' }],
      services: [...base.services, m25],
      att: { ...base.att, [m25.id]: ['p1', 'p2', 'x1', 'x2', 'x3', lois] },
      care: { pray: { '2026-10-25': ['x2'] }, plan: ['x1'] },
    };
    const T = applyUpdates(phone);
    const id = (n: string) => T.people.find(p => p.name === n)!.id;
    expect(T.people.map(p => p.name)).not.toEqual(expect.arrayContaining(['Justine 300']));
    expect(T.people.filter(p => /^(Vivian|Amariana|Justine)/.test(p.name)).map(p => p.name).sort()).toEqual(['Amariana Aggrey', 'Justine Sedi', 'Vivian Tetteh']);
    expect(T.att[m25.id]).toEqual(expect.arrayContaining([id('Justine Sedi'), id('Vivian Tetteh'), id('Amariana Aggrey')]));
    expect(T.care!.pray!['2026-10-25']).toEqual([id('Vivian Tetteh')]);
    expect(T.care!.plan).toEqual([id('Justine Sedi')]);
    expect(T.people.find(p => p.name === 'Kid')!.helperId).toBe(id('Amariana Aggrey'));
    expect(T.people.find(p => p.name === 'Amariana Aggrey')!.helper).toBe(true);

    // One Josephine Mamle, with both sets of visits; Ella's Josephine is untouched.
    expect(T.people.filter(p => p.name === 'Josephine' && p.owner === 'Nelson')).toHaveLength(0);
    expect(T.people.filter(p => p.name === 'Josephine' && p.owner === 'Ella')).toHaveLength(1);
    const jm = id('Josephine Mamle');
    expect(['M11', 'L14', 'M18', 'L21'].filter(s => T.att[s].includes(jm))).toEqual(['M11', 'L14', 'M18', 'L21']);
    expect(['M11', 'L14', 'M18', 'L21'].map(s => T.att[s].length)).toEqual([18, 24, 28, 15]);
  });

  it('puts Henrietta Boateng with Ella (update 2), also on phones that already had update 1', () => {
    expect(named('Henrietta Boateng')[0].owner).toBe('Ella');
    const S1 = { ...S, v: 1, people: S.people.map(p => (p.name === 'Henrietta Boateng' ? { ...p, owner: 'Nelson' as const } : p)) };
    expect(applyUpdates(S1).people.find(p => p.name === 'Henrietta Boateng')!.owner).toBe('Ella');
  });

  it('adds the camp-goers to 28 Oct when that day is saved', () => {
    const withCamp = applyUpdates({ ...seed(), services: [...seed().services, { id: 'L20261028', type: 'LC', date: '2026-10-28' }], att: { ...seed().att, L20261028: ['p2', 'p4'] } });
    const camp = withCamp.att.L20261028;
    expect(camp).toContain('p4');
    expect(camp).toHaveLength(8);
  });

  it('writes the MGS service report', () => {
    const m = S.services.find(s => s.date === '2026-11-08')!;
    const text = mgsReportText(S, { ...m, mgs: { mc: 'Lampo', bused: 17, buses: 1 } });
    expect(text).toContain('DATE: 08/11/2026');
    expect(text).toContain('MC: Lampo');
    expect(text).toContain('SHEPHERDS - 3');
    expect(text).toContain('FIRST TIMERS - 4'); // Adelaide, Derry, Emefa, Henrietta
    expect(text).toContain('MEMBERS - 18');
    expect(text).toContain('TOTAL ATTENDANCE - 25');
    expect(text).toContain('Num. THAT CAME ON THEIR OWN - 8');
  });
});

describe('follow up', () => {
  const names = (g: ReturnType<typeof followUp>[number]) => g.people.map(x => x.p.name);

  it('lists who came to the service before last but missed the last one', () => {
    const [missed, once, gone] = followUp(compute(seed(), TODAY));
    expect(names(missed)).toContain('Kezia'); // M18 yes, L21 no
    expect(names(missed)).not.toContain('Benedicta'); // came to both
    expect(names(missed)).not.toContain('Fred Adzah');
    expect(names(once)).toEqual(expect.arrayContaining(['Derrick', 'Lilian', 'Theresa']));
    expect(names(once)).not.toContain('Kwabena'); // first came 5 days ago
    expect(gone.people).toHaveLength(0);
  });

  it('moves people to "not seen" after 3 weeks, and lists each person once', () => {
    const groups = followUp(compute(seed(), '2026-11-08'));
    const all = groups.flatMap(names);
    expect(new Set(all).size).toBe(all.length);
    expect(names(groups[2])).toContain('Derrick');
  });
});

describe('actions', () => {
  it('creates the next service when marking someone there', () => {
    const S = seed();
    const next = nextSlot(compute(S, TODAY).svcs, TODAY);
    expect(next).toMatchObject({ type: 'MGS', date: '2026-10-25' });
    const T = toggleAttendance(S, next, 'p4');
    expect(T.services).toHaveLength(5);
    expect(T.att[next.id]).toEqual(['p4']);
    expect(toggleAttendance(T, next, 'p4').att[next.id]).toEqual([]);
  });

  it('adds a person in one step and marks them', () => {
    const S = seed();
    const { data, person } = addPerson(S, '  Ama ', 'Ella', false, S.services[3]);
    expect(person).toMatchObject({ name: 'Ama', owner: 'Ella', kind: 'first' });
    expect(data.att.L21).toContain(person.id);
  });

  it('stores weekly ticks by the week start', () => {
    const T = tick(seed(), 'pray', 'p4', TODAY);
    expect(T.care!.pray!['2026-10-18']).toEqual(['p4']);
  });
});

describe('update 4 and now-and-then', () => {
  const S = applyUpdates(seed());

  it('renames George', () => {
    expect(S.people.some(p => p.name === 'George')).toBe(false);
    expect(S.people.filter(p => p.name === 'Emmanuella George')).toHaveLength(1);
  });

  it('keeps people who come now and then off the 3-week flag, the absent list and the follow-up lists', () => {
    const derrick = S.people.find(p => p.name === 'Derrick')!;
    const T = { ...S, people: S.people.map(p => (p.id === derrick.id ? { ...p, occasional: '2026-11-20' } : p)) };
    const c = compute(T, '2026-11-23');
    const d = c.byId[derrick.id];
    expect(d.label).toBe('Comes now and then');
    expect(d.flagged).toBe(false);
    const groups = followUp(c);
    expect(groups.find(g => g.key === 'gone')!.people.map(x => x.p.id)).not.toContain(derrick.id);
    expect(groups.find(g => g.key === 'now')!.people.map(x => x.p.id)).toContain(derrick.id);
    const m15 = T.services.find(s => s.date === '2026-11-15')!;
    expect(reportText(T, m15, true).text).not.toContain('Derrick');
  });
});

describe('LC Live cell report', () => {
  const S = applyUpdates(seed());
  const l4 = S.services.find(s => s.date === '2026-11-04')!;

  it('counts the leaders and members the way the cell report asks', () => {
    const t = lcReportText(S, { ...l4, lc: { mc: 'Lampo', venue: 'BeRock Hostel', start: '7:30pm', end: '9:00pm', offering: 'All digital', preacher: 'Bishop Isaac Oti Boateng', title: 'Success through the Spirit 3' } });
    expect(t).toContain('*Name of MC:* Lampo');
    expect(t).toContain('7:30pm to 9:00pm');
    expect(t).toContain('*Attendance*: 20');
    expect(t).toContain('2. Senior Shepherd: 1');
    expect(t).toContain('3. Cell Shepherd: 1');
    expect(t).toContain('4. Shepherds: 1');
    expect(t).toContain('5. Members: 17');
    expect(t).toContain('6. First timers: 0');
    expect(t).toContain('* Communion?: No');
    expect(t).toContain('*Spectacular events*: N/A');
  });

  it('carries the venue and times over from the last LC Live', () => {
    const T = { ...S, services: S.services.map(s => (s.id === l4.id ? { ...s, lc: { venue: 'BeRock Hostel', start: '7:30pm', end: '9:00pm', mc: 'Lampo' } } : s)) };
    const l11 = T.services.find(s => s.date === '2026-11-11')!;
    const t = lcReportText(T, l11);
    expect(t).toContain('*Venue cell meeting was held:* BeRock Hostel');
    expect(t).toContain('7:30pm to 9:00pm');
    expect(t.split('\n')[1]).toBe('*Name of MC:* '); // MC is not carried over
    expect(t).toContain('6. First timers: 1'); // Courage
  });
});

describe('stats', () => {
  const c = compute(applyUpdates(seed()), '2026-11-23');

  it('works out the retention rate from people who had a chance to come back', () => {
    const r = retention(c);
    expect(r.of).toBeGreaterThan(0);
    expect(r.back).toBeLessThanOrEqual(r.of);
    expect(r.rate).toBe(Math.round((r.back / r.of) * 100));
  });

  it('counts still coming within all first-timers', () => {
    const s = stillComing(c);
    expect(s.n).toBeLessThanOrEqual(s.of);
  });

  it('splits the retention rate by whose people', () => {
    const n = retention(c, 'Nelson'), e = retention(c, 'Ella'), all = retention(c);
    expect(n.of + e.of).toBe(all.of);
    expect(n.back + e.back).toBe(all.back);
  });

  it('compares the last 4 services with the 4 before', () => {
    const t = trend(c);
    expect(t.before).not.toBeNull();
    expect(t.change).toBe(Math.round((t.now - t.before!) * 10) / 10);
  });

  it('finds who has no helper', () => {
    const none = withoutHelper(c).map(p => p.name);
    expect(none).not.toContain('Courage');
    expect(none).not.toContain('Lois Larbi');
    expect(none).toContain('Kezia');
  });
});

describe('update 5: Sarah and Ewuraesi Odeshie', () => {
  it("marks Sarah on 11 Oct and today, and Ewuraesi today, when today's MGS is the one due", () => {
    // As on the phone: everything up to LC Live 25 Nov recorded.
    const before = applyUpdates({ ...seed(), v: 0 });
    const upTo25 = { ...before, v: 4, services: [...before.services, { id: 'L20261125', type: 'LC' as const, date: '2026-11-25' }], att: { ...before.att, L20261125: ['p1', 'p2'] } };
    const T = applyUpdates(upTo25);
    const id = (n: string) => T.people.find(p => p.name === n)!.id;
    const m29 = T.services.find(s => s.date === '2026-11-29')!;
    expect(m29).toMatchObject({ id: 'M20261129', type: 'MGS' });
    expect(T.att.M11).toContain(id('Sarah'));
    expect(T.att[m29.id]).toEqual(expect.arrayContaining([id('Sarah'), id('Ewuraesi Odeshie')]));
    expect(T.people.find(p => p.name === 'Ewuraesi Odeshie')!.kind).toBe('old');
    const sarah = compute(T, '2026-11-29').byId[id('Sarah')];
    expect(sarah.firstVisit).toBe('2026-10-11');
    expect(sarah.visits).toHaveLength(2);
  });

  it('uses someone already added on the phone instead of making a copy', () => {
    const all = applyUpdates({ ...seed(), v: 0 });
    const before = { ...all, people: all.people.filter(p => !/^(Sarah|Ewuraesi)/.test(p.name)) }; // as it was before update 5
    const phone = { ...before, v: 4, people: [...before.people, { id: 'x9', name: 'Ewuraesi', owner: 'Nelson' as const, kind: 'first' as const }],
      services: [...before.services, { id: 'M20261129', type: 'MGS' as const, date: '2026-11-29' }], att: { ...before.att, M20261129: ['p1', 'p2', 'x9'] } };
    const T = applyUpdates(phone);
    expect(T.people.filter(p => /^Ewuraesi/.test(p.name))).toEqual([expect.objectContaining({ id: 'x9', name: 'Ewuraesi Odeshie', kind: 'old' })]);
  });

  it("doesn't skip over services that haven't been marked yet", () => {
    // Last recorded is 15 Nov: 29 Nov isn't due yet, so it isn't created.
    const T = applyUpdates(seed());
    expect(T.services.some(s => s.date === '2026-11-29')).toBe(false);
    expect(T.att.M11).toContain(T.people.find(p => p.name === 'Sarah')!.id);
  });
});

describe('moving people to other cells', () => {
  const S = applyUpdates(seed());
  const gloria = S.people.find(p => p.name === 'Gloria Ayoola')!;
  const kezia = S.people.find(p => p.name === 'Kezia')!;

  it('moves Gloria Ayoola (update 6), cell still to be picked', () => {
    expect(gloria.moved).toEqual({ cell: null, date: '2026-11-29' });
    expect(gloria.helper).toBe(false);
    expect(compute(S, '2026-11-29').byId[gloria.id].label).toBe('Moved to another cell');
  });

  it('saves the cell name and keeps the move date when the cell is picked later', () => {
    const T = moveToCell(S, [gloria.id], 'Faith Cell', '2026-12-05');
    expect(T.people.find(p => p.id === gloria.id)!.moved).toEqual({ cell: 'Faith Cell', date: '2026-11-29' });
    expect(T.cells).toEqual(['Faith Cell']);
    expect(moveToCell(T, [kezia.id], 'faith cell ', '2026-12-05').cells).toEqual(['Faith Cell']);
    expect(undoMove(T, gloria.id).people.find(p => p.id === gloria.id)!.moved).toBeNull();
  });

  it('takes moved people off the weekly lists but keeps their history', () => {
    const T = moveToCell(S, [kezia.id], 'Faith Cell', '2026-11-29');
    const c = compute(T, '2026-11-29');
    expect(c.byId[kezia.id].flagged).toBe(false);
    expect(withoutHelper(c).map(p => p.id)).not.toContain(kezia.id);
    expect(T.att.M11).toContain(kezia.id);
    // She was still ours on 15 Nov, so she's on that day's absent list; moved before it, she isn't.
    const m15 = T.services.find(s => s.date === '2026-11-15')!;
    expect(reportText(T, m15, true).text).toContain('Kezia');
    const early = moveToCell(S, [kezia.id], 'Faith Cell', '2026-11-01');
    expect(reportText(early, m15, true).text).not.toContain('Kezia');
  });

  it('asks for a monthly check-in, and a check-in resets the month', () => {
    const T = moveToCell(S, [kezia.id], 'Faith Cell', '2026-11-01');
    const due = (U: typeof T, day: string) => followUp(compute(U, day), U).find(g => g.key === 'moved')!.people.map(x => x.p.id);
    expect(due(T, '2026-11-20')).not.toContain(kezia.id); // under a month since the move
    expect(due(T, '2026-11-29')).toContain(kezia.id);
    const checked = tick(T, 'reach', kezia.id, '2026-11-29');
    expect(due(checked, '2026-11-29')).toContain(kezia.id); // stays the week it's ticked
    expect(due(checked, '2026-12-13')).not.toContain(kezia.id);
    expect(due(checked, '2026-12-27')).toContain(kezia.id);
  });

  it('counts people sent out, by cell', () => {
    const T = moveToCell(S, [kezia.id], 'Faith Cell', '2026-11-29');
    expect(sentOut(compute(T, '2026-11-29'))).toEqual({ total: 2, byCell: [['Cell not picked yet', 1], ['Faith Cell', 1]] });
  });
});

describe('an empty service saved by accident ahead of time', () => {
  it("is removed, so the app doesn't think it's already that day", () => {
    const S = applyUpdates(seed());
    const l2 = { id: 'L20261202', type: 'LC' as const, date: '2026-12-02' };
    const T = { ...S, services: [...S.services, l2], att: { ...S.att, [l2.id]: [] } };
    expect(compute(T, '2026-11-29').today).toBe('2026-12-02'); // the bug in the screenshot
    const fixed = dropEmptyFuture(T, '2026-11-29');
    expect(fixed.services.some(s => s.id === l2.id)).toBe(false);
    expect(compute(fixed, '2026-11-29').today).toBe('2026-11-29');
  });

  it('keeps future services that have people marked or report figures, and empty past ones', () => {
    const S = applyUpdates(seed());
    const withPeople = { id: 'L20261202', type: 'LC' as const, date: '2026-12-02' };
    const withReport = { id: 'M20261206', type: 'MGS' as const, date: '2026-12-06', mgs: { mc: 'Lampo' } };
    const T = { ...S, services: [...S.services, withPeople, withReport], att: { ...S.att, [withPeople.id]: ['p2'] } };
    expect(dropEmptyFuture(T, '2026-11-29')).toBe(T);
    expect(dropEmptyFuture({ ...S, att: { ...S.att, M11: [] } }, '2026-11-29').services).toHaveLength(S.services.length);
  });
});

describe('Ella looks after people too', () => {
  const S = applyUpdates(seed());
  const id = (n: string) => S.people.find(p => p.name === n)!.id;

  it("counts as a helper, and her own people are hers unless given to someone else", () => {
    const c = compute(S, '2026-12-01');
    expect(c.byId.p3.helper).toBe(true);
    expect(c.byId[id('Theresa')].lookedAfterBy).toBe('p3');
    expect(withoutHelper(c).map(p => p.name)).not.toContain('Theresa');
    expect(withoutHelper(c).map(p => p.name)).toContain('Kezia');
  });

  it('can be given Nelson\'s people, and her own people can go to another helper or to nobody', () => {
    const tracy = id('Tracy NeeQuaye');
    let T = { ...S, people: S.people.map(p => (p.name === 'Kezia' ? { ...p, helperId: 'p3' } : p.name === 'Theresa' ? { ...p, helperId: tracy } : p.name === 'Linda Ansomah' ? { ...p, helperId: '' } : p)) };
    const c = compute(T, '2026-12-01');
    expect(c.byId[id('Kezia')].lookedAfterBy).toBe('p3');
    expect(c.byId[id('Theresa')].lookedAfterBy).toBe(tracy);
    expect(c.byId[id('Linda Ansomah')].lookedAfterBy).toBeNull();
    // A helper who moves away: their people fall back (Ella's people to Ella, others to nobody).
    T = moveToCell(T, [tracy], 'Faith Cell', '2026-12-01');
    expect(compute(T, '2026-12-01').byId[id('Theresa')].lookedAfterBy).toBe('p3');
  });
});
