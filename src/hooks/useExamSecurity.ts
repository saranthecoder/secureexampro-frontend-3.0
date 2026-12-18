import { useEffect, useCallback, useState, useRef } from 'react';
import { useFullscreenTabGuard } from './useFullscreenTabGuard';

interface UseExamSecurityOptions {
  enabled: boolean;
  paused?: boolean;
  requireFullscreen?: boolean;
  maxWarnings?: number;
  onWarning?: (count: number, type: string) => void;
  onDisqualify?: (count: number, reason?: string) => void;
}

export const useExamSecurity = ({
  enabled,
  paused = false,
  requireFullscreen = true,
  maxWarnings = 3,
  onWarning,
  onDisqualify,
}: UseExamSecurityOptions) => {
  const [showKeyWarning, setShowKeyWarning] = useState(false);
  const [keyWarningMessage, setKeyWarningMessage] = useState('');
  const warningCountRef = useRef(0);

  const guard = useFullscreenTabGuard({
    enabled: enabled && !paused,
    requireFullscreen,
    maxStrikes: maxWarnings,
    graceSeconds: 5,
    onStrike: (_type, counts, reason, isFinal) => {
      if (!isFinal) {
        onWarning?.(counts.strikes, reason);
      }
    },
    onTerminate: (reason, counts) => {
      onDisqualify?.(counts.strikes, reason);
    },
  });

  const triggerWarning = useCallback(
    (message: string) => {
      warningCountRef.current += 1;
      const count = warningCountRef.current;
      if (count >= maxWarnings) {
        setKeyWarningMessage(`${message} (Disqualified)`);
        onDisqualify?.(count, message);
      } else {
        setKeyWarningMessage(`${message} (Warning ${count}/${maxWarnings - 1})`);
        setShowKeyWarning(true);
        onWarning?.(count, message);
      }
    },
    [maxWarnings, onWarning, onDisqualify]
  );

  const dismissWarning = useCallback(() => {
    if (guard.showBlocker) {
      guard.handleReturnAction();
      return;
    }
    setShowKeyWarning(false);
  }, [guard]);

  const enterFullscreen = useCallback(() => {
    return guard.requestFullscreen();
  }, [guard]);

  const exitFullscreen = useCallback(() => {
    document.exitFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled) return;

    // Disable right-click
    const handleContextMenu = (e: MouseEvent) => {
      if (paused) return;
      e.preventDefault();
    };

    // Trap & Block System Keyboards, Calculator Buttons, Windows Keys, Escape Key, Clipboard & All Function Keys (F1 - F24)
    const isBlockedKeyEvent = (e: KeyboardEvent) => {
      const key = e.key || '';
      const code = e.code || '';
      const lowerKey = key.toLowerCase();
      const hasPrimaryMod = e.ctrlKey || e.metaKey;

      const isEscapeKey = key === 'Escape' || key === 'Esc' || code === 'Escape';

      // 1. Dedicated Hardware Calculator Keys
      const isCalculatorKey =
        key === 'LaunchCalculator' ||
        code === 'LaunchCalculator' ||
        key === 'Calculator' ||
        code === 'Calculator' ||
        code === 'KeyCalculator' ||
        key === 'LaunchApp2' ||
        code === 'LaunchApp2' ||
        key === 'Calc' ||
        code === 'Calc';

      // 2. Windows / Meta / OS Keys & System Launchers
      const isWindowsOrMetaKey =
        key === 'Meta' ||
        key === 'OS' ||
        key === 'Win' ||
        key === 'Windows' ||
        code === 'MetaLeft' ||
        code === 'MetaRight' ||
        code === 'OSLeft' ||
        code === 'OSRight' ||
        (e.metaKey && key === 'Tab') ||
        (e.altKey && code === 'Space') ||
        (e.ctrlKey && key === 'Escape');

      // 3. All Function Keys (F1 through F24)
      const isFunctionKey =
        /^F([1-9]|1\d|2[0-4])$/i.test(key) ||
        /^F([1-9]|1\d|2[0-4])$/i.test(code);

      // 4. Copy / Paste / Cut, AI Overlay Hotkeys & Browser/DevTools shortcuts
      const isClipboardShortcut =
        hasPrimaryMod && !e.shiftKey && ['c', 'v', 'x'].includes(lowerKey);

      const isAiOverlayShortcut =
        (hasPrimaryMod && e.shiftKey && ['l', 'k', 'a', ' '].includes(lowerKey)) ||
        (hasPrimaryMod && !e.shiftKey && ['k', '\\', 'h'].includes(lowerKey)) ||
        (e.altKey && (key === ' ' || code === 'Space'));

      const isForbiddenShortcut =
        isClipboardShortcut ||
        isAiOverlayShortcut ||
        (hasPrimaryMod && ['u', 't', 'p', 's'].includes(lowerKey)) ||
        (hasPrimaryMod && e.shiftKey && ['i', 'j', 'c'].includes(lowerKey)) ||
        (e.altKey && (key === 'Tab' || key === 'F4')) ||
        key === 'PrintScreen';

      return {
        blocked: isEscapeKey || isCalculatorKey || isWindowsOrMetaKey || isFunctionKey || isForbiddenShortcut,
        isEscapeKey,
        isCalculatorKey,
        isWindowsOrMetaKey,
        isFunctionKey,
        isClipboardShortcut,
        isAiOverlayShortcut,
        key,
        code,
        lowerKey,
      };
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      const check = isBlockedKeyEvent(e);

      if (check.blocked) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        if (check.isCalculatorKey) {
          triggerWarning('System Calculator Key Blocked!');
        } else if (check.isWindowsOrMetaKey) {
          triggerWarning('Windows / System OS Key Blocked!');
        } else if (check.isFunctionKey) {
          setKeyWarningMessage(`Function Key (${check.key || check.code}) is locked during the exam.`);
          setShowKeyWarning(true);
        } else if (check.isEscapeKey) {
          setKeyWarningMessage('Escape key is locked during the exam.');
          setShowKeyWarning(true);
        } else if (check.isClipboardShortcut) {
          const actionLabel =
            check.lowerKey === 'c' ? 'Copy' : check.lowerKey === 'v' ? 'Paste' : 'Cut';
          setKeyWarningMessage(`${actionLabel} is restricted during the exam.`);
          setShowKeyWarning(true);
        } else if (check.isAiOverlayShortcut) {
          setKeyWarningMessage('Third-party AI / overlay shortcuts are blocked during the exam.');
          setShowKeyWarning(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (paused) return;
      const check = isBlockedKeyEvent(e);
      if (check.blocked) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    };

    // Disable copy/paste/cut & drop
    const handleCopy = (e: ClipboardEvent) => {
      if (paused) return;
      e.preventDefault();
      e.stopPropagation();
      setKeyWarningMessage('Copy is restricted during the exam.');
      setShowKeyWarning(true);
    };
    const handlePaste = (e: ClipboardEvent) => {
      if (paused) return;
      e.preventDefault();
      e.stopPropagation();
      setKeyWarningMessage('Paste is restricted during the exam.');
      setShowKeyWarning(true);
    };
    const handleCut = (e: ClipboardEvent) => {
      if (paused) return;
      e.preventDefault();
      e.stopPropagation();
      setKeyWarningMessage('Cut is restricted during the exam.');
      setShowKeyWarning(true);
    };

    // Block page unload
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (paused) return;
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('copy', handleCopy, true);
    document.addEventListener('paste', handlePaste, true);
    document.addEventListener('cut', handleCut, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('copy', handleCopy, true);
      document.removeEventListener('paste', handlePaste, true);
      document.removeEventListener('cut', handleCut, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [enabled, paused, triggerWarning]);

  const totalStrikes = guard.strikesUsed;

  return {
    tabSwitchCount: guard.tabSwitchCount,
    fullScreenExitCount: guard.fullScreenExitCount,
    totalStrikes,
    maxStrikes: guard.maxStrikes,
    isFullscreen: guard.isFullscreen,
    showWarning: guard.showBlocker || showKeyWarning,
    warningTitle: guard.showBlocker ? guard.blockerTitle : 'Security Alert',
    warningMessage: guard.showBlocker ? guard.blockerReason : keyWarningMessage,
    countdownSeconds: guard.showBlocker ? guard.countdownSeconds : null,
    needsFullscreenReturn: guard.needsFullscreenReturn,
    dismissWarning,
    triggerWarning,
    enterFullscreen,
    exitFullscreen,
  };
};
