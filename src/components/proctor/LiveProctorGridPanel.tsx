import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Ban, Camera, ChevronLeft, ChevronRight, Eye, Monitor, Radio, Search, UserMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LiveFeedTarget, ProctorSnapshotItem } from "@/hooks/useAdminProctorMonitor";

/** Pre-decodes incoming data-URL frames offscreen so live tiles never flash blank during swap. */
export const SmoothSnapshotImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = React.memo(({ src, alt, className }) => {
  const [renderedSrc, setRenderedSrc] = useState(src);

  useEffect(() => {
    if (!src || src === renderedSrc) return;
    let cancelled = false;
    const preloader = new Image();
    const commit = () => {
      if (!cancelled) setRenderedSrc(src);
    };
    preloader.onload = () => {
      if (typeof preloader.decode === "function") {
        preloader.decode().then(commit, commit);
      } else {
        commit();
      }
    };
    preloader.onerror = commit;
    preloader.src = src;
    return () => {
      cancelled = true;
    };
  }, [src, renderedSrc]);

  return (
    <img
      src={renderedSrc}
      alt={alt}
      decoding="sync"
      draggable={false}
      className={className}
    />
  );
});
SmoothSnapshotImg.displayName = "SmoothSnapshotImg";

export interface ProctorTileMeta {
  seatLabel?: string;
  assignedSet?: string;
  roundStatus?: string;
  violationCount?: number;
  lastViolationReason?: string;
}

interface LiveProctorGridPanelProps {
  snapshots: ProctorSnapshotItem[];
  wsConnected: boolean;
  onInspectLive: (target: LiveFeedTarget) => void;
  title?: string;
  getMeta?: (studentEmail: string) => ProctorTileMeta | undefined;
  onTerminate?: (studentEmail: string, studentName?: string) => void;
  onRemove?: (studentEmail: string, studentName?: string) => void;
}

interface TileProps {
  snap: ProctorSnapshotItem;
  meta?: ProctorTileMeta;
  onInspectLive: (target: LiveFeedTarget) => void;
  onTerminate?: (studentEmail: string, studentName?: string) => void;
  onRemove?: (studentEmail: string, studentName?: string) => void;
}

const ProctorSnapshotTile = React.memo<TileProps>(
  ({ snap, meta, onInspectLive, onTerminate, onRemove }) => {
    const alertCount = snap.alerts?.length || 0;
    const strikeCount = meta?.violationCount || 0;
    const hasAlert = alertCount > 0 || strikeCount > 0;

    return (
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col">
        <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
          {snap.screenThumb ? (
            <SmoothSnapshotImg
              src={snap.screenThumb}
              alt={`${snap.studentName || snap.studentEmail} screen`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-1 text-slate-500 text-[11px]">
              <Monitor className="h-5 w-5" />
              <span>Awaiting Screen Frame</span>
            </div>
          )}

          {/* Picture-in-Picture Camera Thumbnail */}
          <div className="absolute bottom-2 right-2 w-20 h-14 rounded-lg border border-white/40 bg-slate-900 overflow-hidden shadow-md flex items-center justify-center">
            {snap.cameraThumb ? (
              <SmoothSnapshotImg
                src={snap.cameraThumb}
                alt={`${snap.studentName || snap.studentEmail} camera`}
                className="w-full h-full object-cover scale-x-[-1]"
              />
            ) : (
              <Camera className="h-4 w-4 text-slate-500" />
            )}
          </div>

          <div className="absolute top-2 left-2 flex items-center gap-1 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/80 text-white text-[9px] font-bold uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              {meta?.seatLabel ? meta.seatLabel : snap.examType}
            </span>
            {meta?.assignedSet && (
              <span className="px-2 py-0.5 rounded-full bg-purple-600/90 text-white text-[9px] font-bold">
                {meta.assignedSet}
              </span>
            )}
            {meta?.roundStatus && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-600/90 text-white text-[9px] font-bold uppercase">
                {meta.roundStatus.replace("_", " ")}
              </span>
            )}
            {hasAlert && (
              <span
                title={[...(snap.alerts || []), meta?.lastViolationReason].filter(Boolean).join(" • ")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold uppercase shadow-sm"
              >
                <AlertTriangle className="w-2.5 h-2.5" />
                {strikeCount > 0
                  ? `${strikeCount}/3 Strikes`
                  : `${alertCount} Alert${alertCount > 1 ? "s" : ""}`}
              </span>
            )}
          </div>
        </div>

        <div className="p-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0 text-left">
            <div className="text-xs font-bold text-slate-900 truncate">
              {snap.studentName || snap.studentEmail}
            </div>
            <div className="text-[10px] font-mono text-slate-500 truncate">
              {snap.studentEmail}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() =>
                onInspectLive({
                  examCode: snap.examCode,
                  studentEmail: snap.studentEmail,
                  studentName: snap.studentName,
                })
              }
              className="h-7 px-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold gap-1"
            >
              <Eye className="h-3 w-3" /> Live
            </Button>
            {onTerminate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onTerminate(snap.studentEmail, snap.studentName)}
                title={`Terminate ${snap.studentName || snap.studentEmail} for copying`}
                className="h-7 w-7 p-0 text-amber-600 border-amber-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <Ban className="h-3 w-3" />
              </Button>
            )}
            {onRemove && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onRemove(snap.studentEmail, snap.studentName)}
                title={`Remove ${snap.studentName || snap.studentEmail} from classroom`}
                className="h-7 w-7 p-0 text-rose-500 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <UserMinus className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.snap.streamKey === next.snap.streamKey &&
    prev.snap.screenThumb === next.snap.screenThumb &&
    prev.snap.cameraThumb === next.snap.cameraThumb &&
    prev.snap.studentName === next.snap.studentName &&
    prev.snap.studentEmail === next.snap.studentEmail &&
    (prev.snap.alerts?.length || 0) === (next.snap.alerts?.length || 0) &&
    prev.meta?.seatLabel === next.meta?.seatLabel &&
    prev.meta?.assignedSet === next.meta?.assignedSet &&
    prev.meta?.roundStatus === next.meta?.roundStatus &&
    prev.meta?.violationCount === next.meta?.violationCount &&
    prev.meta?.lastViolationReason === next.meta?.lastViolationReason &&
    prev.onInspectLive === next.onInspectLive &&
    prev.onTerminate === next.onTerminate &&
    prev.onRemove === next.onRemove
);
ProctorSnapshotTile.displayName = "ProctorSnapshotTile";

