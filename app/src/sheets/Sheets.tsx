import { useEffect, useRef, useState } from 'react';
import { addDays, fmt, fmtLong, fmtShort } from '../core/dates';
import { addPerson, deleteMeeting, moveToCell, patchPerson, setLc, setMgs, shiftMeeting, toggleMeeting } from '../core/actions';
import { dispName, gone, lcCounts, lcExtra, lcReportText, meetingPeople, mgsCounts, mgsReportText, reportText, SVC_NAME } from '../core/rules';
import type { LcExtra, MgsExtra, Owner } from '../core/types';
import { useStore } from '../store';
import { C, OWN, ownerOf } from '../theme';
import { Av, Seg, Sheet, Switch, TickBox } from '../ui';

export function AddSheet() {
  const { data, c, today, slots, ui, set, commit, flash } = useStore();
  const [name, setName] = useState('');
  const [old, setOld] = useState(false);
  const lastSvc = c.svcs[c.svcs.length - 1];
  // Default: the latest service if it was in the last 3 days, otherwise the next one.
  const [svcId, setSvcId] = useState(ui.add?.svcId ?? (lastSvc && lastSvc.date >= addDays(today, -3) ? lastSvc.id : slots[slots.length - 1].id));
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  const close = () => set({ add: null });
  const canAdd = !!name.trim();

  const add = (owner: Owner) => {
    if (!canAdd) return;
    const slot = svcId === 'none' ? null : slots.find(s => s.id === svcId) || null;
    const { data: d, person } = addPerson(data, name, owner, old, slot);
    commit(d);
    close();
    flash(`${person.name} added to ${owner}'s people` + (slot ? ` · marked at ${SVC_NAME[slot.type]} ${fmtShort(slot.date)}` : ''));
  };

  const chips = [
    ...slots.slice(-4).reverse().map(s => ({ id: s.id, top: s.isNew ? 'Next · ' + SVC_NAME[s.type] : SVC_NAME[s.type], label: fmt(s.date) })),
    { id: 'none', top: 'Not yet', label: 'Hasn’t come' },
  ];
  const ownerBtn = (o: Owner) => (
    <button onClick={() => add(o)}
      style={{ height: 54, borderRadius: 14, border: 'none', background: canAdd ? OWN[o].solid : C.switchOff, color: canAdd ? OWN[o].onSolid : C.muted, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>
      {o}'s person
    </button>
  );

  return (
    <Sheet onClose={close} gap={14}>
      <div>
        <div className="sheet-title">Add someone new</div>
        <div className="sub">Type their name, then pick whose person they are.</div>
      </div>
      <input ref={inputRef} value={name} onChange={e => setName(e.target.value)} placeholder="Their full name" autoComplete="off" autoCapitalize="words"
        style={{ height: 52, borderRadius: 14, border: `1px solid ${C.line}`, background: C.canvas, padding: '0 14px', fontFamily: 'inherit', fontSize: 17, color: C.ink, outline: 'none' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="label">MARK THEM AS HERE AT</div>
        <div className="chips noscroll" style={{ margin: '0 -16px', padding: '0 16px' }}>
          {chips.map(ch => (
            <div key={ch.id} onClick={() => setSvcId(ch.id)} className={'chip' + (ch.id === svcId ? ' on' : '')}>
              <div className="top">{ch.top}</div>
              <div className="lbl">{ch.label}</div>
            </div>
          ))}
        </div>
      </div>
      <div onClick={() => setOld(!old)} className="tap" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 22, height: 22, boxSizing: 'border-box', borderRadius: 6, background: old ? C.ink : '#FFF', border: `2px solid ${old ? C.ink : C.dashed}`, color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>{old ? '✓' : ''}</div>
        <div style={{ fontSize: 14 }}>Old member coming back (not a first-timer)</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {ownerBtn('Nelson')}
        {ownerBtn('Ella')}
      </div>
      <div onClick={close} className="link-btn">Cancel</div>
    </Sheet>
  );
}

const ABSENT_KEY = 'lovecell-report-absent';

export function ReportSheet({ svcId }: { svcId: string }) {
  const { data, slots, set, commit } = useStore();
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'list' | 'extra'>('list');
  // Remembered on this phone, so the choice sticks from one service to the next.
  const [withAbsent, setWithAbsent] = useState(() => { try { return localStorage.getItem(ABSENT_KEY) !== 'off'; } catch { return true; } });
  const flipAbsent = () => {
    setWithAbsent(!withAbsent);
    try { localStorage.setItem(ABSENT_KEY, withAbsent ? 'off' : 'on'); } catch { /* not saved; fine */ }
  };
  const slot = slots.find(s => s.id === svcId);
  if (!slot) return null;
  const isMgs = slot.type === 'MGS';
  const showMgs = isMgs && mode === 'extra';
  const showLc = !isMgs && mode === 'extra';
  const r = reportText(data, slot, withAbsent);
  const text = showMgs ? mgsReportText(data, slot) : showLc ? lcReportText(data, slot) : r.text;
  const n = mgsCounts(data, slot);
  const x = slot.mgs || {};
  const save = (patch: MgsExtra) => commit(setMgs(data, slot, patch));
  const lc = lcExtra(data, slot);
  const ln = lcCounts(data, slot);
  const saveLc = (patch: LcExtra) => commit(setLc(data, slot, patch));
  const num = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Math.floor(+v) || 0));
  const close = () => set({ reportId: null });
  const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const copy = () => {
    const fallback = () => {
      const a = document.createElement('textarea');
      a.value = text;
      document.body.appendChild(a);
      a.select();
      try { document.execCommand('copy'); } catch { /* nothing else to try */ }
      a.remove();
      done();
    };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  };
  const field = (id: string, label: string, value: string | number | undefined, onChange: (v: string) => void, numeric = true) => (
    <label key={id} htmlFor={id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span className="label">{label}</span>
      <input id={id} value={value ?? ''} onChange={e => onChange(e.target.value)} inputMode={numeric ? 'numeric' : 'text'}
        style={{ height: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: C.canvas, padding: '0 12px', fontFamily: 'inherit', fontSize: 16, color: C.ink, outline: 'none', minWidth: 0 }} />
    </label>
  );

  return (
    <Sheet onClose={close} z={40} gap={14} maxHeight="92%">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flex: 'none' }}>
        <div>
          <div className="sheet-title">Report</div>
          <div className="sub">{SVC_NAME[slot.type]} · {fmtLong(slot.date)}</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <div className="badge">{r.count} here</div>
          <div className="badge" style={{ background: C.track, color: C.muted }}>{r.absent} absent</div>
        </div>
      </div>
      <Seg fill style={{ flex: 'none' }} value={mode} onChange={setMode} options={[['list', 'Attendance list'], ['extra', isMgs ? 'Service report' : 'Cell report']]} />
      <div className="noscroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {showMgs ? <>
          <div className="small" style={{ lineHeight: 1.45 }}>
            From attendance: {n.shepherds} shepherds, {n.members} members and {n.firstTimers} first-timers. Fill in the rest; pastors and teens are added to the total.
          </div>
          {field('mgs-mc', 'MC', x.mc, v => save({ mc: v }), false)}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {field('mgs-pastors', 'PASTORS', x.pastors, v => save({ pastors: num(v) }))}
            {field('mgs-teens', 'TEENS', x.teens, v => save({ teens: num(v) }))}
            {field('mgs-bused', 'BUSED TO SERVICE', x.bused, v => save({ bused: num(v) }))}
            {field('mgs-buses', 'ORGANIZED BUSES', x.buses, v => save({ buses: num(v) }))}
          </div>
          {field('mgs-cost', 'TOTAL COST OF BUSING', x.cost, v => save({ cost: v }), false)}
        </> : showLc ? <>
          <div className="small" style={{ lineHeight: 1.45 }}>
            From attendance: {ln.ss + ln.cs + ln.shepherds} leaders, {ln.members} members and {ln.firstTimers} first-timers. Venue, times and offering carry over from the last LC Live.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {field('lc-mc', 'MC', lc.mc, v => saveLc({ mc: v }), false)}
            {field('lc-venue', 'VENUE', lc.venue, v => saveLc({ venue: v }), false)}
            {field('lc-start', 'STARTED', lc.start, v => saveLc({ start: v }), false)}
            {field('lc-end', 'CLOSED', lc.end, v => saveLc({ end: v }), false)}
            {field('lc-pastors', 'PASTORS', lc.pastors, v => saveLc({ pastors: num(v) }))}
            {field('lc-offering', 'OFFERING', lc.offering, v => saveLc({ offering: v }), false)}
            {field('lc-midweek', 'MIDWEEK OFFERING', lc.midweek, v => saveLc({ midweek: v }), false)}
            {field('lc-bus', 'BUS OFFERING', lc.bus, v => saveLc({ bus: v }), false)}
          </div>
          {field('lc-preacher', 'PREACHER', lc.preacher, v => saveLc({ preacher: v }), false)}
          {field('lc-title', 'MESSAGE TITLE', lc.title, v => saveLc({ title: v }), false)}
          <div onClick={() => saveLc({ communion: !lc.communion })} className="tap" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, fontSize: 14 }}>Communion</div>
            <Switch on={!!lc.communion} color={C.ink} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {field('lc-altar', 'ALTAR CALL', lc.altar, v => saveLc({ altar: num(v) }))}
            {field('lc-evangelism', 'CELL EVANGELISM', lc.evangelism, v => saveLc({ evangelism: num(v) }))}
          </div>
          {field('lc-events', 'SPECTACULAR EVENTS', lc.events, v => saveLc({ events: v }), false)}
        </> : (
          <div onClick={flipAbsent} className="tap" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, fontSize: 14 }}>Add who was absent</div>
            <Switch on={withAbsent} color={C.ink} />
          </div>
        )}
        <div className="mono" style={{ background: C.canvas, border: `1px solid ${C.line}`, borderRadius: 14, padding: 14, fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', flex: 'none' }}>{text}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, flex: 'none' }}>
        <button onClick={copy} className="btn">{copied ? 'Copied ✓' : 'Copy'}</button>
        <a href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noreferrer"
          style={{ height: 50, borderRadius: 12, background: C.accent, color: C.ink, fontSize: 15, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }}>Send on WhatsApp</a>
      </div>
      <div onClick={close} className="link-btn" style={{ flex: 'none' }}>Close</div>
    </Sheet>
  );
}

