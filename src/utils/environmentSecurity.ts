export interface EnvironmentScanResult {
  threats: string[];
  extensionDetected: boolean;
  overlayOrSidePanelDetected: boolean;
  automationDetected: boolean;
  multiMonitorDetected: boolean;
  removedCount: number;
}

const KNOWN_EXTENSION_SELECTORS = [
  'script[src^="chrome-extension://"]',
  'script[src^="moz-extension://"]',
  'script[src^="safari-web-extension://"]',
  'link[href^="chrome-extension://"]',
  'link[href^="moz-extension://"]',
  'link[href^="safari-web-extension://"]',
  'iframe[src^="chrome-extension://"]',
  'iframe[src^="moz-extension://"]',
  'iframe[src^="safari-web-extension://"]',
  "grammarly-desktop-integration",
  "grammarly-extension",
  "grammarly-popups",
  "[data-grammarly-shadow-root]",
  "[data-new-gr-c-s-check-loaded]",
  "[data-gr-ext-installed]",
  "#monica-content-root",
  "monica-chat",
  "#merlin-extension-root",
  "#sider-ai-root",
  "#maxai-extension-root",
  "#perplexity-sidebar-root",
  "#chatgpt-sidebar-root",
  "#claude-sidebar-root",
  "#harper-extension-root",
  "[data-extension-id]",
].join(", ");

const KNOWN_AI_TOKEN_REGEX =
  /(grammarly|chatgpt|openai|claude|perplexity|monica|merlin|sider|maxai|quillbot|harper|cluely|interview[-_]?copilot|copilot[-_]?overlay|ai[-_]?assistant|blackbox[-_]?ai|cody[-_]?ai)/i;

const EXTENSION_SCHEME_REGEX = /^(chrome-extension|moz-extension|safari-web-extension):\/\//i;

function isInternalSafeElement(el: Element): boolean {
  if (el.hasAttribute("data-sep-internal")) return true;
  if (el.closest("[data-sep-internal='true']")) return true;
  if (el.closest("[data-radix-portal]") || el.hasAttribute("data-radix-portal")) return true;
  if (el.closest(".swal2-container") || el.classList.contains("swal2-container")) return true;
  if (el.closest("[data-sonner-toaster]") || el.hasAttribute("data-sonner-toaster")) return true;
  if (el.closest("#root")) return true;
  return false;
}

export function applyAntiExtensionAttributes(): void {
  if (typeof document === "undefined") return;
  const attrs: Array<[string, string]> = [
    ["data-gramm", "false"],
    ["data-gramm_editor", "false"],
    ["data-enable-grammarly", "false"],
  ];

  for (const [k, v] of attrs) {
    if (document.documentElement.getAttribute(k) !== v) {
      document.documentElement.setAttribute(k, v);
    }
    if (document.body && document.body.getAttribute(k) !== v) {
      document.body.setAttribute(k, v);
    }
  }

  document.querySelectorAll("textarea, input, [contenteditable='true']").forEach((node) => {
    if (node instanceof HTMLElement) {
      node.setAttribute("data-gramm", "false");
      node.setAttribute("data-gramm_editor", "false");
      node.setAttribute("data-enable-grammarly", "false");
      if (node.tagName === "TEXTAREA" || node.tagName === "INPUT") {
        (node as HTMLInputElement).spellcheck = false;
      }
    }
  });
}

