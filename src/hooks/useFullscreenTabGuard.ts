import { useCallback, useEffect, useRef, useState } from "react";

export type SecurityAwayViolationType = "TAB_SWITCH" | "WINDOW_BLUR" | "FULLSCREEN_EXIT";

export interface FullscreenTabGuardCounts {
  strikes: number;
  tabSwitches: number;
  fullscreenExits: number;
}

export interface UseFullscreenTabGuardOptions {
  enabled: boolean;
  requireFullscreen?: boolean;
  maxStrikes?: number;
  graceSeconds?: number;
  cooldownMs?: number;
  initialTabSwitches?: number;
  initialFullscreenExits?: number;
  onStrike?: (
    type: SecurityAwayViolationType,
    counts: FullscreenTabGuardCounts,
    reason: string,
    isFinalStrike: boolean
  ) => void;
  onTerminate: (
    reason: string,
    counts: FullscreenTabGuardCounts,
    trigger: "max_strikes" | "return_timeout"
  ) => void;
}

export function useFullscreenTabGuard({
  enabled,
  requireFullscreen = true,
  maxStrikes = 3,
  graceSeconds = 5,
  cooldownMs = 1200,
  initialTabSwitches = 0,
  initialFullscreenExits = 0,
  onStrike,
  onTerminate,
}: UseFullscreenTabGuardOptions) {
  const [strikesUsed, setStrikesUsed] = useState(initialTabSwitches + initialFullscreenExits);
  const [tabSwitchCount, setTabSwitchCount] = useState(initialTabSwitches);
  const [fullScreenExitCount, setFullScreenExitCount] = useState(initialFullscreenExits);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== "undefined" ? Boolean(document.fullscreenElement) : false
  );
  const [showBlocker, setShowBlocker] = useState(false);
  const [blockerTitle, setBlockerTitle] = useState("Security Alert — Return Immediately");
  const [blockerReason, setBlockerReason] = useState("");
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [needsFullscreenReturn, setNeedsFullscreenReturn] = useState(false);
  const [isTerminated, setIsTerminated] = useState(false);

  const strikesRef = useRef(initialTabSwitches + initialFullscreenExits);
  const tabSwitchesRef = useRef(initialTabSwitches);
  const fullscreenExitsRef = useRef(initialFullscreenExits);
  const awaitingReturnRef = useRef(false);
  const graceDeadlineRef = useRef<number | null>(null);
  const lastStrikeAtRef = useRef(0);
  const terminatedRef = useRef(false);
  const hadFullscreenRef = useRef(
    typeof document !== "undefined" ? Boolean(document.fullscreenElement) : false
  );
  const graceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const graceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onStrikeRef = useRef(onStrike);
  const onTerminateRef = useRef(onTerminate);
  useEffect(() => {
    onStrikeRef.current = onStrike;
  }, [onStrike]);
  useEffect(() => {
    onTerminateRef.current = onTerminate;
  }, [onTerminate]);

  const clearTimers = useCallback(() => {
    if (graceIntervalRef.current) {
      clearInterval(graceIntervalRef.current);
      graceIntervalRef.current = null;
    }
    if (graceTimeoutRef.current) {
      clearTimeout(graceTimeoutRef.current);
      graceTimeoutRef.current = null;
    }
  }, []);

  const currentCounts = useCallback(
    (): FullscreenTabGuardCounts => ({
      strikes: strikesRef.current,
      tabSwitches: tabSwitchesRef.current,
      fullscreenExits: fullscreenExitsRef.current,
    }),
    []
  );

  const executeTermination = useCallback(
    (reason: string, trigger: "max_strikes" | "return_timeout") => {
      if (terminatedRef.current) return;
      terminatedRef.current = true;
      awaitingReturnRef.current = false;
      graceDeadlineRef.current = null;
      clearTimers();
      setIsTerminated(true);
      setShowBlocker(false);
      setCountdownSeconds(null);
      onTerminateRef.current(reason, currentCounts(), trigger);
    },
    [clearTimers, currentCounts]
  );

  const requestFullscreen = useCallback(async (): Promise<boolean> => {
    try {
      const el = document.documentElement;
      if (document.fullscreenElement) {
        hadFullscreenRef.current = true;
        setIsFullscreen(true);
        return true;
      }
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        hadFullscreenRef.current = true;
        setIsFullscreen(true);
        if (typeof navigator !== "undefined" && (navigator as any).keyboard?.lock) {
          (navigator as any).keyboard
            .lock([
              "Escape",
              "F1", "F2", "F3", "F4", "F5", "F6",
              "F7", "F8", "F9", "F10", "F11", "F12",
            ])
            .catch(() => {});
        }
        return true;
      }
    } catch {
      // Browser rejected programmatic fullscreen (needs user gesture)
    }
    return Boolean(document.fullscreenElement);
  }, []);

  const checkReturnSatisfied = useCallback((): boolean => {
    if (!awaitingReturnRef.current || terminatedRef.current) return false;

    const now = Date.now();
    if (graceDeadlineRef.current !== null && now >= graceDeadlineRef.current) {
      executeTermination(
        `Terminated: Did not return to fullscreen and active exam tab within ${graceSeconds} seconds.`,
        "return_timeout"
      );
      return false;
    }

    const fsOk = !requireFullscreen || Boolean(document.fullscreenElement);
    const visOk = document.visibilityState === "visible";
    const focusOk = typeof document.hasFocus === "function" ? document.hasFocus() : true;

    setNeedsFullscreenReturn(requireFullscreen && !document.fullscreenElement);

    if (fsOk && visOk && focusOk) {
      awaitingReturnRef.current = false;
      graceDeadlineRef.current = null;
      clearTimers();
      setShowBlocker(false);
      setCountdownSeconds(null);
      return true;
    }
    return false;
  }, [clearTimers, executeTermination, graceSeconds, requireFullscreen]);

  const startGraceCountdown = useCallback(() => {
    clearTimers();
    const deadline = Date.now() + graceSeconds * 1000;
    graceDeadlineRef.current = deadline;
    setCountdownSeconds(graceSeconds);

    graceIntervalRef.current = setInterval(() => {
      if (terminatedRef.current || !awaitingReturnRef.current || graceDeadlineRef.current === null) {
        clearTimers();
        return;
      }
      const remainingMs = graceDeadlineRef.current - Date.now();
      if (remainingMs <= 0) {
        executeTermination(
          `Terminated: Did not return to fullscreen and active exam tab within ${graceSeconds} seconds.`,
          "return_timeout"
        );
        return;
      }
      setCountdownSeconds(Math.max(1, Math.ceil(remainingMs / 1000)));
    }, 200);

    graceTimeoutRef.current = setTimeout(() => {
      if (terminatedRef.current || !awaitingReturnRef.current || graceDeadlineRef.current === null) {
        return;
      }
      if (Date.now() >= graceDeadlineRef.current) {
        executeTermination(
          `Terminated: Did not return to fullscreen and active exam tab within ${graceSeconds} seconds.`,
          "return_timeout"
        );
      }
    }, graceSeconds * 1000 + 100);
  }, [clearTimers, executeTermination, graceSeconds]);

  const triggerAwayStrike = useCallback(
    (type: SecurityAwayViolationType, reason: string, title = "Security Alert — Return Within 5 Seconds") => {
      if (!enabled || terminatedRef.current) return;

      // If we are already in an unresolved return window, keep the clock ticking (never reset or double-count)
      if (awaitingReturnRef.current) {
        if (graceDeadlineRef.current !== null && Date.now() >= graceDeadlineRef.current) {
          executeTermination(
            `Terminated: Did not return to fullscreen and active exam tab within ${graceSeconds} seconds.`,
            "return_timeout"
          );
        } else {
          setNeedsFullscreenReturn(requireFullscreen && !document.fullscreenElement);
          setShowBlocker(true);
        }
        return;
      }

      const now = Date.now();
      if (now - lastStrikeAtRef.current < cooldownMs) {
        // Simultaneous browser event from the same switch/exit; keep UI blockers synced
        return;
      }
      lastStrikeAtRef.current = now;

      const nextStrikes = strikesRef.current + 1;
      strikesRef.current = nextStrikes;
      setStrikesUsed(nextStrikes);

      if (type === "FULLSCREEN_EXIT") {
        fullscreenExitsRef.current += 1;
        setFullScreenExitCount(fullscreenExitsRef.current);
      } else {
        tabSwitchesRef.current += 1;
        setTabSwitchCount(tabSwitchesRef.current);
      }

      const counts = currentCounts();
      const isFinal = nextStrikes >= maxStrikes;
      onStrikeRef.current?.(type, counts, reason, isFinal);

      if (isFinal) {
        executeTermination(
          `Terminated: Maximum limit of ${maxStrikes} fullscreen exits / tab switches exceeded.`,
          "max_strikes"
        );
        return;
      }

      awaitingReturnRef.current = true;
      setBlockerTitle(title);
      setBlockerReason(reason);
      setNeedsFullscreenReturn(requireFullscreen && !document.fullscreenElement);
      setShowBlocker(true);
      startGraceCountdown();
    },
    [
      cooldownMs,
      currentCounts,
      enabled,
      executeTermination,
      graceSeconds,
      maxStrikes,
      requireFullscreen,
      startGraceCountdown,
    ]
  );

  const handleReturnAction = useCallback(async () => {
    if (requireFullscreen && !document.fullscreenElement) {
      await requestFullscreen();
    }
    checkReturnSatisfied();
  }, [checkReturnSatisfied, requestFullscreen, requireFullscreen]);

  // Reset cleanly if disabled & release Chromium Keyboard Lock
  useEffect(() => {
    if (!enabled) {
      clearTimers();
      awaitingReturnRef.current = false;
      graceDeadlineRef.current = null;
      setShowBlocker(false);
      setCountdownSeconds(null);
      if (typeof navigator !== "undefined" && (navigator as any).keyboard?.unlock) {
        try {
          (navigator as any).keyboard.unlock();
        } catch {}
      }
    }
  }, [clearTimers, enabled]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (typeof navigator !== "undefined" && (navigator as any).keyboard?.unlock) {
        try {
          (navigator as any).keyboard.unlock();
        } catch {}
      }
    };
  }, [clearTimers]);

  // Core DOM listeners: fullscreenchange, visibilitychange, blur, focus
  useEffect(() => {
    if (!enabled) return;

    const initialFs = Boolean(document.fullscreenElement);
    setIsFullscreen(initialFs);
    if (initialFs) {
      hadFullscreenRef.current = true;
    }

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) {
        hadFullscreenRef.current = true;
        checkReturnSatisfied();
        return;
      }
      if (requireFullscreen) {
        triggerAwayStrike(
          "FULLSCREEN_EXIT",
          "You exited Fullscreen Mode during the exam. Re-enter Fullscreen within 5 seconds or you will be terminated.",
          "Fullscreen Exited — Return Within 5 Seconds"
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        triggerAwayStrike(
          "TAB_SWITCH",
          "Tab switch detected! Return to the exam tab immediately.",
          "Tab Switch Detected — Return Within 5 Seconds"
        );
      } else {
        checkReturnSatisfied();
      }
    };

    const handleBlur = () => {
      triggerAwayStrike(
        "WINDOW_BLUR",
        "Focus lost to another window or application! Return immediately.",
        "Window Focus Lost — Return Within 5 Seconds"
      );
    };

    const handleFocus = () => {
      checkReturnSatisfied();
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
    };
  }, [checkReturnSatisfied, enabled, requireFullscreen, triggerAwayStrike]);

  const resetGuard = useCallback(() => {
    clearTimers();
    strikesRef.current = 0;
    tabSwitchesRef.current = 0;
    fullscreenExitsRef.current = 0;
    awaitingReturnRef.current = false;
    graceDeadlineRef.current = null;
    terminatedRef.current = false;
    setStrikesUsed(0);
    setTabSwitchCount(0);
    setFullScreenExitCount(0);
    setShowBlocker(false);
    setCountdownSeconds(null);
    setIsTerminated(false);
  }, [clearTimers]);

  return {
    isFullscreen,
    strikesUsed,
    maxStrikes,
    tabSwitchCount,
    fullScreenExitCount,
    showBlocker,
    blockerTitle,
    blockerReason,
    countdownSeconds,
    needsFullscreenReturn,
    isTerminated,
    requestFullscreen,
    handleReturnAction,
    triggerAwayStrike,
    resetGuard,
  };
}