export const LiveProctorGridPanel: React.FC<LiveProctorGridPanelProps> = ({
  snapshots = [],
  wsConnected,
  onInspectLive,
  title = "Live Screen & Camera Snapshots",
  getMeta,
  onTerminate,
  onRemove,
}) => {
  const [search, setSearch] = useState("");
  const [pageSize, setPageSize] = useState<number>(12);
  const [page, setPage] = useState<number>(1);

  // Ref-backed callbacks ensure parent 1s ticks / inline lambdas never defeat React.memo on tiles
  const getMetaRef = useRef(getMeta);
  getMetaRef.current = getMeta;
  const onInspectLiveRef = useRef(onInspectLive);
  onInspectLiveRef.current = onInspectLive;
  const onTerminateRef = useRef(onTerminate);
  onTerminateRef.current = onTerminate;
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;

  const stableInspectLive = useCallback(
    (target: LiveFeedTarget) => onInspectLiveRef.current(target),
    []
  );
  const stableTerminate = useCallback(
    (email: string, name?: string) => onTerminateRef.current?.(email, name),
    []
  );
  const stableRemove = useCallback(
    (email: string, name?: string) => onRemoveRef.current?.(email, name),
    []
  );

  const hasTerminate = Boolean(onTerminate);
  const hasRemove = Boolean(onRemove);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return snapshots;
    return snapshots.filter(
      (s) =>
        (s.studentName || "").toLowerCase().includes(q) ||
        (s.studentEmail || "").toLowerCase().includes(q) ||
        (getMetaRef.current?.(s.studentEmail)?.seatLabel || "").toLowerCase().includes(q)
    );
  }, [snapshots, search]);

  const effectivePageSize = pageSize === 0 ? Math.max(1, filtered.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);

  const visibleSnapshots = useMemo(() => {
    if (pageSize === 0) return filtered;
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, pageSize, safePage]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Radio className={`h-4 w-4 ${wsConnected ? "text-emerald-600" : "text-slate-400"}`} />
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {title} ({snapshots.length})
          </h4>
          <Badge
            variant="outline"
            className="text-[10px] font-semibold border-emerald-200 bg-emerald-50 text-emerald-700"
          >
            Smooth Batched Snapshots • Stable Order
          </Badge>
        </div>
        <span className="text-[11px] text-slate-500">
          Updates smoothly while monitor is open • Click <strong>Live</strong> for P2P WebRTC stream
        </span>
      </div>

      {snapshots.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter name, email, seat..."
              className="h-8 pl-8 text-xs bg-white border-slate-200"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
              {[
                { label: "12 / page", val: 12 },
                { label: "24 / page", val: 24 },
                { label: `All (${filtered.length})`, val: 0 },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => {
                    setPageSize(opt.val);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    pageSize === opt.val
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {pageSize !== 0 && totalPages > 1 && (
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 w-7 p-0 bg-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="px-1.5 font-mono">
                  {safePage}/{totalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 w-7 p-0 bg-white"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {snapshots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-400">
          No active live screen/camera broadcasts detected right now. Snapshots appear automatically when candidates start writing.
        </div>
      ) : visibleSnapshots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-400">
          No live candidates match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {visibleSnapshots.map((snap) => (
            <ProctorSnapshotTile
              key={snap.streamKey}
              snap={snap}
              meta={getMeta?.(snap.studentEmail)}
              onInspectLive={stableInspectLive}
              onTerminate={hasTerminate ? stableTerminate : undefined}
              onRemove={hasRemove ? stableRemove : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
};
