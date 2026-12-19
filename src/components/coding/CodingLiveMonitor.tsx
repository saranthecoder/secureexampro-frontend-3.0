import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  RefreshCw,
  Shield,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  WifiOff,
  Pause,
  Play,
  Send,
  Ban,
  Lock,
  Unlock,
  Code2,
  X,
  RotateCcw,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi } from "@/services/codingApi";
import { useAdminProctorMonitor } from "@/hooks/useAdminProctorMonitor";
import { LiveProctorGridPanel } from "@/components/proctor/LiveProctorGridPanel";
import {
  ClassroomOverrideBanner,
  useClassroomExamOverride,
} from "@/components/proctor/ClassroomOverrideBanner";
import { LiveProctorViewerModal } from "@/components/proctor/LiveProctorViewerModal";
import { CodingExamSummary, CodingLiveMonitorCandidate, CodingLiveMonitorPayload } from "@/types/coding";
import Swal from "sweetalert2";

interface CodingLiveMonitorProps {
  exams: CodingExamSummary[];
  initialExamId?: string;
}

function formatDurationSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, "0")}s`;
}

export const CodingLiveMonitor: React.FC<CodingLiveMonitorProps> = ({
  exams,
  initialExamId = "",
}) => {
  const [selectedExamId, setSelectedExamId] = useState(
    initialExamId || (exams[0]?._id ?? "")
  );
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<CodingLiveMonitorPayload | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [inspectingCandidate, setInspectingCandidate] = useState<CodingLiveMonitorCandidate | null>(null);
  const [selectedAttemptIds, setSelectedAttemptIds] = useState<string[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const fetchReqIdRef = useRef(0);

  const codingClassroomOverride = useClassroomExamOverride(snapshot?.exam?.examCode);
  const proctorMonitor = useAdminProctorMonitor(
    snapshot?.exam?.examCode || "",
    Boolean(snapshot?.exam?.examCode) && !codingClassroomOverride
  );

  useEffect(() => {
    if (!selectedExamId && exams.length > 0) {
      setSelectedExamId(initialExamId || exams[0]._id);
    }
  }, [exams, initialExamId, selectedExamId]);

  const fetchMonitor = useCallback(
    async (silent = false) => {
      if (!selectedExamId) return;
      const reqId = ++fetchReqIdRef.current;
      if (!silent) setLoading(true);
      try {
        const data = await codingApi.getLiveExamMonitor(selectedExamId);
        if (reqId !== fetchReqIdRef.current) return;
        setSnapshot(data);
        const validActiveSet = new Set(
          (data?.candidates || [])
            .filter((c) => c.status === "in_progress" && c.attemptId)
            .map((c) => String(c.attemptId))
        );
        setSelectedAttemptIds((prev) => prev.filter((id) => validActiveSet.has(id)));
      } catch (err: any) {
        if (reqId === fetchReqIdRef.current) {
          console.error("Live monitor fetch error:", err);
        }
      } finally {
        if (!silent && reqId === fetchReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [selectedExamId]
  );

  useEffect(() => {
    void fetchMonitor(false);
  }, [fetchMonitor]);

  useEffect(() => {
    if (!autoRefresh || !selectedExamId) return;
    const id = setInterval(() => {
      void fetchMonitor(true);
    }, 5000);
    return () => clearInterval(id);
  }, [autoRefresh, selectedExamId, fetchMonitor]);

  const handleProctorAction = async (
    cand: CodingLiveMonitorCandidate,
    action: "force_submit" | "terminate" | "clear_flag" | "unlock_submit" | "lock_submit" | "allow_reattempt"
  ) => {
    if (!cand.attemptId) return;
    if (action === "force_submit" || action === "terminate" || action === "allow_reattempt") {
      const label =
        action === "force_submit"
          ? "Force Submit Attempt"
          : action === "terminate"
            ? "Terminate Attempt"
            : "Allow Reattempt";
      const confirm = await Swal.fire({
        title: `${label}?`,
        text:
          action === "allow_reattempt"
            ? `Reset ${cand.candidateName}'s previous attempt, submissions, and violation logs so they can start a fresh attempt using exam code?`
            : `Apply '${label}' for ${cand.candidateName} (${cand.registerId || cand.candidateEmail})?`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor:
          action === "terminate" ? "#dc2626" : action === "allow_reattempt" ? "#059669" : "#2563eb",
        confirmButtonText: `Yes, ${label}`,
      });
      if (!confirm.isConfirmed) return;
    }

    setActingId(cand.attemptId);
    try {
      await codingApi.executeProctorAction(cand.attemptId, { action });
      if (inspectingCandidate?.attemptId === cand.attemptId) {
        if (action === "allow_reattempt") {
          setInspectingCandidate(null);
        } else if (action === "unlock_submit" || action === "lock_submit") {
          setInspectingCandidate((prev) =>
            prev ? { ...prev, submitUnlocked: action === "unlock_submit" } : null
          );
        }
      }
      await fetchMonitor(true);
      if (action === "allow_reattempt") {
        Swal.fire({
          title: "Reattempt Granted",
          text: `${cand.candidateName} can now re-enter using exam code for a fresh attempt.`,
          icon: "success",
          timer: 1800,
          showConfirmButton: false,
        });
      }
    } catch (err: any) {
      Swal.fire("Action Failed", err?.response?.data?.message || "Could not update candidate attempt.", "error");
    } finally {
      setActingId(null);
    }
  };

  const activeCandidates = useMemo(
    () =>
      (snapshot?.candidates || []).filter(
        (c) => c.status === "in_progress" && Boolean(c.attemptId)
      ),
    [snapshot?.candidates]
  );
  const activeAttemptIds = useMemo(
    () => activeCandidates.map((c) => String(c.attemptId)),
    [activeCandidates]
  );
  const pendingLockAttemptIds = useMemo(
    () => activeCandidates.filter((c) => !c.submitUnlocked).map((c) => String(c.attemptId)),
    [activeCandidates]
  );
  const allActiveSelected =
    activeAttemptIds.length > 0 && activeAttemptIds.every((id) => selectedAttemptIds.includes(id));

  const toggleSelectAllActive = () => {
    if (allActiveSelected) {
      setSelectedAttemptIds([]);
    } else {
      setSelectedAttemptIds(activeAttemptIds);
    }
  };

  const toggleSelectAttempt = (attemptId: string) => {
    setSelectedAttemptIds((prev) =>
      prev.includes(attemptId) ? prev.filter((id) => id !== attemptId) : [...prev, attemptId]
    );
  };

  const handleBulkSubmitAccess = async (action: "unlock_submit" | "lock_submit") => {
    if (!selectedExamId || selectedAttemptIds.length === 0) return;
    setBulkUpdating(true);
    try {
      const res = await codingApi.bulkUpdateSubmitAccess(selectedExamId, {
        attemptIds: selectedAttemptIds,
        action,
      });
      await fetchMonitor(true);
      setSelectedAttemptIds([]);
      Swal.fire({
        title: action === "unlock_submit" ? "Bulk Submit Activated" : "Bulk Submit Locked",
        text: `${res.modifiedCount} student(s) updated.`,
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire(
        "Bulk Action Failed",
        err?.response?.data?.message || "Could not update submit access for selected students.",
        "error"
      );
    } finally {
      setBulkUpdating(false);
    }
  };

  if (exams.length === 0) {
    return (
      <Card className="border border-slate-200 bg-white rounded-2xl p-10 text-center text-xs text-slate-400">
        Create a coding examination first to monitor live student attendance.
      </Card>
    );
  }

  const sum = snapshot?.summary;

  return (
    <div className="space-y-4 text-left">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {autoRefresh && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${autoRefresh ? "bg-emerald-500" : "bg-slate-400"}`} />
            </span>
            <span className="text-xs font-black text-slate-800">Live Student Monitor</span>
          </div>

          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800"
          >
            {exams.map((ex) => (
              <option key={ex._id} value={ex._id}>
                [{ex.examCode}] {ex.title}
              </option>
            ))}
          </select>

          {snapshot?.serverTime && (
            <span className="text-[11px] font-mono text-slate-400">
              Updated: {new Date(snapshot.serverTime).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAutoRefresh((v) => !v)}
            className="h-8 text-xs font-bold gap-1.5"
          >
            {autoRefresh ? (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-600" /> Auto-Refresh (5s) ON
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-600" /> Resume Auto-Refresh
              </>
            )}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void fetchMonitor(false)}
            disabled={loading}
            className="h-8 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Now
          </Button>
        </div>
      </div>

      {/* Live Status Strip */}
      {loading && !snapshot ? (
        <KpiGridSkeleton count={6} />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div className="bg-white border border-emerald-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-emerald-600">Attending Live</div>
            <div className="text-xl font-black text-emerald-700 mt-0.5">{sum?.activeNowCount ?? 0}</div>
          </div>
          <div className="bg-white border border-amber-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-amber-600">Idle / Offline</div>
            <div className="text-xl font-black text-amber-700 mt-0.5">{sum?.idleOrOfflineCount ?? 0}</div>
          </div>
          <div className="bg-white border border-blue-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-blue-600">Submitted</div>
            <div className="text-xl font-black text-blue-700 mt-0.5">{sum?.submittedCount ?? 0}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-slate-400">Not Started</div>
            <div className="text-xl font-black text-slate-700 mt-0.5">{sum?.notStartedCount ?? 0}</div>
          </div>
          <div className="bg-white border border-orange-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-orange-600">Flagged Review</div>
            <div className="text-xl font-black text-orange-700 mt-0.5">{sum?.flaggedCount ?? 0}</div>
          </div>
          <div className="bg-white border border-red-200 rounded-xl p-3">
            <div className="text-[10px] font-bold uppercase text-red-600">Terminated</div>
            <div className="text-xl font-black text-red-700 mt-0.5">{sum?.terminatedCount ?? 0}</div>
          </div>
        </div>
      )}

      {/* Live Candidate Attendance & Telemetry Table */}
      <Card className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-2xs">
        <CardContent className="p-0">
          {loading && !snapshot ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={6} />
            </div>
          ) : (snapshot?.candidates.length || 0) === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400 space-y-1">
              <div className="font-bold text-slate-600">No students have joined or started this exam yet.</div>
              <div>
                Share exam code{" "}
                <span className="font-mono font-bold text-indigo-600">{snapshot?.exam?.examCode || "—"}</span>{" "}
                with students — as soon as they join with the code and start, they will appear live here.
              </div>
            </div>
          ) : (
            <>
              {/* Bulk Multi-Select Submit Access Bar */}
              {activeAttemptIds.length > 0 && (
                <div className="px-4 py-2.5 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-slate-700">
                      Bulk Submit Access:
                    </span>
                    {pendingLockAttemptIds.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedAttemptIds(pendingLockAttemptIds)}
                        className="h-7 text-[11px] font-bold border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      >
                        Select Locked Pending ({pendingLockAttemptIds.length})
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={toggleSelectAllActive}
                      className="h-7 text-[11px] font-bold border-slate-300 bg-white text-slate-700"
                    >
                      {allActiveSelected ? "Unselect All" : `Select All Active (${activeAttemptIds.length})`}
                    </Button>
                    {selectedAttemptIds.length > 0 && (
                      <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                        {selectedAttemptIds.length} selected
                      </span>
                    )}
                  </div>

                  {selectedAttemptIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={bulkUpdating}
                        onClick={() => handleBulkSubmitAccess("unlock_submit")}
                        className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1"
                      >
                        <Unlock className="h-3 w-3" /> Activate Submit ({selectedAttemptIds.length})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={bulkUpdating}
                        onClick={() => handleBulkSubmitAccess("lock_submit")}
                        className="h-7 text-[11px] border-amber-300 text-amber-800 bg-white hover:bg-amber-50 font-bold gap-1"
                      >
                        <Lock className="h-3 w-3" /> Lock Submit ({selectedAttemptIds.length})
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={bulkUpdating}
                        onClick={() => setSelectedAttemptIds([])}
                        className="h-7 px-2 text-[11px] text-slate-500"
                      >
                        Clear
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {codingClassroomOverride ? (
                <ClassroomOverrideBanner assignment={codingClassroomOverride} />
              ) : (
                <LiveProctorGridPanel
                  snapshots={proctorMonitor.snapshotsList}
                  wsConnected={proctorMonitor.wsConnected}
                  onInspectLive={proctorMonitor.openLiveFeed}
                  title="Live Coding LeetCode Screen & Camera Snapshots"
                />
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="pl-4 pr-2 py-3 w-9">
                        <input
                          type="checkbox"
                          checked={allActiveSelected}
                          disabled={activeAttemptIds.length === 0}
                          onChange={toggleSelectAllActive}
                          aria-label="Select all active students"
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-3 font-bold">Student</th>
                      <th className="px-4 py-3 font-bold">Live Status</th>
                      <th className="px-4 py-3 font-bold">Current Question</th>
                      <th className="px-4 py-3 font-bold">Time Left</th>
                      <th className="px-4 py-3 font-bold">Progress / Score</th>
                      <th className="px-4 py-3 font-bold">Submit Access</th>
                      <th className="px-4 py-3 font-bold">Security Events</th>
                      <th className="px-4 py-3 font-bold text-right">Proctor Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot?.candidates.map((c, idx) => {
                      const canSelect = c.status === "in_progress" && Boolean(c.attemptId);
                      const isChecked = Boolean(c.attemptId && selectedAttemptIds.includes(String(c.attemptId)));

                      return (
                        <tr
                          key={c.attemptId || c.candidateEmail || idx}
                          className={`hover:bg-slate-50/70 ${isChecked ? "bg-emerald-50/40" : ""}`}
                        >
                          <td className="pl-4 pr-2 py-3">
                            {canSelect ? (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectAttempt(String(c.attemptId))}
                                aria-label={`Select ${c.candidateName}`}
                                className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                              />
                            ) : (
                              <span className="text-slate-300 text-[10px]">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{c.candidateName}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {c.registerId ? `${c.registerId} • ` : ""}
                              {c.candidateEmail}
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            {c.liveState === "online_active" ? (
                              <Badge className="bg-emerald-100 text-emerald-800 text-[10px] gap-1">
                                <Wifi className="h-3 w-3" /> Attending Live
                              </Badge>
                            ) : c.liveState === "idle_or_offline" ? (
                              <Badge className="bg-amber-100 text-amber-800 text-[10px] gap-1">
                                <WifiOff className="h-3 w-3" /> Idle / Disconnected
                              </Badge>
                            ) : c.liveState === "submitted" ? (
                              <Badge className="bg-blue-100 text-blue-800 text-[10px] gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Submitted
                              </Badge>
                            ) : c.liveState === "terminated" ? (
                              <Badge className="bg-red-100 text-red-800 text-[10px] gap-1">
                                <Ban className="h-3 w-3" /> Terminated
                              </Badge>
                            ) : c.liveState === "expired" ? (
                              <Badge className="bg-slate-200 text-slate-700 text-[10px]">Expired</Badge>
                            ) : (
                              <Badge className="bg-slate-100 text-slate-500 text-[10px]">Not Started</Badge>
                            )}
                          </td>

                          <td className="px-4 py-3 text-slate-700 font-medium max-w-[200px] truncate">
                            {c.currentQuestionLabel}
                          </td>

                          <td className="px-4 py-3 font-mono font-bold text-slate-800">
                            {c.liveState === "online_active" || c.liveState === "idle_or_offline" ? (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-emerald-600" />
                                {formatDurationSeconds(c.remainingSeconds)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>

                          <td className="px-4 py-3 font-mono">
                            <span className="font-bold text-slate-900">
                              {c.questionsSolved}/{c.totalQuestions} AC
                            </span>
                            <span className="text-slate-400"> • </span>
                            <span className="text-indigo-700 font-bold">
                              {c.totalScore}/{c.maxScore}
                            </span>
                          </td>

                      <td className="px-4 py-3">
                        {c.status === "in_progress" ? (
                          c.submitUnlocked ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] gap-1">
                              <Unlock className="h-3 w-3" /> Submit Active
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-800 border border-amber-200 text-[10px] gap-1">
                              <Lock className="h-3 w-3" /> Locked (Pending Check)
                            </Badge>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            Tab: {c.tabSwitchCount}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            FS: {c.fullscreenExitCount}
                          </span>
                          {c.flaggedForReview && (
                            <Badge className="bg-amber-100 text-amber-800 text-[10px] gap-1">
                              <AlertTriangle className="h-3 w-3" /> Flag
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        {c.attemptId ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {c.flaggedForReview && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={actingId === c.attemptId}
                                onClick={() => handleProctorAction(c, "clear_flag")}
                                className="h-7 text-[10px] text-emerald-700 border-emerald-200"
                              >
                                Clear Flag
                              </Button>
                            )}
                            {c.status === "in_progress" && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    proctorMonitor.openLiveFeed({
                                      examCode: snapshot?.exam?.examCode || "",
                                      studentEmail: c.candidateEmail,
                                      studentName: c.candidateName,
                                    })
                                  }
                                  className="h-7 text-[10px] text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 font-bold gap-1"
                                  title="Open on-demand P2P live screen and camera stream"
                                >
                                  <Eye className="h-3 w-3" /> Live Feed
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setInspectingCandidate(c)}
                                  className="h-7 text-[10px] text-slate-700 border-slate-300 gap-1"
                                  title="Inspect student's live draft code before activating submit"
                                >
                                  <Code2 className="h-3 w-3 text-indigo-600" /> Check Code ({c.draftCount ?? 0})
                                </Button>
                                {!c.submitUnlocked ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={actingId === c.attemptId}
                                    onClick={() => handleProctorAction(c, "unlock_submit")}
                                    className="h-7 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1"
                                  >
                                    <Unlock className="h-3 w-3" /> Activate Submit
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={actingId === c.attemptId}
                                    onClick={() => handleProctorAction(c, "lock_submit")}
                                    className="h-7 text-[10px] text-amber-700 border-amber-300 gap-1"
                                  >
                                    <Lock className="h-3 w-3" /> Lock Submit
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={actingId === c.attemptId}
                                  onClick={() => handleProctorAction(c, "force_submit")}
                                  className="h-7 text-[10px] text-blue-700 border-blue-200 gap-1"
                                >
                                  <Send className="h-3 w-3" /> Force Submit
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={actingId === c.attemptId}
                                  onClick={() => handleProctorAction(c, "terminate")}
                                  className="h-7 text-[10px] bg-red-600 hover:bg-red-700 text-white font-bold gap-1"
                                >
                                  <Ban className="h-3 w-3" /> Terminate
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={actingId === c.attemptId}
                              onClick={() => handleProctorAction(c, "allow_reattempt")}
                              className="h-7 text-[10px] text-indigo-700 border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 font-bold gap-1"
                              title="Reset this student's attempt so they can take the coding exam again"
                            >
                              <RotateCcw className="h-3 w-3" /> Reattempt
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      </tr>
                    );
                  })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      {/* Student Draft Code Inspection Modal before Activating Submit */}
      {inspectingCandidate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Live Code Check: {inspectingCandidate.candidateName}
                </h3>
                <p className="text-[11px] font-mono text-slate-500">
                  {inspectingCandidate.registerId ? `${inspectingCandidate.registerId} • ` : ""}
                  {inspectingCandidate.candidateEmail}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!inspectingCandidate.submitUnlocked ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={actingId === inspectingCandidate.attemptId}
                    onClick={() => handleProctorAction(inspectingCandidate, "unlock_submit")}
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5"
                  >
                    <Unlock className="h-3.5 w-3.5" /> Activate Submit Button
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={actingId === inspectingCandidate.attemptId}
                    onClick={() => handleProctorAction(inspectingCandidate, "lock_submit")}
                    className="h-8 text-xs text-amber-700 border-amber-300 font-bold gap-1.5"
                  >
                    <Lock className="h-3.5 w-3.5" /> Lock Submit Button
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectingCandidate(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {(!inspectingCandidate.drafts || inspectingCandidate.drafts.length === 0) ? (
                <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl">
                  This candidate has not saved or run any code yet.
                </div>
              ) : (
                inspectingCandidate.drafts.map((draft, dIdx) => (
                  <div key={draft.questionId || dIdx} className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between text-xs">
                      <span className="font-bold">{draft.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {draft.language.toUpperCase()}
                        {draft.updatedAt ? ` • Saved ${new Date(draft.updatedAt).toLocaleTimeString()}` : ""}
                      </span>
                    </div>
                    <pre className="p-4 bg-[#0d1117] text-emerald-200 text-xs font-mono overflow-x-auto max-h-[300px] whitespace-pre-wrap">
                      {draft.sourceCode?.trim() ? draft.sourceCode : "// (Empty editor — no code written yet)"}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      <LiveProctorViewerModal
        target={proctorMonitor.liveTarget}
        status={proctorMonitor.liveStatus}
        error={proctorMonitor.liveError}
        screenStream={proctorMonitor.liveScreenStream}
        cameraStream={proctorMonitor.liveCameraStream}
        fallbackSnapshot={
          proctorMonitor.liveTarget
            ? proctorMonitor.getSnapshot(
                proctorMonitor.liveTarget.examCode,
                proctorMonitor.liveTarget.studentEmail
              )
            : null
        }
        onClose={proctorMonitor.closeLiveFeed}
        onRetry={proctorMonitor.retryLiveFeed}
      />
    </div>
  );
};

export default CodingLiveMonitor;
