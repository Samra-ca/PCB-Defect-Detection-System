import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { getInspections, deleteInspection } from "../api";
import Sidebar from "../components/Sidebar";
import MenuButton from "../components/MenuButton";

const STATUS_STYLE = {
  OK: { badge: "bg-green-500/10 text-green-400 border-green-500/20" },
  REPAIRABLE: { badge: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  SCRAP: { badge: "bg-red-500/10 text-red-400 border-red-500/20" },
  ERROR: { badge: "bg-red-500/10 text-red-400 border-red-500/20" },
};

export default function History() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [from, setFrom] = useState(searchParams.get("start") || "");
  const [to, setTo] = useState(searchParams.get("end") || "");

  useEffect(() => {
    const openId = searchParams.get("open");
    const focused = openId ? true : false;
    setLoading(true);
    getInspections(
      500,
      statusFilter || undefined,
      focused ? undefined : q || undefined,
      focused ? undefined : from || undefined,
      focused ? undefined : to || undefined
    )
      .then((d) => {
        setItems(d.items);
        if (openId) {
          const match = d.items.find((i) => i.id === Number(openId));
          if (match) setSelected(match);
          const p = new URLSearchParams(searchParams);
          p.delete("open");
          setSearchParams(p, { replace: true });
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [statusFilter, q, from, to, searchParams]);

  const downloadCsv = () => {
    if (!items.length) return;
    const header =
      "id,timestamp,image_name,defect_type,confidence,repair_cost,board_value,status,original_url,heatmap_url";
    const rows = items.map(
      (r) =>
        `${r.id},"${r.timestamp}","${r.image_name}","${r.defect_type}",${r.confidence},${r.repair_cost},${r.board_value},"${r.status}","${r.original_url}","${r.heatmap_url}"`
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inspection_history_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => items, [items]);
  const okCount = filtered.filter((i) => i.status === "OK").length;
  const repairableCount = filtered.filter((i) => i.status === "REPAIRABLE").length;
  const scrapCount = filtered.filter((i) => i.status === "SCRAP").length;

  const handleDelete = async (id) => {
    if (!window.confirm(`Delete inspection #${id} permanently? This removes the record and its saved image/heatmap files.`)) {
      return;
    }
    try {
      await deleteInspection(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      setSelected((s) => (s && s.id === id ? null : s));
    } catch (e) {
      setError(`Delete failed: ${e.message}`);
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <Sidebar active="/history" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <header className="fixed top-0 right-0 left-0 md:left-sidebar h-16 bg-background/80 backdrop-blur-md flex items-center justify-between px-4 md:px-margin-page z-40 border-b border-outline-variant">
        <div className="flex items-center gap-4 flex-1">
          <MenuButton onClick={() => setMenuOpen(true)} />
          <div className="relative w-full max-w-md group">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant group-focus-within:text-primary transition-colors">
              history
            </span>
            <input
              className="w-full bg-surface-container-low border border-outline-variant rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
              placeholder="Search by name, defect, or ID..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              type="text"
            />
          </div>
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
                Inspection History
              </h2>
              <p className="text-on-surface-variant font-body-md">
                All previously inspected boards — saved, searchable, exportable.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="bg-surface-container px-4 py-2 rounded-lg border border-outline-variant flex flex-col min-w-[100px]">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">Total</span>
                <span className="font-data-mono text-xl text-on-surface">{filtered.length}</span>
              </div>
              <div className="bg-surface-container px-4 py-2 rounded-lg border border-l-4 border-l-green-500/50 flex flex-col min-w-[100px]">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">OK</span>
                <span className="font-data-mono text-xl text-green-400">{okCount}</span>
              </div>
              <div className="bg-surface-container px-4 py-2 rounded-lg border border-l-4 border-l-amber-500/50 flex flex-col min-w-[100px]">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">Repairable</span>
                <span className="font-data-mono text-xl text-amber-400">{repairableCount}</span>
              </div>
              <div className="bg-surface-container px-4 py-2 rounded-lg border border-l-4 border-l-red-500/50 flex flex-col min-w-[100px]">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-wider">Scrapped</span>
                <span className="font-data-mono text-xl text-red-400">{scrapCount}</span>
              </div>
            </div>
          </div>

          {error && (
            <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mr-1">Filter:</span>
            {[
              { key: "", label: "All" },
              { key: "OK", label: "OK" },
              { key: "REPAIRABLE", label: "Repairable" },
              { key: "SCRAP", label: "Scrapped" },
            ].map((f) => (
              <button
                key={f.key || "all"}
                onClick={() => setStatusFilter(f.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  statusFilter === f.key
                    ? "bg-primary text-on-primary border-primary"
                    : "border-outline-variant text-on-surface-variant hover:bg-surface-container-high"
                }`}
              >
                {f.label}
              </button>
            ))}
            <div className="flex items-center gap-2 ml-auto">
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                title="From date"
                className="px-2 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-xs text-on-surface-variant"
              />
              <span className="text-xs text-on-surface-variant">to</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                title="To date"
                className="px-2 py-1.5 rounded-lg border border-outline-variant bg-surface-container text-xs text-on-surface-variant"
              />
              <button
                onClick={downloadCsv}
                disabled={!filtered.length}
                className="px-4 py-2 rounded-lg border border-outline-variant bg-surface-container text-sm font-bold flex items-center gap-2 hover:bg-surface-container-highest transition-all active:scale-95 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-lg">download</span>
                Export CSV
              </button>
            </div>
          </div>

          <div className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-lowest text-on-surface-variant">
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">ID</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Timestamp</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Image</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Defect</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Confidence</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Repair Cost</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Status</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Detail</th>
                    <th className="px-6 py-3 font-label-caps text-label-caps border-b border-outline-variant">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50">
                  {loading && (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-sm text-on-surface-variant">
                        Loading inspection history...
                      </td>
                    </tr>
                  )}
                  {!loading && !filtered.length && (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center">
                        <span className="material-symbols-outlined text-4xl text-on-surface-variant opacity-30">
                          history
                        </span>
                        <p className="mt-2 text-sm text-on-surface-variant">
                          No inspections found. Run a scan on the Detect or Batch page first.
                        </p>
                      </td>
                    </tr>
                  )}
                  {filtered.map((r) => {
                    const style = STATUS_STYLE[r.status] || STATUS_STYLE.ERROR;
                    return (
                      <tr
                        key={r.id}
                        className="hover:bg-surface-container-highest/30 transition-colors cursor-pointer"
                        onClick={() => setSelected(r)}
                      >
                        <td className="px-6 py-3 font-data-mono text-sm text-on-surface-variant">
                          #{r.id}
                        </td>
                        <td className="px-6 py-3 font-data-mono text-xs text-on-surface-variant whitespace-nowrap">
                          {r.timestamp ? new Date(r.timestamp).toLocaleString() : "--"}
                        </td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-3">
                            {r.original_url ? (
                              <img
                                src={r.original_url}
                                alt={r.image_name}
                                className="w-12 h-12 rounded border border-outline-variant object-cover bg-black"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded border border-outline-variant bg-surface-container-lowest flex items-center justify-center">
                                <span className="material-symbols-outlined text-primary/40">memory</span>
                              </div>
                            )}
                            <span className="text-sm font-data-mono text-on-surface truncate max-w-[220px]">
                              {r.image_name}
                            </span>
                          </div>
                        </td>
                        <td className={`px-6 py-3 text-sm ${r.defect_type === "no_defect" ? "text-on-surface-variant" : r.status === "SCRAP" ? "text-red-400" : "text-amber-400"}`}>
                          {r.defect_type === "no_defect" ? "—" : r.defect_label || r.defect_type}
                        </td>
                        <td className="px-6 py-3 font-data-mono text-sm text-primary">
                          {(r.confidence * 100).toFixed(1)}%
                        </td>
                        <td className="px-6 py-3 font-data-mono text-sm text-on-surface-variant">
                          ${r.repair_cost.toFixed(2)}
                        </td>
                        <td className="px-6 py-3">
                          <span className={`px-2 py-1 rounded-full text-[10px] font-bold border uppercase tracking-tighter whitespace-nowrap ${style.badge}`}>
                            {r.status === "REPAIRABLE" ? "Repairable" : r.status}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(r);
                            }}
                            title={`View inspection #${r.id}`}
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
                          >
                            <span className="material-symbols-outlined text-lg">open_in_new</span>
                          </button>
                        </td>
                        <td className="px-6 py-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(r.id);
                            }}
                            title={`Delete inspection #${r.id}`}
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-all"
                          >
                            <span className="material-symbols-outlined text-lg">delete</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-4 border-t border-outline-variant flex justify-between items-center bg-surface-container-lowest">
              <p className="text-xs text-on-surface-variant">
                Showing <span className="text-on-surface font-bold">{filtered.length}</span> records
              </p>
              <p className="text-xs text-on-surface-variant">
                Click a row to view original image + heatmap
              </p>
            </div>
          </div>
        </div>
      </main>

      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-surface-container rounded-xl border border-outline-variant max-w-3xl w-full max-h-[90vh] overflow-y-auto custom-scrollbar p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="font-headline-sm text-headline-sm">
                  Inspection Report #{selected.id}
                </h3>
                <p className="text-xs text-on-surface-variant font-data-mono">
                  {selected.timestamp ? new Date(selected.timestamp).toLocaleString() : "--"}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleDelete(selected.id)}
                  className="px-3 h-9 flex items-center gap-1 rounded-lg border border-red-500/40 text-red-400 hover:bg-red-500/10 transition-colors text-sm font-bold"
                >
                  <span className="material-symbols-outlined text-lg">delete</span>
                  Delete
                </button>
                <button
                  onClick={() => setSelected(null)}
                  className="w-9 h-9 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                  Original Input
                </p>
                <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline-variant bg-black flex items-center justify-center">
                  {selected.original_url ? (
                    <img className="w-full h-full object-contain" src={selected.original_url} alt="Original" />
                  ) : (
                    <span className="text-xs text-white/40">No saved image</span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                  Grad-CAM Heatmap
                </p>
                <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline-variant bg-black flex items-center justify-center">
                  {selected.heatmap_url ? (
                    <img className="w-full h-full object-contain" src={selected.heatmap_url} alt="Heatmap" />
                  ) : (
                    <span className="text-xs text-white/40">No heatmap generated</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Defect</p>
                <p className={`font-bold text-lg ${selected.defect_type === "no_defect" ? "text-on-surface" : selected.status === "SCRAP" ? "text-red-400" : "text-amber-400"}`}>
                  {selected.defect_type === "no_defect" ? "NO DEFECT" : selected.defect_label || selected.defect_type}
                </p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Confidence</p>
                <p className="text-primary font-bold text-lg">
                  {(selected.confidence * 100).toFixed(2)}%
                </p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Repair Estimate</p>
                <p className="text-on-surface font-bold text-lg font-data-mono">
                  ${selected.repair_cost.toFixed(2)}
                </p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Board Value</p>
                <p className="text-on-surface font-bold text-lg font-data-mono">
                  ${selected.board_value.toFixed(2)}
                </p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Status</p>
                <p className={`font-bold text-lg ${selected.status === "OK" ? "text-green-400" : selected.status === "REPAIRABLE" ? "text-amber-400" : "text-red-400"}`}>
                  {selected.status}
                </p>
              </div>
              <div className="p-4 bg-surface-container-low rounded-lg">
                <p className="text-[10px] text-on-surface-variant uppercase mb-1">Record ID</p>
                <p className="text-on-surface font-bold text-lg font-data-mono">#{selected.id}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
