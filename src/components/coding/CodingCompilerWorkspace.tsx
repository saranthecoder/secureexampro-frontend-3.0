import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Clock,
  Send,
  Shield,
  AlertTriangle,
  Code2,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  History,
  FileText,
  User as UserIcon,
  CheckCircle2,
  RotateCcw,
  Wifi,
  WifiOff,
  Loader2,
  Lock,
  Unlock,
  Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import JavaCodeEditor, { DEFAULT_JAVA_TEMPLATE } from "./JavaCodeEditor";
import CompilerConsole, { ConsoleTab, TerminalEntry } from "./CompilerConsole";
import CodingProblemStatementView from "./CodingProblemStatementView";
import { codingApi } from "@/services/codingApi";
import { useServerExamTimer } from "@/hooks/useServerExamTimer";
import { useCodingExamSecurity } from "@/hooks/useCodingExamSecurity";
import { useEntireScreenShare } from "@/hooks/useEntireScreenShare";
import { useStudentProctorBroadcaster } from "@/hooks/useStudentProctorBroadcaster";
import { useClassroomProctor } from "@/contexts/ClassroomProctorContext";
import { ProctorReturnBlockerModal } from "@/components/security/ProctorReturnBlockerModal";
import { ExtensionAndAppBlockerModal } from "@/components/security/ExtensionAndAppBlockerModal";
import {
  CodingExamWorkspacePayload,
  CodingExecutionResult,
  CodingSubmissionRecord,
  CodingSubmissionResultItem,
  CodingSubmissionSummary,
} from "@/types/coding";
import Swal from "sweetalert2";

interface CodingCompilerWorkspaceProps {
  workspace: CodingExamWorkspacePayload;
  classroomCode?: string;
  onAttemptFinished?: () => void;
}

function getLocalDraftKey(attemptId: string, questionId: string) {
  return `sep_coding_draft_${attemptId}_${questionId}_java`;
}

