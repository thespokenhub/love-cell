import { gone } from '../core/rules';
import { fmtShort } from '../core/dates';
import { retention, sentOut, stillComing, trend, withoutHelper } from '../core/stats';
import { helperStats } from '../derive';
import { useStore } from '../store';
import { C, ownerOf } from '../theme';
import { Av, Header, Seg, type Explain } from '../ui';
import { FirstTimersChart, OwnerSplit, ServiceChart } from './Charts';
import { AfterEightCard, CameBackCard, NumberTiles, TitleRow, useExplain } from './Numbers';

export default function Stats() {
  const { c, ui, set } = useStore();
  return (
    <div className="page">
      <Header eyebrow="STATS" title="At a glance" sub={`Since ${c.svcs.length ? fmtShort(c.svcs[0].date) : '—'} · ${c.svcs.length} services`} />
      <Seg fill value={ui.sv} onChange={sv => set({ sv })} options={[['numbers', 'Numbers'], ['helpers', 'Helpers']]} />
      {ui.sv === 'numbers' && <>
        <RetentionTiles />
        <AverageCard />
        <ServiceChart count={8} />
        <CameBackCard />
        <NumberTiles />
        <AfterEightCard />
        <FirstTimersChart />
        <OwnerSplit />
        <SentOutCard />
      </>}
      {ui.sv === 'helpers' && <HelperStats />}
    </div>
  );
}

function RetentionTiles() {
  const { c, go } = useStore();
  const x = useExplain();
  const r = retention(c), s = stillComing(c);
  const rn = retention(c, 'Nelson'), re = retention(c, 'Ella');
  const e: Explain = {
    title: 'Retention rate', value: `${r.rate}%`,
    body: [
      `Of the first-timers who've had a chance to come back, ${r.back} of ${r.of} came to at least one more service.`,
      `Your people: ${rn.back} of ${rn.of} (${rn.rate}%). Ella's people: ${re.back} of ${re.of} (${re.rate}%).`,
      'People whose first visit was the latest service are left out until there has been another one.',
      `Still coming is different: of all ${s.of} first-timers, ${s.n} have been to a service in the last 3 weeks (${s.rate}%).`,
    ],
    action: { label: 'See who came once', onClick: () => go('people', { pf: 'once', po: 'all', pq: '', pv: 'people' }) },
  };
  const part = (label: string, color: string, v: { rate: number; back: number; of: number }) => (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted }}><span className="sq" style={{ background: color }} />{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{v.rate}%</div>
      <div className="mono" style={{ fontSize: 11, color: C.muted }}>{v.back} of {v.of}</div>
    </div>
  );
  return (
    <div onClick={() => x.show(e)} className="card pad tap" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <TitleRow title="Retention rate" onAsk={() => x.show(e)} sub={<div className="sub">First-timers who came back at least once</div>} />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1, color: C.accent }}>{r.rate}%</div>
        <div className="mono" style={{ fontSize: 12, color: C.muted }}>{r.back} of {r.of} came back</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, borderTop: `1px solid ${C.divider}`, paddingTop: 12 }}>
        {part("Nelson's", C.accent, rn)}
        {part("Ella's", C.ella, re)}
        <div>
          <div style={{ fontSize: 12, color: C.muted }}>Still coming</div>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>{s.rate}%</div>
          <div className="mono" style={{ fontSize: 11, color: C.muted }}>{s.n} of {s.of}</div>
        </div>
      </div>
      {x.sheet}
    </div>
  );
}

function AverageCard() {
  const { c } = useStore();
  const x = useExplain();
  const t = trend(c);
  const up = (t.change ?? 0) > 0, down = (t.change ?? 0) < 0;
  const e: Explain = {
    title: 'Average attendance', value: String(t.now),
    body: [
      `On average, ${t.now} people came to each of the last 4 services.`,
      t.before != null ? `The 4 before that averaged ${t.before}.` : 'There aren’t 8 services yet to compare.',
      'Everyone marked here counts, leaders included.',
    ],
  };
  return (
    <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <TitleRow title="Average attendance" onAsk={() => x.show(e)} sub={<div className="sub">At the last 4 services, compared with the 4 before</div>} />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1 }}>{t.now}</div>
        {t.change != null && (
          <div className="mono" style={{ fontSize: 12, fontWeight: 600, color: up ? C.up : down ? C.down : C.muted }}>
            {up ? '+' : ''}{t.change} vs the 4 before ({t.before})
          </div>
        )}
      </div>
      {x.sheet}
    </div>
  );
}

