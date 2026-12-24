import { useId, type ReactNode } from "react";
import { cx } from "../core";
import { toWesternDigits } from "../i18n";
import { useDirection, useStrings } from "../react/provider";

export interface Series { id: string; label: string; values: number[] }

interface Base {
  /** Accessible name; also the table caption. Required: a chart with no name is not accessible. */
  title: string;
  /** Category labels (x axis), already formatted by the product. */
  categories: string[];
  /** Format a value for labels and the table. Default: Western digits, max 2 decimals. */
  formatValue?: (n: number) => string;
  /** Show the data table (always in the DOM for assistive tech; visible when true). */
  showTable?: boolean;
  className?: string;
  height?: number;
}

const defaultFormat = (n: number) => toWesternDigits(String(Math.round(n * 100) / 100));
const W = 320;
const M = { t: 12, r: 12, b: 28, l: 36 };

function Frame({ title, desc, children, height }: { title: string; desc?: string; children: ReactNode; height: number }) {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-labelledby={`${id}t`} aria-describedby={desc ? `${id}d` : undefined} className="kui-chart__svg" preserveAspectRatio="xMidYMid meet">
      <title id={`${id}t`}>{title}</title>
      {desc ? <desc id={`${id}d`}>{desc}</desc> : null}
      {children}
    </svg>
  );
}

function DataTable({ title, categories, series, format, visible }: { title: string; categories: string[]; series: Series[]; format: (n: number) => string; visible: boolean }) {
  return (
    <table className={visible ? "kui-chart__table" : "kui-sr-only"}>
      <caption>{title}</caption>
      <thead><tr><th scope="col">{title}</th>{series.map((s) => <th key={s.id} scope="col">{s.label}</th>)}</tr></thead>
      <tbody>{categories.map((c, i) => <tr key={c + i}><th scope="row">{c}</th>{series.map((s) => <td key={s.id}>{s.values[i] === undefined ? "" : format(s.values[i]!)}</td>)}</tr>)}</tbody>
    </table>
  );
}

function scale(series: Series[]) {
  const all = series.flatMap((s) => s.values);
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  return { min, max: max === min ? min + 1 : max };
}

/** Legend with a marker AND a label per series, so colour is never the only cue (WCAG 1.4.1). */
function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return <ul className="kui-chart__legend">{series.map((s, i) => <li key={s.id}><svg width="14" height="10" aria-hidden="true"><Marker i={i} x={7} y={5} /></svg>{s.label}</li>)}</ul>;
}
function Marker({ i, x, y }: { i: number; x: number; y: number }) {
  const c = { fill: `var(--kui-chart-${(i % 6) + 1})`, stroke: "var(--kx-surface)", strokeWidth: 1, "data-series": i % 6 };
  switch (i % 4) {
    case 0: return <circle cx={x} cy={y} r={4} {...c} />;
    case 1: return <rect x={x - 4} y={y - 4} width={8} height={8} {...c} />;
    case 2: return <path d={`M${x} ${y - 5}L${x + 5} ${y + 4}L${x - 5} ${y + 4}Z`} {...c} />;
    default: return <path d={`M${x} ${y - 5}L${x + 5} ${y}L${x} ${y + 5}L${x - 5} ${y}Z`} {...c} />;
  }
}

export interface BarChartProps extends Base { series: Series[] }
/** Grouped vertical bars. In RTL the categories run right to left. */
export function BarChart({ title, categories, series, formatValue = defaultFormat, showTable = false, className, height = 200 }: BarChartProps) {
  const dir = useDirection();
  const { min, max } = scale(series);
  const iw = W - M.l - M.r, ih = height - M.t - M.b;
  const band = iw / Math.max(1, categories.length);
  const bw = (band * 0.7) / Math.max(1, series.length);
  const y = (v: number) => M.t + ih - ((v - min) / (max - min)) * ih;
  const rtl = dir === "rtl";
  const bx = (ci: number, si: number) => { const off = band * 0.15 + si * bw; return rtl ? W - M.r - (ci * band + off) - bw : M.l + ci * band + off; };
  return (
    <figure className={cx("kui-chart", className)}>
      <Frame title={title} height={height}>
        {[0, 0.5, 1].map((f) => { const v = min + (max - min) * f; return <g key={f}><line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} className="kui-chart__grid" /><text x={rtl ? W - 4 : 4} y={y(v) + 3} textAnchor={rtl ? "end" : "start"} className="kui-chart__tick">{formatValue(v)}</text></g>; })}
        {series.map((s, si) => s.values.map((v, ci) => <rect key={`${s.id}${ci}`} x={bx(ci, si)} y={Math.min(y(v), y(0))} width={bw} height={Math.abs(y(v) - y(0))} fill={`var(--kui-chart-${(si % 6) + 1})`} rx={2} data-series={si % 6} />))}
        {categories.map((c, ci) => <text key={c + ci} x={bx(ci, 0) + (bw * series.length) / 2} y={height - 10} textAnchor="middle" className="kui-chart__tick">{c}</text>)}
      </Frame>
      <Legend series={series} />
      <DataTable title={title} categories={categories} series={series} format={formatValue} visible={showTable} />
    </figure>
  );
}

