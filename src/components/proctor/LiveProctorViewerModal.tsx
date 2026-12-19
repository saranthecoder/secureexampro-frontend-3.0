import React, { useEffect, useRef, useState } from "react";
import { Camera, Monitor, Radio, RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SmoothSnapshotImg } from "@/components/proctor/LiveProctorGridPanel";
import { LiveFeedTarget, LiveRtcStatus, ProctorSnapshotItem } from "@/hooks/useAdminProctorMonitor";

interface LiveProctorViewerModalProps {
  target: LiveFeedTarget | null;
  status: LiveRtcStatus;
  error: string | null;
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  fallbackSnapshot: ProctorSnapshotItem | null;
  onClose: () => void;
  onRetry?: () => void;
}

export const LiveProctorViewerModal: React.FC<LiveProctorViewerModalProps> = ({
  target,
  status,
  error,
  screenStream,
  cameraStream,
  fallbackSnapshot,
  onClose,
  onRetry,
}) => {
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const [screenVideoPlaying, setScreenVideoPlaying] = useState(false);
  const [cameraVideoPlaying, setCameraVideoPlaying] = useState(false);

  useEffect(() => {
    setScreenVideoPlaying(false);
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = screenStream || null;
      if (screenStream) {
        screenVideoRef.current.play().catch(() => {});
      }
    }
  }, [screenStream]);

  useEffect(() => {
    setCameraVideoPlaying(false);
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = cameraStream || null;
      if (cameraStream) {
        cameraVideoRef.current.play().catch(() => {});
      }
    }
  }, [cameraStream]);

  if (!target) return null;

  return (
    <div
      data-sep-internal="true"
      className="fixed inset-0 z-[1000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-6xl w-full overflow-hidden shadow-2xl text-white flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Radio className={`h-4 w-4 ${status === "connected" ? "text-emerald-400 animate-pulse" : "text-amber-400"}`} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white">
                  {target.studentName || target.studentEmail}
                </h3>
                <Badge className="bg-slate-800 text-slate-300 border-slate-700 font-mono text-[10px]">
                  {target.examCode}
                </Badge>
                {status === "connected" ? (
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-[10px] gap-1">
                    <Wifi className="h-3 w-3" /> WebRTC P2P Live (Low Server Load)
                  </Badge>
                ) : status === "connecting" ? (
                  <Badge className="bg-amber-500/20 text-amber-200 border-amber-500/40 text-[10px]">
                    Connecting Live Stream...
                  </Badge>
                ) : (
                  <Badge className="bg-slate-700 text-slate-200 text-[10px] gap-1">
                    <WifiOff className="h-3 w-3" /> Snapshot Fallback
                  </Badge>
                )}
              </div>
              <p className="text-[11px] font-mono text-slate-400">{target.studentEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onRetry && (status === "failed" || status === "unavailable") && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 gap-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry P2P
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClose}
              className="text-slate-300 hover:text-white hover:bg-slate-800 gap-1"
            >
              <X className="h-4 w-4" /> Close Feed
            </Button>
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 bg-amber-950/60 border-b border-amber-500/30 text-xs text-amber-200">
            {error}
          </div>
        )}

        {/* Dual Feeds */}
        <div className="p-4 grid grid-cols-1 lg:grid-cols-3 gap-4 overflow-y-auto">
          {/* Screen Feed (2 cols) */}
          <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-950 overflow-hidden flex flex-col">
            <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Monitor className="h-3.5 w-3.5 text-blue-400" />
                Live Entire Screen Feed
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {screenVideoPlaying
                  ? "Direct P2P Video"
                  : fallbackSnapshot?.screenThumb
                    ? "Live RAM Snapshot"
                    : "Awaiting Stream"}
              </span>
            </div>
            <div className="aspect-video bg-black flex items-center justify-center relative overflow-hidden">
              {fallbackSnapshot?.screenThumb && !screenVideoPlaying && (
                <SmoothSnapshotImg
                  src={fallbackSnapshot.screenThumb}
                  alt="Candidate screen snapshot"
                  className="absolute inset-0 w-full h-full object-contain"
                />
              )}
              {screenStream && (
                <video
                  ref={screenVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onPlaying={() => setScreenVideoPlaying(true)}
                  onLoadedData={() => setScreenVideoPlaying(true)}
                  className={`w-full h-full object-contain relative z-10 transition-opacity duration-200 ${
                    screenVideoPlaying ? "opacity-100" : "opacity-0"
                  }`}
                />
              )}
              {!fallbackSnapshot?.screenThumb && !screenVideoPlaying && (
                <div className="text-xs text-slate-500">Waiting for candidate screen stream...</div>
              )}
            </div>
          </div>

          {/* Camera Feed (1 col) */}
          <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden flex flex-col">
            <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span className="flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-emerald-400" />
                Live Camera Feed
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {cameraVideoPlaying
                  ? "Direct P2P Video"
                  : fallbackSnapshot?.cameraThumb
                    ? "Live RAM Snapshot"
                    : "No Camera"}
              </span>
            </div>
            <div className="aspect-[4/3] bg-black flex items-center justify-center relative overflow-hidden">
              {fallbackSnapshot?.cameraThumb && !cameraVideoPlaying && (
                <SmoothSnapshotImg
                  src={fallbackSnapshot.cameraThumb}
                  alt="Candidate camera snapshot"
                  className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                />
              )}
              {cameraStream && (
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onPlaying={() => setCameraVideoPlaying(true)}
                  onLoadedData={() => setCameraVideoPlaying(true)}
                  className={`w-full h-full object-cover scale-x-[-1] relative z-10 transition-opacity duration-200 ${
                    cameraVideoPlaying ? "opacity-100" : "opacity-0"
                  }`}
                />
              )}
              {!fallbackSnapshot?.cameraThumb && !cameraVideoPlaying && (
                <div className="text-xs text-slate-500 text-center px-4">
                  Camera feed unavailable or disabled on candidate device.
                </div>
              )}
            </div>
            <div className="p-3 text-[11px] text-slate-400 space-y-1 border-t border-slate-800">
              <div>• Video streams flow peer-to-peer directly to your browser.</div>
              <div>• Closing this modal stops P2P streaming immediately to save student &amp; server bandwidth.</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