function HelperStats() {
  const { data, c, go, set } = useStore();
  const helpers = c.people.filter(p => p.helper);
  const none = withoutHelper(c);
  const covered = c.people.filter(p => p.helperId && c.byId[p.helperId]?.helper && !gone(p)).length;
  const last = c.svcs[c.svcs.length - 1];
  const rows = helpers.map(h => {
    const hs = helperStats(data, c, h);
    const atLast = last ? hs.mine.filter(p => c.sets[last.id].has(p.id)).length : 0;
    return { h, hs, atLast };
  }).sort((a, b) => b.hs.mine.length - a.hs.mine.length);
  const tile = (label: string, v: number, color?: string, onClick?: () => void) => (
    <div onClick={onClick} className={'card' + (onClick ? ' tap' : '')} style={{ borderRadius: 16, padding: 14 }}>
      <div className="small">{label}</div>
      <div className="big" style={{ color: color || C.ink }}>{v}</div>
    </div>
  );
  const byHelper = () => go('people', { pv: 'byhelper', po: 'all' });
  return <>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
      {tile('Helpers', helpers.length, undefined, () => go('people', { pv: 'helpers' }))}
      {tile("Shepherds' meetings", (data.meetings || []).length, undefined, () => go('people', { pv: 'helpers' }))}
      {tile('People with a helper', covered, undefined, byHelper)}
      {tile('No helper yet', none.length, none.length ? C.down : undefined, byHelper)}
    </div>
    <div className="card list" style={{ padding: '0 14px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 44px 58px 48px', gap: 6, padding: '12px 0 8px' }} className="label">
        <div>HELPER</div><div style={{ textAlign: 'right' }}>PEOPLE</div><div style={{ textAlign: 'right' }}>AT LAST</div><div style={{ textAlign: 'right' }}>CAME</div>
      </div>
      {rows.map(({ h, hs, atLast }) => (
        <div key={h.id} onClick={() => set({ personId: h.id })} className="row tap" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 44px 58px 48px', gap: 6, alignItems: 'center', padding: '10px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Av name={h.name} o={ownerOf(h)} size={26} radius={8} font={11} />
            <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</span>
          </div>
          <div className="mono" style={{ textAlign: 'right', fontSize: 13, fontWeight: 600 }}>{hs.mine.length}</div>
          <div className="mono" style={{ textAlign: 'right', fontSize: 13, color: hs.mine.length ? C.ink : C.faintText }}>{hs.mine.length ? `${atLast}/${hs.mine.length}` : '—'}</div>
          <div className="mono" style={{ textAlign: 'right', fontSize: 13 }}>{hs.svc}</div>
        </div>
      ))}
      <div className="row small" style={{ padding: '10px 0 12px', lineHeight: 1.45 }}>
        People: how many they look after. At last: how many of them came to the last service. Came: the helper's own attendance at the last 4 services.
      </div>
    </div>
    <div onClick={byHelper} className="dashed-btn">See everyone grouped by helper →</div>
  </>;
}

/** People moved to other cells in the bacenta: sent out, not lost. */
function SentOutCard() {
  const { c, go } = useStore();
  const s = sentOut(c);
  return (
    <div onClick={() => go('people', { pf: 'moved', po: 'all', pq: '', pv: 'people' })} className="card pad tap" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div className="card-title">Sent to other cells</div>
        <div style={{ fontSize: 22, fontWeight: 600, color: '#1F6B5A' }}>{s.total}</div>
      </div>
      {s.total === 0 ? <div className="sub">Nobody yet.</div> : s.byCell.map(([cell, n]) => (
        <div key={cell} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
          <span style={{ color: cell === 'Cell not picked yet' ? C.muted : C.ink }}>{cell}</span>
          <span className="mono" style={{ fontWeight: 600 }}>{n}</span>
        </div>
      ))}
    </div>
  );
}
