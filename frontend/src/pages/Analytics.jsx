import { useEffect, useMemo, useState } from "react";
import { getAnalytics } from "../api";
import Sidebar from "../components/Sidebar";
import MenuButton from "../components/MenuButton";
import SearchBar from "../components/SearchBar";

function smoothPath(points, width, height, pad = 8) {
  if (!points.length) {
    return `M0,${height - pad} L${width},${height - pad}`;
  }
  if (points.length === 1) {
    return `M0,${height - pad} L${width},${height - pad}`;
  }
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const stepX = width / (points.length - 1);
  const coords = points.map((v, i) => ({
    x: i * stepX,
    y: height - pad - ((v - min) / range) * (height - pad * 2),
  }));
  let d = `M${coords[0].x},${coords[0].y}`;
  for (let i = 1; i < coords.length; i++) {
    const c0 = coords[i - 1];
    const c1 = coords[i];
    const mx = (c0.x + c1.x) / 2;
    d += ` C${mx},${c0.y} ${mx},${c1.y} ${c1.x},${c1.y}`;
  }
  return d;
}

const DEFECT_BAR_COLORS = ["bg-secondary", "bg-primary", "bg-tertiary", "bg-outline", "bg-surface-tint opacity-50"];

export default function Analytics() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [data, setData] = useState({
    total: 0,
    ok: 0,
    repairable: 0,
    scrap: 0,
    yield_pct: 0,
    scrap_rate: 0,
    avg_repair_cost: 0,
    most_common_defect: "None",
    most_common_pct: 0,
    defects: [],
    yield_series: [],
    cost_series: [],
  });
  const [error, setError] = useState("");
  const [range, setRange] = useState({ start: "", end: "" });

  useEffect(() => {
    getAnalytics(range.start || undefined, range.end || undefined)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [range]);

  const yieldPath = useMemo(
    () => smoothPath(data.yield_series.map((p) => p.yield), 800, 250),
    [data.yield_series]
  );
  const costPath = useMemo(
    () => smoothPath(data.cost_series.map((p) => p.cost), 1200, 200),
    [data.cost_series]
  );

  const defects = data.defects.length
    ? data.defects
    : [
        { name: "Open Circuit", pct: 0 },
        { name: "Short Circuit", pct: 0 },
        { name: "Missing Hole", pct: 0 },
        { name: "Mouse Bite", pct: 0 },
        { name: "Spur", pct: 0 },
      ];

  return (
    <div className="h-screen flex overflow-hidden bg-background text-on-background font-body-md text-body-md">
      <Sidebar active="/analytics" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="flex-1 ml-0 md:ml-sidebar flex flex-col h-full bg-background overflow-y-auto custom-scrollbar">
        <header className="flex justify-between items-center h-16 px-4 md:px-margin-page sticky top-0 bg-background/80 backdrop-blur-md z-40">
          <div className="flex items-center gap-4">
            <MenuButton onClick={() => setMenuOpen(true)} />
            <div className="hidden md:block">
              <SearchBar placeholder="Search inspections..." showDates={false} />
            </div>
          </div>
          <div className="flex items-center gap-3 md:gap-6">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg border border-outline-variant">
              <span className="material-symbols-outlined text-primary text-lg">
                calendar_month
              </span>
              <input
                type="date"
                value={range.start}
                onChange={(e) => setRange((r) => ({ ...r, start: e.target.value }))}
                className="bg-transparent border-none font-body-md text-on-surface-variant focus:outline-none text-xs"
              />
              <span className="text-on-surface-variant">to</span>
              <input
                type="date"
                value={range.end}
                onChange={(e) => setRange((r) => ({ ...r, end: e.target.value }))}
                className="bg-transparent border-none font-body-md text-on-surface-variant focus:outline-none text-xs"
              />
              <span className="material-symbols-outlined text-on-surface-variant text-lg">
                expand_more
              </span>
            </div>
            <div className="flex items-center gap-4 border-l border-outline-variant pl-6">
              <button className="relative p-2 text-on-surface-variant hover:text-primary transition-colors">
                <span className="material-symbols-outlined">notifications</span>
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-error rounded-full"></span>
              </button>
              <button className="p-2 text-on-surface-variant hover:text-primary transition-colors">
                <span className="material-symbols-outlined">account_circle</span>
              </button>
            </div>
          </div>
        </header>

        <div className="p-4 md:p-margin-page space-y-gutter">
          <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-4">
            <div>
              <h2 className="font-headline-lg text-headline-lg text-on-surface">
                System Performance Analytics
              </h2>
              <p className="text-on-surface-variant font-body-md mt-1">
                Real-time throughput and defect distribution metrics.
              </p>
            </div>
            <div className="flex gap-3">
              <button className="flex items-center gap-2 px-4 py-2 border border-outline-variant text-on-surface hover:bg-surface-container-high rounded-lg transition-all">
                <span className="material-symbols-outlined">file_download</span>
                Export Report
              </button>
              <button
                onClick={() =>
                  getAnalytics(range.start || undefined, range.end || undefined)
                    .then(setData)
                    .catch((e) => setError(e.message))
                }
                className="flex items-center gap-2 px-4 py-2 bg-primary text-on-primary font-bold rounded-lg hover:brightness-110 transition-all"
              >
                <span className="material-symbols-outlined">refresh</span>
                Live Sync
              </button>
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter">
            <div className="tonal-layer-1 technical-border rounded-xl p-5 inner-stroke group hover:border-primary/50 transition-all duration-300">
              <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-primary/10 rounded-lg text-primary">
                  <span className="material-symbols-outlined">batch_prediction</span>
                </div>
                <span className="text-xs font-bold text-primary px-2 py-0.5 bg-primary/10 rounded-full">
                  {data.yield_pct}% yield
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-on-surface-variant text-label-caps uppercase tracking-widest">
                  Total Inspections
                </p>
                <p className="font-headline-md text-headline-md font-bold font-data-mono">
                  {data.total.toLocaleString()}
                </p>
              </div>
              <div className="mt-4 w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div className="bg-primary h-full" style={{ width: `${data.yield_pct}%` }}></div>
              </div>
            </div>

            <div className="tonal-layer-1 technical-border rounded-xl p-5 inner-stroke group hover:border-error/50 transition-all duration-300">
              <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-error/10 rounded-lg text-error">
                  <span className="material-symbols-outlined">delete_sweep</span>
                </div>
                <span className="text-xs font-bold text-error px-2 py-0.5 bg-error/10 rounded-full">
                  {data.scrap} units
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-on-surface-variant text-label-caps uppercase tracking-widest">
                  Scrap Rate
                </p>
                <p className="font-headline-md text-headline-md font-bold font-data-mono">
                  {data.scrap_rate}%
                </p>
              </div>
              <div className="mt-4 w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div className="bg-error h-full" style={{ width: `${data.scrap_rate}%` }}></div>
              </div>
            </div>

            <div className="tonal-layer-1 technical-border rounded-xl p-5 inner-stroke group hover:border-secondary/50 transition-all duration-300">
              <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-secondary/10 rounded-lg text-secondary">
                  <span className="material-symbols-outlined">error_outline</span>
                </div>
                <span className="text-xs font-bold text-on-surface-variant px-2 py-0.5 bg-surface-container-high rounded-full">
                  Primary Defect
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-on-surface-variant text-label-caps uppercase tracking-widest">
                  Most Common Defect
                </p>
                <p className="font-headline-md text-headline-md font-bold uppercase tracking-tight">
                  {data.most_common_defect}
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2 text-xs text-on-surface-variant">
                <span className="w-2 h-2 rounded-full bg-secondary"></span>
                <span>Representing {data.most_common_pct}% of failures</span>
              </div>
            </div>

            <div className="tonal-layer-1 technical-border rounded-xl p-5 inner-stroke group hover:border-primary-fixed/50 transition-all duration-300">
              <div className="flex justify-between items-start mb-4">
                <div className="p-2 bg-primary-fixed/10 rounded-lg text-primary-fixed">
                  <span className="material-symbols-outlined">payments</span>
                </div>
                <span className="text-xs font-bold text-primary-fixed px-2 py-0.5 bg-primary-fixed/10 rounded-full">
                  Budget Track
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-on-surface-variant text-label-caps uppercase tracking-widest">
                  Avg Repair Cost
                </p>
                <p className="font-headline-md text-headline-md font-bold font-data-mono">
                  ${data.avg_repair_cost.toFixed(2)}
                </p>
              </div>
              <div className="mt-4 flex justify-between items-center text-xs">
                <span className="text-on-surface-variant">Unit variance:</span>
                <span className="font-data-mono text-primary">
                  {data.repairable} repairable
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-gutter">
            <div className="col-span-12 lg:col-span-8 tonal-layer-1 technical-border rounded-xl p-6 inner-stroke flex flex-col h-[400px]">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">Yield Trend</h3>
                  <p className="text-sm text-on-surface-variant">Percentage of OK boards vs. Time</p>
                </div>
                <div className="flex gap-2">
                  <button className="px-3 py-1 bg-surface-container-high rounded border border-outline-variant text-xs font-bold">1H</button>
                  <button className="px-3 py-1 bg-primary text-on-primary rounded border border-primary text-xs font-bold">1D</button>
                  <button className="px-3 py-1 bg-surface-container-high rounded border border-outline-variant text-xs font-bold">1W</button>
                </div>
              </div>
              <div className="flex-1 relative chart-container mt-auto">
                <div className="absolute inset-0 grid grid-rows-4 pointer-events-none">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="border-t border-white/5 w-full"></div>
                  ))}
                </div>
                <svg className="w-full h-full drop-shadow-[0_0_15px_rgba(137,206,255,0.3)]" viewBox="0 0 800 250">
                  <defs>
                    <linearGradient id="yield-gradient" x1="0%" x2="0%" y1="0%" y2="100%">
                      <stop offset="0%" style={{ stopColor: "rgba(137,206,255,0.2)", stopOpacity: 1 }}></stop>
                      <stop offset="100%" style={{ stopColor: "rgba(137,206,255,0)", stopOpacity: 0 }}></stop>
                    </linearGradient>
                  </defs>
                  <path
                    d={`${yieldPath} V250 H0 Z`}
                    fill="url(#yield-gradient)"
                  ></path>
                  <path d={yieldPath} fill="none" stroke="#89ceff" strokeWidth="3"></path>
                </svg>
                <div className="absolute bottom-[-15px] left-0 right-0 flex justify-between text-[10px] text-on-surface-variant font-data-mono">
                  {data.yield_series.length
                    ? data.yield_series.slice(0, 5).map((p) => <span key={p.date}>{p.date.slice(5)}</span>)
                    : ["08:00", "12:00", "16:00", "20:00", "00:00"].map((t) => <span key={t}>{t}</span>)}
                </div>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-4 tonal-layer-1 technical-border rounded-xl p-6 inner-stroke flex flex-col h-[400px]">
              <div className="mb-6">
                <h3 className="font-headline-sm text-headline-sm text-on-surface">Defect Distribution</h3>
                <p className="text-sm text-on-surface-variant">Top 5 failure classifications</p>
              </div>
              <div className="flex-1 space-y-5 flex flex-col justify-center">
                {defects.slice(0, 5).map((d, i) => (
                  <div key={d.name} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-on-surface">{d.name}</span>
                      <span className="text-on-surface-variant font-data-mono">{d.pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden">
                      <div
                        className={`h-full ${DEFECT_BAR_COLORS[i % DEFECT_BAR_COLORS.length]}`}
                        style={{ width: `${d.pct}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="col-span-12 tonal-layer-1 technical-border rounded-xl p-6 inner-stroke">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface">Repair Cost Trend</h3>
                  <p className="text-sm text-on-surface-variant">Maintenance and material expenditure over time</p>
                </div>
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm bg-primary-container"></span>
                    <span className="text-xs text-on-surface">Total repair cost</span>
                  </div>
                </div>
              </div>
              <div className="h-[250px] relative w-full overflow-hidden">
                <svg className="w-full h-full absolute inset-0 preserve-3d" viewBox="0 0 1200 200">
                  <defs>
                    <linearGradient id="area-grad" x1="0%" x2="0%" y1="0%" y2="100%">
                      <stop offset="0%" style={{ stopColor: "rgba(0, 203, 230, 0.4)" }}></stop>
                      <stop offset="100%" style={{ stopColor: "rgba(0, 203, 230, 0)" }}></stop>
                    </linearGradient>
                  </defs>
                  <path d={`${costPath} V200 H0 Z`} fill="url(#area-grad)"></path>
                  <path d={costPath} fill="none" stroke="#00cbe6" strokeWidth="2"></path>
                </svg>
                <div className="absolute bottom-2 left-0 right-0 flex justify-between text-[10px] text-on-surface-variant/50 font-data-mono px-4">
                  {data.cost_series.length
                    ? data.cost_series.slice(0, 4).map((p) => <span key={p.date}>{p.date.slice(5)}</span>)
                    : ["WEEK 1", "WEEK 2", "WEEK 3", "WEEK 4"].map((t) => <span key={t}>{t}</span>)}
                </div>
              </div>
            </div>

            <div className="col-span-12 grid grid-cols-1 md:grid-cols-3 gap-gutter">
              <div className="tonal-layer-1 technical-border rounded-xl p-6 inner-stroke flex flex-col justify-between">
                <div className="flex items-center gap-3 mb-4">
                  <span className="material-symbols-outlined text-primary">analytics</span>
                  <h4 className="font-semibold text-on-surface">Yield Prediction</h4>
                </div>
                <p className="text-sm text-on-surface-variant">
                  Historical OK rate across the selected range is {data.yield_pct}%.
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <span className="material-symbols-outlined text-green-400 text-sm">trending_up</span>
                  <span className="text-xs font-semibold text-green-400">Based on {data.total.toLocaleString()} inspections</span>
                </div>
              </div>
              <div className="tonal-layer-1 technical-border rounded-xl p-6 inner-stroke flex flex-col justify-between">
                <div className="flex items-center gap-3 mb-4">
                  <span className="material-symbols-outlined text-error">warning</span>
                  <h4 className="font-semibold text-on-surface">Top Defect Insight</h4>
                </div>
                <p className="text-sm text-on-surface-variant">
                  {data.most_common_defect} accounts for {data.most_common_pct}% of detected
                  failures in the selected range.
                </p>
                <div className="mt-4 text-xs font-semibold text-error underline cursor-pointer">
                  Investigate Correlation
                </div>
              </div>
              <div className="tonal-layer-1 technical-border rounded-xl p-6 inner-stroke flex flex-col justify-between overflow-hidden relative">
                <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-4">
                    <span className="material-symbols-outlined text-secondary">groups</span>
                    <h4 className="font-semibold text-on-surface">Shift Summary</h4>
                  </div>
                  <p className="text-sm text-on-surface-variant">
                    {data.total.toLocaleString()} units inspected with a {data.scrap_rate}% scrap rate and{" "}
                    {data.repairable} repairable boards.
                  </p>
                </div>
                <div className="absolute right-[-10px] bottom-[-20px] opacity-10">
                  <span className="material-symbols-outlined text-[100px]">verified</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="h-24"></div>
      </main>
    </div>
  );
}
