import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { codingApi } from "@/services/codingApi";
import { CodingExamSettings } from "@/types/coding";
import { useFullscreenTabGuard } from "./useFullscreenTabGuard";
import { useExtensionAndAppGuard } from "./useExtensionAndAppGuard";

export interface KioskEnvironmentInfo {
  isKioskBrowser: boolean;
  kioskType: string;
  userAgent: string;
}

export function detectKioskEnvironment(): KioskEnvironmentInfo {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const hasSebGlobal = typeof window !== "undefined" && Boolean((window as any).SafeExamBrowser);
  const isSebUa = /SafeExamBrowser|\bSEB\b/i.test(ua);
  const isKioskUa = /Kiosk|ExamBrowser/i.test(ua);
  const isStandalone =
    typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches;

  if (hasSebGlobal || isSebUa) {
    return { isKioskBrowser: true, kioskType: "Safe Exam Browser", userAgent: ua };
  }
  if (isKioskUa || isStandalone) {
    return { isKioskBrowser: true, kioskType: "Managed Kiosk Browser", userAgent: ua };
  }
  return { isKioskBrowser: false, kioskType: "Standard Browser", userAgent: ua };
}

interface UseCodingExamSecurityOptions {
  attemptId: string;
  settings: CodingExamSettings | null;
  paused?: boolean;
  onAutoSubmitted?: (reason: string) => void;
  onAttemptsDisabled?: (reason: string) => void;
}

