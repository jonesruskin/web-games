/** Turns player results into pacing statistics and readable reports. */
import type { PlayerResult } from "./player";

export interface MilestoneSpec {
  readonly id: string;
  readonly label: string;
  /** Target value in the report's unit (e.g. minutes), if the design sets one. */
  readonly target?: number;
  /** Shown next to the target, e.g. "~26 min". */
  readonly targetText?: string;
}

export interface Percentiles {
  readonly p10: number | null;
  readonly p50: number | null;
  readonly p90: number | null;
  readonly mean: number | null;
  /** Share of players who reached it (milestones) — always 1 for metrics. */
  readonly reached: number;
  readonly n: number;
}

export interface Report {
  readonly title: string;
  readonly unit: string;
  readonly players: number;
  readonly styles: readonly string[];
  readonly generatedAt: string;
  readonly settings: Record<string, string | number>;
  readonly milestones: readonly (MilestoneSpec & { readonly all: Percentiles; readonly byStyle: Record<string, Percentiles> })[];
  readonly metrics: readonly { readonly id: string; readonly label: string; readonly all: Percentiles; readonly byStyle: Record<string, Percentiles> }[];
  /** Median of each sampled series over time, per style. */
  readonly series: Record<string, Record<string, number[]>>;
  readonly sampleUnit: string;
  readonly sampleStep: number;
}

export function percentiles(values: readonly (number | null)[]): Percentiles {
  const n = values.length;
  const xs = values.filter((v): v is number => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  if (xs.length === 0) return { p10: null, p50: null, p90: null, mean: null, reached: 0, n };
  const at = (q: number) => {
    const pos = (xs.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const a = xs[lo] as number;
    const b = xs[hi] as number;
    return a + (b - a) * (pos - lo);
  };
  const mean = xs.reduce((s, v) => s + v, 0) / xs.length;
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9), mean, reached: n === 0 ? 0 : xs.length / n, n };
}

export interface SummarizeOptions {
  readonly title: string;
  readonly unit: string;
  /** Converts a tick count to the report unit. */
  readonly ticksToUnit: (ticks: number) => number;
  readonly milestones: readonly MilestoneSpec[];
  readonly metrics: readonly { readonly id: string; readonly label: string }[];
  readonly settings: Record<string, string | number>;
  readonly sampleUnit: string;
  readonly sampleStep: number;
}

export function summarize(results: readonly PlayerResult[], o: SummarizeOptions): Report {
  const styles = [...new Set(results.map((r) => r.style))];
  const groups = (pick: (r: PlayerResult) => number | null) => {
    const byStyle: Record<string, Percentiles> = {};
    for (const st of styles) byStyle[st] = percentiles(results.filter((r) => r.style === st).map(pick));
    return { all: percentiles(results.map(pick)), byStyle };
  };
  const series: Record<string, Record<string, number[]>> = {};
  for (const st of styles) {
    const rs = results.filter((r) => r.style === st);
    const keys = new Set(rs.flatMap((r) => Object.keys(r.samples)));
    for (const k of keys) {
      const len = Math.max(...rs.map((r) => r.samples[k]?.length ?? 0));
      (series[k] ??= {})[st] = Array.from({ length: len }, (_, i) => percentiles(rs.map((r) => r.samples[k]?.[i] ?? null)).p50 ?? 0);
    }
  }
  return {
    title: o.title,
    unit: o.unit,
    players: results.length,
    styles,
    generatedAt: new Date().toISOString(),
    settings: o.settings,
    milestones: o.milestones.map((m) => ({
      ...m,
      ...groups((r) => {
        const t = r.milestones[m.id];
        return t === null || t === undefined ? null : o.ticksToUnit(t);
      }),
    })),
    metrics: o.metrics.map((m) => ({ ...m, ...groups((r) => r.metrics[m.id] ?? null) })),
    series,
    sampleUnit: o.sampleUnit,
    sampleStep: o.sampleStep,
  };
}

