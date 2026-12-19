import React from "react";
import { AlertTriangle, Ban, Camera, Eye, Monitor, Radio, UserMinus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LiveFeedTarget, ProctorSnapshotItem } from "@/hooks/useAdminProctorMonitor";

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

export const LiveProctorGridPanel: React.FC<LiveProctorGridPanelProps> = ({
  snapshots = [],
  wsConnected,
  onInspectLive,
  title = "Live Screen & Camera Snapshots",
  getMeta,
  onTerminate,
  onRemove,
}) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className={`h-4 w-4 ${wsConnected ? "text-emerald-600 animate-pulse" : "text-slate-400"}`} />
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {title} ({snapshots.length})
          </h4>
          <Badge
            variant="outline"
            className="text-[10px] font-semibold border-emerald-200 bg-emerald-50 text-emerald-700"
          >
            Viewer-Gated RAM Snapshots • Zero Idle Load
          </Badge>
        </div>
        <span className="text-[11px] text-slate-500">
          Updates every 5s while monitor is open • Click <strong>Live Feed</strong> for P2P WebRTC stream
        </span>
      </div>

      {snapshots.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-400">
          No active live screen/camera broadcasts detected right now. Snapshots appear automatically when candidates start writing.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {snapshots.map((snap) => {
            const meta = getMeta?.(snap.studentEmail);
            return (
            <div
              key={snap.streamKey}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col"
            >
              <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
                {snap.screenThumb ? (
                  <img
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
                    <img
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
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {meta?.seatLabel ? `${meta.seatLabel}` : snap.examType}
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
                  {((snap.alerts && snap.alerts.length > 0) || (meta?.violationCount || 0) > 0) && (
                    <span
                      title={[...(snap.alerts || []), meta?.lastViolationReason].filter(Boolean).join(" • ")}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold uppercase shadow-sm"
                    >
                      <AlertTriangle className="w-2.5 h-2.5" />
                      {(meta?.violationCount || 0) > 0
                        ? `${meta?.violationCount}/3 Strikes`
                        : `${snap.alerts?.length} Alert${(snap.alerts?.length || 0) > 1 ? "s" : ""}`}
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
          })}
        </div>
      )}
    </div>
  );
};
