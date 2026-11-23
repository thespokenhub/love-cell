import { Fragment } from 'react';
import { fmtShort } from '../core/dates';
import { cohorts, coreGroup, retention, stillComing, trend, withoutHelper } from '../core/stats';
import { helperStats } from '../derive';
import { useStore } from '../store';
import { C, ownerOf } from '../theme';
import { Ask, Av, Header, Seg, type Explain } from '../ui';
import { FirstTimersChart, OwnerSplit, ServiceChart } from './Charts';
import { AfterEightCard, CameBackCard, NumberTiles, TitleRow, useExplain } from './Numbers';

export default function Stats() {
  const { c, ui, set } = useStore();
  return (
    <div className="page">
      <Header eyebrow="STATS" title="At a glance" sub={`Since ${c.svcs.length ? fmtShort(c.svcs[0].date) : '—'} · ${c.svcs.length} services`} />
      <Seg fill value={ui.sv} onChange={sv => set({ sv })} options={[['retention', 'Retention'], ['attendance', 'Attendance'], ['helpers', 'Helpers']]} />
      {ui.sv === 'retention' && <>
        <RetentionTiles />
        <CohortCard />
        <CameBackCard />
        <AfterEightCard />
      </>}
      {ui.sv === 'attendance' && <>
        <TrendCard />
        <ServiceChart count={8} />
        <NumberTiles />
        <CoreGroupCard />
        <FirstTimersChart />
        <OwnerSplit />
      </>}
      {ui.sv === 'helpers' && <HelperStats />}
    </div>
  );
}

const Tile = ({ label, value, note, color, e, onAsk }: { label: string; value: string; note: string; color?: string; e: Explain; onAsk: (e: Explain) => void }) => (
  <div onClick={() => onAsk(e)} className="card tap" style={{ borderRadius: 16, padding: 14 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
      <div className="small">{label}</div>
      <Ask label={label} onClick={() => onAsk(e)} />
    </div>
    <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.03em', color: color || C.ink }}>{value}</div>
    <div className="mono" style={{ fontSize: 11, color: C.muted }}>{note}</div>
  </div>
);

function RetentionTiles() {
  const { c, go } = useStore();
  const x = useExplain();
  const r = retention(c), s = stillComing(c);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 8 }}>
      <Tile label="Retention rate" value={`${r.rate}%`} note={`${r.back} of ${r.of} came back`} color={C.accent} onAsk={x.show} e={{
        title: 'Retention rate', value: `${r.rate}%`,
        body: [
          `Of the first-timers who've had a chance to come back, ${r.back} of ${r.of} came to at least one more service.`,
          'People whose first visit was the latest service are left out until there has been another one.',
          'This is the number to grow: it shows whether first-timers are staying.',
        ],
        action: { label: 'See who came once', onClick: () => go('people', { pf: 'once', po: 'all', pq: '', pv: 'people' }) },
      }} />
      <Tile label="Still coming" value={`${s.rate}%`} note={`${s.n} of ${s.of} seen in 3 weeks`} onAsk={x.show} e={{
        title: 'Still coming', value: `${s.rate}%`,
        body: [
          `Of all ${s.of} first-timers so far, ${s.n} have been to a service in the last 3 weeks.`,
          'Retention rate asks "did they come back at all?". This asks "are they still with us now?".',
        ],
        action: { label: 'See who to follow up', onClick: () => go('follow') },
      }} />
      {x.sheet}
    </div>
  );
}