const fmt = (v: number | null, digits = 1) => (v === null ? "—" : v.toFixed(digits));
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** A plain-text table for the terminal and the milestone notes. */
export function renderText(r: Report): string {
  const lines: string[] = [];
  lines.push(`${r.title} — ${r.players} players (${r.styles.join(", ")})`);
  lines.push("");
  lines.push(`Milestone (${r.unit})`.padEnd(42) + "Target".padEnd(12) + "p10".padStart(8) + "p50".padStart(8) + "p90".padStart(8) + "reached".padStart(10));
  for (const m of r.milestones) {
    lines.push(
      m.label.padEnd(42) +
        (m.targetText ?? (m.target !== undefined ? String(m.target) : "")).padEnd(12) +
        fmt(m.all.p10).padStart(8) +
        fmt(m.all.p50).padStart(8) +
        fmt(m.all.p90).padStart(8) +
        pct(m.all.reached).padStart(10),
    );
  }
  lines.push("");
  lines.push("Metric".padEnd(42) + "".padEnd(12) + "p10".padStart(8) + "p50".padStart(8) + "p90".padStart(8));
  for (const m of r.metrics) {
    lines.push(m.label.padEnd(42) + "".padEnd(12) + fmt(m.all.p10).padStart(8) + fmt(m.all.p50).padStart(8) + fmt(m.all.p90).padStart(8));
  }
  lines.push("");
  lines.push("Median by style (milestones):");
  for (const m of r.milestones) {
    lines.push(`  ${m.label}: ` + r.styles.map((s) => `${s} ${fmt(m.byStyle[s]?.p50 ?? null)} (${pct(m.byStyle[s]?.reached ?? 0)})`).join(" · "));
  }
  return lines.join("\n");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A self-contained HTML page with pacing bars and time series (no external files). */
export function renderHtml(r: Report): string {
  const colors = ["#1f4e5a", "#d9483b", "#6a994e", "#e9b44c"];
  const maxX = Math.max(
    1,
    ...r.milestones.flatMap((m) => [m.all.p90 ?? 0, m.target ?? 0, ...Object.values(m.byStyle).map((p) => p.p90 ?? 0)]),
  );
  const scale = (v: number) => `${((Math.min(v, maxX) / maxX) * 100).toFixed(2)}%`;
  const rows = r.milestones
    .map((m) => {
      const target = m.target !== undefined ? `<span class="target" style="left:${scale(m.target)}" title="target"></span>` : "";
      const bars = r.styles
        .map((s, i) => {
          const p = m.byStyle[s];
          if (!p || p.p50 === null) return `<div class="bar-row"><span class="who">${esc(s)}</span><span class="track">${target}</span><span class="none">not reached</span></div>`;
          return `<div class="bar-row"><span class="who">${esc(s)}</span><span class="track">${target}<span class="range" style="left:${scale(p.p10 ?? 0)};width:calc(${scale((p.p90 ?? 0) - (p.p10 ?? 0))});background:${colors[i % colors.length]}"></span><span class="mid" style="left:${scale(p.p50)}"></span></span><span class="num">${fmt(p.p50)} · ${pct(p.reached)}</span></div>`;
        })
        .join("");
      return `<section class="ms"><h3>${esc(m.label)} <small>target ${esc(m.targetText ?? String(m.target ?? "—"))}</small></h3><div class="bars">${bars}</div></section>`;
    })
    .join("");
  const metricRows = r.metrics
    .map((m) => `<tr><td>${esc(m.label)}</td>${r.styles.map((s) => `<td>${fmt(m.byStyle[s]?.p50 ?? null)}</td>`).join("")}<td>${fmt(m.all.p10)} – ${fmt(m.all.p90)}</td></tr>`)
    .join("");
  const charts = Object.entries(r.series)
    .map(([key, byStyle]) => {
      const all = Object.values(byStyle).flat();
      const max = Math.max(1, ...all);
      const len = Math.max(...Object.values(byStyle).map((v) => v.length));
      const W = 600;
      const H = 160;
      const lines = Object.entries(byStyle)
        .map(([s, vs], i) => {
          const pts = vs.map((v, j) => `${((j / Math.max(1, len - 1)) * W).toFixed(1)},${(H - (v / max) * H).toFixed(1)}`).join(" ");
          return `<polyline fill="none" stroke="${colors[r.styles.indexOf(s) % colors.length] ?? colors[i]}" stroke-width="2" points="${pts}"/>`;
        })
        .join("");
      const span = (len - 1) * r.sampleStep;
      return `<figure><figcaption>${esc(key)} (median) — max ${max.toFixed(0)}</figcaption><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${lines}</svg><div class="axis"><span>0</span><span>${span.toFixed(0)} ${esc(r.sampleUnit)}</span></div></figure>`;
    })
    .join("");
  const legend = r.styles.map((s, i) => `<span><i style="background:${colors[i % colors.length]}"></i>${esc(s)}</span>`).join("");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.title)}</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#f2e8d5,#14262b);--ink:light-dark(#1f4e5a,#e9e1cf);--line:light-dark(#d8c9aa,#2e4a52)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:28px 20px 60px}h1{font-size:30px;line-height:1.1;margin:0 0 6px}h2{margin:34px 0 10px;font-size:20px}
