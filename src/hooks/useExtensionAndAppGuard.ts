import { useCallback, useEffect, useRef, useState } from "react";
import { neutralizeInjectedOverlays, scanEnvironmentSecurity } from "@/utils/environmentSecurity";

export interface UseExtensionAndAppGuardOptions {
  enabled: boolean;
  blockOnExtension?: boolean;
  blockOnSidePanel?: boolean;
  blockOnAutomation?: boolean;
  onThreatDetected?: (threats: string[]) => void;
}

export function useExtensionAndAppGuard({
  enabled,
  blockOnExtension = true,
  blockOnSidePanel = true,
  blockOnAutomation = true,
  onThreatDetected,
}: UseExtensionAndAppGuardOptions) {
  const [threats, setThreats] = useState<string[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [lastScannedAt, setLastScannedAt] = useState<number>(0);

  const onThreatRef = useRef(onThreatDetected);
  onThreatRef.current = onThreatDetected;
  const reportedKeyRef = useRef<string>("");

  const runScan = useCallback(() => {
    if (!enabled) {
      setThreats([]);
      setIsBlocked(false);
      return null;
    }

    const res = scanEnvironmentSecurity();
    setLastScannedAt(Date.now());
    setThreats(res.threats);

    const shouldBlock =
      (blockOnExtension && res.extensionDetected) ||
      (blockOnSidePanel && res.overlayOrSidePanelDetected) ||
      (blockOnAutomation && res.automationDetected);

    setIsBlocked(shouldBlock);

    if (res.threats.length > 0) {
      const key = res.threats.slice().sort().join("|");
      if (key !== reportedKeyRef.current) {
        reportedKeyRef.current = key;
        onThreatRef.current?.(res.threats);
      }
    } else {
      reportedKeyRef.current = "";
    }

    return res;
  }, [blockOnAutomation, blockOnExtension, blockOnSidePanel, enabled]);

  useEffect(() => {
    if (!enabled) {
      setThreats([]);
      setIsBlocked(false);
      reportedKeyRef.current = "";
      return;
    }

    runScan();

    // Real-time MutationObserver to strip injected Chrome extension nodes / AI floating overlays immediately
    const observer = new MutationObserver((mutations) => {
      let touchedOutsideRoot = false;
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (!(node instanceof Element)) continue;
          if (!node.closest("#root") || node.tagName.toLowerCase().includes("grammarly")) {
            touchedOutsideRoot = true;
            break;
          }
        }
        if (touchedOutsideRoot) break;
      }
      if (touchedOutsideRoot) {
        const cleaned = neutralizeInjectedOverlays();
        if (cleaned.labels.length > 0 || cleaned.removedCount > 0) {
          runScan();
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });

    const interval = setInterval(runScan, 2500);
    window.addEventListener("resize", runScan);

    return () => {
      observer.disconnect();
      clearInterval(interval);
      window.removeEventListener("resize", runScan);
    };
  }, [enabled, runScan]);

  return {
    threats,
    isBlocked,
    lastScannedAt,
    rescanEnvironment: runScan,
  };
}
