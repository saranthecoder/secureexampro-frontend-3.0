import React from "react";
import {
  Mic,
  Square,
  Send,
  RotateCcw,
  Loader2,
  AlertTriangle,
  Volume2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MicrophonePermissionState, VoiceRecorderPhase } from "@/hooks/useInterviewVoiceRecorder";
import { InterviewConversationState } from "@/types/interview";

interface VoiceResponseCapturePanelProps {
  conversationState: InterviewConversationState;
  lockedByInterviewer: boolean;
  recorderPhase: VoiceRecorderPhase;
  permissionState: MicrophonePermissionState;
  speechLocale: string;
  onSpeechLocaleChange?: (locale: string) => void;
  volumeLevel: number;
  recordingSeconds: number;
  maxAnswerDurationSeconds: number;
  silenceSeconds: number;
  silenceTimeoutReached: boolean;
  noiseDetected: boolean;
  liveTranscript: string;
  draftTranscript: string;
  onDraftTranscriptChange: (val: string) => void;
  recorderError: string | null;
  submitError: string | null;
  hasRetriableBlob: boolean;
  isRecordingActive: boolean;
  submitting: boolean;
  textFallbackOpen: boolean;
  allowQuestionSkip?: boolean;
  onToggleTextFallback: () => void;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onRetryRecording: () => void;
  onRetryTranscription: () => void;
  onSubmitAnswer: (allowSkip?: boolean) => void;
  onNudgeSilence: () => void;
}

function fmtSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const VoiceResponseCapturePanel: React.FC<VoiceResponseCapturePanelProps> = ({
  conversationState,
  lockedByInterviewer,
  recorderPhase,
  permissionState,
  speechLocale,
  onSpeechLocaleChange,
  volumeLevel,
  recordingSeconds,
  maxAnswerDurationSeconds,
  silenceSeconds,
  silenceTimeoutReached,
  noiseDetected,
  liveTranscript,
  draftTranscript,
  onDraftTranscriptChange,
  recorderError,
  submitError,
  hasRetriableBlob,
  isRecordingActive,
  submitting,
  textFallbackOpen,
  allowQuestionSkip = false,
  onToggleTextFallback,
  onStartRecording,
  onStopRecording,
  onRetryRecording,
  onRetryTranscription,
  onSubmitAnswer,
  onNudgeSilence,
}) => {
  const getAcousticStatusBadge = () => {
    if (lockedByInterviewer || conversationState === "INTERVIEWER_SPEAKING") {
      return {
        label: "Saru Speaking (Mic Disabled)",
        cls: "bg-indigo-500/20 text-indigo-200 border-indigo-400/40",
      };
    }
    if (
      recorderPhase === "processing_stt" ||
      conversationState === "PROCESSING_ANSWER" ||
      conversationState === "EVALUATING_ANSWER"
    ) {
      return {
        label: "Processing Answer & Evaluating...",
        cls: "bg-amber-500/20 text-amber-200 border-amber-400/40",
      };
    }
    if (recorderPhase === "student_speaking" || conversationState === "STUDENT_SPEAKING") {
      return {
        label: "Student Speaking",
        cls: "bg-emerald-500/20 text-emerald-300 border-emerald-400/40",
      };
    }
    if (recorderPhase === "listening_silence") {
      return {
        label: silenceTimeoutReached
          ? `Silence (${silenceSeconds}s) — Thinking Pause`
          : "Listening • Speak Now",
        cls: "bg-cyan-500/20 text-cyan-200 border-cyan-400/40",
      };
    }
    return {
      label: "Ready for Response",
      cls: "bg-slate-800 text-slate-300 border-slate-700",
    };
  };

  const statusBadge = getAcousticStatusBadge();
  const canUseEmergencyFallback =
    textFallbackOpen && Boolean(recorderError || permissionState === "denied");

  return (
    <Card className="bg-slate-900 border-slate-800 text-white rounded-2xl overflow-hidden shadow-lg">
      <CardContent className="p-4 sm:p-5 space-y-3.5">
        {/* Top Distinction Bar: Status + Language Selector + Clock */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-300 whitespace-nowrap">
              Voice Capture
            </span>
            <Badge className={`text-[10px] font-bold border whitespace-nowrap ${statusBadge.cls}`}>
              {statusBadge.label}
            </Badge>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {onSpeechLocaleChange && (
              <select
                value={speechLocale}
                disabled={lockedByInterviewer || isRecordingActive}
                onChange={(e) => onSpeechLocaleChange(e.target.value)}
                title="Speech-to-text recognition English locale"
                className="h-7 px-2 rounded-md bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60"
              >
                <option value="en-US">English (Standard)</option>
                <option value="en-IN">English (India)</option>
                <option value="en-GB">English (UK)</option>
              </select>
            )}

            <span className="font-mono text-xs px-2.5 py-1 rounded bg-slate-950 border border-slate-800 text-slate-300 whitespace-nowrap">
              {fmtSec(recordingSeconds)} / {fmtSec(maxAnswerDurationSeconds)}
            </span>
          </div>
        </div>

        {/* Clear Privacy & Active Recording Disclosure */}
        {isRecordingActive && (
          <div className="p-2.5 rounded-xl bg-red-950/40 border border-red-500/40 flex items-center justify-between gap-3 text-xs text-red-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
              <span className="font-semibold">
                Microphone Recording Active — Capturing your English speech now.
              </span>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          </div>
        )}

        {/* Background Noise Warning */}
        {isRecordingActive && noiseDetected && (
          <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/30 text-[11px] text-amber-200 flex items-center gap-2">
            <Volume2 className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>Background noise detected. Speak closer to your microphone for clear transcription.</span>
          </div>
        )}

        {/* Silence / Thinking Pause Reminder (Never auto-submits!) */}
        {isRecordingActive && silenceTimeoutReached && (
          <div className="p-2.5 rounded-lg bg-cyan-950/40 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px] text-cyan-200">
            <span>Take your time — short pauses will keep listening cleanly. Click Stop when done.</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onNudgeSilence}
              className="h-6 px-2 text-[10px] text-cyan-300 hover:text-white"
            >
              I need a moment
            </Button>
          </div>
        )}

        {/* Microphone Control & Waveform Visualization */}
        {!canUseEmergencyFallback && (
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3 overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  disabled={lockedByInterviewer || submitting || recorderPhase === "processing_stt"}
                  onClick={isRecordingActive ? onStopRecording : onStartRecording}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-all shrink-0 shadow-lg ${
                    lockedByInterviewer
                      ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                      : isRecordingActive
                        ? "bg-red-600 hover:bg-red-500 text-white ring-4 ring-red-500/25"
                        : "bg-emerald-600 hover:bg-emerald-500 text-white"
                  }`}
                  title={isRecordingActive ? "Stop Recording" : "Start Microphone Recording"}
                >
                  {recorderPhase === "processing_stt" ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isRecordingActive ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </button>

                <div className="text-left space-y-1 min-w-0 flex-1">
                  <div className="text-xs font-bold text-white leading-snug">
                    {lockedByInterviewer
                      ? "Saru is speaking..."
                      : isRecordingActive
                        ? "Listening — Speak clearly in English"
                        : recorderPhase === "processing_stt"
                          ? "Finalizing recognized transcript..."
                          : recorderPhase === "review_ready"
                            ? "Speech captured! Review transcript below."
                            : permissionState === "denied"
                              ? "Microphone permission denied"
                              : "Click Microphone to record your answer"}
                  </div>

                  {/* Live VAD Volume Meter Bars */}
                  <div className="flex items-center gap-1 h-3.5 overflow-hidden">
                    {Array.from({ length: 16 }).map((_, idx) => {
                      const active = isRecordingActive && volumeLevel * 16 > idx;
                      return (
                        <span
                          key={idx}
                          className={`w-1.5 rounded-full transition-all duration-75 ${
                            active
                              ? idx > 11
                                ? "bg-amber-400 h-3.5"
                                : "bg-emerald-400 h-3"
                              : "bg-slate-800 h-1.5"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {isRecordingActive ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onStopRecording}
                    className="h-8 px-3 text-xs font-bold bg-red-600 hover:bg-red-500 text-white whitespace-nowrap"
                  >
                    <Square className="h-3 w-3 mr-1.5 fill-current shrink-0" /> Stop Recording
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={lockedByInterviewer || submitting || recorderPhase === "processing_stt"}
                    onClick={onStartRecording}
                    className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap"
                  >
                    <Mic className="h-3.5 w-3.5 mr-1 shrink-0" />
                    {draftTranscript ? "Record Again" : "Start Recording"}
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lockedByInterviewer || submitting || recorderPhase === "processing_stt"}
                  onClick={onRetryRecording}
                  className="h-8 px-2.5 text-xs font-bold border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1 shrink-0" /> Retry
                </Button>
              </div>
            </div>

            {/* Live Transcription Box while recording */}
            {isRecordingActive && (
              <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-300 text-left">
                <div className="text-[10px] font-bold uppercase text-emerald-400 mb-1">
                  Live English Transcription Preview
                </div>
                <p className="min-h-[2rem] italic text-slate-200 leading-relaxed">
                  {liveTranscript || "Listening for your spoken words..."}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Error & Retry Recovery */}
        {(recorderError || submitError) && (
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-200">
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <span>{recorderError || submitError}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              {hasRetriableBlob && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onRetryTranscription}
                  className="h-7 px-2.5 text-[11px] font-bold bg-amber-500 text-slate-950 hover:bg-amber-400"
                >
                  Retry Upload
                </Button>
              )}
              {!canUseEmergencyFallback && (recorderError || permissionState === "denied") && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onToggleTextFallback}
                  className="h-7 px-2.5 text-[11px] font-bold border-red-400/40 text-red-100 bg-transparent"
                >
                  Use Mic-Unavailable Fallback
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Read-Only Recognized Voice Transcript Area */}
        <div className="space-y-1.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-400">
              {canUseEmergencyFallback ? "Emergency Fallback Input (Mic Unavailable)" : "Recognized Answer Transcript"}
            </span>
            {!canUseEmergencyFallback && (
              <span className="text-[10px] text-slate-500 font-medium">
                Voice-only • Use Record Again or Retry to re-speak
              </span>
            )}
          </div>
          {canUseEmergencyFallback ? (
            <textarea
              rows={3}
              disabled={lockedByInterviewer || isRecordingActive}
              placeholder="Microphone unavailable — enter your answer here..."
              value={draftTranscript}
              onChange={(e) => onDraftTranscriptChange(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 resize-y min-h-[84px]"
            />
          ) : (
            <div
              aria-readonly="true"
              className={`w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-sm leading-relaxed min-h-[84px] max-h-40 overflow-y-auto select-none ${
                draftTranscript.trim() ? "text-white" : "text-slate-500 italic"
              }`}
            >
              {draftTranscript.trim()
                ? draftTranscript
                : lockedByInterviewer
                  ? "Waiting for Saru to finish speaking..."
                  : isRecordingActive
                    ? "Recording in progress — click Stop Recording to review your spoken transcript..."
                    : "Your spoken English transcript will appear here automatically after recording."}
            </div>
          )}
        </div>

        {/* Bottom Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {allowQuestionSkip ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={submitting || lockedByInterviewer || isRecordingActive}
              onClick={() => onSubmitAnswer(true)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Skip / Move Next
            </Button>
          ) : (
            <span className="text-[11px] text-slate-400 font-medium">
              Sequential order active — submit answer to advance
            </span>
          )}

          <Button
            type="button"
            disabled={
              submitting ||
              lockedByInterviewer ||
              isRecordingActive ||
              recorderPhase === "processing_stt" ||
              !draftTranscript.trim()
            }
            onClick={() => onSubmitAnswer(false)}
            className="h-9 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-5 whitespace-nowrap"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Evaluating &amp; Advancing...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5 mr-1.5" /> Submit Answer
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
