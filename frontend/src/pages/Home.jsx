import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getStats } from "../api";
import Sidebar from "../components/Sidebar";
import MenuButton from "../components/MenuButton";
import TopBar from "../components/TopBar";

const STATUS_STYLE = {
  OK: { dot: "bg-green-500 shadow-[0_0_5px_#22c55e]", badge: "bg-green-500/10 text-green-500" },
  REPAIRABLE: { dot: "bg-yellow-500 shadow-[0_0_5px_#eab308]", badge: "bg-yellow-500/10 text-yellow-500" },
  SCRAP: { dot: "bg-red-500 shadow-[0_0_5px_#ef4444]", badge: "bg-red-500/10 text-red-500" },
};

export default function Home() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    ok: 0,
    repairable: 0,
    scrap: 0,
    ok_pct: 0,
    recent: [],
  });
  const [error, setError] = useState("");

  useEffect(() => {
    getStats()
      .then(setStats)
      .catch((e) => setError(e.message));
  }, []);

  const okBar = stats.total ? Math.round((100 * stats.ok) / stats.total) : 0;
  const repBar = stats.total ? Math.round((100 * stats.repairable) / stats.total) : 0;
  const scrapBar = stats.total ? Math.round((100 * stats.scrap) / stats.total) : 0;

  const logRows = stats.recent.length ? stats.recent : [];

  return (
    <div className="min-h-screen flex bg-background text-on-background">
      <Sidebar active="/" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="ml-0 md:ml-sidebar flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        <TopBar onMenu={() => setMenuOpen(true)} />
        <div className="p-4 md:p-margin-page flex-1 overflow-y-auto">
          <div className="mb-10 flex flex-col lg:flex-row lg:justify-between lg:items-end gap-6">
            <div>
              <h2 className="font-headline-lg text-headline-lg text-on-surface mb-2">
                PCB Defect Detection
              </h2>
              <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
                Automated optical inspection utilizing{" "}
                <span className="text-primary font-bold">EfficientNetB0 AI</span>{" "}
                architecture with{" "}
                <span className="text-secondary font-bold">Grad-CAM explainability</span>{" "}
                heatmaps for precise fault localization.
              </p>
            </div>
            <div className="flex gap-4">
              <button
                onClick={() => navigate("/detect")}
                className="px-6 md:px-8 py-4 bg-gradient-to-r from-[#06b6d4] to-[#0891b2] text-white font-bold rounded-lg hover:shadow-[0_0_20px_rgba(6,182,212,0.4)] active:scale-95 transition-all flex items-center gap-3"
              >
                <span
                  className="material-symbols-outlined"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                >
                  play_arrow
                </span>
                Start Inspection
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-6 px-4 py-3 rounded-lg bg-error/10 border border-error/30 text-error text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="bento-card p-6 rounded-xl">
              <p className="text-label-caps font-label-caps text-on-surface-variant mb-2">
                TOTAL INSPECTIONS
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-bold font-headline-md">
                  {stats.total.toLocaleString()}
                </span>
                <span className="text-xs text-green-400 flex items-center">
                  <span className="material-symbols-outlined text-xs">trending_up</span>
                  {stats.ok_pct}%
                </span>
              </div>
            </div>
            <div className="bento-card p-6 rounded-xl">
              <div className="flex justify-between items-start mb-2">
                <p className="text-label-caps font-label-caps text-on-surface-variant">
                  OK (PASS)
                </p>
                <span className="w-8 h-8 rounded-full bg-green-500/10 flex items-center justify-center text-green-500">
                  <span
                    className="material-symbols-outlined text-sm"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    check_circle
                  </span>
                </span>
              </div>
              <p className="text-4xl font-bold font-headline-md text-green-400">
                {stats.ok.toLocaleString()}
              </p>
              <div className="mt-2 w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div className="bg-green-500 h-full" style={{ width: `${okBar}%` }}></div>
              </div>
            </div>
            <div className="bento-card p-6 rounded-xl">
              <div className="flex justify-between items-start mb-2">
                <p className="text-label-caps font-label-caps text-on-surface-variant">
                  REPAIRABLE
                </p>
                <span className="w-8 h-8 rounded-full bg-yellow-500/10 flex items-center justify-center text-yellow-500">
                  <span className="material-symbols-outlined text-sm">build</span>
                </span>
              </div>
              <p className="text-4xl font-bold font-headline-md text-yellow-400">
                {stats.repairable.toLocaleString()}
              </p>
              <div className="mt-2 w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div
                  className="bg-yellow-500 h-full"
                  style={{ width: `${repBar}%` }}
                ></div>
              </div>
            </div>
            <div className="bento-card p-6 rounded-xl">
              <div className="flex justify-between items-start mb-2">
                <p className="text-label-caps font-label-caps text-on-surface-variant">
                  SCRAPPED
                </p>
                <span className="w-8 h-8 rounded-full bg-red-500/10 flex items-center justify-center text-red-500">
                  <span className="material-symbols-outlined text-sm">delete_forever</span>
                </span>
              </div>
              <p className="text-4xl font-bold font-headline-md text-red-400">
                {stats.scrap.toLocaleString()}
              </p>
              <div className="mt-2 w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div
                  className="bg-red-500 h-full"
                  style={{ width: `${scrapBar}%` }}
                ></div>
              </div>
            </div>
          </div>

          <div className="bento-card rounded-xl p-8 mb-8 relative overflow-hidden">
            <div className="absolute inset-0 pipeline-gradient opacity-20 pointer-events-none"></div>
            <h3 className="text-headline-sm font-headline-sm mb-8 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">account_tree</span>
              Processing Pipeline
            </h3>
            <div className="flex flex-wrap items-center justify-center md:justify-between relative">
              <div className="hidden md:block absolute top-1/2 left-0 w-full h-[1px] bg-outline-variant -translate-y-1/2 z-0"></div>
              {[
                { icon: "photo_camera", title: "Image Input", sub: "Camera / Upload" },
                { icon: "grid_view", title: "Alignment", sub: "Fiducial Match" },
                { icon: "psychology", title: "Trained CNN", sub: "6 Defect Classes", pulse: true },
                { icon: "gradient", title: "Heatmap", sub: "Grad-CAM" },
                { icon: "payments", title: "Repair Cost", sub: "Per Defect Cost" },
                { icon: "gavel", title: "Verdict", sub: "OK / SCRAP", verdict: true },
              ].map((step, idx) => (
                <React.Fragment key={step.title}>
                  {idx > 0 && (
                    <span className="hidden md:inline-block material-symbols-outlined text-outline-variant z-10 bg-background">
                      chevron_right
                    </span>
                  )}
                  <div className="relative z-10 flex flex-col items-center gap-4 bg-background px-4">
                    <div
                      className={
                        step.verdict
                          ? "w-16 h-16 rounded-lg bg-secondary/10 border border-secondary flex items-center justify-center group cursor-help"
                          : step.pulse
                          ? "w-16 h-16 rounded-lg bg-primary/20 border border-primary flex items-center justify-center group hover:shadow-[0_0_15px_rgba(137,206,255,0.3)] transition-all cursor-help"
                          : "w-16 h-16 rounded-lg bg-surface-container-high border border-outline-variant flex items-center justify-center group hover:border-primary transition-all cursor-help"
                      }
                    >
                      <span
                        className={
                          step.pulse
                            ? "material-symbols-outlined text-3xl text-primary animate-pulse"
                            : `material-symbols-outlined text-3xl ${step.verdict ? "text-secondary" : ""} group-hover:scale-110 transition-transform`
                        }
                      >
                        {step.icon}
                      </span>
                    </div>
                    <div className="text-center">
                      <p className="font-bold text-xs uppercase tracking-widest text-primary">
                        {step.title}
                      </p>
                      <p className="text-[10px] text-on-surface-variant font-data-mono">
                        {step.sub}
                      </p>
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 bento-card rounded-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-outline-variant flex justify-between items-center bg-surface-container">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-red-500 animate-ping"></span>
                  <span className="font-bold text-sm tracking-tight">
                    STATION 03 LIVE FEED
                  </span>
                </div>
                <div className="flex gap-2">
                  <span className="px-2 py-1 bg-background text-[10px] font-data-mono border border-outline-variant rounded">
                  SCANNED: {stats.total}
                </span>
                <span className="px-2 py-1 bg-background text-[10px] font-data-mono border border-outline-variant rounded">
                  OK RATE: {stats.ok_pct}%
                </span>
                </div>
              </div>
              <div className="relative flex-1 min-h-[300px] bg-black">
                <div className="w-full h-full opacity-60 bg-gradient-to-br from-emerald-900/60 via-green-950 to-slate-900 flex items-center justify-center">
                  <span className="material-symbols-outlined text-6xl text-primary/40">
                    sensors
                  </span>
                </div>
                <div className="absolute inset-0 pointer-events-none border-[12px] border-primary/10"></div>
                <div className="absolute top-4 right-4 bg-black/60 backdrop-blur-md border border-outline-variant p-3 rounded-lg text-[10px] font-data-mono flex flex-col gap-1">
                  <div className="flex justify-between gap-4">
                    <span>SCAN_ID:</span>
                    <span className="text-primary">#PCB-{String(stats.total + 1).padStart(5, "0")}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>LAYER:</span>
                    <span>FR-4 HIGH TG</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>THICKNESS:</span>
                    <span>1.6mm</span>
                  </div>
                </div>
                <div className="absolute bottom-4 left-4 flex gap-2">
                  <div className="bg-black/60 backdrop-blur-md border border-green-500/50 px-3 py-1 rounded text-green-400 text-xs font-bold">
                    READY FOR INGEST
                  </div>
                </div>
              </div>
            </div>

            <div className="bento-card rounded-xl flex flex-col">
              <div className="p-4 border-b border-outline-variant flex justify-between items-center">
                <span className="font-bold text-sm">RECENT LOGS</span>
                <button className="text-primary text-xs hover:underline">View All</button>
              </div>
              <div className="flex-1 overflow-y-auto max-h-[300px]">
                {logRows.length === 0 && (
                  <div className="p-8 text-center text-on-surface-variant text-sm">
                    No inspections yet — run a scan on the Detect or Batch page.
                  </div>
                )}
                {logRows.map((log, i) => {
                  const style = STATUS_STYLE[log.status] || STATUS_STYLE.OK;
                  const time = log.timestamp
                    ? new Date(log.timestamp).toLocaleTimeString()
                    : log.timestamp;
                  return (
                    <div
                      key={i}
                      className="p-4 border-b border-outline-variant/50 flex items-center gap-4 hover:bg-surface-container-high transition-colors"
                    >
                      <div className={`w-2 h-2 rounded-full ${style.dot}`}></div>
                      <div className="flex-1">
                        <p className="text-sm font-bold">{log.image_name}</p>
                        <p className="text-[10px] text-on-surface-variant font-data-mono">
                          {time}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${style.badge}`}
                      >
                        {log.status === "REPAIRABLE" ? "FIX" : log.status}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="p-4 bg-surface-container-low text-center">
                <p className="text-[10px] text-on-surface-variant italic">
                  Showing last {logRows.length} of {stats.total.toLocaleString()} records
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
