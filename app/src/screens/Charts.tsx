import { addDays, fmtShort, weekStart } from '../core/dates';
import { SVC_NAME } from '../core/rules';
import type { Owner } from '../core/types';
import { firstTimers } from '../derive';
import { useStore } from '../store';
import { C, OWN } from '../theme';

/** First-timers per week (people, counted once) or per service, split by whose people. */
export function FirstTimersChart() {
  const { c, today, ui, set } = useStore();
  const { svcs } = c;
  const firsts = firstTimers(c);
  const week = weekStart(today);
  // By the week of their first visit, or by the service of their first visit.
  const split = (l: typeof firsts) => ({ n: l.filter(p => p.owner === 'Nelson').length, e: l.filter(p => p.owner === 'Ella').length });
  let bars: { top: string; sub: string; n: number; e: number }[];
  if (ui.ftMode === 'service') {
    bars = svcs.slice(-6).map(s => ({ top: SVC_NAME[s.type], sub: fmtShort(s.date), ...split(firsts.filter(p => p.firstSvc!.id === s.id)) }));
  } else {
    const ws: string[] = [];
    for (let w = weekStart(svcs.length ? svcs[0].date : today); w <= week; w = addDays(w, 7)) ws.push(w);
    bars = ws.slice(-6).map(w => ({ top: w === week ? 'This week' : 'Week of', sub: fmtShort(w), ...split(firsts.filter(p => weekStart(p.firstVisit!) === w)) }));
  }
  const mx = Math.max(1, ...bars.map(b => b.n + b.e));

  return (
      <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <div className="card-title">First-timers</div>
          <div className="sub">People counted once, at their first visit</div>
        </div>
        <div style={{ flex: 'none', display: 'flex', background: C.track, borderRadius: 10, padding: 3 }}>
          {([['week', 'By week'], ['service', 'By service']] as const).map(([k, l]) => {
            const on = ui.ftMode === k;
            return (
              <div key={k} onClick={() => set({ ftMode: k })} className="tap"
                style={{ height: 28, padding: '0 9px', borderRadius: 7, background: on ? '#FFF' : 'transparent', color: on ? C.ink : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,0.12)' : 'none', display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>{l}</div>
            );
          })}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', gap: 10, height: 170, borderBottom: `1px solid ${C.divider}` }}>
        {bars.map((b, i) => (
          <div key={i} style={{ flex: 1, maxWidth: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{b.n + b.e}</div>
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ height: Math.round((b.e / mx) * 120), borderRadius: 8, background: C.ella }} />
              <div style={{ height: Math.round((b.n / mx) * 120), borderRadius: 8, background: C.accent }} />
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-around', gap: 10, marginTop: -6 }}>
        {bars.map((b, i) => (
          <div key={i} style={{ flex: 1, maxWidth: 70, textAlign: 'center', lineHeight: 1.3 }}>
            <div style={{ fontSize: 11, color: C.muted }}>{b.top}</div>
            <div className="mono" style={{ fontSize: 11, fontWeight: 600 }}>{b.sub}</div>
          </div>
        ))}
      </div>
      <div className="legend" style={{ gap: 16 }}>
        <span><span className="sq" style={{ background: C.accent }} />Nelson's · {firsts.filter(p => p.owner === 'Nelson').length}</span>
        <span><span className="sq" style={{ background: C.ella }} />Ella's · {firsts.filter(p => p.owner === 'Ella').length}</span>
      </div>
    </div>
  );
}

/** How many of Nelson's and Ella's people there are, how many are new, and how many came last time. */
export function OwnerSplit() {
  const { c, go } = useStore();
  const { svcs, sets, people } = c;
  const lastSvc = svcs[svcs.length - 1];
  return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10 }}>
      {(['Nelson', 'Ella'] as Owner[]).map(o => {
        const l = people.filter(p => p.owner === o);
        return (
          <div key={o} onClick={() => go('people', { pf: 'all', po: o, pq: '', pv: 'people' })} className="card tap" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted }}><span className="sq" style={{ background: OWN[o].solid }} />{OWN[o].label} people</div>
            <div className="big">{l.length}</div>
            <div className="mono" style={{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
              {l.filter(p => p.kind === 'first').length} new · {lastSvc ? l.filter(p => sets[lastSvc.id].has(p.id)).length : 0} at last
            </div>
          </div>
        );
      })}
    </div>
  );
}

const FIRST_TIME = '#FFC2A8';

/** How many came to each service, split into who came back and who was new, or by whose people. */
export function ServiceChart({ count = 6 }: { count?: number }) {
  const { c, ui, set, go } = useStore();
  const { svcs, sets, people } = c;
  const recent = svcs.slice(-count);
  const mx = Math.max(1, ...recent.map(s => sets[s.id].size));
  const byOwner = ui.svcMode === 'owner';
  const bars = recent.map(s => {
    const here = people.filter(p => sets[s.id].has(p.id));
    const leaders = here.filter(p => p.kind === 'leader').length;
    const segs = byOwner
      ? [[here.filter(p => p.owner === 'Ella').length, C.ella], [here.filter(p => p.owner === 'Nelson').length, C.accent]]
      : (() => {
          const first = here.filter(p => p.kind !== 'leader' && p.firstSvc?.id === s.id).length;
          return [[first, FIRST_TIME], [here.length - leaders - first, C.accent]];
        })();
    return { s, total: here.length, segs: [...segs, [leaders, C.ink]] as [number, string][] };
  });
  const last = bars[bars.length - 1];
  const returning = last && !byOwner ? last.segs[1][0] : 0;

  return (
    <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div className="card-title">People at each service</div>
          <div className="sub">{byOwner ? 'Whose people came' : 'Who came back, and who was new'}</div>
        </div>
        <div style={{ flex: 'none', display: 'flex', background: C.track, borderRadius: 10, padding: 3 }}>
          {([['back', 'Came back'], ['owner', 'Whose']] as const).map(([k, l]) => {
            const on = ui.svcMode === k;
            return (
              <div key={k} onClick={() => set({ svcMode: k })} className="tap"
                style={{ height: 28, padding: '0 9px', borderRadius: 7, background: on ? '#FFF' : 'transparent', color: on ? C.ink : C.muted, boxShadow: on ? '0 1px 2px rgba(0,0,0,0.12)' : 'none', display: 'flex', alignItems: 'center', fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap' }}>{l}</div>
            );
          })}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, height: 150, borderBottom: `1px solid ${C.divider}` }}>
        {bars.map(b => (
          <div key={b.s.id} onClick={() => go('mark', { svcId: b.s.id })} className="tap" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{b.total}</div>
            <div style={{ width: '100%', maxWidth: 44, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {b.segs.map(([n, bg], i) => n > 0 && <div key={i} style={{ height: Math.max(3, Math.round((n / mx) * 110) - 2), borderRadius: 6, background: bg }} />)}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: -6 }}>
        {bars.map(b => (
          <div key={b.s.id} style={{ flex: 1, textAlign: 'center', lineHeight: 1.3 }}>
            <div style={{ fontSize: 11, color: C.muted }}>{SVC_NAME[b.s.type]}</div>
            <div className="mono" style={{ fontSize: 11, fontWeight: 600 }}>{fmtShort(b.s.date)}</div>
          </div>
        ))}
      </div>
      <div className="legend">
        {byOwner ? <>
          <span><span className="sq" style={{ background: C.accent }} />Nelson's</span>
          <span><span className="sq" style={{ background: C.ella }} />Ella's</span>
        </> : <>
          <span><span className="sq" style={{ background: C.accent }} />Came before</span>
          <span><span className="sq" style={{ background: FIRST_TIME }} />First time</span>
        </>}
        <span><span className="sq" style={{ background: C.ink }} />Leaders</span>
      </div>
      {last && !byOwner && (
        <div className="small" style={{ lineHeight: 1.45, borderTop: `1px solid ${C.divider}`, paddingTop: 10 }}>
          At {SVC_NAME[last.s.type]} on {fmtShort(last.s.date)}: <b style={{ color: C.ink }}>{returning}</b> had come before and <b style={{ color: C.ink }}>{last.segs[0][0]}</b> came for the first time. Tap a bar to see who.
        </div>
      )}
    </div>
  );
}