export const CodingCompilerWorkspace: React.FC<CodingCompilerWorkspaceProps> = ({
  workspace,
  classroomCode = "",
  onAttemptFinished,
}) => {
  const { exam, candidate, attemptId, settings, questions, savedDrafts, expiresAt } = workspace;
  const classroomProctor = useClassroomProctor();
  const cleanClassroom = classroomCode.trim().toUpperCase();
  const isClassroomManaged = Boolean(
    cleanClassroom && classroomProctor && classroomProctor.activeClassroomCode === cleanClassroom
  );

  const storedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const candidateName = candidate?.name || storedUser?.name || "Candidate";
  const candidateIdDisplay = candidate?.registerId || storedUser?.registerId || storedUser?.rollNumber || candidate?.email || "";

  const [currentIdx, setCurrentIdx] = useState(() => {
    if (workspace.lastActiveQuestionId) {
      const idx = questions.findIndex((q) => q._id === workspace.lastActiveQuestionId);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const currentQuestion = questions[currentIdx];
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [isFinalizingExam, setIsFinalizingExam] = useState(false);
  const finishingRef = useRef(false);

  const screenShare = useEntireScreenShare(
    !isFinalizingExam,
    isClassroomManaged ? classroomProctor?.screenStream || null : null,
    isClassroomManaged ? classroomProctor?.requestClassroomScreenShare : undefined
  );

  // Hydrate code per question from server savedDrafts + localStorage fallback
  const [codeByQuestion, setCodeByQuestion] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const q of questions) {
      const serverDraft = savedDrafts.find((d) => d.questionId === q._id && d.language === "java");
      const localRaw = localStorage.getItem(getLocalDraftKey(attemptId, q._id));
      let chosen = q.starterTemplates?.java || DEFAULT_JAVA_TEMPLATE;

      if (serverDraft?.sourceCode) chosen = serverDraft.sourceCode;
      if (localRaw) {
        try {
          const parsed = JSON.parse(localRaw);
          const serverTs = serverDraft?.updatedAt ? new Date(serverDraft.updatedAt).getTime() : 0;
          if (parsed?.sourceCode && (parsed.updatedAt || 0) >= serverTs) {
            chosen = parsed.sourceCode;
          }
        } catch {}
      }
      initial[q._id] = chosen;
    }
    return initial;
  });

  const [attemptedQuestionIds, setAttemptedQuestionIds] = useState<Set<string>>(
    () => new Set(savedDrafts.map((d) => d.questionId))
  );
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "unsaved">("saved");
  const dirtyQuestionsRef = useRef<Set<string>>(new Set());

  // Left Panel Tabs: Problem Description vs Submission History
  const [leftTab, setLeftTab] = useState<"description" | "submissions">("description");
  const [submissions, setSubmissions] = useState<CodingSubmissionRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  // Console & Interactive Terminal state
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("terminal");
  const [terminalHistoryByQuestion, setTerminalHistoryByQuestion] = useState<Record<string, TerminalEntry[]>>({});
  const [stdinByQuestion, setStdinByQuestion] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const q of questions) {
      map[q._id] = q.sampleTestCases?.[0]?.input || "";
    }
    return map;
  });
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmittingCode, setIsSubmittingCode] = useState(false);
  const [runResult, setRunResult] = useState<CodingExecutionResult | null>(null);
  const [submissionOutcome, setSubmissionOutcome] = useState<{
    submission: CodingSubmissionRecord;
    results: CodingSubmissionResultItem[];
    summary?: CodingSubmissionSummary;
  } | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  // Resizable & Expandable Panel State
  const [leftWidthPct, setLeftWidthPct] = useState(42);
  const [consoleHeightPct, setConsoleHeightPct] = useState(38);
  const [expandedPane, setExpandedPane] = useState<"none" | "editor" | "problem">("none");
  const [isCompactViewport, setIsCompactViewport] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );
  const draggingColRef = useRef(false);
  const draggingRowRef = useRef(false);

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 767px)");
    const update = () => setIsCompactViewport(mql.matches);
    update();
    mql.addEventListener?.("change", update);
    return () => mql.removeEventListener?.("change", update);
  }, []);

  const loadSubmissions = useCallback(async () => {
    setLoadingSubs(true);
    try {
      const list = await codingApi.getAttemptSubmissions(attemptId);
      setSubmissions(list);
    } catch (err) {
      console.error("Failed to fetch submission history:", err);
    } finally {
      setLoadingSubs(false);
    }
  }, [attemptId]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const questionSubmissions = useMemo(() => {
    if (!currentQuestion) return [];
    return submissions
      .filter((s) => s.questionId === currentQuestion._id && s.submissionType === "submit")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [submissions, currentQuestion]);

  const submissionStatusByQuestion = useMemo(() => {
    const map = new Map<string, { verdict: string; bestScore: number; count: number }>();
    for (const s of submissions) {
      if (s.submissionType !== "submit") continue;
      const existing = map.get(s.questionId) || { verdict: s.verdict, bestScore: 0, count: 0 };
      const bestScore = Math.max(existing.bestScore, s.scoreAwarded || 0);
      const verdict = existing.verdict === "AC" || s.verdict === "AC" ? "AC" : s.verdict;
      map.set(s.questionId, { verdict, bestScore, count: existing.count + 1 });
    }
    return map;
  }, [submissions]);

  const persistDraftToServer = useCallback(
    async (questionId: string, sourceCode: string) => {
      if (!questionId || finishingRef.current) return;
      setSaveStatus("saving");
      try {
        await codingApi.saveCode(attemptId, {
          questionId,
          currentQuestionId: currentQuestion?._id || questionId,
          language: "java",
          sourceCode,
        });
        dirtyQuestionsRef.current.delete(questionId);
        setSaveStatus(dirtyQuestionsRef.current.size > 0 ? "unsaved" : "saved");
      } catch (err) {
        console.error("Failed to autosave code:", err);
        setSaveStatus("unsaved");
      }
    },
    [attemptId, currentQuestion?._id]
  );

  const executeFinalSubmit = useCallback(
    async (isAuto = false) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      setIsFinalizingExam(true);
      setConfirmSubmitOpen(false);
      try {
        for (const qId of Array.from(dirtyQuestionsRef.current)) {
          await persistDraftToServer(qId, codeByQuestion[qId] || "");
        }
        if (currentQuestion) {
          await codingApi.saveCode(attemptId, {
            questionId: currentQuestion._id,
            currentQuestionId: currentQuestion._id,
            language: "java",
            sourceCode: codeByQuestion[currentQuestion._id] || "",
          }).catch(() => {});
        }
        const res = await codingApi.finishAttempt(attemptId, isAuto);
        for (const q of questions) {
          localStorage.removeItem(getLocalDraftKey(attemptId, q._id));
        }
        const hideScore = res?.scoresHidden || res?.attempt?.scoresHidden || res?.attempt?.totalScore === null || settings?.showScoresToCandidate !== true;
        await Swal.fire({
          title: isAuto ? "Time Up — Examination Submitted" : "Examination Submitted",
          text: hideScore
            ? "Your coding solutions have been securely submitted. Scores and test case results will be evaluated by the administrator."
            : `Total Evaluated Score: ${res.attempt?.totalScore ?? 0} / ${exam.totalMarks}`,
          icon: "success",
        });
        onAttemptFinished?.();
      } catch (err: any) {
        finishingRef.current = false;
        setIsFinalizingExam(false);
        Swal.fire("Submission Error", err?.response?.data?.message || "Failed to finalize attempt.", "error");
      }
    },
    [attemptId, codeByQuestion, currentQuestion, exam.totalMarks, onAttemptFinished, persistDraftToServer, questions]
  );

  const handleConfirmFinishExam = () => {
    const requireApproval = settings?.requireAdminSubmitApproval !== false;
    if (requireApproval && !timer.submitUnlocked) {
      Swal.fire(
        "Submit Locked by Admin",
        "Submit Exam is locked until the administrator checks your code and activates Submit access.",
        "info"
      );
      return;
    }
    setConfirmSubmitOpen(true);
  };

  const timer = useServerExamTimer({
    attemptId,
    expiresAtIso: expiresAt,
    initialServerTimeIso: workspace.serverTime,
    initialRemainingSeconds: workspace.remainingSeconds,
    initialSubmitUnlocked: workspace.submitUnlocked,
    onTimeUp: () => {
      if (settings?.autoSubmitOnTimeUp !== false) {
        executeFinalSubmit(true);
      }
    },
    onServerAutoSubmitted: async (totalScore, maxScore) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      for (const q of questions) {
        localStorage.removeItem(getLocalDraftKey(attemptId, q._id));
      }
      const hideScore = totalScore === null || totalScore === undefined || settings?.showScoresToCandidate !== true;
      await Swal.fire({
        title: "Time Up — Examination Submitted",
        text: hideScore
          ? "Your coding solutions have been securely submitted. Results will be evaluated and released by the administrator."
          : `Total Evaluated Score: ${totalScore} / ${maxScore || exam.totalMarks}`,
        icon: "info",
      });
      onAttemptFinished?.();
    },
    onServerTerminated: async (reason) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      for (const q of questions) {
        localStorage.removeItem(getLocalDraftKey(attemptId, q._id));
      }
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
      }
      await Swal.fire({
        title: "Examination Terminated",
        text: reason || "Your coding examination was terminated by the administrator.",
        icon: "error",
      });
      onAttemptFinished?.();
    },
    onReconnect: () => {
      for (const qId of Array.from(dirtyQuestionsRef.current)) {
        persistDraftToServer(qId, codeByQuestion[qId] || "");
      }
    },
  });

  const security = useCodingExamSecurity({
    attemptId,
    settings,
    paused: screenShare.isRequesting || !screenShare.isScreenShared,
    onAutoSubmitted: async (reason) => {
      await Swal.fire({
        title: "Examination Auto-Submitted",
        text: reason || "Security threshold reached. Your latest saved and submitted solutions have been finalized.",
        icon: "info",
        confirmButtonColor: "#2563eb",
      });
      onAttemptFinished?.();
    },
    onAttemptsDisabled: async (reason) => {
      await Swal.fire({
        title: "Exam Terminated",
        text:
          reason ||
          "You exceeded the maximum allowed fullscreen exits / tab switches or did not return within 5 seconds.",
        icon: "error",
        confirmButtonColor: "#dc2626",
      });
    },
  });

  useEffect(() => {
    if (security.isLocked) {
      screenShare.stopScreenShare();
    }
  }, [security.isLocked, screenShare.stopScreenShare]);

  useStudentProctorBroadcaster({
    enabled:
      !isClassroomManaged &&
      security.hasEnteredExam &&
      !security.isLocked &&
      !isFinalizingExam &&
      screenShare.isScreenShared,
    examType: "coding",
    examCode: exam.examCode,
    studentEmail: candidate?.email || storedUser?.email || "",
    studentName: candidateName,
    screenStream: screenShare.screenStream,
    acquireFallbackCamera: true,
    environmentAlerts: security.extensionThreats,
  });

  // Debounced autosave (1.5s)
  useEffect(() => {
    if (!currentQuestion) return;
    const qId = currentQuestion._id;
    if (!dirtyQuestionsRef.current.has(qId)) return;

    const timerId = setTimeout(() => {
      persistDraftToServer(qId, codeByQuestion[qId] || "");
    }, 1500);
    return () => clearTimeout(timerId);
  }, [codeByQuestion, currentQuestion, persistDraftToServer]);

  // Periodic safety autosave every 15s
  useEffect(() => {
    const interval = setInterval(() => {
      for (const qId of Array.from(dirtyQuestionsRef.current)) {
        persistDraftToServer(qId, codeByQuestion[qId] || "");
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [codeByQuestion, persistDraftToServer]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyQuestionsRef.current.size > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const handleCodeChange = (newCode: string) => {
    if (!currentQuestion) return;
    const qId = currentQuestion._id;
    dirtyQuestionsRef.current.add(qId);
    setAttemptedQuestionIds((prev) => new Set(prev).add(qId));
    setSaveStatus("unsaved");
    setCodeByQuestion((prev) => ({ ...prev, [qId]: newCode }));
    try {
      localStorage.setItem(
        getLocalDraftKey(attemptId, qId),
        JSON.stringify({ sourceCode: newCode, updatedAt: Date.now() })
      );
    } catch {}
  };

  const handleSelectQuestion = async (nextIndex: number) => {
    if (nextIndex < 0 || nextIndex >= questions.length || nextIndex === currentIdx) return;
    if (currentQuestion) {
      await persistDraftToServer(currentQuestion._id, codeByQuestion[currentQuestion._id] || "");
    }
    setRunResult(null);
    setSubmissionOutcome(null);
    setRunError(null);
    setCurrentIdx(nextIndex);
  };

  const handleRunCode = async () => {
    if (!currentQuestion) return;
    const qId = currentQuestion._id;
    const sourceCode = codeByQuestion[qId] || "";
    const stdin = stdinByQuestion[qId] || "";

    setIsRunning(true);
    setRunError(null);
    setRunResult(null);
    const timeLabel = new Date().toLocaleTimeString();
    try {
      const result = await codingApi.runCode(attemptId, {
        questionId: qId,
        language: "java",
        sourceCode,
        stdin,
      });
      setRunResult(result);
      setTerminalHistoryByQuestion((prev) => ({
        ...prev,
        [qId]: [
          ...(prev[qId] || []),
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: timeLabel,
            input: stdin,
            result,
          },
        ],
      }));
      dirtyQuestionsRef.current.delete(qId);
      setSaveStatus("saved");
      if (consoleTab !== "terminal") {
        setConsoleTab(result.verdict === "CE" ? "compile_error" : "output");
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || err.message || "Execution request failed.";
      setRunError(msg);
      setTerminalHistoryByQuestion((prev) => ({
        ...prev,
        [qId]: [
          ...(prev[qId] || []),
          {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: timeLabel,
            input: stdin,
            error: msg,
          },
        ],
      }));
      if (consoleTab !== "terminal") {
        setConsoleTab("output");
      }
    } finally {
      setIsRunning(false);
    }
  };

  const handleSubmitCode = async () => {
    if (!currentQuestion || isSubmittingCode || timer.isExpired || isFinalizingExam) return;
    const requireApproval = settings?.requireAdminSubmitApproval !== false;
    if (requireApproval && !timer.submitUnlocked) {
      Swal.fire(
        "Submit Locked by Admin",
        "Your Submit button is currently locked. Write & test your code in the Terminal, then ask the administrator to inspect your work and activate Submit access.",
        "info"
      );
      return;
    }
    const sourceCode = codeByQuestion[currentQuestion._id] || "";
    if (!sourceCode.trim()) {
      Swal.fire("Empty Code", "Write your Java solution before submitting.", "warning");
      return;
    }

    const clientSubmissionId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    setIsSubmittingCode(true);
    setRunError(null);
    setSubmissionOutcome(null);
    try {
      const outcome = await codingApi.submitProblemCode(attemptId, {
        questionId: currentQuestion._id,
        language: "java",
        sourceCode,
        submissionType: "submit",
        clientSubmissionId,
      });
      setSubmissionOutcome(outcome);
      dirtyQuestionsRef.current.delete(currentQuestion._id);
      setSaveStatus("saved");
      setConsoleTab(outcome.submission.verdict === "CE" ? "compile_error" : "submission");
      await loadSubmissions();
    } catch (err: any) {
      setRunError(err?.response?.data?.message || err.message || "Code submission failed.");
      setConsoleTab("output");
    } finally {
      setIsSubmittingCode(false);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (draggingColRef.current) {
      const next = ((e.clientX - rect.left) / rect.width) * 100;
      if (next >= 22 && next <= 72) setLeftWidthPct(next);
    }
    if (draggingRowRef.current) {
      const nextH = ((rect.bottom - e.clientY) / rect.height) * 100;
      if (nextH >= 18 && nextH <= 72) setConsoleHeightPct(nextH);
    }
  };

  if (!currentQuestion) {
    return (
      <div className="p-8 text-center text-slate-400 bg-slate-950 min-h-screen">
        No coding questions found in this examination.
      </div>
    );
  }

  const submitBlockedByAdmin =
    (settings?.requireAdminSubmitApproval !== false) && !timer.submitUnlocked;
  const currentSubInfo = submissionStatusByQuestion.get(currentQuestion._id);

  if (security.kioskBlocked) {
    return (
      <div className="h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-amber-500/40 bg-slate-900 p-7 text-center space-y-4 shadow-2xl">
          <Shield className="h-12 w-12 text-amber-400 mx-auto" />
          <h2 className="text-xl font-black">Managed Examination Browser Recommended</h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            This examination is configured for a managed kiosk environment (such as Safe Exam Browser). Standard browsers cannot lock operating-system shortcuts like Alt+Tab or Cmd+Tab.
          </p>
          <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-400 font-mono">
            Detected Environment: {security.kioskInfo.kioskType}
          </div>
          {settings?.kioskMode?.allowSafeExamBrowser !== false && (
            <Button
              type="button"
              onClick={security.dismissKioskBlock}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs h-10"
            >
              Proceed Under Standard Browser Proctoring
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (security.isLocked) {
    return (
      <div className="h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border-2 border-red-500/60 bg-slate-900 p-7 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/40 flex items-center justify-center mx-auto">
            <AlertTriangle className="h-8 w-8 text-red-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black tracking-tight text-white">Exam Terminated</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {security.lockReason ||
                "Your coding examination was terminated due to exiting fullscreen or switching tabs."}
            </p>
          </div>
          <Button
            type="button"
            onClick={() => onAttemptFinished?.()}
            className="w-full bg-red-600 hover:bg-red-500 text-white font-bold text-sm h-11"
          >
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  if (security.isExtensionBlocked && !security.isLocked && !isFinalizingExam) {
    return (
      <ExtensionAndAppBlockerModal
        open={true}
        threats={security.extensionThreats}
        onRescan={security.rescanEnvironment}
      />
    );
  }

  if (!security.hasEnteredExam) {
    return (
      <div className="h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-700 bg-slate-900 p-7 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            <Shield className="h-7 w-7 text-emerald-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black tracking-tight">Screen Share &amp; Fullscreen Required</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              <strong>{exam.title}</strong> ({exam.examCode}) requires sharing your <strong>Entire Screen</strong> first, followed by Fullscreen Mode. Exiting fullscreen 3 times or staying away for 5 seconds terminates the exam directly.
            </p>
          </div>
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-left text-[11px] text-slate-400 space-y-1.5">
            <div>• Environment: <strong className="text-slate-200">{security.kioskInfo.kioskType}</strong></div>
            <div>• Allowed Fullscreen Exits / Tab Switches: <strong className="text-slate-200">3 (5s return timer)</strong></div>
            <div>
              • Entire Screen Share:{" "}
              <strong className={screenShare.isScreenShared ? "text-emerald-400" : "text-amber-300"}>
                {screenShare.isScreenShared ? "Active (Entire Screen Shared)" : "Required to Unlock Step 2"}
              </strong>
            </div>
          </div>

          {screenShare.screenError && (
            <div className="rounded-lg bg-red-950/60 border border-red-500/40 p-2.5 text-[11px] text-red-200">
              {screenShare.screenError}
            </div>
          )}

          <div className="space-y-2.5">
            <Button
              type="button"
              disabled={screenShare.isRequesting}
              onClick={screenShare.requestScreenShare}
              className={`w-full font-bold text-sm h-11 gap-2 ${
                screenShare.isScreenShared
                  ? "bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/60"
                  : "bg-amber-600 hover:bg-amber-500 text-white"
              }`}
            >
              <Monitor className="h-4 w-4" />
              {screenShare.isScreenShared
                ? "Step 1 Complete: Entire Screen Shared ✓"
                : screenShare.isRequesting
                  ? "Awaiting Entire Screen Selection..."
                  : "Step 1: Share Entire Screen"}
            </Button>

            <Button
              type="button"
              disabled={!screenShare.isScreenShared}
              onClick={security.requestFullscreenStart}
              className={`w-full font-bold text-sm h-11 ${
                screenShare.isScreenShared
                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                  : "bg-slate-800 text-slate-400 cursor-not-allowed"
              }`}
            >
              Step 2: Enter Fullscreen &amp; Start Coding
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!screenShare.isScreenShared) {
    return (
      <div className="h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border-2 border-amber-500/60 bg-slate-900 p-7 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
            <Monitor className="h-7 w-7 text-amber-400" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-black tracking-tight">Entire Screen Share Required</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {screenShare.screenError ||
                "Your entire screen sharing stream is inactive. You must share your Entire Screen (not a single tab or window) to continue coding."}
            </p>
          </div>
          <Button
            type="button"
            disabled={screenShare.isRequesting}
            onClick={screenShare.requestScreenShare}
            className="w-full bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm h-11 gap-2"
          >
            <Monitor className="h-4 w-4" />
            {screenShare.isRequesting ? "Waiting for Screen Selection..." : "Share Entire Screen to Continue"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#1e1e1e] text-slate-100 overflow-hidden select-none font-sans">
      {/* 1. EXAMINATION HEADER */}
      <header className="px-4 py-2 bg-[#1a1a2e] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 flex-shrink-0 shadow-md">
        {/* Org + Exam */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-black shadow-sm">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                SecureExam Pro • SR Ecosystem
              </span>
              <Badge className="bg-slate-800 text-slate-300 border-slate-700 font-mono text-[10px]">
                {exam.examCode}
              </Badge>
              {workspace.seatInfo?.seatLabel && (
                <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-400/30 font-mono text-[10px]">
                  {workspace.seatInfo.roomName} • {workspace.seatInfo.seatLabel}
                  {workspace.seatInfo.assignedSet ? ` • ${workspace.seatInfo.assignedSet}` : ""}
                </Badge>
              )}
            </div>
            <h1 className="text-sm font-black text-white leading-tight">{exam.title}</h1>
          </div>
        </div>

        {/* Question Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={currentIdx === 0}
            onClick={() => handleSelectQuestion(currentIdx - 1)}
            className="h-7 px-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </Button>

          {questions.map((q, idx) => {
            const subInfo = submissionStatusByQuestion.get(q._id);
            const isAttempted = attemptedQuestionIds.has(q._id);
            const isActive = idx === currentIdx;

            return (
              <button
                key={q._id}
                type="button"
                onClick={() => handleSelectQuestion(idx)}
                title={`${q.title} (${q.maxMarks} Marks)`}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all whitespace-nowrap ${
                  isActive
                    ? "bg-emerald-600 text-white border-emerald-400 shadow-sm"
                    : subInfo?.verdict === "AC"
                    ? "bg-emerald-950/60 text-emerald-300 border-emerald-700"
                    : subInfo
                    ? "bg-amber-950/60 text-amber-300 border-amber-700"
                    : isAttempted
                    ? "bg-blue-950/60 text-blue-300 border-blue-700"
                    : "bg-slate-900 text-slate-400 border-slate-700 hover:text-white"
                }`}
              >
                <span>Q{idx + 1}</span>
                <span className="text-[10px] opacity-80">({q.maxMarks}m)</span>
                {subInfo?.verdict === "AC" && <CheckCircle2 className="h-3 w-3 text-emerald-300" />}
              </button>
            );
          })}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={currentIdx >= questions.length - 1}
            onClick={() => handleSelectQuestion(currentIdx + 1)}
            className="h-7 px-2 text-xs text-slate-300 hover:text-white hover:bg-slate-800"
          >
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Candidate Info + Timer + Submit Exam */}
        <div className="flex items-center gap-3">
          <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-xs">
            <UserIcon className="h-3.5 w-3.5 text-cyan-400" />
            <div className="text-left leading-tight">
              <div className="font-bold text-white text-[11px]">{candidateName}</div>
              <div className="font-mono text-[10px] text-slate-400">{candidateIdDisplay}</div>
            </div>
          </div>

          {security.kioskInfo.isKioskBrowser ? (
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] gap-1">
              <Shield className="h-3 w-3" /> {security.kioskInfo.kioskType}
            </Badge>
          ) : (
            <Badge
              className={
                security.isFullscreen
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] gap-1"
                  : "bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] gap-1 cursor-pointer"
              }
              onClick={() => !security.isFullscreen && security.requestFullscreenStart()}
            >
              <Shield className="h-3 w-3" /> {security.isFullscreen ? "Fullscreen Locked" : "Enter Fullscreen"}
            </Badge>
          )}

          {timer.networkStatus === "online" ? (
            <Badge className="bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] gap-1">
              <Wifi className="h-3 w-3" /> Synced
            </Badge>
          ) : timer.networkStatus === "reconnecting" ? (
            <Badge className="bg-blue-500/20 text-blue-300 border border-blue-500/40 text-[10px] gap-1">
              <Loader2 className="h-3 w-3 animate-spin" /> Syncing...
            </Badge>
          ) : (
            <Badge className="bg-red-500/25 text-red-200 border border-red-500/50 text-[10px] gap-1">
              <WifiOff className="h-3 w-3" /> {timer.networkStatus === "offline" ? "Offline" : "Connection Degraded"}
            </Badge>
          )}

          {security.violationCount > 0 && (
            <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs gap-1">
              <AlertTriangle className="h-3 w-3" /> {security.violationCount}
            </Badge>
          )}

          <div
            title={`Server-synchronized countdown (${timer.lastSyncedAt ? `Synced ${timer.lastSyncedAt.toLocaleTimeString()}` : "Syncing"})`}
            className={`px-3 py-1 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 border ${
              timer.warningLevel === "one_min" || timer.isExpired
                ? "bg-red-600 text-white border-red-500 animate-pulse"
                : timer.warningLevel === "five_min"
                ? "bg-amber-600 text-white border-amber-500"
                : "bg-slate-900 text-emerald-300 border-slate-700"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {timer.formatted}
          </div>

          <Button
            type="button"
            size="sm"
            disabled={isFinalizingExam || timer.isExpired || submitBlockedByAdmin}
            onClick={handleConfirmFinishExam}
            title={
              submitBlockedByAdmin
                ? "Locked until Administrator inspects your code and activates Submit access"
                : "Finish and submit exam"
            }
            className={`h-8 text-white text-xs font-bold gap-1.5 ${
              submitBlockedByAdmin
                ? "bg-amber-900/60 border border-amber-600/60 text-amber-200 cursor-not-allowed"
                : "bg-red-600 hover:bg-red-500"
            }`}
          >
            {submitBlockedByAdmin ? (
              <>
                <Lock className="h-3.5 w-3.5" /> Submit Locked
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" /> {isFinalizingExam ? "Submitting..." : "Submit Exam"}
              </>
            )}
          </Button>
        </div>
      </header>

      {/* Admin Submit Approval Status Strip */}
      {settings?.requireAdminSubmitApproval !== false && (
        <div
          className={`px-4 py-1 text-[11px] font-semibold flex items-center justify-between gap-2 flex-shrink-0 border-b ${
            submitBlockedByAdmin
              ? "bg-amber-950/80 border-amber-800/80 text-amber-200"
              : "bg-emerald-950/70 border-emerald-800/70 text-emerald-200"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {submitBlockedByAdmin ? (
              <>
                <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                Submit Locked: Write and test your code in the Terminal first. Administrator will inspect your work and activate Submit access.
              </>
            ) : (
              <>
                <Unlock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                Submit Activated by Administrator: You can now submit your code for grading.
              </>
            )}
          </span>
          {submitBlockedByAdmin && (
            <button
              type="button"
              onClick={() => timer.syncWithServer()}
              className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-900/70 hover:bg-amber-800 border border-amber-700 text-amber-100"
            >
              Check Activation
            </button>
          )}
        </div>
      )}

      {/* Network Interruption / Low-Time Warning Banners */}
      {timer.networkStatus !== "online" && (
        <div className="px-4 py-1.5 bg-red-950/90 border-b border-red-700 text-red-100 text-[11px] flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 text-red-300 flex-shrink-0" />
            <span>
              <strong>Network connection interrupted.</strong> Edits are temporarily buffered in local browser storage and will sync automatically when connection returns. Unsynced code cannot survive complete device or browser failure until synced with the server.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => timer.syncWithServer()}
            className="h-6 px-2 text-[10px] text-white hover:bg-red-900"
          >
            Retry Sync
          </Button>
        </div>
      )}

      {timer.warningLevel !== "none" && !timer.isExpired && (
        <div
          className={`px-4 py-1 text-[11px] font-semibold flex items-center justify-center gap-2 flex-shrink-0 border-b ${
            timer.warningLevel === "one_min"
              ? "bg-red-900/80 border-red-700 text-red-100"
              : "bg-amber-900/70 border-amber-700 text-amber-100"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          {timer.warningLevel === "one_min"
            ? "Less than 1 minute remaining! Finalize or submit your solutions before automatic submission."
            : "5-minute warning: Examination deadline approaching soon."}
        </div>
      )}

      {/* 2. SPLIT-SCREEN WORKSPACE (responsive vertical stack on mobile, resizable split on desktop) */}
      <div
        className={`flex-1 flex ${isCompactViewport ? "flex-col overflow-y-auto" : "flex-row overflow-hidden"} min-h-0`}
        onMouseMove={handleMouseMove}
        onMouseUp={() => {
          draggingColRef.current = false;
          draggingRowRef.current = false;
        }}
        onMouseLeave={() => {
          draggingColRef.current = false;
          draggingRowRef.current = false;
        }}
      >
        {/* LEFT PANEL: PROBLEM DESCRIPTION & SUBMISSION HISTORY */}
        {expandedPane !== "editor" && (
          <>
            <aside
              style={{
                width: isCompactViewport ? "100%" : expandedPane === "problem" ? "100%" : `${leftWidthPct}%`,
                ...(isCompactViewport ? { minHeight: "340px", maxHeight: "48vh" } : {}),
              }}
              className="flex flex-col bg-[#1e1e1e] border-b md:border-b-0 md:border-r border-slate-800 min-h-0 text-left"
            >
              {/* Left Tabs + Expand Problem Button */}
              <div className="flex items-center justify-between px-3 py-1.5 bg-[#252526] border-b border-slate-800">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLeftTab("description")}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 ${
                      leftTab === "description"
                        ? "bg-emerald-600 text-white"
                        : "text-slate-400 hover:text-white hover:bg-slate-800"
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" /> Problem
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftTab("submissions")}
                    className={`px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 ${
                      leftTab === "submissions"
                        ? "bg-blue-600 text-white"
                        : "text-slate-400 hover:text-white hover:bg-slate-800"
                    }`}
                  >
                    <History className="h-3.5 w-3.5" /> Submissions ({questionSubmissions.length})
                  </button>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setExpandedPane((prev) => (prev === "problem" ? "none" : "problem"))
                  }
                  className="h-7 px-2 text-xs text-slate-300 hover:text-white hover:bg-slate-700 gap-1"
                  title={expandedPane === "problem" ? "Restore Split View" : "Expand Problem Description"}
                >
                  {expandedPane === "problem" ? (
                    <><Minimize2 className="h-3.5 w-3.5" /> Split View</>
                  ) : (
                    <><Maximize2 className="h-3.5 w-3.5" /> Expand</>
                  )}
                </Button>
              </div>

              {leftTab === "description" ? (
                <div
                  className={`flex-1 overflow-y-auto p-5 space-y-4 text-sm ${
                    security.clipboardRules.disableCopyQuestion ? "select-none" : "select-text"
                  }`}
                  onCopy={(e) => {
                    if (security.clipboardRules.disableCopyQuestion) {
                      e.preventDefault();
                      security.logClipboardAttempt("COPY_ATTEMPT", "Problem Description");
                    }
                  }}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      className={
                        currentQuestion.difficulty === "Easy"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : currentQuestion.difficulty === "Hard"
                          ? "bg-red-500/20 text-red-300"
                          : "bg-amber-500/20 text-amber-300"
                      }
                    >
                      {currentQuestion.difficulty}
                    </Badge>
                    <Badge className="bg-blue-500/20 text-blue-300">
                      {currentQuestion.maxMarks} Marks
                    </Badge>
                    {currentSubInfo ? (
                      currentSubInfo.verdict === "SAVED" || currentSubInfo.bestScore === null || settings?.showScoresToCandidate !== true ? (
                        <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Submitted
                        </Badge>
                      ) : (
                        <Badge
                          className={
                            currentSubInfo.verdict === "AC"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }
                        >
                          Submitted: {currentSubInfo.verdict} ({currentSubInfo.bestScore}/{currentQuestion.maxMarks})
                        </Badge>
                      )
                    ) : attemptedQuestionIds.has(currentQuestion._id) ? (
                      <Badge className="bg-slate-700 text-slate-200">In Progress (Draft Saved)</Badge>
                    ) : (
                      <Badge className="bg-slate-800 text-slate-400">Not Attempted</Badge>
                    )}
                    <span className="text-xs text-slate-400 font-mono">
                      TL: {currentQuestion.timeLimitMs}ms • ML: {currentQuestion.memoryLimitMb}MB
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-white">
                    {currentIdx + 1}. {currentQuestion.title}
                  </h2>

                  {currentQuestion.topicTags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {currentQuestion.topicTags.map((tag, i) => (
                        <span
                          key={i}
                          className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <CodingProblemStatementView
                    question={currentQuestion}
                    visibleCases={currentQuestion.sampleTestCases || []}
                  />
                </div>
              ) : (
                /* 5. SUBMISSION HISTORY TAB */
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {loadingSubs ? (
                    <div className="text-xs text-slate-400 py-8 text-center">Loading submission history...</div>
                  ) : questionSubmissions.length === 0 ? (
                    <div className="text-xs text-slate-400 py-8 text-center">
                      No submissions yet for this question. Click <strong>Submit Code</strong> to evaluate against hidden test cases.
                    </div>
                  ) : (
                    questionSubmissions.map((sub, i) => {
                      const subNum = questionSubmissions.length - i;
                      const scoreHidden = sub.verdict === "SAVED" || sub.scoreAwarded === null || sub.scoreAwarded === undefined || settings?.showScoresToCandidate !== true;
                      return (
                        <div key={sub._id} className="p-3 rounded-xl bg-[#252526] border border-slate-700 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-slate-200">Submission #{subNum}</span>
                            {scoreHidden ? (
                              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                Submitted
                              </Badge>
                            ) : (
                              <Badge
                                className={
                                  sub.verdict === "AC"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-red-500/20 text-red-300"
                                }
                              >
                                {sub.verdict}
                              </Badge>
                            )}
                          </div>

                          {scoreHidden ? (
                            <div className="text-[11px] text-slate-300 flex items-center justify-between">
                              <span>Language: <strong className="uppercase text-white">{sub.language}</strong></span>
                              <span className="text-emerald-300 font-semibold">Saved for evaluation</span>
                            </div>
                          ) : (
                            <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-slate-300">
                              <div>
                                <span className="text-slate-500 block font-sans">Score</span>
                                <strong className="text-white">{sub.scoreAwarded} / {sub.maxMarks}</strong>
                              </div>
                              <div>
                                <span className="text-slate-500 block font-sans">Exec Time</span>
                                <strong className="text-white">{sub.executionTimeMs} ms</strong>
                              </div>
                              <div>
                                <span className="text-slate-500 block font-sans">Cases</span>
                                <strong className="text-cyan-300">
                                  {sub.samplePassed + sub.hiddenPassed}/{sub.sampleTotal + sub.hiddenTotal}
                                </strong>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-1 border-t border-slate-700/70 text-[10px] text-slate-400">
                            <span>{new Date(sub.createdAt).toLocaleString()}</span>
                            <button
                              type="button"
                              onClick={() => handleCodeChange(sub.sourceCode)}
                              className="text-blue-400 hover:text-blue-300 font-bold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="h-3 w-3" /> Load into Editor
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </aside>

            {expandedPane === "none" && !isCompactViewport && (
              <div
                onMouseDown={() => {
                  draggingColRef.current = true;
                }}
                className="w-1.5 bg-slate-800 hover:bg-emerald-500 cursor-col-resize transition-colors flex-shrink-0"
                title="Drag to resize panels"
              />
            )}
          </>
        )}

        {/* RIGHT PANEL: MONACO EDITOR + CONSOLE */}
        {expandedPane !== "problem" && (
          <section
            style={{
              width: isCompactViewport ? "100%" : expandedPane === "editor" ? "100%" : `${100 - leftWidthPct}%`,
              ...(isCompactViewport ? { minHeight: "520px" } : {}),
            }}
            className="flex flex-col min-h-0 overflow-hidden"
          >
            <div style={{ height: `${100 - consoleHeightPct}%` }} className="min-h-0">
              <JavaCodeEditor
                value={codeByQuestion[currentQuestion._id] ?? DEFAULT_JAVA_TEMPLATE}
                onChange={handleCodeChange}
                defaultTemplate={currentQuestion.starterTemplates?.java || DEFAULT_JAVA_TEMPLATE}
                saveStatus={saveStatus}
                readOnly={security.isLocked || timer.isExpired || isFinalizingExam}
                disableClipboard={settings?.disableClipboard !== false}
                disableCopy={security.keyboardRules.blockCopyShortcut}
                disablePaste={security.clipboardRules.disablePasteExternal || security.keyboardRules.blockPasteShortcut}
                disableCut={security.clipboardRules.disableCutCode || security.keyboardRules.blockCutShortcut}
                blockSelectAll={security.keyboardRules.blockSelectAll}
                onRestrictedClipboard={(type) => security.logClipboardAttempt(type, "Java Code Editor")}
                isFullscreen={expandedPane === "editor"}
                onToggleFullscreen={() =>
                  setExpandedPane((prev) => (prev === "editor" ? "none" : "editor"))
                }
              />
            </div>

            <div
              onMouseDown={() => {
                draggingRowRef.current = true;
              }}
              className="h-1.5 bg-slate-800 hover:bg-emerald-500 cursor-row-resize transition-colors flex-shrink-0"
              title="Drag to resize console"
            />

            <div style={{ height: `${consoleHeightPct}%` }} className="min-h-0">
              <CompilerConsole
                activeTab={consoleTab}
                onTabChange={setConsoleTab}
                stdin={stdinByQuestion[currentQuestion._id] || ""}
                onStdinChange={(val) =>
                  setStdinByQuestion((prev) => ({ ...prev, [currentQuestion._id]: val }))
                }
                sampleTestCases={currentQuestion.sampleTestCases}
                isRunning={isRunning}
                isSubmittingCode={isSubmittingCode}
                result={runResult}
                terminalHistory={terminalHistoryByQuestion[currentQuestion._id] || []}
                submissionOutcome={submissionOutcome}
                networkError={runError}
                onRunCode={handleRunCode}
                onSubmitCode={handleSubmitCode}
                actionsLocked={security.isLocked || timer.isExpired || isFinalizingExam}
                submitLockedByAdmin={submitBlockedByAdmin}
                onClear={() => {
                  setRunResult(null);
                  setSubmissionOutcome(null);
                  setRunError(null);
                  setTerminalHistoryByQuestion((prev) => ({
                    ...prev,
                    [currentQuestion._id]: [],
                  }));
                }}
              />
            </div>
          </section>
        )}
      </div>

      {/* Manual Submission Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-lg w-full text-left space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Send className="h-5 w-5 text-red-400" />
                <h3 className="text-base font-black text-white">Confirm Final Examination Submission</h3>
              </div>
              <Badge className="bg-slate-800 text-emerald-300 font-mono text-xs">
                Time Left: {timer.formatted}
              </Badge>
            </div>

            {(() => {
              const submittedQs = questions.filter((q) => submissionStatusByQuestion.has(q._id));
              const attemptedUnsubmittedQs = questions.filter(
                (q) => !submissionStatusByQuestion.has(q._id) && attemptedQuestionIds.has(q._id)
              );
              const unattemptedQs = questions.filter(
                (q) => !submissionStatusByQuestion.has(q._id) && !attemptedQuestionIds.has(q._id)
              );

              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-emerald-950/60 border border-emerald-700/60 p-3">
                      <div className="text-[10px] uppercase font-bold text-emerald-300">Submitted</div>
                      <div className="text-xl font-black text-white mt-0.5">{submittedQs.length}</div>
                    </div>
                    <div className="rounded-xl bg-amber-950/60 border border-amber-700/60 p-3">
                      <div className="text-[10px] uppercase font-bold text-amber-300">Attempted (Draft)</div>
                      <div className="text-xl font-black text-white mt-0.5">{attemptedUnsubmittedQs.length}</div>
                    </div>
                    <div className="rounded-xl bg-slate-800/80 border border-slate-700 p-3">
                      <div className="text-[10px] uppercase font-bold text-slate-400">Unattempted</div>
                      <div className="text-xl font-black text-white mt-0.5">{unattemptedQs.length}</div>
                    </div>
                  </div>

                  {attemptedUnsubmittedQs.length > 0 && (
                    <div className="rounded-lg bg-amber-950/40 border border-amber-700/50 p-2.5 text-[11px] text-amber-200">
                      <strong>Draft-only question(s):</strong>{" "}
                      {attemptedUnsubmittedQs.map((q) => q.title).join(", ")}. Consider clicking{" "}
                      <strong>Submit Code</strong> in the editor if you want test cases evaluated before finishing.
                    </div>
                  )}

                  {unattemptedQs.length > 0 && (
                    <div className="rounded-lg bg-slate-800/60 border border-slate-700 p-2.5 text-[11px] text-slate-300">
                      <strong>Unattempted:</strong> {unattemptedQs.map((q) => q.title).join(", ")}
                    </div>
                  )}

                  <p className="text-slate-400 text-[11px]">
                    Once submitted, this session closes immediately and no further edits or code submissions are allowed.
                  </p>
                </div>
              );
            })()}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmSubmitOpen(false)}
                className="border-slate-700 text-slate-200 hover:bg-slate-800 text-xs"
              >
                Continue Coding
              </Button>
              <Button
                type="button"
                disabled={isFinalizingExam}
                onClick={() => executeFinalSubmit(false)}
                className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs"
              >
                {isFinalizingExam ? "Submitting..." : "Yes, Submit Final Examination"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Security Warning & 5-Second Return Grace Modal */}
      <ProctorReturnBlockerModal
        open={security.showWarning}
        title={security.warningTitle}
        reason={security.warningMessage}
        strikesUsed={security.strikesUsed}
        maxStrikes={security.maxStrikes}
        countdownSeconds={security.countdownSeconds}
        requireFullscreen={security.requireFullscreenReturn}
        actionLabel={
          security.countdownSeconds !== null
            ? undefined
            : security.requireFullscreenReturn
              ? "Re-enter Fullscreen & Continue"
              : "Return to Examination"
        }
        onAction={security.dismissWarning}
      />
    </div>
  );
};

export default CodingCompilerWorkspace;
