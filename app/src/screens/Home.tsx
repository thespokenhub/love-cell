import { dayNum, days, fmt, weekStart, weekdayShort } from '../core/dates';
import { SVC_NAME } from '../core/rules';
import { firstTimers } from '../derive';
import { retention } from '../core/stats';
import { useStore } from '../store';
import { C, ownerOf } from '../theme';
import { Av } from '../ui';
import { useFollowCount } from './FollowUp';
import { ServiceChart } from './Charts';

export default function Home() {
  const { c, today, next, nextOpen, set, go } = useStore();
  const { svcs, sets, people } = c;
  const firsts = firstTimers(c);
  const week = weekStart(today);
  const newWeek = firsts.filter(p => weekStart(p.firstVisit!) === week).length;
  const ret = retention(c);
  const follow = useFollowCount();
  const dNext = days(today, next.date);
  // A missed date (nobody marked it yet) shows as overdue rather than "in -5 days".
  const when = dNext < 0 ? `${-dNext} day${dNext === -1 ? '' : 's'} ago · not taken yet` : dNext === 0 ? 'Today' : dNext === 1 ? 'Tomorrow' : `In ${dNext} days`;
  const showNew = () => go('people', { pf: 'new', po: 'all', pq: '', pv: 'people' });


  const lastSvc = svcs[svcs.length - 1];
  let last = null;
  if (lastSvc) {
    const set = sets[lastSvc.id];
    const cnt = (f: (p: (typeof people)[number]) => boolean) => people.filter(p => set.has(p.id) && f(p)).length;
    const tot = Math.max(1, set.size);
    const prev = svcs.filter(x => x.type === lastSvc.type && x.date < lastSvc.date).pop();
    const d = prev ? set.size - sets[prev.id].size : null;
    const name = SVC_NAME[lastSvc.type];
    last = {
      name, date: fmt(lastSvc.date), count: set.size,
      delta: d === null ? `First ${name} on record` : `${d > 0 ? '+' + d : d} vs last ${name}`,
      deltaFg: d === null || d === 0 ? C.muted : d > 0 ? C.up : C.down,
      l: cnt(p => p.kind === 'leader'), n: cnt(p => p.owner === 'Nelson'), e: cnt(p => p.owner === 'Ella'), tot,
    };
  }

  const newP = firsts.filter(p => p.key === 'new')
    .sort((a, b) => (a.firstVisit! < b.firstVisit! ? -1 : a.firstVisit! > b.firstVisit! ? 1 : b.attended! - a.attended!));


  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 2px' }}>
        <div style={{ flex: 1 }}>
          <div className="eyebrow">LOVE CELL · {fmt(today)}</div>
          <div className="title">Hi, Nelson</div>
        </div>
        <div onClick={() => set({ add: {} })} aria-label="Add someone new" role="button" className="tap"
          style={{ width: 48, height: 48, borderRadius: 24, background: C.ink, color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, lineHeight: 1 }}>+</div>
      </div>

      <div style={{ background: C.ink, color: '#FFF', borderRadius: 22, padding: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 54, height: 58, flex: 'none', borderRadius: 14, background: '#FFF', color: C.ink, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.05 }}>
          <div className="mono" style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase' }}>{weekdayShort(next.date)}</div>
          <div style={{ fontSize: 22, fontWeight: 600 }}>{dayNum(next.date)}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: '.08em', color: '#B8B6AE' }}>NEXT · {when}</div>
          <div style={{ fontSize: 17, fontWeight: 600 }}>{SVC_NAME[next.type]}</div>
        </div>
        {nextOpen ? (
          <button onClick={() => go('mark', { svcId: next.id })}
            style={{ height: 44, padding: '0 16px', borderRadius: 12, border: 'none', background: C.accent, color: C.ink, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>Attendance</button>
        ) : (
          <div className="mono" style={{ fontSize: 10, color: '#B8B6AE', textAlign: 'right', lineHeight: 1.4, flex: 'none' }}>OPENS ON<br />THE DAY</div>
        )}
      </div>

      {last && (
        <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div className="card-title">Last service</div>
              <div className="sub">{last.name} · {last.date}</div>
            </div>
            <div onClick={() => set({ reportId: lastSvc.id })} className="pill-btn dark">Report</div>
          </div>
          <div onClick={() => go('mark', { svcId: lastSvc.id })} className="tap" style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <div style={{ fontSize: 40, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.04em' }}>{last.count}</div>
            <div className="mono" style={{ fontSize: 12, fontWeight: 600, color: last.deltaFg }}>{last.delta}</div>
          </div>
          <div style={{ display: 'flex', gap: 3, height: 10 }}>
            {[[last.l, C.ink], [last.n, C.accent], [last.e, C.ella]].map(([n, bg], i) => (
              <div key={i} style={{ height: 10, borderRadius: 3, background: bg as string, width: ((n as number) / last.tot) * 100 + '%' }} />
            ))}
          </div>
          <div className="legend">
            <span><span className="sq" style={{ background: C.ink }} />Leaders {last.l}</span>
            <span><span className="sq" style={{ background: C.accent }} />Nelson's {last.n}</span>
            <span><span className="sq" style={{ background: C.ella }} />Ella's {last.e}</span>
          </div>
        </div>
      )}

      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
        <div onClick={showNew} className="tap" style={{ padding: 14, borderRight: `1px solid ${C.line}` }}>
          <div className="small">First-timers</div>
          <div className="big">{firsts.length}</div>
          <div className="mono" style={{ fontSize: 11, color: C.up }}>{newWeek} of them new this week</div>
        </div>
        <div onClick={() => go('stats', { sv: 'numbers' })} className="tap" style={{ padding: 14, borderRight: `1px solid ${C.line}` }}>
          <div className="small">Retention</div>
          <div className="big">{ret.rate}%</div>
          <div className="mono" style={{ fontSize: 11, color: C.muted }}>{ret.back} of {ret.of} came back</div>
        </div>
        <div onClick={() => go('follow')} className="tap" style={{ padding: 14 }}>
          <div className="small">To follow up</div>
          <div className="big" style={{ color: follow.total - follow.done ? C.down : C.ink }}>{follow.total - follow.done}</div>
          <div className="mono" style={{ fontSize: 11, color: C.muted }}>{follow.done ? `${follow.done} reached · ` : ''}see who →</div>
        </div>
      </div>

      <ServiceChart />

      <div className="card" style={{ padding: '6px 16px 4px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 0 2px' }}>
          <div className="card-title">New people</div>
          <div onClick={showNew} className="tap" style={{ fontSize: 13, fontWeight: 500, color: C.link }}>All {newP.length} →</div>
        </div>
        <div className="small" style={{ paddingBottom: 8 }}>Each dot is a service since they first came. Filled means they came.</div>
        {newP.slice(0, 5).map(p => {
          const o = ownerOf(p);
          return (
            <div key={p.id} onClick={() => set({ personId: p.id })} className="row tap" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 0' }}>
              <Av name={p.name} o={o} size={32} radius={10} font={13} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>{p.name}</div>
                <div className="small">Week {p.week} of 8 · came {p.attended} of {p.held}</div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                {svcs.filter(s => s.date >= p.firstVisit!).map(s => {
                  const on = sets[s.id].has(p.id);
                  return <span key={s.id} style={{ width: 12, height: 12, boxSizing: 'border-box', borderRadius: 6, background: on ? o.solid : 'transparent', border: `1.5px solid ${on ? o.solid : C.dashed}` }} />;
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div onClick={() => go('stats')} className="card tap" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div className="card-title">Retention, attendance and helpers</div>
          <div className="small">Retention, averages, and who has no helper yet</div>
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.link }}>Stats →</div>
      </div>
      <div onClick={() => set({ feedback: true })} className="dashed-btn"><span>✎</span>Something to fix or add? Send feedback</div>
    </div>
  );
}

