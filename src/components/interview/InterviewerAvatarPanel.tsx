import React from "react";
import { Volume2, Pause, Play, RotateCcw, Loader2, AlertCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TtsPlaybackStatus } from "@/hooks/useInterviewTtsPlayer";

interface InterviewerAvatarPanelProps {
  promptText: string;
  subTurnLabel: string;
  playbackStatus: TtsPlaybackStatus;
  errorMessage?: string | null;
  providerMeta?: { provider: string; voice: string } | null;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onReplay: () => void;
  onRetryAudio: () => void;
  onFallbackBrowserVoice: () => void;
  onSkipAudioLock?: () => void;
}

export const InterviewerAvatarPanel: React.FC<InterviewerAvatarPanelProps> = ({
  promptText,
  subTurnLabel,
  playbackStatus,
  errorMessage,
  providerMeta,
  onPlay,
  onPause,
  onResume,
  onReplay,
  onRetryAudio,
  onFallbackBrowserVoice,
  onSkipAudioLock,
}) => {
  const isPlaying = playbackStatus === "playing";
  const isLoading = playbackStatus === "loading";
  const isPaused = playbackStatus === "paused";
  const isError = playbackStatus === "error";

  const statusBadge = (() => {
    switch (playbackStatus) {
      case "loading":
        return { text: "Generating Saru's Voice...", cls: "bg-amber-500/20 text-amber-200 border-amber-400/30" };
      case "playing":
        return { text: "Saru Speaking (Mic Locked)", cls: "bg-indigo-500/25 text-indigo-200 border-indigo-400/40" };
      case "paused":
        return { text: "Speech Paused", cls: "bg-slate-700 text-slate-200 border-slate-600" };
      case "completed":
        return { text: "Voice Completed • Ready for Answer", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30" };
      case "error":
        return { text: "Audio Unavailable • Text Ready", cls: "bg-red-500/20 text-red-200 border-red-400/30" };
      default:
        return { text: "Voice Standby", cls: "bg-slate-800 text-slate-300 border-slate-700" };
    }
  })();

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950/80 to-slate-900 border border-indigo-500/30 text-white shadow-xl space-y-3.5 overflow-hidden">
      {/* Avatar & Voice Controls Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="relative flex items-center justify-center w-12 h-12 shrink-0">
            {isPlaying && (
              <>
                <span className="absolute inset-0 rounded-full bg-indigo-500/35 animate-ping" />
                <span className="absolute -inset-1.5 rounded-full border border-cyan-400/40 animate-pulse" />
              </>
            )}
            {isLoading && (
              <span className="absolute -inset-1 rounded-full border-2 border-indigo-400/30 border-t-cyan-400 animate-spin" />
            )}
            <div className="relative w-12 h-12 rounded-full overflow-hidden shadow-lg ring-2 ring-indigo-400/50 bg-slate-950 flex items-center justify-center">
              <img
                src="/logo.png"
                alt="SaRu AI Avatar"
                className={`w-full h-full object-cover ${isLoading ? "opacity-50" : "opacity-100"} transition-opacity`}
              />
              {isLoading && (
                <Loader2 className="absolute h-5 w-5 text-white animate-spin" />
              )}
            </div>
          </div>

          <div className="text-left space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-300 whitespace-nowrap">
                Saru • AI Technical Interviewer
              </span>
              <Badge className={`text-[10px] font-bold whitespace-nowrap shrink-0 ${statusBadge.cls}`}>
                {statusBadge.text}
              </Badge>
            </div>
            <div className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap text-[11px] text-slate-400">
              <span className="font-medium text-slate-300">{subTurnLabel}</span>
              {providerMeta && (
                <span className="font-mono text-[10px] text-indigo-300/80 whitespace-nowrap">
                  • Voice: {providerMeta.voice} ({providerMeta.provider})
                </span>
              )}
            </div>

            {isPlaying && (
              <div className="flex items-end gap-1 h-3.5 pt-0.5" aria-label="Saru AI interviewer speaking animation">
                {[0.5, 1, 0.7, 0.95, 0.6, 0.85, 0.45].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 bg-cyan-400 rounded-full animate-pulse"
                    style={{
                      height: `${Math.round(h * 14)}px`,
                      animationDelay: `${i * 110}ms`,
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Single-stream Voice Controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {(playbackStatus === "idle" || playbackStatus === "completed" || isError) && (
            <Button
              type="button"
              size="sm"
              onClick={onPlay}
              disabled={isLoading}
              className="h-8 px-3 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white gap-1.5 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 shrink-0" /> Play Question
            </Button>
          )}

          {isPlaying && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onPause}
              className="h-8 px-3 text-xs font-bold border-indigo-400/40 bg-indigo-950/60 text-indigo-100 hover:bg-indigo-900 gap-1.5 whitespace-nowrap"
            >
              <Pause className="h-3.5 w-3.5 shrink-0" /> Pause Speech
            </Button>
          )}

          {isPaused && (
            <Button
              type="button"
              size="sm"
              onClick={onResume}
              className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 shrink-0" /> Resume Speech
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={onReplay}
            className="h-8 px-2.5 text-xs font-bold border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white gap-1 whitespace-nowrap"
            title="Replay current prompt"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" /> Replay
          </Button>
        </div>
      </div>

      {/* Written Question Display (Always visible even if TTS fails) */}
      <div className="p-3.5 sm:p-4 rounded-xl bg-slate-950/75 border border-slate-800/90 text-left">
        <p className="text-[15px] font-semibold leading-relaxed text-white">
          &ldquo;{promptText}&rdquo;
        </p>
      </div>

      {/* Failure / Autoplay Fallback Handling */}
      {(errorMessage || isError) && (
        <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-200">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{errorMessage || "Audio unavailable. You can still answer using the written prompt above."}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={onRetryAudio}
              className="h-7 px-2.5 text-[11px] font-bold bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              Retry Voice
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onFallbackBrowserVoice}
              className="h-7 px-2.5 text-[11px] font-bold border-amber-400/40 bg-transparent text-amber-100 hover:bg-amber-900/40"
            >
              <Volume2 className="h-3 w-3 mr-1" /> Browser Voice
            </Button>
            {onSkipAudioLock && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={onSkipAudioLock}
                className="h-7 px-2.5 text-[11px] font-bold text-emerald-300 hover:text-emerald-200"
              >
                Unlock Answer
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
