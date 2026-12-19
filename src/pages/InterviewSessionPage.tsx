import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useClassroomProctor } from "@/contexts/ClassroomProctorContext";
import { classroomApi } from "@/services/classroomApi";
import {
  Mic,
  Square,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Send,
  Wifi,
  WifiOff,
  Loader2,
  ArrowLeft,
  MessageSquare,
  Award,
  Volume2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Lock,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CodingWorkspaceSkeleton } from "@/components/ui/SkeletonPresets";
import { useInterviewEngine } from "@/hooks/useInterviewEngine";
import { useInterviewTtsPlayer } from "@/hooks/useInterviewTtsPlayer";
import { useInterviewVoiceRecorder } from "@/hooks/useInterviewVoiceRecorder";
import { InterviewerAvatarPanel } from "@/components/interview/InterviewerAvatarPanel";
import { VoiceResponseCapturePanel } from "@/components/interview/VoiceResponseCapturePanel";
import { InterviewDetailedReportView } from "@/components/interview/InterviewDetailedReportView";
import { ProctorReturnBlockerModal } from "@/components/security/ProctorReturnBlockerModal";
import { ExtensionAndAppBlockerModal } from "@/components/security/ExtensionAndAppBlockerModal";
import { useFullscreenTabGuard } from "@/hooks/useFullscreenTabGuard";
import { useEntireScreenShare } from "@/hooks/useEntireScreenShare";
import { useStudentProctorBroadcaster } from "@/hooks/useStudentProctorBroadcaster";
import { useExtensionAndAppGuard } from "@/hooks/useExtensionAndAppGuard";
import { interviewApi } from "@/services/interviewApi";
import Swal from "sweetalert2";