.meta{opacity:.75;margin:0 0 18px}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 16px}.legend i{display:inline-block;width:14px;height:10px;border-radius:2px;margin-right:6px}
.ms{border-top:1px solid var(--line);padding:12px 0}.ms h3{margin:0 0 8px;font-size:16px}.ms small{font-weight:400;opacity:.7}
.bars{position:relative}.bar-row{display:grid;grid-template-columns:90px minmax(0,1fr) 120px;gap:10px;align-items:center;height:24px}
.track{position:relative;height:10px;background:var(--line);border-radius:5px;overflow:visible;margin-right:4px}.range{position:absolute;top:0;height:10px;border-radius:5px;opacity:.75}
.mid{position:absolute;top:-4px;width:3px;height:18px;background:var(--ink)}.target{position:absolute;top:-5px;bottom:-5px;width:2px;background:#d9483b;z-index:1}
.num{font-variant-numeric:tabular-nums;text-align:right}.none{opacity:.6;font-style:italic}.who{font-size:14px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}.scroll{overflow-x:auto}td{white-space:nowrap}td:first-child{white-space:normal;min-width:9em}td,th{padding:6px 8px;border-bottom:1px solid var(--line);text-align:right}td:first-child,th:first-child{text-align:left}
figure{margin:16px 0}figcaption{font-size:14px;margin-bottom:4px}svg{width:100%;height:160px;background:color-mix(in srgb,var(--line) 35%,transparent);border-radius:6px}.axis{display:flex;justify-content:space-between;font-size:13px;opacity:.7}
@media(max-width:600px){.bar-row{grid-template-columns:70px minmax(0,1fr) 90px}}
</style></head><body><main>
<h1>${esc(r.title)}</h1>
<p class="meta">${r.players.toLocaleString("en")} simulated players · ${esc(Object.entries(r.settings).map(([k, v]) => `${k} ${v}`).join(" · "))} · ${esc(r.generatedAt.slice(0, 16).replace("T", " "))} UTC</p>
<div class="legend">${legend}<span><i style="background:#d9483b;width:3px"></i>GDD target</span></div>
<h2>Pacing milestones (${esc(r.unit)}): bar = p10–p90, tick = median</h2>${rows}
<h2>Run health (median per style; p10–p90 overall)</h2><div class="scroll"><table><thead><tr><th>Metric</th>${r.styles.map((s) => `<th>${esc(s)}</th>`).join("")}<th>p10 – p90</th></tr></thead><tbody>${metricRows}</tbody></table></div>
<h2>Over time</h2>${charts}
</main></body></html>`;
}