export function PickSheet() {
  const { data, c, set, commit, flash } = useStore();
  const close = () => set({ sheet: null });
  const rows = c.people.filter(p => p.kind !== 'leader' && !p.helper && !gone(p))
    .sort((a, b) => (a.kind === 'old' ? 0 : 1) - (b.kind === 'old' ? 0 : 1));
  return (
    <Sheet onClose={close} z={46} topMin={120} maxHeight={640}>
      <div>
        <div className="sheet-title">Make a helper</div>
        <div className="sub">Pick someone to help you look after new people. Old members are first.</div>
      </div>
      <div className="noscroll" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {rows.map(p => {
          const o = ownerOf(p);
          return (
            <div key={p.id} onClick={() => { commit(patchPerson(data, p.id, { helper: true })); close(); flash(p.name + ' is now a helper'); }}
              className="row tap" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 56 }}>
              <Av name={p.name} o={o} size={34} radius={10} font={13} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{p.name}</div>
                <div className="small">{o.label} · {p.kind === 'old' ? 'Old member' : 'New member'} · {p.visits.length} of {c.svcs.length} services</div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 500, color: C.link }}>Make helper</div>
            </div>
          );
        })}
        {rows.length === 0 && <div style={{ padding: '16px 0', fontSize: 14, color: C.muted }}>Everyone is already a helper.</div>}
      </div>
      <div onClick={close} className="link-btn">Close</div>
    </Sheet>
  );
}