export function neutralizeInjectedOverlays(): { removedCount: number; labels: string[] } {
  if (typeof document === "undefined") return { removedCount: 0, labels: [] };
  applyAntiExtensionAttributes();

  const labels = new Set<string>();
  let removedCount = 0;

  // 1. Remove known extension DOM elements / injected scripts / iframes outside #root
  try {
    document.querySelectorAll(KNOWN_EXTENSION_SELECTORS).forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : "";
      const src = el.getAttribute("src") || el.getAttribute("href") || "";
      if (src && EXTENSION_SCHEME_REGEX.test(src)) {
        labels.add(`Browser Extension Resource (${src.split("/")[2] || "extension"})`);
      } else if (tag === "body" || tag === "html") {
        el.removeAttribute("data-new-gr-c-s-check-loaded");
        el.removeAttribute("data-gr-ext-installed");
        labels.add("Writing / Grammar Extension Detected");
        return;
      } else {
        labels.add(`Injected Extension Element (${tag}${id})`);
      }

      if (!el.closest("#root") || tag.includes("grammarly") || EXTENSION_SCHEME_REGEX.test(src)) {
        try {
          el.remove();
          removedCount += 1;
        } catch {}
      }
    });
  } catch {}

  // 2. Scan top-level siblings of #root in <body> and <html> for foreign floating overlays / AI sidebars
  const scanTopContainers = [document.documentElement, document.body].filter(Boolean) as HTMLElement[];
  for (const container of scanTopContainers) {
    Array.from(container.children).forEach((child) => {
      if (!(child instanceof HTMLElement)) return;
      if (child.tagName === "HEAD" || child.tagName === "BODY" || child.id === "root") return;
      if (isInternalSafeElement(child)) return;

      const idClass = `${child.tagName} ${child.id} ${String(child.className || "")}`;
      const hasShadow = Boolean((child as any).shadowRoot);
      const style = window.getComputedStyle(child);
      const zIdx = parseInt(style.zIndex || "0", 10);
      const isFloatingOverlay =
        (style.position === "fixed" || style.position === "sticky") &&
        (Number.isFinite(zIdx) ? zIdx >= 9000 : false);

      if (KNOWN_AI_TOKEN_REGEX.test(idClass) || hasShadow || isFloatingOverlay) {
        labels.add(
          KNOWN_AI_TOKEN_REGEX.test(idClass)
            ? `Third-Party AI / Extension Overlay (${child.id || child.tagName.toLowerCase()})`
            : `Unauthorized Floating Overlay / Shadow DOM (${child.tagName.toLowerCase()})`
        );
        try {
          child.remove();
          removedCount += 1;
        } catch {}
      }
    });
  }

  return { removedCount, labels: Array.from(labels) };
}

export function scanEnvironmentSecurity(): EnvironmentScanResult {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      threats: [],
      extensionDetected: false,
      overlayOrSidePanelDetected: false,
      automationDetected: false,
      multiMonitorDetected: false,
      removedCount: 0,
    };
  }

  const threats = new Set<string>();
  const { removedCount, labels } = neutralizeInjectedOverlays();
  let extensionDetected = labels.length > 0;
  let overlayOrSidePanelDetected = false;
  let automationDetected = false;
  let multiMonitorDetected = false;

  for (const l of labels) {
    threats.add(l);
  }

  // Check Performance Resource Timing for chrome-extension:// / moz-extension:// fetches or scripts
  try {
    const entries = performance.getEntriesByType("resource") || [];
    for (const entry of entries) {
      if (EXTENSION_SCHEME_REGEX.test(entry.name)) {
        const host = entry.name.split("/")[2] || "extension";
        threats.add(`Active Browser Extension Resource (${host})`);
        extensionDetected = true;
      }
    }
  } catch {}

  // Check well-known AI / Writing extension globals injected onto window
  const w = window as any;
  const suspiciousGlobals = [
    "__GRAMMARLY__",
    "__MONICA__",
    "__MERLIN__",
    "__SIDER__",
    "__PERPLEXITY__",
    "__CLUELY__",
  ];
  for (const g of suspiciousGlobals) {
    if (w[g] !== undefined) {
      threats.add(`Injected Extension Runtime (${g})`);
      extensionDetected = true;
    }
  }

  // Automated Browser / AI Agent check (Playwright, Puppeteer, Selenium, etc.)
  if (navigator.webdriver === true || Boolean(w.__playwright || w.__puppeteer_evaluation_script__)) {
    threats.add("Automated Browser / AI Agent Runtime (webdriver) Detected");
    automationDetected = true;
  }

  // Side-panel / Split-Screen App detection while in fullscreen
  if (document.fullscreenElement) {
    const widthDelta = Math.abs(window.outerWidth - window.innerWidth);
    const heightDelta = Math.abs(window.outerHeight - window.innerHeight);
    const screenWidthGap = Math.abs((window.screen?.width || window.innerWidth) - window.innerWidth);
    if (widthDelta > 160 || heightDelta > 160 || screenWidthGap > 160) {
      threats.add(
        "Docked Side Panel / Split-Screen App Detected alongside Fullscreen Window"
      );
      overlayOrSidePanelDetected = true;
    }
  }

  // Multi-monitor detection (Chromium Screen Enumeration)
  if ((window.screen as any)?.isExtended === true) {
    threats.add("Extended Secondary Display Connected (Disconnect external monitor)");
    multiMonitorDetected = true;
  }

  return {
    threats: Array.from(threats),
    extensionDetected,
    overlayOrSidePanelDetected,
    automationDetected,
    multiMonitorDetected,
    removedCount,
  };
}
