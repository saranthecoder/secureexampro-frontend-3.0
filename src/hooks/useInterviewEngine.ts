import { useCallback, useEffect, useRef, useState } from "react";
import { interviewApi } from "@/services/interviewApi";
import { ensureStudentCodingToken } from "@/services/codingApi";
import {
  InterviewConversationState,
  InterviewEligibilityPayload,
  InterviewSessionStatePayload,
} from "@/types/interview";

export function useInterviewEngine(templateId?: string) {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concurrentConflict, setConcurrentConflict] = useState(false);
  const [networkStatus, setNetworkStatus] = useState<"online" | "offline" | "reconnecting">("online");

  const [eligibility, setEligibility] = useState<InterviewEligibilityPayload | null>(null);
  const [session, setSession] = useState<InterviewSessionStatePayload | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  // Monotonic server clock anchoring
  const serverEpochRef = useRef<number>(Date.now());
  const perfAnchorRef = useRef<number>(typeof performance !== "undefined" ? performance.now() : Date.now());
  const lastIdempotencyRef = useRef<{ key: string; signature: string } | null>(null);

  const syncClockFromSession = useCallback((payload: InterviewSessionStatePayload) => {
    const serverMs = payload.serverTime ? new Date(payload.serverTime).getTime() : Date.now();
    serverEpochRef.current = serverMs;
    perfAnchorRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (typeof payload.remainingSeconds === "number") {
      setRemainingSeconds(Math.max(0, payload.remainingSeconds));
    }
  }, []);

  const loadEligibility = useCallback(async () => {
    if (!templateId) return;
    setLoading(true);
    setError(null);
    try {
      await ensureStudentCodingToken();
      const data = await interviewApi.getEligibility(templateId);
      setEligibility(data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || "Unable to load interview instructions.");
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    loadEligibility();
  }, [loadEligibility]);

  const startOrResumeInterview = useCallback(
    async (forceTakeover = false) => {
      if (!templateId) return null;
      setLoading(true);
      setError(null);
      setConcurrentConflict(false);
      try {
        await ensureStudentCodingToken();
        const payload = await interviewApi.startOrResumeSession(templateId, forceTakeover);
        setSession(payload);
        syncClockFromSession(payload);
        return payload;
      } catch (err: any) {
        const status = err?.response?.status;
        const code = err?.response?.data?.details?.code;
        if (status === 409 && code === "CONCURRENT_SESSION_DETECTED") {
          setConcurrentConflict(true);
        }
        setError(err?.response?.data?.message || err.message || "Failed to start interview.");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [templateId, syncClockFromSession]
  );

  // Local tick synchronized to monotonic server anchor
  useEffect(() => {
    if (!session || session.conversationState === "COMPLETED") return;
    const deadlineMs = new Date(session.expiresAt).getTime();

    const interval = setInterval(() => {
      if (session.conversationState === "PAUSED") return;
      const elapsed =
        (typeof performance !== "undefined" ? performance.now() : Date.now()) - perfAnchorRef.current;
      const estServerNow = serverEpochRef.current + Math.max(0, elapsed);
      const sec = Math.max(0, Math.floor((deadlineMs - estServerNow) / 1000));
      setRemainingSeconds(sec);
    }, 1000);

    return () => clearInterval(interval);
  }, [session]);

  // Backend heartbeat every 15s + online/offline resilience
  useEffect(() => {
    if (!session || session.conversationState === "COMPLETED") return;
    const sid = session.sessionId;

    const runHeartbeat = async () => {
      try {
        const hb = await interviewApi.heartbeat(sid);
        setNetworkStatus("online");
        if (hb.serverTime) {
          serverEpochRef.current = new Date(hb.serverTime).getTime();
          perfAnchorRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();
        }
        if (typeof hb.remainingSeconds === "number") {
          setRemainingSeconds(Math.max(0, hb.remainingSeconds));
        }
        if (hb.terminated || hb.expired) {
          const full = await interviewApi.getSessionState(sid);
          setSession(full);
        }
      } catch {
        setNetworkStatus("reconnecting");
      }
    };

    const hbTimer = setInterval(runHeartbeat, 10000);
    const onOffline = () => setNetworkStatus("offline");
    const onOnline = () => {
      setNetworkStatus("reconnecting");
      runHeartbeat();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    return () => {
      clearInterval(hbTimer);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [session?.sessionId, session?.conversationState]);

  const performTurnAction = useCallback(
    async (
      action:
        | "begin_questions"
        | "prompt_delivered"
        | "start_speaking"
        | "cancel_speaking"
        | "nudge_silence"
        | "pause"
        | "interrupt"
        | "resume",
      reason?: string
    ) => {
      if (!session) return null;
      setError(null);
      try {
        const updated = await interviewApi.turnControl(session.sessionId, { action, reason });
        setSession(updated);
        syncClockFromSession(updated);
        return updated;
      } catch (err: any) {
        setError(err?.response?.data?.message || err.message || "Conversation state transition failed.");
        return null;
      }
    },
    [session, syncClockFromSession]
  );

  const submitAnswer = useCallback(
    async (
      transcript: string,
      audioDurationSeconds = 0,
      sttSource: "text" | "browser_stt" | "whisper" | "deepgram" | "manual_retry" = "text",
      allowSkipIfEmpty = false,
      sttMeta?: {
        audioStorageKey?: string;
        audioMimeType?: string;
        sttConfidence?: number | null;
        noiseDetected?: boolean;
      }
    ) => {
      if (!session) return null;
      setSubmitting(true);
      setError(null);

      // Reuse identical idempotency key if user retries the exact same failed payload
      const signature = `${session.sessionId}_${session.currentQuestionIndex}_${session.currentSubTurn}_${transcript}`;
      let idempotencyKey = "";
      if (lastIdempotencyRef.current && lastIdempotencyRef.current.signature === signature) {
        idempotencyKey = lastIdempotencyRef.current.key;
      } else {
        idempotencyKey =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `resp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        lastIdempotencyRef.current = { key: idempotencyKey, signature };
      }

      // Optimistic processing indicator while maintaining backend authority
      setSession((prev) =>
        prev ? { ...prev, conversationState: "PROCESSING_ANSWER" as InterviewConversationState } : prev
      );

      try {
        const updated = await interviewApi.submitResponse(session.sessionId, {
          transcript,
          audioDurationSeconds,
          sttSource,
          audioStorageKey: sttMeta?.audioStorageKey,
          audioMimeType: sttMeta?.audioMimeType,
          sttConfidence: sttMeta?.sttConfidence,
          noiseDetected: sttMeta?.noiseDetected,
          idempotencyKey,
          allowSkipIfEmpty,
        });
        lastIdempotencyRef.current = null;
        setSession(updated);
        syncClockFromSession(updated);
        return updated;
      } catch (err: any) {
        // Restore safe retry state so user doesn't lose unsent answer
        setSession((prev) =>
          prev ? { ...prev, conversationState: "WAITING_FOR_STUDENT" as InterviewConversationState } : prev
        );
        setError(err?.response?.data?.message || err.message || "Failed to submit answer. Please retry.");
        return null;
      } finally {
        setSubmitting(false);
      }
    },
    [session, syncClockFromSession]
  );

  const finishInterview = useCallback(
    async (
      reason = "completed",
      meta?: {
        terminationReason?: string;
        terminatedBy?: string;
        tabSwitchCount?: number;
        fullScreenExitCount?: number;
      }
    ) => {
      if (!session) return null;
      setSubmitting(true);
      setError(null);
      try {
        const updated = await interviewApi.finishSession(session.sessionId, reason, meta);
        setSession(updated);
        syncClockFromSession(updated);
        return updated;
      } catch (err: any) {
        setError(err?.response?.data?.message || err.message || "Unable to complete interview.");
        return null;
      } finally {
        setSubmitting(false);
      }
    },
    [session, syncClockFromSession]
  );

  const conversationState: InterviewConversationState =
    session?.conversationState || eligibility?.conversationState || "NOT_STARTED";

  return {
    loading,
    submitting,
    error,
    concurrentConflict,
    networkStatus,
    eligibility,
    session,
    conversationState,
    remainingSeconds,
    loadEligibility,
    startOrResumeInterview,
    performTurnAction,
    submitAnswer,
    finishInterview,
  };
}
