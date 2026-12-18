import React from "react";
import { AlertTriangle, Maximize2, ShieldAlert, Timer } from "lucide-react";

interface ProctorReturnBlockerModalProps {
  open: boolean;
  title?: string;
  reason: string;
  strikesUsed: number;
  maxStrikes?: number;
  countdownSeconds: number | null;
  requireFullscreen?: boolean;
  onAction: () => void;
  actionLabel?: string;
}

export const ProctorReturnBlockerModal: React.FC<ProctorReturnBlockerModalProps> = ({
  open,
  title = "Security Alert — Return Immediately",
  reason,
  strikesUsed,
  maxStrikes = 3,
  countdownSeconds,
  requireFullscreen = false,
  onAction,
  actionLabel,
}) => {
  if (!open) return null;

  const remaining = Math.max(0, countdownSeconds ?? 5);
  const progressPct = Math.min(100, Math.max(0, (remaining / 5) * 100));
  const resolvedActionLabel =
    actionLabel ||
    (requireFullscreen
      ? `Re-enter Fullscreen & Continue (${remaining}s)`
      : `Return to Exam & Continue (${remaining}s)`);

  return (
    <div
      data-sep-internal="true"
      className="fixed inset-0 z-[10000] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="max-w-lg w-full rounded-2xl bg-slate-900 border-2 border-red-500/80 shadow-2xl shadow-red-950/50 p-6 sm:p-7 text-center text-white space-y-5 animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" />
            Strike {strikesUsed} / {maxStrikes}
          </span>
          {countdownSeconds !== null && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black tabular-nums">
              <Timer className="w-3.5 h-3.5 animate-pulse" />
              {remaining}s Left to Return
            </span>
          )}
        </div>

        <div className="w-16 h-16 mx-auto rounded-2xl bg-red-500/15 border border-red-500/35 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-red-400" />
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">{title}</h2>
          <p className="text-sm text-slate-300 leading-relaxed font-medium">{reason}</p>
        </div>

        {countdownSeconds !== null && (
          <div className="rounded-xl bg-red-950/60 border border-red-500/40 p-4 space-y-2.5">
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-4xl font-black text-red-400 tabular-nums">{remaining}</span>
              <span className="text-xs font-bold uppercase tracking-wider text-red-200">
                seconds remaining before auto-termination
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-red-500 to-amber-400 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-300">
              {requireFullscreen
                ? "Re-enter Fullscreen Mode and keep focus inside the exam window within 5 seconds, or your exam will be terminated directly."
                : "Keep this exam window active and in Fullscreen within 5 seconds, or your exam will be terminated directly."}
              {" "}Maximum allowed exits/tab switches: {maxStrikes}.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onAction}
          className="w-full py-3.5 px-5 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.99] transition-all text-white font-black text-sm shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
          {resolvedActionLabel}
        </button>
      </div>
    </div>
  );
};
