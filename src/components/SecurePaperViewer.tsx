import React, { useCallback, useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  FileText,
  WifiOff,
  Loader2,
  Maximize2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import BASE_URL from "@/config/api";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface SecurePaperViewerProps {
  examCode: string;
  setName: string;
  driveUrl: string;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 0.2;

export const SecurePaperViewer: React.FC<SecurePaperViewerProps> = ({
  examCode,
  setName,
  driveUrl,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error" | "fallback">("loading");
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [slowNotice, setSlowNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomScale, setZoomScale] = useState(1.15);
  const [renderedCount, setRenderedCount] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  const renderAllPages = useCallback(async (doc: pdfjsLib.PDFDocumentProxy, scale: number) => {
    const container = pageContainerRef.current;
    if (!container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    container.innerHTML = "";
    setRenderedCount(0);

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale });

      const pageShell = document.createElement("div");
      pageShell.className =
        "relative mx-auto bg-white shadow-xl rounded-md overflow-hidden border border-slate-700/60 pointer-events-none select-none";
      pageShell.style.width = `${Math.floor(viewport.width)}px`;
      pageShell.style.height = `${Math.floor(viewport.height)}px`;
      pageShell.setAttribute("data-page-number", String(pageNum));

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      canvas.className = "block pointer-events-none select-none";

      pageShell.appendChild(canvas);
      container.appendChild(pageShell);

      if (ctx) {
        await page.render({
          canvasContext: ctx,
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        }).promise;
      }

      setRenderedCount(pageNum);
    }
  }, []);

  // Load PDF bytes via backend cache/stream with retries and internal progress tracking
  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const slowTimer = setTimeout(() => {
      if (!cancelled) setSlowNotice(true);
    }, 4500);

    const destroyExistingDoc = () => {
      if (pdfDocRef.current) {
        (pdfDocRef.current as any).destroy?.().catch(() => {});
        pdfDocRef.current = null;
      }
    };

    const loadPaperWithRetry = (attempt: number) => {
      if (cancelled) return;
      setStatus("loading");
      setRetryCount(attempt);
      setErrorMessage("");
      setDownloadProgress(null);

      const url = `${BASE_URL}/exam/paper-pdf/${encodeURIComponent(
        examCode
      )}/${encodeURIComponent(setName || "default")}`;

      const xhr = new XMLHttpRequest();
      activeXhrRef.current = xhr;
      xhr.open("GET", url, true);
      xhr.responseType = "arraybuffer";
      xhr.timeout = 30000;

      xhr.onprogress = (evt) => {
        if (cancelled) return;
        if (evt.lengthComputable && evt.total > 0) {
          setDownloadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      const scheduleRetryOrError = (reason: string, allowFallback: boolean) => {
        if (cancelled) return;
        if (attempt < 3) {
          setErrorMessage(`${reason} Retrying (${attempt + 1}/3)...`);
          retryTimer = setTimeout(() => loadPaperWithRetry(attempt + 1), 1500 * attempt);
          return;
        }
        if (allowFallback && driveUrl) {
          setStatus("fallback");
          return;
        }
        setStatus("error");
        setErrorMessage(reason);
      };

      xhr.onload = async () => {
        if (cancelled) return;
        if (xhr.status >= 200 && xhr.status < 300 && xhr.response) {
          try {
            setDownloadProgress(100);
            const data = new Uint8Array(xhr.response as ArrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const doc = await loadingTask.promise;
            if (cancelled) {
              (doc as any).destroy?.().catch(() => {});
              return;
            }
            destroyExistingDoc();
            pdfDocRef.current = doc;
            setNumPages(doc.numPages);
            setCurrentPage(1);

            // Compute initial fit scale based on viewport width so text fills comfortably
            const vpWidth = viewportRef.current?.clientWidth || 820;
            const firstPage = await doc.getPage(1);
            const baseViewport = firstPage.getViewport({ scale: 1 });
            const fitScale = Math.max(
              0.85,
              Math.min(1.5, Number(((vpWidth - 64) / baseViewport.width).toFixed(2)))
            );
            setZoomScale(fitScale);

            await renderAllPages(doc, fitScale);
            if (!cancelled) {
              setStatus("ready");
            }
          } catch (pdfErr: any) {
            scheduleRetryOrError(
              pdfErr?.message || "Unable to render question paper PDF.",
              true
            );
          }
          return;
        }

        if (xhr.status === 422) {
          // Document requires embedded Google Viewer fallback
          setStatus("fallback");
          return;
        }

        scheduleRetryOrError(
          `Network or server delay while fetching question paper (HTTP ${xhr.status || "0"}).`,
          false
        );
      };

      xhr.onerror = () => {
        scheduleRetryOrError("Slow or interrupted internet connection detected.", false);
      };

      xhr.ontimeout = () => {
        scheduleRetryOrError("Connection timed out while downloading question paper.", false);
      };

      xhr.send();
    };

    loadPaperWithRetry(1);

    const handleOnlineReconnect = () => {
      if (!cancelled) {
        setStatus((prev) => {
          if (prev === "error") {
            loadPaperWithRetry(1);
            return "loading";
          }
          return prev;
        });
      }
    };
    window.addEventListener("online", handleOnlineReconnect);

    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (activeXhrRef.current) {
        activeXhrRef.current.abort();
        activeXhrRef.current = null;
      }
      window.removeEventListener("online", handleOnlineReconnect);
      destroyExistingDoc();
    };
  }, [examCode, setName, driveUrl, reloadNonce, renderAllPages]);

  // Re-render pages crisply whenever zoom changes once document is loaded
  useEffect(() => {
    if (status === "ready" && pdfDocRef.current) {
      renderAllPages(pdfDocRef.current, zoomScale).catch(() => {});
    }
  }, [zoomScale, status, renderAllPages]);

  const handleFitWidth = async () => {
    const doc = pdfDocRef.current;
    const vp = viewportRef.current;
    if (!doc || !vp) return;
    const firstPage = await doc.getPage(1);
    const base = firstPage.getViewport({ scale: 1 });
    const fit = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Number(((vp.clientWidth - 64) / base.width).toFixed(2)))
    );
    setZoomScale(fit);
  };

  const handleZoomIn = () => {
    setZoomScale((prev) => Math.min(MAX_ZOOM, Number((prev + ZOOM_STEP).toFixed(2))));
  };

  const handleZoomOut = () => {
    setZoomScale((prev) => Math.max(MIN_ZOOM, Number((prev - ZOOM_STEP).toFixed(2))));
  };

  const handleResetZoom = () => {
    setZoomScale(1.15);
  };

  const handleScrollBy = (deltaY: number) => {
    viewportRef.current?.scrollBy({ top: deltaY, behavior: "smooth" });
  };

  const handleViewportScroll = () => {
    const vp = viewportRef.current;
    const container = pageContainerRef.current;
    if (!vp || !container) return;

    const shells = Array.from(container.children) as HTMLElement[];
    const midY = vp.scrollTop + vp.clientHeight / 3;
    for (let i = 0; i < shells.length; i++) {
      const el = shells[i];
      if (el.offsetTop + el.offsetHeight >= midY) {
        setCurrentPage(i + 1);
        break;
      }
    }
  };

  const embedFallbackUrl = (() => {
    if (!driveUrl) return "";
    let clean = driveUrl.trim();
    if (clean.includes("drive.google.com/file/d/")) {
      clean = clean.replace(/\/view(\?.*)?$/, "/preview").replace(/\/edit(\?.*)?$/, "/preview");
      if (!clean.endsWith("/preview")) clean = clean.split("?")[0] + "/preview";
    } else if (clean.includes("docs.google.com/document/d/")) {
      clean = clean.replace(/\/edit(\?.*)?$/, "/preview").replace(/\/view(\?.*)?$/, "/preview");
      if (!clean.endsWith("/preview")) clean = clean.split("?")[0] + "/preview";
    }
    return clean;
  })();

  return (
    <div
      className="w-full rounded-xl border border-slate-800 bg-slate-950 overflow-hidden shadow-inner flex flex-col select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Top Toolbar (Zoom + Scroll + Page Status + Reload) */}
      <div className="bg-slate-900 border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-300 font-semibold">
          <FileText className="h-3.5 w-3.5 text-purple-400 shrink-0" />
          <span className="font-mono text-[11px] text-purple-200">
            {numPages > 0 ? `Page ${currentPage} / ${numPages}` : `${setName || "Paper"}`}
          </span>
          <span className="hidden sm:inline-block text-[10px] bg-slate-800 text-slate-400 border border-slate-700 px-2 py-0.5 rounded">
            Click Disabled • Scroll &amp; Zoom Enabled
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {status === "ready" && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleScrollBy(-360)}
                className="h-7 px-2 text-[11px] bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Scroll Up"
              >
                <ChevronUp className="h-3.5 w-3.5 mr-0.5" /> Up
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleScrollBy(360)}
                className="h-7 px-2 text-[11px] bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Scroll Down"
              >
                <ChevronDown className="h-3.5 w-3.5 mr-0.5" /> Down
              </Button>

              <div className="h-4 w-px bg-slate-700 mx-0.5" />

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleZoomOut}
                disabled={zoomScale <= MIN_ZOOM}
                className="h-7 w-7 p-0 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[11px] font-mono font-bold text-white px-1.5 min-w-[44px] text-center">
                {Math.round(zoomScale * 100)}%
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleZoomIn}
                disabled={zoomScale >= MAX_ZOOM}
                className="h-7 w-7 p-0 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleFitWidth}
                className="h-7 px-2 text-[11px] bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Fit to Panel Width"
              >
                <Maximize2 className="h-3 w-3 mr-1" /> Fit
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleResetZoom}
                className="h-7 w-7 p-0 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                title="Reset Zoom"
              >
                <RotateCcw className="h-3 w-3" />
              </Button>
            </>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="h-7 px-2 text-[11px] bg-slate-800 border-slate-700 text-purple-300 hover:bg-slate-700"
            title="Reload Question Paper"
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${status === "loading" ? "animate-spin" : ""}`} />
            Reload
          </Button>
        </div>
      </div>

      {/* Main Scrollable Viewport with Internal Question Paper Loader */}
      <div
        ref={viewportRef}
        onScroll={handleViewportScroll}
        className="relative w-full h-[700px] overflow-auto bg-slate-950 p-4 select-none"
      >
        {/* INTERNAL QUESTION PAPER LOADER (stays visible until PDF actually renders — never blank!) */}
        {status === "loading" && (
          <div className="absolute inset-0 z-30 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>

            <div className="space-y-1.5 max-w-md">
              <h4 className="text-sm font-black text-white tracking-wide">
                Loading Question Paper ({setName || "Assigned Set"})
                {downloadProgress !== null ? ` — ${downloadProgress}%` : "..."}
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                {slowNotice
                  ? "Internet connection appears slow. Please wait calmly inside this screen — your paper is still downloading and will open automatically once ready."
                  : "Fetching official question paper securely into this panel. Please keep fullscreen active."}
              </p>
              {retryCount > 1 && (
                <p className="text-[11px] font-mono text-amber-400">
                  Connection retry attempt {retryCount} of 3...
                </p>
              )}
              {renderedCount > 0 && numPages > 0 && (
                <p className="text-[11px] font-mono text-emerald-400">
                  Rendering page {renderedCount} of {numPages}...
                </p>
              )}
            </div>

            {/* Progress bar & paper skeleton */}
            <div className="w-full max-w-sm space-y-3">
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{
                    width: `${downloadProgress !== null ? Math.max(8, downloadProgress) : 40}%`,
                  }}
                />
              </div>
              <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-2.5 animate-pulse">
                <div className="h-3 bg-slate-800 rounded w-1/3" />
                <div className="h-2.5 bg-slate-800/80 rounded w-full" />
                <div className="h-2.5 bg-slate-800/80 rounded w-5/6" />
                <div className="h-2.5 bg-slate-800/80 rounded w-2/3" />
              </div>
            </div>
          </div>
        )}

        {/* SLOW / DISCONNECTED ERROR WITH MANUAL RETRY (still keeps user inside panel) */}
        {status === "error" && (
          <div className="absolute inset-0 z-30 bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <WifiOff className="h-7 w-7" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h4 className="text-sm font-black text-white">Waiting for Network to Load Question Paper</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                {errorMessage || "Internet speed is too slow to load the question paper right now."} The paper will reload automatically when connectivity stabilizes, or you can retry now.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs h-9 px-4 rounded-xl gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry Loading Question Paper
            </Button>
          </div>
        )}

        {/* FALLBACK IFRAME (Only if non-PDF doc; completely covered by click-disable overlay) */}
        {status === "fallback" && (
          <div className="relative w-full h-full min-h-[660px]">
            <div
              className="absolute inset-0 z-20 cursor-default"
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            />
            <iframe
              src={embedFallbackUrl}
              className="w-full h-full border-0 pointer-events-none"
              title={`Question Paper ${setName}`}
            />
          </div>
        )}

        {/* NON-CLICKABLE RENDERED PDF PAGES CONTAINER */}
        <div
          ref={pageContainerRef}
          className="space-y-5 pointer-events-none select-none min-w-max mx-auto"
          aria-readonly="true"
        />
      </div>
    </div>
  );
};

export default SecurePaperViewer;
