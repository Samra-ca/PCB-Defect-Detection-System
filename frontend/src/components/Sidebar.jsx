import { useState } from "react";
import { Link } from "react-router-dom";
import HelpModal from "./HelpModal";

const items = [
  { to: "/", label: "Home", icon: "dashboard", fill: true },
  { to: "/detect", label: "Detect", icon: "biotech", fill: false },
  { to: "/batch", label: "Batch", icon: "inventory_2", fill: false },
  { to: "/history", label: "History", icon: "history", fill: false },
  { to: "/analytics", label: "Analytics", icon: "analytics", fill: false },
];

export default function Sidebar({ active, open = false, onClose }) {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        ></div>
      )}
      <aside
        className={`fixed left-0 top-0 h-full w-sidebar border-r border-outline-variant bg-surface/80 flex flex-col py-gutter px-4 z-50 bg-gradient-to-b from-surface/60 to-surface-container-low/60 backdrop-blur-sm transition-transform duration-300 -translate-x-full md:translate-x-0 ${
          open ? "translate-x-0" : ""
        }`}
      >
      <div className="mb-10">
        <h1 className="font-headline-sm text-headline-sm font-bold text-primary">
          PCB Defect Detection
        </h1>
        <p className="text-on-surface-variant font-body-md text-xs opacity-70">
          Quality Assurance System
        </p>
      </div>
      <nav className="flex-1 flex flex-col gap-1">
        {items.map((item) => {
          const isActive = active === item.to;
          const cls = isActive
            ? "flex items-center gap-3 px-4 bg-secondary-container text-on-secondary-container rounded-lg cursor-pointer active:scale-95 transition-all shadow-[0_0_15px_rgba(0,203,230,0.3)] border-l-4 border-primary py-2"
            : "flex items-center gap-3 px-4 text-on-surface-variant hover:bg-surface-container-high rounded-lg cursor-pointer active:scale-95 transition-colors py-2";
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cls}
              aria-current={isActive ? "page" : undefined}
            >
              <span
                className="material-symbols-outlined"
                style={
                  item.fill
                    ? { fontVariationSettings: "'FILL' 1" }
                    : undefined
                }
              >
                {item.icon}
              </span>
              <span className="font-body-md text-body-md">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <Link
        to="/detect"
        className="mb-8 w-full py-3 px-4 bg-primary text-on-primary font-bold rounded-lg hover:opacity-90 active:scale-95 transition-all flex items-center justify-center gap-2"
      >
        <span className="material-symbols-outlined">add_circle</span>
        Start New Scan
      </Link>
      <div className="mt-auto flex flex-col gap-2 border-t border-outline-variant pt-4">
        <button
          onClick={() => setHelpOpen(true)}
          className="flex items-center gap-3 px-4 py-2 text-on-surface-variant hover:bg-surface-container-high rounded-lg transition-colors"
        >
          <span className="material-symbols-outlined">help_outline</span>
          <span className="font-body-md text-body-md">Support</span>
        </button>
        <div className="flex items-center gap-3 px-4 py-4 mt-2">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-surface-container-highest flex items-center justify-center border border-primary/30 overflow-hidden shadow-[0_0_10px_rgba(137,206,255,0.2)]">
              <span className="material-symbols-outlined text-primary">
                person
              </span>
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-surface rounded-full"></div>
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-on-surface truncate">
              Operator 042
            </p>
            <p className="text-[10px] font-label-caps tracking-wider text-primary uppercase opacity-80">
              Night Shift • Station 03
            </p>
          </div>
        </div>
      </div>
    </aside>
    <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