export function AssignSheet({ helperId }: { helperId: string }) {
  const { data, c, set, commit } = useStore();
  const h = c.byId[helperId];
  if (!h) return null;
  const close = () => set({ sheet: null });
  const cand = c.people
    .filter(p => p.kind !== 'leader' && !gone(p) && !p.helper && p.id !== h.id)
    .sort((a, b) => (a.kind === 'first' ? 0 : 1) - (b.kind === 'first' ? 0 : 1));
  return (
    <Sheet onClose={close} z={46} maxHeight={700}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
        <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.2 }}>Who is {dispName(h)} looking after?</div>
        <div className="badge">{cand.filter(p => p.lookedAfterBy === h.id).length} picked</div>
      </div>
      <div className="noscroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {cand.map(p => {
          const on = p.lookedAfterBy === h.id;
          const other = p.lookedAfterBy && p.lookedAfterBy !== h.id ? c.byId[p.lookedAfterBy] : null;
          const o = ownerOf(p);
          const toggle = () => commit(patchPerson(data, p.id, { helperId: on ? '' : h.id }));
          return (
            <div key={p.id} onClick={toggle} className="row tap" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 54 }}>
              <Av name={p.name} o={o} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{p.name}</div>
                <div className="small">{other ? `With ${dispName(other)} · tap to move` : `${o.label} · ${p.label}`}</div>
              </div>
              <TickBox on={on} size={32} onTick={toggle} />
            </div>
          );
        })}
      </div>
      <button onClick={close} className="btn" style={{ flex: 'none' }}>Done</button>
    </Sheet>
  );
}

