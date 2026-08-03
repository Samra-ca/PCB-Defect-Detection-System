import { useRef, useState } from "react";
import { inspectBatch } from "../api";
import Sidebar from "../components/Sidebar";
import MenuButton from "../components/MenuButton";
import SearchBar from "../components/SearchBar";

const STATUS_STYLE = {
  OK: { badge: "bg-green-500/10 text-green-400 border-green-500/20", text: "text-primary", chip: "border-l-green-500/50 text-green-400" },
  REPAIRABLE: { badge: "bg-amber-500/10 text-amber-400 border-amber-500/20", text: "text-amber-400", chip: "border-l-amber-500/50 text-amber-400" },
  SCRAP: { badge: "bg-red-500/10 text-red-400 border-red-500/20", text: "text-red-400", chip: "border-l-red-500/50 text-red-400" },
};

export default function Batch() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [zipName, setZipName] = useState("");
  const [boardValue, setBoardValue] = useState(100);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ idx: 0, total: 0, pct: 0 });
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);

  const onFile = (f) => {
    if (!f) return;
    setZipName(f.name);
    setError("");
  };

  const ingest = async () => {
    if (!zipName) {
      setError("Please choose a ZIP file first.");
      return;
    }
    const input = fileInputRef.current;
    const file = input && input.files && input.files[0];
    if (!file) {
      setError("Please choose a ZIP file first.");
      return;
    }
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const data = await inspectBatch(file, boardValue);
      setReport(data);
      setProgress({ idx: data.files, total: data.files, pct: 100 });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadCsv = () => {
    if (!report) return;
    const header = "image_name,defect_type,confidence,repair_cost,board_value,status";
    const rows = report.results.map(
      (r) =>
        `${r.image_name},${r.defect_type},${(r.confidence * 100).toFixed(2)}%,$${r.repair_cost.toFixed(2)},$${r.board_value.toFixed(2)},${r.status}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.batch_id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chips = report
    ? [
        { label: "Total Boards", value: report.total, cls: "text-on-surface", border: "" },
        { label: "OK", value: report.ok, cls: "text-green-400", border: "border-l-4 border-l-green-500/50" },
        { label: "Repairable", value: report.repairable, cls: "text-amber-400", border: "border-l-4 border-l-amber-500/50" },
        { label: "Scrapped", value: report.scrap, cls: "text-red-400", border: "border-l-4 border-l-red-500/50" },
      ]
    : [
        { label: "Total Boards", value: "--", cls: "text-on-surface", border: "" },
        { label: "OK", value: "--", cls: "text-green-400", border: "border-l-4 border-l-green-500/50" },
        { label: "Repairable", value: "--", cls: "text-amber-400", border: "border-l-4 border-l-amber-500/50" },
        { label: "Scrapped", value: "--", cls: "text-red-400", border: "border-l-4 border-l-red-500/50" },
      ];

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <Sidebar active="/batch" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <header className="fixed top-0 right-0 left-0 md:left-sidebar h-16 bg-background/80 backdrop-blur-md flex items-center justify-between px-4 md:px-margin-page z-40">
        <div className="flex items-center gap-4 flex-1">
          <MenuButton onClick={() => setMenuOpen(true)} />
          <SearchBar placeholder="Search batch ID or board serial..." />
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <button className="hidden sm:flex w-10 h-10 items-center justify-center text-on-surface-variant hover:text-primary transition-colors">
            <span className="material-symbols-outlined">notifications</span>
          </button>
          <button className="w-10 h-10 flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors">
            <span className="material-symbols-outlined">account_circle</span>
          </button>
        </div>
      </header>

      <main className="ml-0 md:ml-sidebar mt-16 p-4 md:p-margin-page min-h-screen technical-grid">
        <div className="max-w-[1600px] mx-auto space-y-gutter">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h2 className="font-headline-lg text-headline-lg text-primary">
                Batch Analysis #{report ? report.batch_id : "—"}
              </h2>
              <p className="text-on-surface-variant font-body-md">
                Upload a ZIP of board images to run the detection pipeline on each.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {chips.map((c) => (
                <div
                  key={c.label}
                  className={`bg-surface-container px-4 py-2 rounded-lg border border-outline-variant flex flex-col min-w-[100px] ${c.border}`}
                >
                  <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">
                    {c.label}
                  </span>
                  <span className={`font-data-mono text-xl ${c.cls}`}>{c.value}</span>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-12 gap-gutter">
            <section className="col-span-12 lg:col-span-4 space-y-gutter">
              <div className="bg-surface-container border border-outline-variant rounded-xl p-6 relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-2 opacity-20">
                  <span className="material-symbols-outlined text-primary text-6xl animate-pulse">
                    cloud_upload
                  </span>
                </div>
                <h3 className="font-headline-sm text-headline-sm mb-4">Ingest Batch</h3>
                <div
                  className="border-2 border-dashed border-outline-variant rounded-lg p-8 flex flex-col items-center justify-center text-center hover:border-primary transition-colors cursor-pointer bg-surface-container-low"
                  onClick={() => fileInputRef.current && fileInputRef.current.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.currentTarget.classList.add("border-primary", "bg-surface-container-high");
                  }}
                  onDragLeave={(e) => {
                    e.currentTarget.classList.remove("border-primary", "bg-surface-container-high");
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    onFile(e.dataTransfer.files && e.dataTransfer.files[0]);
                  }}
                >
                  <span className="material-symbols-outlined text-4xl mb-4 text-on-surface-variant group-hover:text-primary transition-transform group-hover:scale-110">
                    archive
                  </span>
                  <p className="font-bold text-on-surface mb-1">
                    {zipName ? zipName : "Drag and drop ZIP file"}
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    JPEG or PNG only. Max 200MB ZIP.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files && e.target.files[0])}
                />
                <div className="mt-6 space-y-2">
                  <div className="flex justify-between items-end">
                    <span className="text-xs font-bold text-primary">
                      {busy
                        ? `Processing image ${Math.min(progress.idx + 1, progress.total || 1)} of ${progress.total}`
                        : "Ready"}
                    </span>
                    <span className="text-xs font-data-mono text-on-surface-variant">
                      {busy ? `${progress.pct}%` : "0%"}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-surface-container-highest rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-primary to-secondary transition-all duration-500 shadow-[0_0_10px_rgba(137,206,255,0.5)]"
                      style={{ width: busy ? `${progress.pct}%` : "0%" }}
                    ></div>
                  </div>
                  <div className="flex justify-between items-end pt-2">
                    <span className="text-xs font-bold text-on-surface-variant">Board Value</span>
                    <input
                      type="number"
                      min={0}
                      value={boardValue}
                      onChange={(e) => setBoardValue(parseFloat(e.target.value) || 0)}
                      className="w-24 bg-surface-container-lowest border border-outline-variant rounded px-2 py-1 text-sm font-data-mono text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                  <button
                    onClick={ingest}
                    disabled={busy}
                    className="w-full mt-2 py-3 bg-primary text-on-primary rounded-lg font-bold flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined">
                      {busy ? "sync" : "archive"}
                    </span>
                    {busy ? "Processing..." : "Start Batch Analysis"}
                  </button>
                </div>
              </div>
              <div className="bg-surface-container border border-outline-variant rounded-xl p-6">
                <h3 className="font-label-caps text-label-caps text-on-surface-variant mb-4">
                  Export Reports
                </h3>
                <button
                  onClick={downloadCsv}
                  disabled={!report}
                  className="w-full border border-outline-variant bg-transparent py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-surface-container-highest transition-all active:scale-95 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined">download</span>
                  Download CSV Report
                </button>
              </div>
            </section>

            <section className="col-span-12 lg:col-span-8">
              <div className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden flex flex-col h-full">
                <div className="px-6 py-4 border-b border-outline-variant flex justify-between items-center bg-surface-container-high/50">
                  <h3 className="font-headline-sm text-headline-sm">Inspection Logs</h3>
                  <div className="flex gap-2">
                    <button className="p-2 hover:bg-surface-container-highest rounded-lg transition-colors text-on-surface-variant">
                      <span className="material-symbols-outlined text-xl">filter_list</span>
                    </button>
                    <button className="p-2 hover:bg-surface-container-highest rounded-lg transition-colors text-on-surface-variant">
                      <span className="material-symbols-outlined text-xl">refresh</span>
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-container-lowest text-on-surface-variant">
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Thumbnail
                        </th>
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Image Name
                        </th>
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Defect Type
                        </th>
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Confidence
                        </th>
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Repair Cost
                        </th>
                        <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/50">
                      {!report && (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center">
                            <span className="material-symbols-outlined text-4xl text-on-surface-variant opacity-30">
                              inventory_2
                            </span>
                            <p className="mt-2 text-sm text-on-surface-variant">
                              No batch processed yet. Ingest a ZIP to begin.
                            </p>
                          </td>
                        </tr>
                      )}
                      {report &&
                        report.results.map((r, i) => {
                          const style = STATUS_STYLE[r.status] || STATUS_STYLE.OK;
                          return (
                            <tr key={i} className="hover:bg-surface-container-highest/30 transition-colors group">
                              <td className="px-6 py-3">
                                <div className="w-12 h-12 rounded border border-outline-variant overflow-hidden bg-black flex items-center justify-center">
                                  {r.thumb ? (
                                    <img
                                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                                      src={r.thumb}
                                      alt={r.image_name}
                                    />
                                  ) : (
                                    <span className="material-symbols-outlined text-primary/40">
                                      memory
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-6 py-3">
                                <span className="text-sm font-data-mono text-on-surface">
                                  {r.image_name}
                                </span>
                              </td>
                              <td
                                className={`px-6 py-3 text-sm ${
                                  r.defect_type === "no_defect"
                                    ? "text-on-surface-variant"
                                    : r.status === "SCRAP"
                                    ? "text-red-400"
                                    : "text-amber-400"
                                }`}
                              >
                                {r.defect_type === "no_defect" ? "—" : r.defect_label || r.defect_type}
                              </td>
                              <td className="px-6 py-3 font-data-mono text-sm text-primary">
                                {(r.confidence * 100).toFixed(1)}%
                              </td>
                              <td className="px-6 py-3 font-data-mono text-sm text-on-surface-variant">
                                ${r.repair_cost.toFixed(2)}
                              </td>
                              <td className="px-6 py-3">
                                <span
                                  className={`px-2 py-1 rounded-full text-[10px] font-bold border uppercase tracking-tighter whitespace-nowrap ${style.badge}`}
                                >
                                  {r.status === "REPAIRABLE" ? "Repairable" : r.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-auto px-6 py-4 border-t border-outline-variant flex justify-between items-center bg-surface-container-lowest">
                  <p className="text-xs text-on-surface-variant">
                    Showing{" "}
                    <span className="text-on-surface font-bold">
                      {report ? report.results.length : 0}
                    </span>{" "}
                    of{" "}
                    <span className="text-on-surface font-bold">{report ? report.files : 0}</span>{" "}
                    boards
                  </p>
                  <div className="flex gap-2">
                    <button className="px-3 py-1 text-xs border border-outline-variant rounded hover:bg-surface-container-high transition-colors">
                      Prev
                    </button>
                    <button className="px-3 py-1 text-xs border border-primary text-primary rounded bg-primary/10">
                      1
                    </button>
                    <button className="px-3 py-1 text-xs border border-outline-variant rounded hover:bg-surface-container-high transition-colors">
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
            <div className="col-span-1 md:col-span-2 bg-surface-container border border-outline-variant rounded-xl p-6 flex flex-col justify-center">
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                    <circle
                      className="stroke-surface-container-highest"
                      cx="18"
                      cy="18"
                      fill="none"
                      r="16"
                      strokeWidth="3"
                    ></circle>
                    <circle
                      className="stroke-primary"
                      cx="18"
                      cy="18"
                      fill="none"
                      r="16"
                      strokeDasharray="100"
                      strokeDashoffset={report ? Math.round(100 - 100 * report.ok / Math.max(report.total, 1)) : 100}
                      strokeLinecap="round"
                      strokeWidth="3"
                    ></circle>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xs font-data-mono font-bold">
                      {report
                        ? `${Math.round((100 * report.ok) / Math.max(report.total, 1))}%`
                        : "0%"}
                    </span>
                  </div>
                </div>
                <div>
                  <h4 className="font-bold">System Health</h4>
                  <p className="text-xs text-on-surface-variant">
                    Model loaded. Each board is validated and classified on upload.
                  </p>
                  <div className="flex gap-4 mt-2">
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 rounded-full bg-green-500"></div>
                      <span className="text-[10px] text-on-surface-variant">Model: Loaded</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 rounded-full bg-green-500"></div>
                      <span className="text-[10px] text-on-surface-variant">DB: Connected</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-surface-container border border-outline-variant rounded-xl p-6 flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase font-bold text-on-surface-variant mb-1">
                  Inference Speed
                </p>
                <p className="text-2xl font-data-mono text-primary">
                  — <span className="text-xs">/ board</span>
                </p>
              </div>
              <span className="material-symbols-outlined text-4xl text-on-surface-variant opacity-30">
                speed
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
