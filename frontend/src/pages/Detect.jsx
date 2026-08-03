import { useEffect, useRef, useState } from "react";
import { inspectImage } from "../api";
import Sidebar from "../components/Sidebar";
import MenuButton from "../components/MenuButton";
import SearchBar from "../components/SearchBar";

const STATUS_BADGE = {
  OK: "bg-green-500/10 text-green-400 border-green-500/30",
  REPAIRABLE: "bg-amber-500/10 text-amber-500 border-amber-500/30",
  SCRAP: "bg-red-500/10 text-red-400 border-red-500/30",
  ERROR: "bg-red-500/10 text-red-400 border-red-500/30",
};

const STATUS_COLOR = {
  OK: "text-green-400",
  REPAIRABLE: "text-amber-400",
  SCRAP: "text-red-400",
  ERROR: "text-red-400",
};

export default function Detect() {
  const [tab, setTab] = useState("upload");
  const [menuOpen, setMenuOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [boardValue, setBoardValue] = useState(100);
  const [phase, setPhase] = useState("placeholder"); // placeholder | loading | result
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [notPcb, setNotPcb] = useState(false);

  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraPreview, setCameraPreview] = useState("");

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const switchTab = (type) => {
    setTab(type);
    setError("");
    setNotPcb(false);
    if (type !== "camera" && streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      setCameraActive(false);
      setCameraPreview("");
    }
  };

  const onFileChange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setError("");
    setNotPcb(false);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError("Camera is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (e) {
      setError(`Camera access denied: ${e.message}`);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      const f = new File([blob], `camera_${Date.now()}.jpg`, { type: "image/jpeg" });
      setFile(f);
      setPreview(canvas.toDataURL("image/jpeg"));
      setError("");
      setNotPcb(false);
    }, "image/jpeg", 0.92);
  };

  const runInspection = async () => {
    if (!file) {
      setError("Please select an image or capture one first.");
      return;
    }
    setError("");
    setNotPcb(false);
    setPhase("loading");
    setResult(null);
    try {
      const data = await inspectImage(file, boardValue);
      setResult(data);
      setPhase("result");
    } catch (e) {
      setNotPcb(e.status === 422);
      setError(e.message);
      setPhase("placeholder");
    }
  };

  const badgeClass =
    (result && STATUS_BADGE[result.status]) || STATUS_BADGE.ERROR;
  const colorClass = (result && STATUS_COLOR[result.status]) || STATUS_COLOR.ERROR;

  return (
    <div className="min-h-screen flex bg-background text-on-surface">
      <Sidebar active="/detect" open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="ml-0 md:ml-sidebar min-h-screen flex flex-col h-screen overflow-y-auto">
        <header className="flex justify-between items-center h-16 px-4 md:px-margin-page w-full bg-background sticky top-0 z-40">
          <div className="flex items-center gap-4 w-full md:w-auto">
            <MenuButton onClick={() => setMenuOpen(true)} />
            <SearchBar placeholder="Search inspections or PCB serials..." />
          </div>
          <div className="flex items-center gap-6">
            <button className="relative text-on-surface-variant hover:text-primary transition-all">
              <span className="material-symbols-outlined">notifications</span>
              <span className="absolute top-0 right-0 w-2 h-2 bg-error rounded-full"></span>
            </button>
            <div className="hidden md:flex items-center gap-3 pl-6 border-l border-outline-variant">
              <div className="text-right">
                <p className="text-sm font-bold">QA Technician 04</p>
                <p className="text-[10px] text-on-surface-variant uppercase tracking-widest">
                  Shift A - Floor 2
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-surface-bright flex items-center justify-center border border-primary/20 overflow-hidden">
                <span className="material-symbols-outlined text-primary">person</span>
              </div>
            </div>
          </div>
        </header>

        <section className="p-4 md:p-margin-page flex-1 max-w-7xl mx-auto w-full">
          <header className="mb-8">
            <h2 className="font-headline-lg text-headline-lg text-on-surface">
              Inspection Terminal
            </h2>
            <p className="text-on-surface-variant">
              Real-time Computer Vision analysis for surface-mount defects.
            </p>
          </header>

          {notPcb ? (
            <div className="mb-6 px-4 py-4 rounded-lg bg-amber-500/10 border border-amber-500/40 flex items-start gap-3">
              <span className="material-symbols-outlined text-amber-400 mt-0.5">
                image_not_supported
              </span>
              <div>
                <p className="font-bold text-amber-400">NOT A PCB — REJECTED</p>
                <p className="text-amber-300/90 text-sm mt-1">{error}</p>
                <p className="text-amber-300/60 text-xs mt-2">
                  Only circuit-board images are supported. Please upload a clear photo of a
                  PCB and try again.
                </p>
              </div>
            </div>
          ) : (
            error && (
              <div className="mb-6 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                {error}
              </div>
            )
          )}

          <div className="grid grid-cols-12 gap-gutter">
            <div className="col-span-12 lg:col-span-5 flex flex-col gap-gutter">
              <div className="bento-card rounded-xl overflow-hidden flex flex-col">
                <div className="flex border-b border-outline-variant">
                  <button
                    className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 ${
                      tab === "upload"
                        ? "bg-surface-container-high border-b-2 border-primary text-primary"
                        : "text-on-surface-variant hover:bg-surface-container-low transition-colors"
                    }`}
                    onClick={() => switchTab("upload")}
                  >
                    <span className="material-symbols-outlined text-sm">upload_file</span>
                    Upload Image
                  </button>
                  <button
                    className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 ${
                      tab === "camera"
                        ? "bg-surface-container-high border-b-2 border-primary text-primary"
                        : "text-on-surface-variant hover:bg-surface-container-low transition-colors"
                    }`}
                    onClick={() => switchTab("camera")}
                  >
                    <span className="material-symbols-outlined text-sm">videocam</span>
                    Use Camera
                  </button>
                </div>
                <div className="p-6 flex-1 min-h-[400px] flex flex-col">
                  {tab === "upload" && (
                    <div className="flex-1 flex flex-col">
                      <div
                        className="flex-1 border-2 border-dashed border-outline-variant rounded-lg flex flex-col items-center justify-center p-8 text-center hover:border-primary transition-colors cursor-pointer group"
                        onClick={() => fileInputRef.current && fileInputRef.current.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.currentTarget.classList.add("border-primary");
                        }}
                        onDragLeave={(e) => {
                          e.currentTarget.classList.remove("border-primary");
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const f = e.dataTransfer.files && e.dataTransfer.files[0];
                          if (f) {
                            setFile(f);
                            setPreview(URL.createObjectURL(f));
                            setError("");
                          }
                        }}
                      >
                        {preview ? (
                          <img
                            src={preview}
                            alt="Preview"
                            className="max-h-56 w-auto rounded-lg object-contain border border-outline-variant"
                          />
                        ) : (
                          <>
                            <div className="w-16 h-16 rounded-full bg-surface-container-low flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                              <span className="material-symbols-outlined text-3xl text-primary">
                                cloud_upload
                              </span>
                            </div>
                            <p className="font-bold text-lg">Drop high-res scan here</p>
                            <p className="text-on-surface-variant text-sm mt-2 max-w-xs">
                              Supports .RAW, .PNG, .TIFF up to 50MB. High-density PCB layout
                              recommended.
                            </p>
                            <button className="mt-6 px-6 py-2 border border-outline-variant rounded-lg text-sm font-bold hover:bg-surface-container-high transition-all">
                              Browse Files
                            </button>
                          </>
                        )}
                        {preview && (
                          <p className="mt-4 text-xs font-data-mono text-on-surface-variant">
                            {file ? file.name : "captured image"}
                          </p>
                        )}
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={onFileChange}
                      />
                    </div>
                  )}

                  {tab === "camera" && (
                    <div className="flex-1 flex flex-col">
                      <div className="flex-1 bg-black rounded-lg relative overflow-hidden flex items-center justify-center group">
                        <div className="scanner-line"></div>
                        {cameraActive ? (
                          <video
                            ref={videoRef}
                            className="w-full h-full object-contain"
                            muted
                            playsInline
                          ></video>
                        ) : cameraPreview ? (
                          <img
                            src={cameraPreview}
                            alt="Captured"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center text-white/20">
                            <span className="material-symbols-outlined text-6xl">
                              camera_enhance
                            </span>
                          </div>
                        )}
                        <div className="absolute bottom-4 left-4 flex gap-2">
                          <span className="px-2 py-1 bg-red-600 text-white text-[10px] font-bold rounded flex items-center gap-1">
                            <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse"></span>
                            LIVE CAMERA
                          </span>
                          <span className="px-2 py-1 bg-white/10 backdrop-blur text-white text-[10px] font-mono rounded">
                            Capture Ready
                          </span>
                        </div>
                      </div>
                      <div className="mt-4 flex gap-3">
                        <button
                          className="flex-1 bg-surface-container-high py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-surface-container-highest transition-all"
                          onClick={startCamera}
                        >
                          <span className="material-symbols-outlined">center_focus_weak</span>
                          Auto-Focus
                        </button>
                        <button
                          className="flex-1 bg-white text-black py-3 rounded-lg font-bold flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all"
                          onClick={capturePhoto}
                          disabled={!cameraActive}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            photo_camera
                          </span>
                          Capture
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    className="mt-6 w-full py-4 bg-secondary-container text-on-secondary-container font-headline-sm rounded-xl flex items-center justify-center gap-3 shadow-lg shadow-secondary/20 hover:scale-[1.01] active:scale-[0.98] transition-all disabled:opacity-60 disabled:hover:scale-100"
                    onClick={runInspection}
                    disabled={phase === "loading"}
                  >
                    {phase === "loading" ? (
                      <>
                        <span className="material-symbols-outlined animate-spin">sync</span>
                        Running...
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined">analytics</span>
                        Run Inspection
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="bento-card rounded-xl p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-on-surface-variant">
                    Inference Engine
                  </h3>
                  <span className="px-2 py-1 bg-green-500/10 text-green-400 text-[10px] font-bold rounded border border-green-500/20">
                    READY
                  </span>
                </div>
                <div className="space-y-4">
                  <div className="flex justify-between items-end">
                    <div>
                      <p className="text-[10px] text-on-surface-variant uppercase">
                        Model Version
                      </p>
                      <p className="font-data-mono">Compact CNN (96×96)</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-on-surface-variant uppercase">
                        Model State
                      </p>
                      <p className="font-data-mono">Loaded</p>
                    </div>
                  </div>
                  <div className="w-full bg-surface-container-low h-1.5 rounded-full overflow-hidden">
                    <div className="bg-primary h-full w-full"></div>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-outline-variant">
                    <p className="text-[10px] text-on-surface-variant uppercase">
                      Board Value
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-on-surface-variant text-sm">$</span>
                      <input
                        type="number"
                        value={boardValue}
                        min={0}
                        onChange={(e) => setBoardValue(parseFloat(e.target.value) || 0)}
                        className="w-24 bg-surface-container-low border border-outline-variant rounded px-2 py-1 text-sm font-data-mono text-on-surface focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-span-12 lg:col-span-7 flex flex-col gap-gutter">
              {phase === "placeholder" && (
                <div className="bento-card rounded-xl flex-1 flex flex-col items-center justify-center text-center p-12 opacity-50">
                  <div className="w-24 h-24 rounded-full border-4 border-dashed border-outline-variant flex items-center justify-center mb-6">
                    <span className="material-symbols-outlined text-4xl">visibility</span>
                  </div>
                  <h3 className="text-headline-sm">Awaiting Input</h3>
                  <p className="text-on-surface-variant mt-2 max-w-sm">
                    Results and Computer Vision heatmaps will appear here once the inspection
                    cycle begins.
                  </p>
                </div>
              )}

              {phase === "loading" && (
                <div className="bento-card rounded-xl flex-1 flex flex-col p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div className="h-8 w-48 loading-shimmer rounded"></div>
                    <div className="h-6 w-24 loading-shimmer rounded-full"></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 flex-1">
                    <div className="aspect-square loading-shimmer rounded-lg"></div>
                    <div className="aspect-square loading-shimmer rounded-lg"></div>
                  </div>
                  <div className="mt-6 space-y-3">
                    <div className="h-4 w-full loading-shimmer rounded"></div>
                    <div className="h-4 w-3/4 loading-shimmer rounded"></div>
                  </div>
                </div>
              )}

              {phase === "result" && result && (
                <div className="flex flex-col gap-gutter flex-1">
                  <div className="bento-card rounded-xl p-6 flex flex-col">
                    <div className="flex justify-between items-center mb-6">
                      <div>
                        <h3 className="font-headline-sm text-headline-sm">
                          Inspection Report #{result.id || "--"}
                        </h3>
                        <p className="text-xs text-on-surface-variant font-data-mono">
                          TIMESTAMP:{" "}
                          {result.timestamp
                            ? new Date(result.timestamp).toLocaleString()
                            : "--"}
                        </p>
                      </div>
                      <div
                        className={`px-6 py-2 ${badgeClass} rounded-full border text-sm font-bold uppercase tracking-widest`}
                      >
                        {result.status}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mb-8">
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                          Original Input
                        </p>
                        <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline-variant bg-black group relative">
                          <img
                            className="w-full h-full object-cover"
                            src={result.original_url || preview}
                            alt="Input"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                          Grad-CAM Heatmap
                        </p>
                        <div className="aspect-[4/3] rounded-lg overflow-hidden border border-outline-variant bg-black relative">
                          {result.heatmap_url ? (
                            <img
                              className="w-full h-full object-cover"
                              src={result.heatmap_url}
                              alt="Heatmap"
                            />
                          ) : (
                            <div className="w-full h-full bg-cover bg-center flex items-center justify-center">
                              <span className="text-[10px] font-bold text-white/50 uppercase">
                                No anomaly detected
                              </span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-3">
                            <span className="text-[10px] font-bold text-white uppercase">
                              Anomaly Localization Active
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-4 border-t border-outline-variant pt-6">
                      <div className="p-4 bg-surface-container-low rounded-lg">
                        <p className="text-[10px] text-on-surface-variant uppercase mb-1">
                          Primary Defect
                        </p>
                        <p className={`font-bold text-lg ${colorClass}`}>
                          {result.defect_label}
                        </p>
                        <p className="text-[10px] text-on-surface-variant">
                          {result.defect_type === "no_defect"
                            ? "Clean board"
                            : "Detected on board"}
                        </p>
                      </div>
                      <div className="p-4 bg-surface-container-low rounded-lg">
                        <p className="text-[10px] text-on-surface-variant uppercase mb-1">
                          Confidence Score
                        </p>
                        <p className="text-primary font-bold text-lg">
                          {(result.confidence * 100).toFixed(2)}%
                        </p>
                        <p className="text-[10px] text-on-surface-variant">
                          Model confidence
                        </p>
                      </div>
                      <div className="p-4 bg-surface-container-low rounded-lg">
                        <p className="text-[10px] text-on-surface-variant uppercase mb-1">
                          Repair Estimate
                        </p>
                        <p className="text-on-surface font-bold text-lg font-data-mono">
                          ${result.repair_cost.toFixed(2)}
                        </p>
                        <p className="text-[10px] text-on-surface-variant">
                          Board value ${result.board_value.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <button
                      className="flex-1 py-4 bg-surface-container-high rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-surface-container-highest transition-all"
                      onClick={() => window.print()}
                    >
                      <span className="material-symbols-outlined">print</span>
                      Export PDF Report
                    </button>
                    <button
                      className="flex-1 py-4 bg-primary text-on-primary rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-all"
                      onClick={() => setPhase("placeholder")}
                    >
                      <span className="material-symbols-outlined">task_alt</span>
                      Approve Analysis
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <footer className="h-12 bg-surface-container-low border-t border-outline-variant flex items-center px-4 md:px-margin-page justify-between text-[10px] uppercase tracking-widest text-on-surface-variant font-bold">
          <div className="flex flex-wrap gap-4 md:gap-8">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500"></span> System Online
            </span>
            <span className="hidden sm:flex items-center gap-2">
              <span className="material-symbols-outlined text-[14px]">memory</span>
              Model: Loaded
            </span>
            <span className="hidden sm:flex items-center gap-2">
              <span className="material-symbols-outlined text-[14px]">database</span>
              Sync Status: Complete
            </span>
          </div>
          <div className="hidden md:block">
            © {new Date().getFullYear()} PCB Defect Detection
          </div>
        </footer>
      </main>
    </div>
  );
}
