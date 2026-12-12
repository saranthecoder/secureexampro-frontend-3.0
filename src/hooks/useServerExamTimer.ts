import { useCallback, useEffect, useRef, useState } from "react";
import { codingApi } from "@/services/codingApi";

export type NetworkHealth = "online" | "offline" | "reconnecting" | "degraded";
export type TimerWarningLevel = "none" | "five_min" | "one_min";

interface UseServerExamTimerOptions {
  attemptId: string;
  expiresAtIso: string;
  initialServerTimeIso?: string;
  initialRemainingSeconds?: number;
  initialSubmitUnlocked?: boolean;
  onTimeUp: () => void;
  onServerAutoSubmitted?: (totalScore: number, maxScore: number) => void;
  onServerTerminated?: (reason: string) => void;
  onReconnect?: () => void;
}

export const useServerExamTimer = ({
  attemptId,
  expiresAtIso,
  initialServerTimeIso,
  initialRemainingSeconds,
  initialSubmitUnlocked = false,
  onTimeUp,
  onServerAutoSubmitted,
  onServerTerminated,
  onReconnect,
}: UseServerExamTimerOptions) => {
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;
  const onServerAutoSubmittedRef = useRef(onServerAutoSubmitted);
  onServerAutoSubmittedRef.current = onServerAutoSubmitted;
  const onServerTerminatedRef = useRef(onServerTerminated);
  onServerTerminatedRef.current = onServerTerminated;
  const onReconnectRef = useRef(onReconnect);
  onReconnectRef.current = onReconnect;

  const deadlineMs = new Date(expiresAtIso).getTime();

  // Anchor server time to monotonic performance.now() so OS/browser clock tampering cannot add exam time
  const serverEpochAtAnchorRef = useRef<number>(
    initialServerTimeIso
      ? new Date(initialServerTimeIso).getTime()
      : initialRemainingSeconds !== undefined
      ? deadlineMs - initialRemainingSeconds * 1000
      : Date.now()
  );
  const perfAnchorRef = useRef<number>(
    typeof performance !== "undefined" ? performance.now() : Date.now()
  );
  const firedTimeUpRef = useRef(false);

  const computeServerNowMs = useCallback(() => {
    const elapsed =
      (typeof performance !== "undefined" ? performance.now() : Date.now()) -
      perfAnchorRef.current;
    return serverEpochAtAnchorRef.current + Math.max(0, elapsed);
  }, []);

  const [timeLeft, setTimeLeft] = useState<number>(() => {
    if (typeof initialRemainingSeconds === "number") {
      return Math.max(0, Math.floor(initialRemainingSeconds));
    }
    return Math.max(0, Math.floor((deadlineMs - computeServerNowMs()) / 1000));
  });
  const [isExpired, setIsExpired] = useState(false);
  const [submitUnlocked, setSubmitUnlocked] = useState(Boolean(initialSubmitUnlocked));
  const [networkStatus, setNetworkStatus] = useState<NetworkHealth>(
    typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "online"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() =>
    initialServerTimeIso ? new Date(initialServerTimeIso) : new Date()
  );

  const syncWithServer = useCallback(async () => {
    if (!attemptId) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setNetworkStatus("offline");
      return;
    }

    try {
      const hb = await codingApi.heartbeatAttempt(attemptId);
      const serverMs = new Date(hb.serverTime).getTime();
      serverEpochAtAnchorRef.current = serverMs;
      perfAnchorRef.current =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      setLastSyncedAt(new Date(serverMs));
      setNetworkStatus("online");
      if (hb.submitUnlocked !== undefined) {
        setSubmitUnlocked(Boolean(hb.submitUnlocked));
      }

      if (hb.terminated || hb.status === "terminated") {
        setTimeLeft(0);
        setIsExpired(true);
        if (!firedTimeUpRef.current) {
          firedTimeUpRef.current = true;
          onServerTerminatedRef.current?.(hb.terminationReason || "Terminated by administrator.");
        }
        return;
      }

      if (hb.autoSubmitted || hb.status === "submitted") {
        setTimeLeft(0);
        setIsExpired(true);
        if (!firedTimeUpRef.current) {
          firedTimeUpRef.current = true;
          onServerAutoSubmittedRef.current?.(hb.totalScore, hb.maxScore);
        }
        return;
      }

      const nextSecs = Math.max(0, Math.floor(hb.remainingSeconds));
      setTimeLeft(nextSecs);
      if (nextSecs <= 0 && !firedTimeUpRef.current) {
        firedTimeUpRef.current = true;
        setIsExpired(true);
        onTimeUpRef.current();
      }
    } catch {
      setNetworkStatus(
        typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "degraded"
      );
    }
  }, [attemptId]);

  // Monotonic 1s countdown loop based strictly on server epoch anchor
  useEffect(() => {
    const interval = setInterval(() => {
      const rem = Math.max(0, Math.floor((deadlineMs - computeServerNowMs()) / 1000));
      setTimeLeft(rem);
      if (rem <= 0) {
        setIsExpired(true);
        if (!firedTimeUpRef.current) {
          firedTimeUpRef.current = true;
          onTimeUpRef.current();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [computeServerNowMs, deadlineMs]);

  // Periodic server heartbeat & clock resync every 10s
  useEffect(() => {
    const hbInterval = setInterval(syncWithServer, 10000);
    return () => clearInterval(hbInterval);
  }, [syncWithServer]);

  // Online / Offline listeners with instant server resync + draft flush callback on recovery
  useEffect(() => {
    const handleOffline = () => setNetworkStatus("offline");
    const handleOnline = async () => {
      setNetworkStatus("reconnecting");
      await syncWithServer();
      onReconnectRef.current?.();
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [syncWithServer]);

  const hours = Math.floor(timeLeft / 3600);
  const mins = Math.floor((timeLeft % 3600) / 60);
  const secs = timeLeft % 60;
  const formatted =
    hours > 0
      ? `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const warningLevel: TimerWarningLevel =
    timeLeft <= 60 ? "one_min" : timeLeft <= 300 ? "five_min" : "none";

  return {
    timeLeft,
    formatted,
    isExpired,
    isLow: timeLeft <= 60,
    warningLevel,
    submitUnlocked,
    networkStatus,
    setNetworkStatus,
    lastSyncedAt,
    syncWithServer,
  };
};
