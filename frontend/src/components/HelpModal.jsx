import { useEffect } from "react";

export default function HelpModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-surface-container rounded-xl border border-outline-variant max-w-2xl w-full max-h-[85vh] overflow-y-auto custom-scrollbar p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-5">
          <h3 className="font-headline-sm text-headline-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-primary">help</span>
            Help — How this system works
          </h3>
          <button
            onClick={onClose}
            title="Close"
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="space-y-5 text-sm text-on-surface-variant">
          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">memory</span>
              What this is
            </h4>
            <p>
              This is a PCB (printed circuit board) defect inspection system. You give it a photo of a
              circuit board and it automatically checks the board for defects, estimates the repair cost,
              and decides whether the board is OK, can be repaired, or should be scrapped.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">account_tree</span>
              How an inspection works
            </h4>
            <ol className="list-decimal list-inside space-y-1">
              <li>
                <b>Input</b> — Upload a board image or capture one with the camera (Detect page), or
                upload a ZIP of many boards (Batch page).
              </li>
              <li>
                <b>Validation</b> — The system first checks the photo actually looks like a PCB. Hands,
                blank sheets, and random photos are rejected with a clear message.
              </li>
              <li>
                <b>Model prediction</b> — A trained neural network classifies the board into one of six
                defect types, or marks it as clean.
              </li>
              <li>
                <b>Explainability</b> — A Grad-CAM heatmap highlights the region of the board the model
                focused on, so you can see why a decision was made.
              </li>
              <li>
                <b>Verdict</b> — Using the board value and estimated repair cost, the board is marked{" "}
                <span className="text-green-400 font-bold">OK</span>,{" "}
                <span className="text-amber-400 font-bold">REPAIRABLE</span>, or{" "}
                <span className="text-red-400 font-bold">SCRAP</span>.
              </li>
              <li>
                <b>Saved</b> — Every inspection is stored in the database and appears in the History page.
              </li>
            </ol>
          </section>

          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">warning</span>
              Detected defects (6 types)
            </h4>
            <p className="mb-1">The model recognises these defect types:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
              <span>• Missing hole</span>
              <span>• Mouse bite</span>
              <span>• Open circuit</span>
              <span>• Short</span>
              <span>• Spur</span>
              <span>• Spurious copper</span>
            </div>
          </section>

          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">payments</span>
              Verdicts and costs
            </h4>
            <ul className="list-disc list-inside space-y-1">
              <li>
                <span className="text-green-400 font-bold">OK</span> — no defect found.
              </li>
              <li>
                <span className="text-amber-400 font-bold">REPAIRABLE</span> — a defect was found and the
                repair cost is at or below 75% of the board value.
              </li>
              <li>
                <span className="text-red-400 font-bold">SCRAP</span> — repair would cost more than 75% of
                the board value.
              </li>
            </ul>
            <p className="mt-1">
              Each defect type has a fixed estimated repair cost. You can set the board value before
              running an inspection on the Detect or Batch pages.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">travel_explore</span>
              Pages
            </h4>
            <ul className="list-disc list-inside space-y-1">
              <li>
                <b>Home</b> — dashboard with current totals and recent inspections.
              </li>
              <li>
                <b>Detect</b> — inspect one board (upload or live camera).
              </li>
              <li>
                <b>Batch</b> — inspect many boards at once from a ZIP file and export a CSV report.
              </li>
              <li>
                <b>History</b> — search and review all saved inspections; delete records, export CSV,
                and view the original image and heatmap.
              </li>
              <li>
                <b>Analytics</b> — yield trends, scrap rate, defect distribution, and repair cost over a
                chosen date range.
              </li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-on-surface mb-1 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">search</span>
              Search
            </h4>
            <p>
              The search bar at the top of every page searches the inspection history by image name,
              defect type, or record ID, and shows live suggestions as you type. The date fields narrow
              results to a specific range. Clicking a suggestion (or pressing Enter) opens the matching
              records on the History page.
            </p>
          </section>

          <section className="border-t border-outline-variant pt-4">
            <p className="text-xs">
              Model: compact CNN trained on the PKU-Market-PCB dataset (6 classes). Backend: FastAPI +
              TensorFlow + PostgreSQL. Frontend: React.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