export interface LineChartProps extends Base { series: Series[] }
/** Lines with a distinct marker per series. */
export function LineChart({ title, categories, series, formatValue = defaultFormat, showTable = false, className, height = 200 }: LineChartProps) {
  const dir = useDirection();
  const { min, max } = scale(series);
  const iw = W - M.l - M.r, ih = height - M.t - M.b;
  const n = Math.max(2, categories.length);
  const rtl = dir === "rtl";
  const x = (i: number) => (rtl ? W - M.r - (i / (n - 1)) * iw : M.l + (i / (n - 1)) * iw);
  const y = (v: number) => M.t + ih - ((v - min) / (max - min)) * ih;
  return (
    <figure className={cx("kui-chart", className)}>
      <Frame title={title} height={height}>
        {[0, 0.5, 1].map((f) => { const v = min + (max - min) * f; return <g key={f}><line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} className="kui-chart__grid" /><text x={rtl ? W - 4 : 4} y={y(v) + 3} textAnchor={rtl ? "end" : "start"} className="kui-chart__tick">{formatValue(v)}</text></g>; })}
        {series.map((s, si) => (
          <g key={s.id}>
            <polyline fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" stroke={`var(--kui-chart-${(si % 6) + 1})`} data-series={si % 6} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            {s.values.map((v, i) => <Marker key={i} i={si} x={x(i)} y={y(v)} />)}
          </g>
        ))}
        {categories.map((c, i) => <text key={c + i} x={x(i)} y={height - 10} textAnchor="middle" className="kui-chart__tick">{c}</text>)}
      </Frame>
      <Legend series={series} />
      <DataTable title={title} categories={categories} series={series} format={formatValue} visible={showTable} />
    </figure>
  );
}

export interface SparklineProps { title: string; values: number[]; formatValue?: (n: number) => string; className?: string; width?: number; height?: number }
/** Tiny trend line. The title (required) states the meaning; the hidden text lists first, last, min and max values. */
export function Sparkline({ title, values, formatValue = defaultFormat, className, width = 96, height = 28 }: SparklineProps) {
  const id = useId();
  const t = useStrings();
  if (values.length === 0) return <span className={cx("kui-chart kui-chart--spark", className)} role="img" aria-label={`${title}: ${t("chart.noData")}`} />;
  const min = Math.min(...values), max = Math.max(...values), span = max === min ? 1 : max - min;
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * (width - 4) + 2},${height - 3 - ((v - min) / span) * (height - 6)}`).join(" ");
  return (
    <span className={cx("kui-chart kui-chart--spark", className)}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={id}>
        <title id={id}>{`${title}: ${formatValue(values[0]!)} - ${formatValue(values[values.length - 1]!)} (${formatValue(min)} / ${formatValue(max)})`}</title>
        <polyline fill="none" stroke="var(--kui-chart-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={pts} />
      </svg>
    </span>
  );
}

export interface DonutProps { title: string; slices: Array<{ id: string; label: string; value: number }>; formatValue?: (n: number) => string; showTable?: boolean; className?: string; size?: number }
/** Donut with direct slice labels in the legend (label plus value), never colour alone. */
export function Donut({ title, slices, formatValue = defaultFormat, showTable = false, className, size = 140 }: DonutProps) {
  const total = slices.reduce((a, s) => a + Math.max(0, s.value), 0);
  const r = size / 2 - 8, c = size / 2, circ = 2 * Math.PI * r;
  let acc = 0;
  const t = useStrings();
  return (
    <figure className={cx("kui-chart kui-chart--donut", className)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title} className="kui-chart__svg">
        {total === 0 ? <circle cx={c} cy={c} r={r} fill="none" stroke="var(--kx-border)" strokeWidth={14} /> : slices.map((s, i) => {
          const len = (Math.max(0, s.value) / total) * circ; const el = <circle key={s.id} cx={c} cy={c} r={r} fill="none" stroke={`var(--kui-chart-${(i % 6) + 1})`} strokeWidth={14} strokeDasharray={`${len} ${circ - len}`} data-series={i % 6} strokeDashoffset={-acc} transform={`rotate(-90 ${c} ${c})`} />; acc += len; return el;
        })}
      </svg>
      <ul className="kui-chart__legend">{slices.map((s, i) => <li key={s.id}><svg width="14" height="10" aria-hidden="true"><Marker i={i} x={7} y={5} /></svg>{s.label}: {formatValue(s.value)}{total ? ` (${Math.round((s.value / total) * 100)}%)` : ""}</li>)}</ul>
      {total === 0 ? <p className="kui-chart__empty">{t("chart.noData")}</p> : null}
      <DataTable title={title} categories={slices.map((s) => s.label)} series={[{ id: "v", label: title, values: slices.map((s) => s.value) }]} format={formatValue} visible={showTable} />
    </figure>
  );
}
