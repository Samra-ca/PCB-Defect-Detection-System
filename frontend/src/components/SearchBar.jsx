import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getInspections } from "../api";

const STATUS_BADGE = {
  OK: "bg-green-500/10 text-green-400 border-green-500/30",
  REPAIRABLE: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  SCRAP: "bg-red-500/10 text-red-400 border-red-500/30",
  ERROR: "bg-red-500/10 text-red-400 border-red-500/30",
};

export default function SearchBar({
  placeholder = "Search PCB ID, Lot #, or Defect...",
  showDates = true,
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!query.trim() && !from && !to) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const data = await getInspections(
          8,
          undefined,
          query.trim() || undefined,
          from || undefined,
          to || undefined
        );
        setSuggestions(data.items);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, from, to]);

  useEffect(() => {
    const onClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const buildUrl = (overrides = {}) => {
    const params = new URLSearchParams();
    const q = overrides.q !== undefined ? overrides.q : query.trim();
    const s = overrides.start !== undefined ? overrides.start : from;
    const e = overrides.end !== undefined ? overrides.end : to;
    if (q) params.set("q", q);
    if (s) params.set("start", s);
    if (e) params.set("end", e);
    return `/history${params.toString() ? `?${params.toString()}` : ""}`;
  };

  const submit = (ev) => {
    ev.preventDefault();
    setOpen(false);
    navigate(buildUrl());
  };

  const openInspection = (id) => {
    setOpen(false);
    navigate(`/history?open=${id}`);
  };

  const showDropdown =
    open && (query.trim() || from || to || suggestions.length > 0);

  return (
    <div ref={boxRef} className="relative w-full md:w-auto">
      <form
        onSubmit={submit}
        className="flex items-center gap-2 w-full md:w-auto"
      >
        <div className="flex items-center bg-surface-container-low px-4 py-2 rounded-full border border-outline-variant w-full md:w-96">
          <span className="material-symbols-outlined text-on-surface-variant text-sm mr-2">
            search
          </span>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            type="text"
            className="bg-transparent border-none focus:ring-0 text-body-md w-full placeholder-on-surface-variant"
          />
          {searching && (
            <span className="material-symbols-outlined text-sm text-on-surface-variant animate-spin">
              sync
            </span>
          )}
        </div>
        {showDates && (
          <div className="hidden lg:flex items-center gap-1 bg-surface-container-low px-3 py-1.5 rounded-full border border-outline-variant">
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setOpen(true);
              }}
              title="From date"
              className="bg-transparent border-none text-xs text-on-surface-variant focus:outline-none"
            />
            <span className="text-on-surface-variant text-xs">to</span>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setOpen(true);
              }}
              title="To date"
              className="bg-transparent border-none text-xs text-on-surface-variant focus:outline-none"
            />
          </div>
        )}
        <button
          type="submit"
          title="Search history"
          className="hidden md:flex w-9 h-9 items-center justify-center rounded-full border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
        >
          <span className="material-symbols-outlined text-lg">arrow_forward</span>
        </button>
      </form>

      {showDropdown && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50 bg-surface-container border border-outline-variant rounded-xl shadow-2xl overflow-hidden">
          {suggestions.length === 0 ? (
            <p className="px-4 py-3 text-sm text-on-surface-variant">
              No matching inspections.
            </p>
          ) : (
            suggestions.map((r) => {
              const badge =
                STATUS_BADGE[r.status] || STATUS_BADGE.ERROR;
              return (
                <button
                  key={r.id}
                  onClick={() => openInspection(r.id)}
                  className="w-full text-left px-4 py-3 hover:bg-surface-container-high transition-colors flex items-center gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{r.image_name}</p>
                    <p className="text-[10px] text-on-surface-variant font-data-mono">
                      {r.timestamp
                        ? new Date(r.timestamp).toLocaleString()
                        : ""}{" "}
                      • {r.defect_label || r.defect_type}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase ${badge}`}
                  >
                    {r.status}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