export function MeetingSheet({ meetingId }: { meetingId: string }) {
  const { data, c, set, commit } = useStore();
  const m = (data.meetings || []).find(x => x.id === meetingId);
  if (!m) return null;
  const close = () => set({ sheet: null });
  const mp = meetingPeople(c.people);
  const came = m.present.filter(id => mp.some(p => p.id === id)).length;
  const arrow = (glyph: string, n: number) => (
    <div onClick={() => commit(shiftMeeting(data, m.id, n))} className="tap"
      style={{ width: 34, height: 34, borderRadius: 10, border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, boxSizing: 'border-box' }}>{glyph}</div>
  );
  return (
    <Sheet onClose={close} z={46} topMin={120}>
      <div>
        <div className="label" style={{ letterSpacing: '.08em' }}>SHEPHERDS' MEETING</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
          {arrow('‹', -1)}
          <div style={{ flex: 1, textAlign: 'center', fontSize: 17, fontWeight: 600 }}>{fmtLong(m.date)}</div>
          {arrow('›', 1)}
        </div>
      </div>
      <div className="sub">{came} of {mp.length} came · tap to mark</div>
      <div className="noscroll" style={{ display: 'flex', flexDirection: 'column', overflowY: 'auto', minHeight: 0 }}>
        {mp.map(p => {
          const on = m.present.includes(p.id);
          return (
            <div key={p.id} onClick={() => commit(toggleMeeting(data, m.id, p.id))} className="row tap" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{dispName(p)}</div>
                <div className="small">{p.id === 'p3' ? 'Shepherd' : 'Helper'}</div>
              </div>
              <div className="mono" style={{ fontSize: 11, color: on ? C.ink : C.muted }}>{on ? 'Came' : 'Didn’t come'}</div>
              <Switch on={on} color={C.accent} />
            </div>
          );
        })}
      </div>
      <button onClick={close} className="btn" style={{ flex: 'none' }}>Done</button>
      <div onClick={() => { commit(deleteMeeting(data, m.id)); close(); }} className="tap" style={{ textAlign: 'center', fontSize: 13, color: C.down, padding: 2 }}>Remove this meeting</div>
    </Sheet>
  );
}