export const useCodingExamSecurity = ({
  attemptId,
  settings,
  paused = false,
  onAutoSubmitted,
  onAttemptsDisabled,
}: UseCodingExamSecurityOptions) => {
  const kioskInfo = useMemo(() => detectKioskEnvironment(), []);

  const fullscreenEnabled = !kioskInfo.isKioskBrowser;
  const requireFullscreenBeforeStart = !kioskInfo.isKioskBrowser;

  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== "undefined" && Boolean(document.fullscreenElement)
  );
  const [hasEnteredExam, setHasEnteredExam] = useState<boolean>(() => {
    if (!requireFullscreenBeforeStart) return true;
    return typeof document !== "undefined" && Boolean(document.fullscreenElement);
  });

  const [violationCount, setViolationCount] = useState(0);
  const [showWarning, setShowWarning] = useState(false);
  const [warningTitle, setWarningTitle] = useState("Security Notice");
  const [warningMessage, setWarningMessage] = useState("");
  const [requireFullscreenReturn, setRequireFullscreenReturn] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockReason, setLockReason] = useState("");
  const [kioskBlocked, setKioskBlocked] = useState<boolean>(
    Boolean(settings?.kioskMode?.requireManagedKiosk && !kioskInfo.isKioskBrowser)
  );

  const lastShortcutEventRef = useRef(0);
  const lastDevToolsEventRef = useRef(0);
  const devToolsBaselineRef = useRef(false);
  const terminationNotifiedRef = useRef(false);

  const maxAllowedAwayStrikes = Math.min(
    3,
    Math.max(1, Number(settings?.maxTabSwitches || 3)),
    Math.max(1, Number(settings?.maxFullscreenExits || 3))
  );

  const notifyTerminationOnce = useCallback(
    (type: "auto_submit" | "disable", reason: string) => {
      if (terminationNotifiedRef.current) return;
      terminationNotifiedRef.current = true;
      setIsLocked(true);
      setLockReason(reason);
      if (type === "auto_submit") {
        onAutoSubmitted?.(reason);
      } else {
        onAttemptsDisabled?.(reason);
      }
    },
    [onAttemptsDisabled, onAutoSubmitted]
  );

  // Resolved granular restriction rules
  const keyboardRules = useMemo(() => {
    const enabled = settings?.keyboardRestrictions?.enabled ?? true;
    const legacyClip = settings?.disableClipboard !== false;
    return {
      enabled,
      blockCopyShortcut:
        enabled && (settings?.keyboardRestrictions?.blockCopyShortcut ?? settings?.clipboardRestrictions?.disableCopyQuestion ?? legacyClip),
      blockPasteShortcut:
        enabled && (settings?.keyboardRestrictions?.blockPasteShortcut ?? settings?.clipboardRestrictions?.disablePasteExternal ?? legacyClip),
      blockCutShortcut:
        enabled && (settings?.keyboardRestrictions?.blockCutShortcut ?? settings?.clipboardRestrictions?.disableCutCode ?? legacyClip),
      blockSelectAll: enabled && (settings?.keyboardRestrictions?.blockSelectAll ?? false),
      blockInspectShortcuts: enabled && (settings?.keyboardRestrictions?.blockInspectShortcuts ?? true),
      blockSavePrint: enabled && (settings?.keyboardRestrictions?.blockSavePrint ?? true),
    };
  }, [settings]);

  const clipboardRules = useMemo(() => {
    const legacyClip = settings?.disableClipboard !== false;
    return {
      disableCopyQuestion: settings?.clipboardRestrictions?.disableCopyQuestion ?? legacyClip,
      disablePasteExternal: settings?.clipboardRestrictions?.disablePasteExternal ?? legacyClip,
      disableCutCode: settings?.clipboardRestrictions?.disableCutCode ?? legacyClip,
      logRestrictedAttempts: settings?.clipboardRestrictions?.logRestrictedAttempts ?? true,
    };
  }, [settings]);

  const reportViolation = useCallback(
    async (
      violationType: string,
      details: string,
      severity: "low" | "medium" | "high" = "medium",
      uiBannerTitle = "Examination Security Notice",
      forceShowModal = true,
      needsFullscreen = false
    ) => {
      if (paused || isLocked || !attemptId) return;

      setViolationCount((prev) => prev + 1);
      if (forceShowModal) {
        setWarningTitle(uiBannerTitle);
        setWarningMessage(details);
        setRequireFullscreenReturn(needsFullscreen);
        setShowWarning(true);
      }

      try {
        const res = await codingApi.logViolation(attemptId, {
          violationType,
          details,
          severity,
          clientTimestamp: new Date().toISOString(),
          environment: {
            isFullscreen: Boolean(document.fullscreenElement),
            visibilityState: document.visibilityState,
            isKioskBrowser: kioskInfo.isKioskBrowser,
            kioskType: kioskInfo.kioskType,
            userAgent: kioskInfo.userAgent,
          },
        });

        if (typeof res?.violationCount === "number") {
          setViolationCount(res.violationCount);
        }

        if (res?.autoSubmitted) {
          notifyTerminationOnce(
            "auto_submit",
            res.thresholdReason || "Examination was automatically submitted due to policy threshold."
          );
          return res;
        } else if (res?.attemptsDisabled || res?.isTerminated) {
          notifyTerminationOnce(
            "disable",
            res.thresholdReason || "Terminated due to fullscreen exit or tab switch policy violation."
          );
          return res;
        } else if (res?.actionTaken === "flag_review") {
          setWarningTitle("Session Flagged for Administrator Review");
          setWarningMessage(
            `${details}. This event has been recorded for administrator review. Please stay inside the exam window.`
          );
        } else if (res?.actionTaken === "warn") {
          setWarningTitle("Policy Threshold Warning");
          setWarningMessage(`${details}. Continuing this behavior may trigger administrative review.`);
        }
        return res;
      } catch {
        // Non-fatal network error while recording telemetry
        return null;
      }
    },
    [attemptId, isLocked, kioskInfo, notifyTerminationOnce, paused]
  );

  const guard = useFullscreenTabGuard({
    enabled: !paused && hasEnteredExam && !isLocked,
    requireFullscreen: !kioskInfo.isKioskBrowser,
    maxStrikes: maxAllowedAwayStrikes,
    graceSeconds: 5,
    onStrike: async (type, _counts, reason, isFinal) => {
      const res = await reportViolation(
        type,
        reason,
        isFinal || type === "FULLSCREEN_EXIT" ? "high" : "medium",
        type === "FULLSCREEN_EXIT" ? "Fullscreen Mode Required" : "Tab Switch Detected",
        false,
        false
      );
      // Ensure legacy coding exams without disable_attempts still terminate on 3rd strike
      if (isFinal && res && !res.isTerminated && !res.attemptsDisabled && !res.autoSubmitted) {
        await reportViolation("RETURN_TIMEOUT", reason, "high", "Exam Terminated", false, false);
      }
    },
    onTerminate: async (reason, _counts, trigger) => {
      if (trigger === "return_timeout") {
        await reportViolation("RETURN_TIMEOUT", reason, "high", "Exam Terminated", false, false);
      }
      notifyTerminationOnce("disable", reason);
    },
  });

  const envGuard = useExtensionAndAppGuard({
    enabled: !paused && !isLocked,
    blockOnExtension: true,
    blockOnSidePanel: true,
    blockOnAutomation: true,
    onThreatDetected: (detected) => {
      if (attemptId && !isLocked) {
        void reportViolation(
          "SUSPICIOUS_ACTIVITY",
          `Prohibited browser extension / overlay signal: ${detected.join("; ")}`,
          "high",
          "Extension / Overlay Detected",
          false,
          false
        );
      }
    },
  });

  useEffect(() => {
    setIsFullscreen(guard.isFullscreen);
  }, [guard.isFullscreen]);

  const requestFullscreenStart = useCallback(async () => {
    await guard.requestFullscreen();
    setHasEnteredExam(true);
    setRequireFullscreenReturn(false);
    setShowWarning(false);
  }, [guard]);

  const dismissWarning = useCallback(async () => {
    if (guard.showBlocker) {
      await guard.handleReturnAction();
      return;
    }
    if (requireFullscreenReturn && fullscreenEnabled && !document.fullscreenElement) {
      await requestFullscreenStart();
      return;
    }
    setShowWarning(false);
  }, [fullscreenEnabled, guard, requestFullscreenStart, requireFullscreenReturn]);

  // 3. Configurable Keyboard Restrictions (Editor-Safe, macOS Cmd + Windows/Linux Ctrl)
  useEffect(() => {
    if (paused || !hasEnteredExam || isLocked || !keyboardRules.enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = (e.key || "").toLowerCase();
      const hasPrimaryMod = e.ctrlKey || e.metaKey;

      // Never interfere with normal typing, Backspace, Delete, Enter, Tab, Arrows, Home, End
      const safeNavKeys = new Set([
        "enter",
        "backspace",
        "delete",
        "tab",
        "arrowup",
        "arrowdown",
        "arrowleft",
        "arrowright",
        "home",
        "end",
      ]);
      if (
        !hasPrimaryMod &&
        !e.altKey &&
        !/^f([1-9]|1\d|2[0-4])$/i.test(key) &&
        key !== "escape" &&
        (safeNavKeys.has(key) || key.length === 1)
      ) {
        return;
      }

      // Allow essential editor operations (Undo, Redo, Find, Comment)
      if (hasPrimaryMod && !e.shiftKey && !e.altKey && ["z", "y", "f", "/"].includes(key)) {
        return;
      }

      let blockedType: string | null = null;
      let blockedDetails = "";

      // DevTools & source inspection keys (Ctrl/Cmd+Shift+I/J/C, Cmd+Option+I/J/C, Ctrl/Cmd+U, F12)
      const isF12 = key === "f12" || e.code === "F12";
      const isFunctionKey = /^f([1-9]|1\d|2[0-4])$/i.test(key) || /^f([1-9]|1\d|2[0-4])$/i.test(e.code || "");
      const isEscapeKey = key === "escape" || e.code === "Escape";
      const isAiOverlayShortcut =
        (hasPrimaryMod && e.shiftKey && ["l", "k", "a", " "].includes(key)) ||
        (hasPrimaryMod && !e.shiftKey && ["k", "\\", "h"].includes(key)) ||
        (e.altKey && (key === " " || e.code === "Space"));
      const isDevToolsCombo =
        (hasPrimaryMod && e.shiftKey && ["i", "j", "c"].includes(key)) ||
        (e.metaKey && e.altKey && ["i", "j", "c"].includes(key));
      const isViewSource = hasPrimaryMod && !e.shiftKey && key === "u";

      if (keyboardRules.blockInspectShortcuts && (isF12 || isDevToolsCombo || isViewSource)) {
        blockedType =
          settings?.enableDevToolsMonitoring !== false && (isF12 || isDevToolsCombo)
            ? "SUSPICIOUS_ACTIVITY"
            : "RESTRICTED_SHORTCUT";
        blockedDetails = `Restricted inspection shortcut blocked (${e.key || e.code}).`;
      } else if (isEscapeKey || isFunctionKey || isAiOverlayShortcut) {
        blockedType = "RESTRICTED_SHORTCUT";
        blockedDetails = isEscapeKey
          ? "Escape key is locked during the coding examination."
          : isFunctionKey
            ? `Function key (${e.key || e.code}) is locked during the coding examination.`
            : "Third-party AI / overlay shortcut blocked during the examination.";
      } else if (keyboardRules.blockSavePrint && hasPrimaryMod && ["s", "p"].includes(key)) {
        blockedType = "RESTRICTED_SHORTCUT";
        blockedDetails = `Restricted browser shortcut blocked (${e.metaKey ? "Cmd" : "Ctrl"}+${key.toUpperCase()}).`;
      } else if (keyboardRules.blockSelectAll && hasPrimaryMod && !e.shiftKey && key === "a") {
        blockedType = "RESTRICTED_SHORTCUT";
        blockedDetails = `Select All shortcut blocked (${e.metaKey ? "Cmd" : "Ctrl"}+A).`;
      } else if (keyboardRules.blockCopyShortcut && hasPrimaryMod && !e.shiftKey && key === "c") {
        blockedType = "COPY_ATTEMPT";
        blockedDetails = `Copy shortcut blocked (${e.metaKey ? "Cmd" : "Ctrl"}+C).`;
      } else if (keyboardRules.blockPasteShortcut && hasPrimaryMod && !e.shiftKey && key === "v") {
        blockedType = "PASTE_ATTEMPT";
        blockedDetails = `Paste shortcut blocked (${e.metaKey ? "Cmd" : "Ctrl"}+V).`;
      } else if (keyboardRules.blockCutShortcut && hasPrimaryMod && !e.shiftKey && key === "x") {
        blockedType = "CUT_ATTEMPT";
        blockedDetails = `Cut shortcut blocked (${e.metaKey ? "Cmd" : "Ctrl"}+X).`;
      }

      if (blockedType) {
        e.preventDefault();
        e.stopPropagation();

        const now = Date.now();
        if (clipboardRules.logRestrictedAttempts && now - lastShortcutEventRef.current > 800) {
          lastShortcutEventRef.current = now;
          reportViolation(
            blockedType,
            blockedDetails,
            blockedType === "SUSPICIOUS_ACTIVITY" ? "high" : "low",
            "Restricted Action Blocked",
            false
          );
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [
    clipboardRules.logRestrictedAttempts,
    hasEnteredExam,
    isLocked,
    keyboardRules,
    paused,
    reportViolation,
    settings?.enableDevToolsMonitoring,
  ]);

  // 4. Best-Effort DevTools Viewport Geometry Monitoring (non-intrusive & honest)
  useEffect(() => {
    if (
      paused ||
      !hasEnteredExam ||
      isLocked ||
      kioskInfo.isKioskBrowser ||
      settings?.enableDevToolsMonitoring === false
    ) {
      return;
    }

    const checkViewportDelta = () => {
      const widthDiff = window.outerWidth - window.innerWidth;
      const heightDiff = window.outerHeight - window.innerHeight;
      const suspiciousDelta = widthDiff > 200 || heightDiff > 200;

      if (suspiciousDelta && !devToolsBaselineRef.current) {
        devToolsBaselineRef.current = true;
        const now = Date.now();
        if (now - lastDevToolsEventRef.current > 20000) {
          lastDevToolsEventRef.current = now;
          reportViolation(
            "SUSPICIOUS_ACTIVITY",
            "Docked panel or significant viewport geometry change observed (best-effort DevTools heuristic).",
            "high",
            "Viewport Inspection Check",
            false
          );
        }
      } else if (!suspiciousDelta) {
        devToolsBaselineRef.current = false;
      }
    };

    const interval = setInterval(checkViewportDelta, 3000);
    return () => clearInterval(interval);
  }, [hasEnteredExam, isLocked, kioskInfo.isKioskBrowser, paused, reportViolation, settings?.enableDevToolsMonitoring]);

  const logClipboardAttempt = useCallback(
    (type: "COPY_ATTEMPT" | "PASTE_ATTEMPT" | "CUT_ATTEMPT", contextLabel: string) => {
      if (!clipboardRules.logRestrictedAttempts || paused || isLocked) return;
      const now = Date.now();
      if (now - lastShortcutEventRef.current <= 800) return;
      lastShortcutEventRef.current = now;
      reportViolation(
        type,
        `${type.replace("_", " ")} blocked in ${contextLabel}.`,
        "low",
        "Clipboard Policy Active",
        false
      );
    },
    [clipboardRules.logRestrictedAttempts, isLocked, paused, reportViolation]
  );

  return {
    kioskInfo,
    kioskBlocked,
    dismissKioskBlock: () => setKioskBlocked(false),
    isFullscreen,
    hasEnteredExam,
    requireFullscreenBeforeStart,
    requestFullscreenStart,
    violationCount,
    strikesUsed: guard.strikesUsed,
    maxStrikes: guard.maxStrikes,
    countdownSeconds: guard.showBlocker ? guard.countdownSeconds : null,
    showWarning: guard.showBlocker || showWarning,
    warningTitle: guard.showBlocker ? guard.blockerTitle : warningTitle,
    warningMessage: guard.showBlocker ? guard.blockerReason : warningMessage,
    requireFullscreenReturn: guard.showBlocker ? guard.needsFullscreenReturn : requireFullscreenReturn,
    dismissWarning,
    isLocked,
    lockReason,
    clipboardRules,
    keyboardRules,
    logClipboardAttempt,
    extensionThreats: envGuard.threats,
    isExtensionBlocked: envGuard.isBlocked,
    rescanEnvironment: envGuard.rescanEnvironment,
  };
};