function formatClock(totalSeconds: number) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const InterviewSessionPage: React.FC = () => {
  const { templateId } = useParams<{ templateId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const classroomCode = (searchParams.get("classroom") || "").trim().toUpperCase();
  const classroomRound = Number(searchParams.get("round") || 0);
  const classroomProctor = useClassroomProctor();
  const isClassroomManaged = Boolean(
    classroomCode && classroomProctor && classroomProctor.activeClassroomCode === classroomCode
  );

  const storedUserMeta = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();
  const storedRole = storedUserMeta?.role || "";
  const storedStudentEmail = storedUserMeta?.email || "";
  const storedStudentName = storedUserMeta?.name || storedStudentEmail;
  const isQaAdmin = storedRole === "admin" || storedRole === "examiner";
  const backHomePath = classroomCode
    ? `/classroom/${classroomCode}`
    : isQaAdmin
      ? (storedRole === "examiner" ? "/examiner" : "/coreadmin")
      : "/student";
  const [resettingTest, setResettingTest] = useState(false);

  const {
    loading,
    submitting,
    error,
    concurrentConflict,
    networkStatus,
    eligibility,
    session,
    conversationState,
    remainingSeconds,
    startOrResumeInterview,
    performTurnAction,
    submitAnswer,
    finishInterview,
  } = useInterviewEngine(templateId);

  const [responseDraft, setResponseDraft] = useState("");
  const [answerStartMs, setAnswerStartMs] = useState<number | null>(null);
  const [textFallbackOpen, setTextFallbackOpen] = useState(false);

  // Pre-start hardware & device test state
  const [micTesting, setMicTesting] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const [micTestPassed, setMicTestPassed] = useState(false);
  const [micTestError, setMicTestError] = useState<string | null>(null);
  const [speakerTestDone, setSpeakerTestDone] = useState(false);
  const [speakerConfirmed, setSpeakerConfirmed] = useState(false);
  const [rulesConfirmed, setRulesConfirmed] = useState(false);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  const micTestTimerRef = useRef<number | null>(null);
  const micTestCtxRef = useRef<AudioContext | null>(null);
  const [sttMeta, setSttMeta] = useState<{
    sttSource: "text" | "browser_stt" | "whisper" | "deepgram" | "manual_retry";
    audioStorageKey?: string;
    audioMimeType?: string;
    confidence?: number | null;
    noiseDetected?: boolean;
    durationSeconds?: number;
  }>({ sttSource: "text" });
  const lastAutoSpokenKeyRef = useRef<string>("");
  const startRecordingRef = useRef<() => Promise<boolean>>(async () => false);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const conversationEndRef = useRef<HTMLDivElement | null>(null);
  const activeInterviewSecurityEnabled = Boolean(
    session && conversationState !== "COMPLETED" && !session.terminated && session.status !== "terminated"
  );
  const screenShare = useEntireScreenShare(
    conversationState !== "COMPLETED",
    isClassroomManaged ? classroomProctor?.screenStream || null : null,
    isClassroomManaged ? classroomProctor?.requestClassroomScreenShare : undefined
  );

  useEffect(() => {
    if (conversationState === "COMPLETED" && classroomCode && storedStudentEmail) {
      classroomApi
        .updateParticipantStatus(classroomCode, {
          studentEmail: storedStudentEmail,
          roundStatus: session?.terminated ? "terminated" : "submitted",
          roundIndex: classroomRound || 0,
        })
        .catch(() => {});
    }
  }, [conversationState, classroomCode, classroomRound, storedStudentEmail, session?.terminated]);

  const tts = useInterviewTtsPlayer({
    onPlaybackComplete: async () => {
      const curr = sessionRef.current;
      if (curr && curr.conversationState === "INTERVIEWER_SPEAKING" && curr.currentSubTurn !== "greeting") {
        const updated = await performTurnAction("prompt_delivered");
        // Acoustic isolation: wait 450ms echo cooldown before activating microphone
        if (updated && updated.conversationState === "WAITING_FOR_STUDENT") {
          window.setTimeout(() => {
            const latest = sessionRef.current;
            if (latest && latest.conversationState === "WAITING_FOR_STUDENT") {
              startRecordingRef.current();
            }
          }, 450);
        }
      }
    },
  });

  const lockedByInterviewer = tts.isSpeaking || conversationState === "INTERVIEWER_SPEAKING";

  const recorder = useInterviewVoiceRecorder({
    sessionId: session?.sessionId,
    languageLabel: session?.allowedLanguage || "English",
    maxAnswerDurationSeconds: session?.maxAnswerDurationSeconds || 120,
    silenceTimeoutSeconds: session?.silenceTimeoutSeconds || 10,
    lockedByInterviewer,
    onSpeechStarted: () => {
      setAnswerStartMs((prev) => prev || Date.now());
      if (sessionRef.current?.conversationState === "WAITING_FOR_STUDENT") {
        performTurnAction("start_speaking");
      }
    },
    onTranscriptReady: ({ transcript, durationSeconds, sttSource, audioStorageKey, audioMimeType, confidence, noiseDetected }) => {
      setResponseDraft((prev) => (prev && prev.trim() ? `${prev.trim()} ${transcript}`.trim() : transcript));
      setSttMeta({
        sttSource,
        audioStorageKey,
        audioMimeType,
        confidence,
        noiseDetected,
        durationSeconds,
      });
    },
  });

  startRecordingRef.current = recorder.startRecording;

  const envGuard = useExtensionAndAppGuard({
    enabled: conversationState !== "COMPLETED",
    blockOnExtension: true,
    blockOnSidePanel: true,
    blockOnAutomation: true,
    onThreatDetected: () => {
      tts.stop();
      if (recorder.isRecordingActive) {
        recorder.stopRecording(false);
      }
    },
  });

  useStudentProctorBroadcaster({
    enabled: !isClassroomManaged && activeInterviewSecurityEnabled && screenShare.isScreenShared,
    examType: "interview",
    examCode: session?.interviewCode || eligibility?.interview?.interviewCode || "",
    studentEmail: storedStudentEmail,
    studentName: storedStudentName,
    screenStream: screenShare.screenStream,
    acquireFallbackCamera: true,
    environmentAlerts: envGuard.threats,
  });

  const interviewGuard = useFullscreenTabGuard({
    enabled: activeInterviewSecurityEnabled && screenShare.isScreenShared && !screenShare.isRequesting,
    requireFullscreen: true,
    maxStrikes: 3,
    graceSeconds: 5,
    onStrike: (_type, _counts, _reason, isFinal) => {
      tts.stop();
      if (isFinal) {
        recorder.stopRecording(true);
      }
    },
    onTerminate: async (reason, counts) => {
      tts.stop();
      recorder.stopRecording(true);
      await finishInterview("terminated", {
        terminationReason: reason,
        terminatedBy: "proctoring_guard",
        tabSwitchCount: counts.tabSwitches,
        fullScreenExitCount: counts.fullscreenExits,
      });
      await Swal.fire({
        title: "Interview Terminated",
        text: reason,
        icon: "error",
        confirmButtonColor: "#dc2626",
      });
    },
  });

  const stopHardwareMicTest = () => {
    if (micTestTimerRef.current !== null) {
      window.clearInterval(micTestTimerRef.current);
      micTestTimerRef.current = null;
    }
    if (micTestCtxRef.current) {
      micTestCtxRef.current.close().catch(() => {});
      micTestCtxRef.current = null;
    }
    if (micTestStreamRef.current) {
      micTestStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      micTestStreamRef.current = null;
    }
    setMicTesting(false);
    setMicTestLevel(0);
  };

  useEffect(() => {
    return () => stopHardwareMicTest();
  }, []);

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.conversationTurns?.length]);

  // Ensure microphone stops immediately upon interview completion, and pause TTS/mic if screen share stops
  useEffect(() => {
    if (conversationState === "COMPLETED") {
      recorder.stopRecording(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationState]);

  useEffect(() => {
    if (activeInterviewSecurityEnabled && !screenShare.isScreenShared) {
      tts.stop();
      if (recorder.isRecordingActive) {
        recorder.stopRecording(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInterviewSecurityEnabled, screenShare.isScreenShared]);

  const handleRunMicTest = async () => {
    if (micTesting) {
      stopHardwareMicTest();
      return;
    }
    setMicTestError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicTestError("Microphone API unavailable in this browser. Please use a modern browser over HTTPS or localhost.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micTestStreamRef.current = stream;
      setMicTesting(true);
      setMicTestPassed(false);

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        micTestCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const startTs = Date.now();
        let speechFrames = 0;
        let detectedPassedAt: number | null = null;

        micTestTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const n = (buf[i] - 128) / 128;
            sum += n * n;
          }
          const rms = Math.sqrt(sum / buf.length);
          setMicTestLevel(Math.min(1, rms * 6));
          if (rms > 0.015) {
            speechFrames += 1;
            if (speechFrames >= 2 && detectedPassedAt === null) {
              detectedPassedAt = Date.now();
              setMicTestPassed(true);
            }
          }
          if (detectedPassedAt !== null && Date.now() - detectedPassedAt > 900) {
            stopHardwareMicTest();
            return;
          }
          if (Date.now() - startTs > 7000) {
            if (detectedPassedAt === null) {
              setMicTestError("No voice input detected yet. Check that your microphone isn't muted, speak 'Hello Saru', and click Test Microphone again.");
            }
            stopHardwareMicTest();
          }
        }, 100);
      } else {
        setMicTestPassed(true);
        stopHardwareMicTest();
      }
    } catch (err: any) {
      stopHardwareMicTest();
      setMicTestError(
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied. Click the lock/camera icon in your browser address bar, set Microphone to Allow, then re-test."
          : err?.message || "Microphone unavailable. Check your device settings and retry."
      );
    }
  };

  const handleTestSpeakerAndVoice = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [523.25, 659.25].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.14);
          gain.gain.setValueAtTime(0.06, now + idx * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.14);
          osc.stop(now + idx * 0.14 + 0.26);
        });
        window.setTimeout(() => ctx.close().catch(() => {}), 700);
      }
    } catch {
      // Proceed cleanly to Saru's voice check
    }
    setSpeakerTestDone(true);
    playInstructionsAudio();
  };

  // Auto-play AI interviewer audio once for every new prompt / transition / clarification / follow-up / closing
  useEffect(() => {
    if (!session?.sessionId || !session.lastInterviewerMessage?.text) return;
    if (session.conversationState === "PAUSED" || session.conversationState === "INTERRUPTED") return;

    const shouldSpeakState =
      session.conversationState === "INTERVIEWER_SPEAKING" || session.conversationState === "COMPLETED";
    if (!shouldSpeakState) return;

    const stamp = `${session.sessionId}:${session.lastInterviewerMessage.generatedAt}:${session.conversationState}`;
    if (lastAutoSpokenKeyRef.current === stamp) return;
    lastAutoSpokenKeyRef.current = stamp;

    const promptText = session.lastInterviewerMessage.text;
    const accent = session.allowedLanguage?.toLowerCase().includes("us") ? "en-US" : "en-IN";
    tts.playStream(
      (signal) => interviewApi.fetchSessionTtsBlob(session.sessionId, { text: promptText, accent }, signal),
      promptText
    );
  }, [
    session?.sessionId,
    session?.conversationState,
    session?.lastInterviewerMessage?.text,
    session?.lastInterviewerMessage?.generatedAt,
    session?.allowedLanguage,
    tts,
  ]);

  // Preserve unfinished typed/captured response per active question across refreshes
  useEffect(() => {
    if (!session?.sessionId || !session.currentQuestion?.questionId) return;
    const draftKey = `sep_iv_draft_${session.sessionId}_${session.currentQuestion.questionId}_${session.currentSubTurn}`;
    const saved = localStorage.getItem(draftKey);
    setResponseDraft(saved || "");
  }, [session?.sessionId, session?.currentQuestion?.questionId, session?.currentSubTurn]);

  useEffect(() => {
    if (!session?.sessionId || !session.currentQuestion?.questionId) return;
    const draftKey = `sep_iv_draft_${session.sessionId}_${session.currentQuestion.questionId}_${session.currentSubTurn}`;
    localStorage.setItem(draftKey, responseDraft);
  }, [responseDraft, session?.sessionId, session?.currentQuestion?.questionId, session?.currentSubTurn]);

  const playCurrentPromptAudio = () => {
    if (!session?.sessionId || !session.lastInterviewerMessage?.text) return;
    const promptText = session.lastInterviewerMessage.text;
    const accent = session.allowedLanguage?.toLowerCase().includes("us") ? "en-US" : "en-IN";
    tts.playStream(
      (signal) => interviewApi.fetchSessionTtsBlob(session.sessionId, { text: promptText, accent }, signal),
      promptText
    );
  };

  const playInstructionsAudio = () => {
    if (!eligibility?.interview?._id) return;
    setSpeakerTestDone(true);
    const iv = eligibility.interview;
    const text = `Hello! I am Saru, your technical interviewer. Welcome to the ${iv.title} interview. ${iv.instructions || ""}`;
    tts.playStream(
      (signal) => interviewApi.fetchInstructionsTtsBlob(iv._id, { accent: "en-IN" }, signal),
      text
    );
  };

  const handleSubmitAnswer = async (allowSkipIfEmpty = false) => {
    recorder.stopRecording(true);
    const durationSec =
      sttMeta.durationSeconds ||
      recorder.recordingSeconds ||
      (answerStartMs ? Math.max(1, Math.round((Date.now() - answerStartMs) / 1000)) : 5);
    const updated = await submitAnswer(
      responseDraft,
      durationSec,
      sttMeta.sttSource || "text",
      allowSkipIfEmpty,
      {
        audioStorageKey: sttMeta.audioStorageKey,
        audioMimeType: sttMeta.audioMimeType,
        sttConfidence: sttMeta.confidence,
        noiseDetected: sttMeta.noiseDetected || recorder.noiseDetected,
      }
    );
    if (updated && !updated.clarificationRequested) {
      setResponseDraft("");
      setAnswerStartMs(null);
      setSttMeta({ sttSource: "text" });
    }
  };

  const handleFinishEarly = async () => {
    const confirm = await Swal.fire({
      title: "Finish AI Interview?",
      text: "Submit your interview now and generate your final evaluation report?",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#4f46e5",
      confirmButtonText: "Yes, Finish Interview",
    });
    if (confirm.isConfirmed) {
      await finishInterview("completed");
    }
  };

  if (loading && !session && !eligibility) {
    return <CodingWorkspaceSkeleton />;
  }

  if (envGuard.isBlocked && conversationState !== "COMPLETED") {
    return (
      <ExtensionAndAppBlockerModal
        open={true}
        threats={envGuard.threats}
        onRescan={envGuard.rescanEnvironment}
      />
    );
  }

  if (concurrentConflict) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-400" />
        <h2 className="text-xl font-bold">Active Interview Session Detected</h2>
        <p className="text-sm text-slate-300 max-w-md">{error}</p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate(backHomePath)} className="text-slate-900 bg-white">
            {isQaAdmin ? "Back to Admin Panel" : "Back to Dashboard"}
          </Button>
          <Button onClick={() => startOrResumeInterview(true)} className="bg-indigo-600 hover:bg-indigo-500">
            Resume Here Instead
          </Button>
        </div>
      </div>
    );
  }

  // PHASE 3 STEP 1-4: ELIGIBILITY & INSTRUCTIONS SCREEN (NOT_STARTED / RESUME)
  if (!session && eligibility) {
    const iv = eligibility.interview;
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <Card className="max-w-2xl w-full bg-slate-900 border-slate-800 text-white shadow-2xl">
          <CardHeader className="border-b border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <Badge className="bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                {iv.category} • {iv.difficultyLevel}
              </Badge>
              <span className="font-mono text-xs text-slate-400">Code: {iv.interviewCode}</span>
            </div>
            <CardTitle className="text-2xl font-black text-white">{iv.title}</CardTitle>
            {iv.description && <p className="text-xs text-slate-300">{iv.description}</p>}
          </CardHeader>

          <CardContent className="p-6 space-y-5 text-left">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400 font-bold">Duration</div>
                <div className="text-base font-black text-indigo-300">{iv.totalDurationMinutes} min</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400 font-bold">Questions</div>
                <div className="text-base font-black text-white">{iv.numberOfQuestions}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400 font-bold">Total Marks</div>
                <div className="text-base font-black text-emerald-400">{iv.totalMarks}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400 font-bold">Attempts Left</div>
                <div className="text-base font-black text-amber-300">
                  {Math.max(0, iv.totalMarks ? eligibility.allowedAttempts - eligibility.attemptsUsed : 1)} / {eligibility.allowedAttempts}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase text-indigo-300">Interview Instructions &amp; Rules</div>
                <div className="flex items-center gap-1.5">
                  {tts.status === "playing" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={tts.pause}
                      className="h-7 px-2.5 text-[11px] border-indigo-400/40 bg-indigo-950/60 text-indigo-100"
                    >
                      <Pause className="h-3 w-3 mr-1" /> Pause Voice
                    </Button>
                  ) : tts.status === "paused" ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={tts.resume}
                      className="h-7 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white"
                    >
                      <Play className="h-3 w-3 mr-1" /> Resume Voice
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={playInstructionsAudio}
                      disabled={tts.status === "loading"}
                      className="h-7 px-2.5 text-[11px] bg-indigo-600 hover:bg-indigo-500 text-white"
                    >
                      {tts.status === "loading" ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <Volume2 className="h-3 w-3 mr-1" />
                      )}
                      Listen to Instructions
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                {iv.instructions ||
                  "Saru, your AI interviewer, will greet you and proceed sequentially through preloaded questions. Please answer clearly and wait for Saru's prompt before advancing."}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-300">
                <div>• <strong>Allowed Language:</strong> {iv.allowedLanguage || "English"}</div>
                <div>• <strong>Max Answer Window:</strong> {iv.maxAnswerDurationSeconds || 120}s per question</div>
                <div>• <strong>Microphone Policy:</strong> Recorded strictly when answering (zero background recording).</div>
                <div>• <strong>Submission Rules:</strong> {iv.allowQuestionSkip ? "Skipping permitted" : "Sequential answers required (no skipping)"}.</div>
              </div>
            </div>

            {/* Guided Pre-Interview Microphone, Audio, Entire Screen Share & Readiness Check */}
            {(() => {
              const completedStepsCount =
                (micTestPassed ? 1 : 0) +
                (speakerConfirmed ? 1 : 0) +
                (screenShare.isScreenShared ? 1 : 0) +
                (rulesConfirmed ? 1 : 0);
              const allPreChecksPassed =
                micTestPassed && speakerConfirmed && screenShare.isScreenShared && rulesConfirmed;
              const nextStepHint = !micTestPassed
                ? "Step 1: Test your microphone and speak a word"
                : !speakerConfirmed
                  ? speakerTestDone
                    ? "Step 2: Confirm you can hear Saru clearly"
                    : "Step 2: Test your speaker & Saru's voice"
                  : !screenShare.isScreenShared
                    ? "Step 3: Share your entire screen"
                    : !rulesConfirmed
                      ? "Step 4: Confirm environment & rules checklist"
                      : "All readiness checks verified — Start Interview is active!";

              return (
                <>
                  <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase text-indigo-300 flex items-center gap-1.5">
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                          Pre-Interview Setup &amp; Voice Readiness Guide
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{nextStepHint}</p>
                      </div>
                      <Badge
                        className={`text-[10px] font-bold ${
                          allPreChecksPassed
                            ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                            : "bg-amber-500/15 text-amber-200 border-amber-400/30"
                        }`}
                      >
                        {completedStepsCount} / 4 Checks Passed
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* STEP 1: MICROPHONE INPUT CHECK */}
                      <div
                        className={`p-3 rounded-lg bg-slate-900 border space-y-2 transition-colors ${
                          micTestPassed
                            ? "border-emerald-500/40"
                            : !micTestPassed
                              ? "border-indigo-400/60 ring-1 ring-indigo-500/20"
                              : "border-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-indigo-600/40 text-indigo-200 text-[10px] flex items-center justify-center font-black">
                              1
                            </span>
                            Microphone Input
                          </span>
                          {micTestPassed ? (
                            <span className="text-emerald-400 text-[10px] flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Passed
                            </span>
                          ) : (
                            <span className="text-amber-300 text-[10px]">Required</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          {micTesting
                            ? "Listening now — say \"Hello Saru\" loudly..."
                            : micTestPassed
                              ? "Voice input detected cleanly."
                              : "Click below, allow mic access, and speak a word."}
                        </p>
                        <div className="h-2 w-full bg-slate-950 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-75 ${micTestPassed ? "bg-emerald-400" : "bg-cyan-400"}`}
                            style={{ width: `${Math.round(micTestLevel * 100)}%` }}
                          />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleRunMicTest}
                          className={`w-full h-8 text-xs font-bold border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 ${
                            micTesting ? "border-cyan-400/60 text-cyan-200" : ""
                          }`}
                        >
                          <Mic className="h-3.5 w-3.5 mr-1.5 text-emerald-400" />
                          {micTesting ? "Stop Mic Test" : micTestPassed ? "Re-test Microphone" : "Test Microphone"}
                        </Button>
                      </div>

                      {/* STEP 2: SPEAKER & SARU VOICE CHECK */}
                      <div
                        className={`p-3 rounded-lg bg-slate-900 border space-y-2 flex flex-col justify-between transition-colors ${
                          speakerConfirmed
                            ? "border-emerald-500/40"
                            : micTestPassed && !speakerConfirmed
                              ? "border-indigo-400/60 ring-1 ring-indigo-500/20"
                              : "border-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="flex items-center gap-1.5">
                            <span className="w-4 h-4 rounded-full bg-indigo-600/40 text-indigo-200 text-[10px] flex items-center justify-center font-black">
                              2
                            </span>
                            Speaker &amp; Saru Voice
                          </span>
                          {speakerConfirmed ? (
                            <span className="text-emerald-400 text-[10px] flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Confirmed
                            </span>
                          ) : speakerTestDone ? (
                            <span className="text-cyan-300 text-[10px]">Confirm below</span>
                          ) : (
                            <span className="text-amber-300 text-[10px]">Required</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          Play the test chime &amp; Saru&apos;s voice, then confirm your audio is clear.
                        </p>
                        <div className="space-y-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleTestSpeakerAndVoice}
                            disabled={tts.status === "loading"}
                            className="w-full h-8 text-xs font-bold border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800"
                          >
                            {tts.status === "loading" ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin text-indigo-400" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5 mr-1.5 text-indigo-400" />
                            )}
                            {speakerTestDone ? "Replay Audio & Saru Voice" : "Test Audio & Saru Voice"}
                          </Button>
                          {speakerTestDone && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setSpeakerConfirmed(true)}
                              disabled={speakerConfirmed}
                              className={`w-full h-7 text-[11px] font-bold ${
                                speakerConfirmed
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default"
                                  : "bg-emerald-600 hover:bg-emerald-500 text-white"
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              {speakerConfirmed ? "Audio Output Confirmed" : "Yes, I Can Hear Saru Clearly"}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* STEP 3: ENTIRE SCREEN SHARE */}
                    <div
                      className={`p-3 rounded-lg bg-slate-900 border space-y-2 transition-colors ${
                        screenShare.isScreenShared
                          ? "border-emerald-500/40"
                          : micTestPassed && speakerConfirmed
                            ? "border-indigo-400/60 ring-1 ring-indigo-500/20"
                            : "border-slate-800"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-indigo-600/40 text-indigo-200 text-[10px] flex items-center justify-center font-black">
                            3
                          </span>
                          Entire Screen Sharing
                        </span>
                        {screenShare.isScreenShared ? (
                          <span className="text-emerald-400 text-[10px] flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Entire Screen Shared
                          </span>
                        ) : (
                          <span className="text-amber-300 text-[10px]">Required</span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        Share your <strong>Entire Screen</strong> (not a tab or single window) before starting or resuming the AI interview.
                      </p>
                      {screenShare.screenError && (
                        <div className="text-[11px] text-red-300 bg-red-950/40 border border-red-500/30 px-2.5 py-1.5 rounded">
                          {screenShare.screenError}
                        </div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        disabled={screenShare.isRequesting}
                        onClick={screenShare.requestScreenShare}
                        className={`w-full h-8 text-xs font-bold ${
                          screenShare.isScreenShared
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30"
                            : "bg-amber-600 hover:bg-amber-500 text-white"
                        }`}
                      >
                        <Monitor className="h-3.5 w-3.5 mr-1.5" />
                        {screenShare.isScreenShared
                          ? "Entire Screen Shared ✓"
                          : screenShare.isRequesting
                            ? "Awaiting Entire Screen Selection..."
                            : "Share Entire Screen"}
                      </Button>
                    </div>

                    {/* STEP 4: ENVIRONMENT & RULES ACKNOWLEDGEMENT */}
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-lg bg-slate-900 border cursor-pointer transition-colors ${
                        rulesConfirmed
                          ? "border-emerald-500/40"
                          : micTestPassed && speakerConfirmed && screenShare.isScreenShared
                            ? "border-indigo-400/60 ring-1 ring-indigo-500/20"
                            : "border-slate-800"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={rulesConfirmed}
                        onChange={(e) => setRulesConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-indigo-500 accent-emerald-500"
                      />
                      <span className="text-[11px] text-slate-300 leading-relaxed">
                        <strong className="text-white">Step 4 — Final Confirmation:</strong> I have shared my entire screen, tested my microphone and Saru&apos;s audio output, and I am ready to begin the interview.
                      </span>
                    </label>

                    {micTestError && (
                      <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/30 p-2.5 rounded-lg flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{micTestError}</span>
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-300">
                      {error}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Button
                      variant="ghost"
                      onClick={() => {
                        tts.stop();
                        stopHardwareMicTest();
                        navigate(backHomePath);
                      }}
                      className="text-slate-300 hover:text-white"
                    >
                      <ArrowLeft className="h-4 w-4 mr-1.5" /> {isQaAdmin ? "Back to Admin Panel" : "Back to Portal"}
                    </Button>

                    <div className="flex items-center gap-3 ml-auto">
                      {!screenShare.isScreenShared ? (
                        <span className="text-[11px] text-amber-300 font-medium hidden sm:inline">
                          Share Entire Screen (Step 3) to continue
                        </span>
                      ) : !eligibility.hasResumableSession && !allPreChecksPassed ? (
                        <span className="text-[11px] text-amber-300 font-medium hidden sm:inline">
                          Complete Steps 1–4 to unlock
                        </span>
                      ) : null}
                      <Button
                        onClick={async () => {
                          if (!screenShare.isScreenShared) {
                            const ok = await screenShare.requestScreenShare();
                            if (!ok) return;
                          }
                          tts.stop();
                          stopHardwareMicTest();
                          await interviewGuard.requestFullscreen();
                          startOrResumeInterview(false);
                        }}
                        disabled={
                          loading ||
                          !screenShare.isScreenShared ||
                          (!eligibility.hasResumableSession && !allPreChecksPassed)
                        }
                        className={`font-bold px-6 transition-all ${
                          screenShare.isScreenShared && (eligibility.hasResumableSession || allPreChecksPassed)
                            ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25"
                            : "bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed"
                        }`}
                      >
                        {loading ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : screenShare.isScreenShared && (eligibility.hasResumableSession || allPreChecksPassed) ? (
                          <Play className="h-4 w-4 mr-2 fill-current" />
                        ) : (
                          <Lock className="h-4 w-4 mr-2" />
                        )}
                        {eligibility.hasResumableSession ? "Resume Interview Session" : "Start Interview"}
                      </Button>
                    </div>
                  </div>
                </>
              );
            })()}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertTriangle className="h-10 w-10 text-red-400" />
        <p className="text-sm text-slate-300">{error || "Unable to initialize AI Interview session."}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {isQaAdmin && templateId && (
            <Button
              disabled={resettingTest}
              onClick={async () => {
                setResettingTest(true);
                try {
                  await interviewApi.resetTestAttempt(templateId);
                  window.location.reload();
                } catch {
                  setResettingTest(false);
                }
              }}
              className="bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
            >
              <RotateCcw className={`h-4 w-4 ${resettingTest ? "animate-spin" : ""}`} />
              {resettingTest ? "Resetting..." : "Reset My Test Attempt & Start Fresh"}
            </Button>
          )}
          <Button onClick={() => navigate(backHomePath)} variant="outline" className="text-slate-900 bg-white">
            {isQaAdmin ? "Return to Admin Panel" : "Return to Dashboard"}
          </Button>
        </div>
      </div>
    );
  }

  // COMPLETED REPORT VIEW
  if (conversationState === "COMPLETED") {
    const report = session.report;
    const wasTerminated = session.status === "terminated" || Boolean(session.terminated);
    return (
      <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col items-center">
        <div className="max-w-5xl w-full space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge
                className={
                  wasTerminated
                    ? "bg-red-500/20 text-red-300 border-red-400/30"
                    : "bg-emerald-500/20 text-emerald-300 border-emerald-400/30"
                }
              >
                {wasTerminated ? "TERMINATED" : "COMPLETED"}
              </Badge>
              <h1 className="text-2xl font-black mt-2">
                {session.title} — {wasTerminated ? "Interview Terminated" : "Final Interview Report"}
              </h1>
              <p className="text-xs text-slate-400">
                {wasTerminated
                  ? session.terminationReason ||
                    "Your interview session was terminated due to a security violation or administrator action."
                  : session.lastInterviewerMessage?.text}
              </p>
            </div>
            <Button onClick={() => navigate(backHomePath)} className="bg-indigo-600 hover:bg-indigo-500">
              {isQaAdmin ? "Back to Admin Panel" : "Back to Dashboard"}
            </Button>
          </div>

          {report ? (
            <div className="rounded-2xl bg-slate-50 p-5 text-slate-900 shadow-xl">
              <InterviewDetailedReportView
                report={report}
                onDownloadPdf={(sid) => interviewApi.downloadCandidateReportPdf(sid)}
              />
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-8 text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h2 className="text-lg font-extrabold text-white">
                  {wasTerminated ? "Interview Session Ended" : "Interview Completed & Submitted"}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Your voice responses and transcripts ({session.answeredCount}/{session.totalQuestions} questions) have been securely saved. Detailed scores and feedback will be unlocked once released by your administrator.
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-bold">
                <Clock className="h-3.5 w-3.5" /> Results Pending Examiner Release
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ACTIVE CONVERSATION WORKSPACE
  const isGreeting = session.currentSubTurn === "greeting";
  const isPausedOrInterrupted = conversationState === "PAUSED" || conversationState === "INTERRUPTED";
  const progressPercent =
    session.totalQuestions > 0
      ? Math.min(100, Math.round((session.answeredCount / session.totalQuestions) * 100))
      : 0;

  const friendlyStatusLabel = (() => {
    if (tts.isSpeaking || conversationState === "INTERVIEWER_SPEAKING") return "Saru Speaking";
    if (recorder.phase === "processing_stt" || conversationState === "PROCESSING_ANSWER") {
      return "Processing Your Answer";
    }
    if (conversationState === "EVALUATING_ANSWER") return "Evaluating Response";
    if (conversationState === "MOVING_TO_NEXT_QUESTION") return "Loading Next Question";
    if (conversationState === "PAUSED") return "Interview Paused";
    if (conversationState === "INTERRUPTED") return "Connection Interrupted";
    return "Listening to Your Answer";
  })();

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Header + Live Progress Strip */}
      <header className="border-b border-slate-800 bg-slate-900/95 shrink-0">
        <div className="max-w-7xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="SaRu AI Logo"
              className="w-9 h-9 rounded-full object-cover shrink-0 shadow-sm"
            />
            <div className="text-left min-w-0">
              <div className="text-sm font-bold text-white truncate">{session.title}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {isGreeting
                  ? "Opening Greeting"
                  : `Question ${session.currentQuestionIndex + 1} of ${session.totalQuestions}${
                      session.currentSubTurn === "follow_up" ? " (Follow-up)" : ""
                    } • ${session.answeredCount} Completed`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Badge className="bg-indigo-500/20 text-indigo-200 border border-indigo-400/40 font-semibold text-[11px] hidden sm:inline-flex whitespace-nowrap">
              {friendlyStatusLabel}
            </Badge>

            <div className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>{formatClock(remainingSeconds)}</span>
            </div>

            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              {networkStatus === "online" ? (
                <Wifi className="h-4 w-4 text-emerald-400" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-400 animate-pulse" />
              )}
            </div>

            {!isPausedOrInterrupted ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  tts.pause();
                  performTurnAction("pause", "Paused by candidate");
                }}
                className="h-8 border-slate-700 text-slate-200 bg-slate-900 hover:bg-slate-800 text-xs whitespace-nowrap"
              >
                <Pause className="h-3.5 w-3.5 mr-1" /> Pause
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => performTurnAction("resume")}
                className="h-8 bg-emerald-600 hover:bg-emerald-500 text-xs whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" /> Resume
              </Button>
            )}

            <Button size="sm" variant="destructive" onClick={handleFinishEarly} className="h-8 text-xs font-bold whitespace-nowrap">
              End Interview
            </Button>
          </div>
        </div>

        {/* Clean Interview Progress Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2 flex items-center gap-3 text-[10px] text-slate-400 font-semibold">
          <span className="whitespace-nowrap">Interview Progress: {progressPercent}%</span>
          <div className="flex-1 h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="whitespace-nowrap">
            Completed: {session.answeredCount}/{session.totalQuestions}
          </span>
        </div>
      </header>

      {/* Main Split Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: AI Interviewer Avatar + Voice Controls & Active Turn */}
        <div className="lg:col-span-7 flex flex-col gap-4 text-left min-w-0">
          <InterviewerAvatarPanel
            promptText={session.lastInterviewerMessage?.text || ""}
            subTurnLabel={
              isGreeting
                ? "Welcome & Briefing"
                : session.currentQuestion
                  ? `${session.currentQuestion.category} • Q${session.currentQuestionIndex + 1}/${session.totalQuestions} • ${session.currentQuestion.maxMarks} Marks`
                  : session.category
            }
            playbackStatus={tts.status}
            errorMessage={tts.errorMessage}
            providerMeta={tts.providerMeta}
            onPlay={playCurrentPromptAudio}
            onPause={tts.pause}
            onResume={tts.resume}
            onReplay={tts.replay}
            onRetryAudio={playCurrentPromptAudio}
            onFallbackBrowserVoice={() =>
              tts.speakBrowserFallback(session.lastInterviewerMessage?.text || "")
            }
            onSkipAudioLock={
              !isGreeting && conversationState === "INTERVIEWER_SPEAKING"
                ? () => {
                    tts.stop();
                    performTurnAction("prompt_delivered");
                  }
                : undefined
            }
          />

          {isGreeting && (
            <div className="flex items-center justify-end">
              <Button
                onClick={() => {
                  tts.stop();
                  performTurnAction("begin_questions");
                }}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-5 h-10"
              >
                <Play className="h-4 w-4 mr-1.5" /> Yes, Let&apos;s Begin Question 1
              </Button>
            </div>
          )}

          {/* Student Voice Recognition & Transcript Review Panel (Activated strictly AFTER interviewer finishes) */}
          {!isGreeting && !isPausedOrInterrupted && (
            <VoiceResponseCapturePanel
              conversationState={conversationState}
              lockedByInterviewer={lockedByInterviewer}
              recorderPhase={recorder.phase}
              permissionState={recorder.permissionState}
              speechLocale={recorder.speechLocale}
              onSpeechLocaleChange={recorder.setSpeechLocale}
              volumeLevel={recorder.volumeLevel}
              recordingSeconds={recorder.recordingSeconds}
              maxAnswerDurationSeconds={session.maxAnswerDurationSeconds || 120}
              silenceSeconds={recorder.silenceSeconds}
              silenceTimeoutReached={recorder.silenceTimeoutReached}
              noiseDetected={recorder.noiseDetected}
              liveTranscript={recorder.liveTranscript}
              draftTranscript={responseDraft}
              onDraftTranscriptChange={setResponseDraft}
              recorderError={recorder.errorMessage}
              submitError={error}
              hasRetriableBlob={recorder.hasRetriableBlob}
              isRecordingActive={recorder.isRecordingActive}
              submitting={submitting}
              textFallbackOpen={textFallbackOpen}
              allowQuestionSkip={Boolean(session.allowQuestionSkip)}
              onToggleTextFallback={() => setTextFallbackOpen((v) => !v)}
              onStartRecording={() => {
                setTextFallbackOpen(false);
                setAnswerStartMs(Date.now());
                recorder.startRecording();
              }}
              onStopRecording={() => recorder.stopRecording(false)}
              onRetryRecording={() => {
                setTextFallbackOpen(false);
                setResponseDraft("");
                setSttMeta({ sttSource: "text" });
                recorder.resetForRetry().then(() => recorder.startRecording());
              }}
              onRetryTranscription={recorder.retryLastTranscription}
              onSubmitAnswer={(skip) => {
                tts.stop();
                handleSubmitAnswer(Boolean(skip));
              }}
              onNudgeSilence={() => {
                tts.stop();
                recorder.stopRecording(true);
                performTurnAction("nudge_silence");
              }}
            />
          )}

          {isPausedOrInterrupted && (
            <Card className="bg-amber-950/30 border-amber-500/30 text-amber-100">
              <CardContent className="p-6 text-center space-y-3">
                <AlertTriangle className="h-8 w-8 text-amber-400 mx-auto" />
                <div className="text-sm font-bold">Session {conversationState}</div>
                <p className="text-xs text-amber-200/80">
                  Progress is safely saved at Question {session.currentQuestionIndex + 1}. Resume whenever ready.
                </p>
                <Button onClick={() => performTurnAction("resume")} className="bg-amber-500 text-slate-950 font-bold">
                  Resume Interview
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Conversation History Log */}
        <div className="lg:col-span-5 text-left min-w-0 flex flex-col">
          <Card className="bg-slate-900 border-slate-800 text-white h-[440px] lg:h-[calc(100vh-11.5rem)] min-h-[380px] flex flex-col rounded-2xl overflow-hidden shadow-lg">
            <CardHeader className="border-b border-slate-800 py-3 px-4 shrink-0">
              <CardTitle className="text-xs uppercase tracking-wider font-bold text-slate-300 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-indigo-400" /> Live Conversation Log
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {(session.conversationTurns || []).length} Turns
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 flex-1 overflow-y-auto space-y-3">
              {(session.conversationTurns || []).map((t) => (
                <div
                  key={t.turnIndex}
                  className={`p-3 rounded-xl text-xs space-y-1 ${
                    t.speaker === "interviewer"
                      ? "bg-indigo-950/60 border border-indigo-500/20 text-indigo-100"
                      : "bg-slate-950 border border-slate-800 text-slate-200 ml-4"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase text-slate-400">
                    <span>{t.speaker === "interviewer" ? "Saru (AI Interviewer)" : "You"}</span>
                    <span>{t.subTurn}</span>
                  </div>
                  <p className="leading-relaxed">{t.text}</p>
                </div>
              ))}
              <div ref={conversationEndRef} />
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Fixed Minimal Bottom Controls Bar */}
      <footer className="border-t border-slate-800 bg-slate-900/95 px-4 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                lockedByInterviewer
                  ? "bg-indigo-400"
                  : recorder.isRecordingActive
                    ? "bg-red-500 animate-ping"
                    : "bg-emerald-400"
              }`}
            />
            <span className="font-semibold text-slate-300">
              Mic Status:{" "}
              <strong className="text-white">
                {lockedByInterviewer
                  ? "Locked (Saru Speaking)"
                  : recorder.isRecordingActive
                    ? "Recording Active"
                    : recorder.permissionState === "denied"
                      ? "Denied (Text Fallback)"
                      : "Standby"}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isGreeting && !isPausedOrInterrupted && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={tts.status === "loading"}
                  onClick={tts.replay}
                  className="h-8 text-xs font-bold border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 gap-1.5"
                >
                  <Volume2 className="h-3.5 w-3.5 text-indigo-400" /> Repeat Question
                </Button>

                {recorder.isRecordingActive ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => recorder.stopRecording(false)}
                    className="h-8 text-xs font-bold bg-red-600 hover:bg-red-500 text-white gap-1.5"
                  >
                    <Square className="h-3 w-3 fill-current" /> Stop Recording
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={lockedByInterviewer || submitting || recorder.phase === "processing_stt"}
                    onClick={() => {
                      setAnswerStartMs(Date.now());
                      recorder.startRecording();
                    }}
                    className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
                  >
                    <Mic className="h-3.5 w-3.5" /> Start Recording
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lockedByInterviewer || submitting}
                  onClick={() => {
                    setResponseDraft("");
                    setSttMeta({ sttSource: "text" });
                    recorder.resetForRetry().then(() => recorder.startRecording());
                  }}
                  className="h-8 text-xs font-bold border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retry Answer
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={
                    submitting ||
                    lockedByInterviewer ||
                    recorder.isRecordingActive ||
                    recorder.phase === "processing_stt" ||
                    !responseDraft.trim()
                  }
                  onClick={() => {
                    tts.stop();
                    handleSubmitAnswer(false);
                  }}
                  className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white gap-1.5"
                >
                  <Send className="h-3.5 w-3.5" /> Submit Answer
                </Button>
              </>
            )}

            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={handleFinishEarly}
              className="h-8 text-xs font-bold"
            >
              End Interview
            </Button>
          </div>
        </div>
      </footer>

      {activeInterviewSecurityEnabled && !screenShare.isScreenShared ? (
        <div className="fixed inset-0 z-[10001] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border-2 border-amber-500/70 bg-slate-900 p-7 text-center text-white space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
              <Monitor className="h-7 w-7 text-amber-400" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-black tracking-tight">Entire Screen Share Required</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {screenShare.screenError ||
                  "You must share your Entire Screen (not a tab or window) to continue the AI Voice Interview."}
              </p>
            </div>
            <Button
              type="button"
              disabled={screenShare.isRequesting}
              onClick={async () => {
                tts.stop();
                const ok = await screenShare.requestScreenShare();
                if (ok) {
                  await interviewGuard.requestFullscreen();
                }
              }}
              className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm h-11 gap-2"
            >
              <Monitor className="h-4 w-4" />
              {screenShare.isRequesting ? "Waiting for Screen Selection..." : "Share Entire Screen & Continue"}
            </Button>
          </div>
        </div>
      ) : (
        <ProctorReturnBlockerModal
          open={interviewGuard.showBlocker || (activeInterviewSecurityEnabled && !interviewGuard.isFullscreen)}
          title={
            interviewGuard.showBlocker
              ? interviewGuard.blockerTitle
              : "Fullscreen Mode Required for AI Interview"
          }
          reason={
            interviewGuard.showBlocker
              ? interviewGuard.blockerReason
              : "Please enter Fullscreen Mode to continue your AI technical interview. Exiting fullscreen or switching tabs up to 3 times or remaining away for 5 seconds will terminate the interview."
          }
          strikesUsed={interviewGuard.strikesUsed}
          maxStrikes={interviewGuard.maxStrikes}
          countdownSeconds={interviewGuard.showBlocker ? interviewGuard.countdownSeconds : null}
          requireFullscreen={!interviewGuard.isFullscreen}
          actionLabel={
            interviewGuard.showBlocker && interviewGuard.countdownSeconds !== null
              ? undefined
              : "Re-enter Fullscreen & Continue"
          }
          onAction={() => {
            if (interviewGuard.showBlocker) {
              interviewGuard.handleReturnAction();
            } else {
              interviewGuard.requestFullscreen();
            }
          }}
        />
      )}
    </div>
  );
};

export default InterviewSessionPage;
