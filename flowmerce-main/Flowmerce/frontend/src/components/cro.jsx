'use client';
/* Building blocks for the CRO page (views/Cro.jsx). */
import { Icon } from './Icon';
import { CountUp } from './motion';
import { ComparePicker, DateRangePicker } from './croDates';
import { Button, Empty, ErrorState, LoadingBlock } from './ui';
import { explainError, signedPct } from '../lib/cro';
import { fmtDate, timeAgo } from '../lib/format';

/** Loading, explained errors, then `children(data)` with the order-data note on top when the copy is incomplete. */
export function CroGate({ query, children, rows = 5 }) {
    const { data, error, reload, loading } = query;
    if (error) return <ExplainedError error={error} onRetry={reload}/>;
    if (!data) return <LoadingBlock rows={rows}/>;
    // Still showing the previous answer while a new one loads (another range): dim it, after a short delay.
    return (<div className={`col cro-page${loading ? ' cro-stale' : ''}`} style={{ gap: 16 }} aria-busy={loading || undefined}>
      <OrderDataNote state={data.order_data} from={data.from}/>
      {children(data)}
    </div>);
}

/** An API error with a plain explanation for the codes CRO knows (missing Shopify analytics access, setup). */
export function ExplainedError({ error, onRetry }) {
    const ex = explainError(error);
    if (!ex) return <ErrorState error={error} onRetry={onRetry}/>;
    return (<div className={`callout ${ex.tone}`} role="alert">
      <Icon name="alert"/>
      <div style={{ flex: 1 }}><b>{ex.title}.</b> {ex.text}</div>
      {onRetry ? <Button size="sm" icon="refresh" onClick={onRetry}>Retry</Button> : null}
    </div>);
}

/** Says when CRO's copy of the store's orders is incomplete or behind, so partial figures are never read as real. */
export function OrderDataNote({ state, from }) {
    if (state?.available_from && from && from < state.available_from) {
        return (<div className="callout warn"><Icon name="alert"/>
          <div>CRO&rsquo;s copy of this store&rsquo;s orders starts on <b>{fmtDate(state.available_from)}</b>, so order figures before that day are
            missing (sessions and conversion come from Shopify and are complete). History builds up from now on.</div></div>);
    }
    if (!state || (state.first_load_complete && !state.note)) return null;
    const tone = state.first_load_complete ? 'warn' : 'info';
    return (<div className={`callout ${tone}`}>
      <Icon name={state.first_load_complete ? 'alert' : 'loader'} className={state.first_load_complete ? '' : 'spin'}/>
      <div>
        {state.note}
        {state.synced_up_to ? <span className="muted"> Orders read up to {timeAgo(state.synced_up_to)}.</span> : null}
      </div>
    </div>);
}

/** A KPI card for one metric block from the API: value, baseline and change, or "too early to compare". */
export function KpiTile({ label, block, format, foot }) {
    const b = block || {};
    const change = b.change_pct;
    const tone = change === null || change === undefined || b.too_early ? 'flat' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
    return (<div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${b.value === null || b.value === undefined ? 'na' : ''}`}>
        {b.value === null || b.value === undefined ? 'Unavailable' : <CountUp value={format(b.value)}/>}
      </div>
      <div className="kpi-foot">
        {b.too_early
            ? <span className="muted" title="Below about 20 orders or 500 sessions a % change is mostly noise">Too early to compare</span>
            : <><span className={`delta ${tone}`}>{signedPct(change)}</span> <span className="muted">{b.baseline_label}{b.baseline_value !== null && b.baseline_value !== undefined ? ` (${format(b.baseline_value)})` : ''}</span></>}
        {foot ? <div className="muted xs">{foot}</div> : null}
      </div>
    </div>);
}

/** A small segmented control: `options` are { key, label }. */
export function Seg({ options, value, onChange, label, size = 'sm' }) {
    return (<div className={`seg ${size}`} role="group" aria-label={label} style={{ flexWrap: 'wrap', maxWidth: '100%' }}>
      {options.map((o) => (<button key={o.key} type="button" aria-pressed={o.key === value} onClick={() => onChange(o.key)}>{o.label}</button>))}
    </div>);
}

/** Empty state for lists, with the order-data note when the reason is an unfinished first load. */
export function CroEmpty({ title, children, icon = 'inbox' }) {
    return <Empty icon={icon} title={title}>{children}</Empty>;
}

/* ------------------------------------------------------------------ date range */
/** The date range and its comparison, picked like in Shopify Analytics (components/croDates.jsx). `value` is
 * { r, from, to, cmp, cfrom }; onChange gets { r, from, to } from the date picker or { cmp, cfrom } from the
 * comparison picker. `tab` names a tab with its own days (lib/cro.js TAB_DATES). The days are said once, on the button
 * (owner, 30 Dec 2026); their exact dates are its hover text and inside the picker. */
export function RangeBar({ value, onChange, today, tab }) {
    return (<div className="col" style={{ gap: 6 }}>
      <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
        <DateRangePicker value={value} today={today} onChange={onChange} tab={tab}/>
        <ComparePicker range={value} value={{ cmp: value.cmp, cfrom: value.cfrom }} onChange={onChange} tab={tab}/>
      </div>
      {value.to >= today ? <div className="muted small">Today is still running</div> : null}
    </div>);
}

/* ------------------------------------------------------------------ Home */
