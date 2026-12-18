import React from "react";
import { AlertTriangle, Blocks, RefreshCw, ShieldAlert } from "lucide-react";

interface ExtensionAndAppBlockerModalProps {
  open: boolean;
  threats: string[];
  onRescan: () => void;
}

export const ExtensionAndAppBlockerModal: React.FC<ExtensionAndAppBlockerModalProps> = ({
  open,
  threats,
  onRescan,
}) => {
  if (!open || threats.length === 0) return null;

  return (
    <div
      data-sep-internal="true"
      className="fixed inset-0 z-[10002] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="max-w-lg w-full rounded-2xl bg-slate-900 border-2 border-rose-500/80 shadow-2xl p-6 sm:p-7 text-white space-y-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" />
            Prohibited Extension / Overlay Blocked
          </span>
        </div>

        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
          <Blocks className="w-7 h-7 text-rose-400" />
        </div>

        <div className="text-center space-y-2">
          <h2 className="text-xl font-black tracking-tight text-white">
            Disable Chrome Extensions &amp; On-Screen AI Apps
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Active browser extensions, automated agents, docked AI side-panels, or third-party screen overlays are strictly prohibited during assessments and interviews.
          </p>
        </div>

        <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2 max-h-40 overflow-y-auto text-left">
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300">
            Detected Signals ({threats.length})
          </div>
          {threats.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-slate-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span className="break-words">{item}</span>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-blue-950/40 border border-blue-500/30 p-3 text-[11px] text-blue-100 space-y-1 text-left">
          <div className="font-bold text-blue-200">How to clear &amp; continue:</div>
          <div>1. Open <strong>chrome://extensions</strong> and turn OFF all extensions (Grammarly, ChatGPT, Monica, Sider, Merlin, etc.), OR open this link in a clean <strong>Incognito / Guest window</strong>.</div>
          <div>2. Close any Chrome side-panels, split-screen windows, or floating AI desktop overlays.</div>
          <div>3. Click <strong>Re-scan &amp; Continue</strong> below.</div>
        </div>

        <button
          type="button"
          onClick={onRescan}
          className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-600/30"
        >
          <RefreshCw className="w-4 h-4" />
          Re-scan &amp; Continue
        </button>
      </div>
    </div>
  );
};