/** Move one person (from their page) or several (from People) to another cell in the bacenta. */
export function MoveSheet({ ids }: { ids: string[] }) {
  const { data, c, today, set, commit, flash } = useStore();
  const [picked, setPicked] = useState<string[]>(ids);
  const one = ids.length === 1 ? c.byId[ids[0]] : null;
  const [cell, setCell] = useState(one?.moved?.cell || '');
  const [q, setQ] = useState('');
  const cells = data.cells || [];
  const close = () => set({ sheet: null, moveIds: [] });
  const ql = q.trim().toLowerCase();
  const candidates = c.people.filter(p => p.kind !== 'leader' && !gone(p) && (!ql || p.name.toLowerCase().includes(ql)));
  const ok = picked.length > 0 && !!cell.trim();

  const move = () => {
    if (!ok) return;
    // Helpers who move leave their people without a helper: say so, so nobody is missed.
    const orphans = c.people.filter(p => p.lookedAfterBy && picked.includes(p.lookedAfterBy) && !picked.includes(p.id) && !gone(p)).length;
    commit(moveToCell(data, picked, cell, today));
    close();
    const who = picked.length === 1 ? c.byId[picked[0]].name : `${picked.length} people`;
    flash(`${who} moved to ${cell.trim()}` + (orphans ? ` · ${orphans} of their people need a new helper` : ''));
  };

  return (
    <Sheet onClose={close} z={46} gap={14} maxHeight="92%">
      <div style={{ flex: 'none' }}>
        <div className="sheet-title">{one ? (one.moved ? 'Which cell?' : `Move ${one.name}`) : 'Move people to another cell'}</div>
        <div className="sub">Their new cell looks after them from now on. You'll get a monthly check-in in Follow up.</div>
      </div>
      {!one && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input className="find" value={q} onChange={e => setQ(e.target.value)} placeholder="Find" style={{ flex: 'none' }} />
          <div className="noscroll" style={{ overflowY: 'auto', minHeight: 120, display: 'flex', flexDirection: 'column' }}>
            {candidates.map(p => {
              const on = picked.includes(p.id);
              const toggle = () => setPicked(on ? picked.filter(x => x !== p.id) : [...picked, p.id]);
              return (
                <div key={p.id} onClick={toggle} className="row tap" style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 50 }}>
                  <Av name={p.name} o={ownerOf(p)} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 500 }}>{p.name}</div>
                    <div className="small">{p.label}{p.helper ? ' · Helper' : ''}</div>
                  </div>
                  <TickBox on={on} size={32} onTick={toggle} />
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 'none' }}>
        <div className="label">WHICH CELL?</div>
        {cells.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {cells.map(x => {
              const on = x.toLowerCase() === cell.trim().toLowerCase();
              return (
                <div key={x} onClick={() => setCell(x)} className="tap"
                  style={{ height: 34, padding: '0 12px', borderRadius: 9, boxSizing: 'border-box', display: 'flex', alignItems: 'center', fontSize: 13, fontWeight: 500, background: on ? '#1F6B5A' : '#FFF', color: on ? '#FFF' : C.ink, border: `1px solid ${on ? '#1F6B5A' : C.line}` }}>{x}</div>
              );
            })}
          </div>
        )}
        <input id="move-cell" value={cell} onChange={e => setCell(e.target.value)} placeholder={cells.length ? 'Or type another cell' : "The cell's name"} autoComplete="off" autoCapitalize="words"
          style={{ height: 48, borderRadius: 12, border: `1px solid ${C.line}`, background: C.canvas, padding: '0 12px', fontFamily: 'inherit', fontSize: 16, color: C.ink, outline: 'none' }} />
      </div>
      <button onClick={move} className="btn" style={{ flex: 'none', background: ok ? '#1F6B5A' : C.switchOff, color: ok ? '#FFF' : C.muted }}>
        {one?.moved ? 'Save' : picked.length > 1 ? `Move ${picked.length} people` : 'Move'}
      </button>
      <div onClick={close} className="link-btn" style={{ flex: 'none' }}>Cancel</div>
    </Sheet>
  );
}