/** Each row is the people who first came in one week; each box is the share of them at a service 1, 2, 3… weeks later. */
function CohortCard() {
  const { c } = useStore();
  const x = useExplain();
  const rows = cohorts(c, 6);
  const shade = (v: number) => `rgba(255, 91, 31, ${0.12 + (v / 100) * 0.88})`;
  const e: Explain = {
    title: 'Week by week',
    body: [
      'Each row is the people who came for the first time in one week, with how many of them there were.',
      'Each box is how many of that group came to a service 1, 2, 3… weeks later. Darker means more came back.',
      'A dash means that week hasn’t happened yet, or there was no service that week.',
      'If the boxes stay dark along a row, that group is staying. If they fade, that group needs following up.',
    ],
  };
  return (
    <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <TitleRow title="Week by week" onAsk={() => x.show(e)} sub={<div className="sub">How many of each week's new people came back later</div>} />
      <div style={{ overflowX: 'auto' }} className="noscroll">
        <div style={{ display: 'grid', gridTemplateColumns: '78px repeat(6, minmax(34px, 1fr))', gap: 4, minWidth: 300 }}>
          <div className="label">FIRST CAME</div>
          {[1, 2, 3, 4, 5, 6].map(i => <div key={i} className="label" style={{ textAlign: 'center' }}>+{i} WK</div>)}
          {rows.map(r => <Fragment key={r.week}>
            <div style={{ fontSize: 12, lineHeight: 1.2, alignSelf: 'center' }}>
              <div style={{ fontWeight: 600 }}>{fmtShort(r.week)}</div>
              <div className="mono" style={{ fontSize: 10, color: C.muted }}>{r.size} people</div>
            </div>
            {r.cells.map((v, i) => (
              <div key={r.week + i} className="mono" style={{ height: 34, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600,
                background: v == null ? C.track : shade(v), color: v == null ? C.faintText : v >= 55 ? '#FFF' : C.ink }}>
                {v == null ? '–' : `${v}%`}
              </div>
            ))}
          </Fragment>)}
        </div>
      </div>
      {x.sheet}
    </div>
  );
}

function TrendCard() {
  const { c } = useStore();
  const x = useExplain();
  const t = trend(c);
  const up = (t.change ?? 0) > 0, down = (t.change ?? 0) < 0;
  const e: Explain = {
    title: 'Lately', value: String(t.now),
    body: [
      `On average, ${t.now} people came to each of the last 4 services.`,
      t.before != null ? `The 4 before that averaged ${t.before}.` : 'There aren’t 8 services yet to compare.',
      'Everyone marked here counts, leaders included.',
    ],
  };
  return (
    <div className="card pad" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <TitleRow title="Lately" onAsk={() => x.show(e)} sub={<div className="sub">Average at the last 4 services</div>} />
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

function CoreGroupCard() {
  const { c, set } = useStore();
  const x = useExplain();
  const g = coreGroup(c);
  const e: Explain = {
    title: 'Core group', value: String(g.people.length),
    body: [
      `Members who came to at least 3 in 4 of the last ${g.services} services.`,
      'These are the people you can count on, and the people most ready to help others.',
    ],
  };
  return (
    <div className="card" style={{ padding: '6px 14px 4px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '10px 0 8px' }}>
        <TitleRow title={`Core group · ${g.people.length}`} onAsk={() => x.show(e)} sub={<div className="sub">At 3 in 4 of the last {g.services} services</div>} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingBottom: 12 }}>
        {g.people.map(p => (
          <div key={p.id} onClick={() => set({ personId: p.id })} className="tap"
            style={{ display: 'flex', alignItems: 'center', gap: 6, height: 30, padding: '0 10px 0 4px', borderRadius: 9, border: `1px solid ${C.line}`, fontSize: 13 }}>
            <Av name={p.name} o={ownerOf(p)} size={22} radius={6} font={10} />{p.name}
          </div>
        ))}
        {!g.people.length && <div className="small">Nobody yet.</div>}
      </div>
      {x.sheet}
    </div>
  );
}

function HelperStats() {
  const { data, c, go, set } = useStore();
  const helpers = c.people.filter(p => p.helper);
  const none = withoutHelper(c);
  const covered = c.people.filter(p => p.helperId && c.byId[p.helperId]?.helper && !p.left).length;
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
