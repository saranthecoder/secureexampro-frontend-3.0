import React, { useCallback, useEffect, useState } from "react";
import {
  Shield,
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Clock,
  Monitor,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi } from "@/services/codingApi";
import { CodingSecurityDashboardPayload, CodingViolationRecord } from "@/types/coding";
import Swal from "sweetalert2";

interface CodingSecurityDashboardModalProps {
  open: boolean;
  examId: string;
  onClose: () => void;
}

const REVIEW_BADGES: Record<string, { label: string; className: string }> = {
  pending_review: { label: "Pending Review", className: "bg-amber-100 text-amber-800" },
  acknowledged: { label: "Acknowledged", className: "bg-blue-100 text-blue-800" },
  cleared: { label: "Cleared (Accidental)", className: "bg-emerald-100 text-emerald-800" },
  confirmed_violation: { label: "Policy Breach", className: "bg-red-100 text-red-800" },
};

export const CodingSecurityDashboardModal: React.FC<CodingSecurityDashboardModalProps> = ({
  open,
  examId,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CodingSecurityDashboardPayload | null>(null);
  const [tab, setTab] = useState<"candidates" | "events">("candidates");
  const [filterEmail, setFilterEmail] = useState<string>("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!examId || !open) return;
    setLoading(true);
    try {
      const res = await codingApi.getExamSecurityDashboard(examId);
      setData(res);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to load security dashboard.", "error");
    } finally {
      setLoading(false);
    }
  }, [examId, open]);

  useEffect(() => {
    if (open && examId) {
      loadDashboard();
    }
  }, [open, examId, loadDashboard]);

  if (!open) return null;

  const handleReviewEvent = async (
    ev: CodingViolationRecord,
    reviewStatus: "acknowledged" | "cleared" | "confirmed_violation"
  ) => {
    setUpdatingId(ev._id);
    try {
      await codingApi.reviewSecurityViolation(ev._id, { reviewStatus });
      await loadDashboard();
    } catch (err: any) {
      Swal.fire("Update Failed", err?.response?.data?.message || "Unable to update review status.", "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredEvents = (data?.events || []).filter((ev) =>
    filterEmail ? ev.candidateEmail.toLowerCase() === filterEmail.toLowerCase() : true
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden text-left">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
              <Shield className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight">
                Examination Security &amp; Audit Dashboard
              </h3>
              <p className="text-[11px] text-slate-400">
                {data?.exam ? `[${data.exam.examCode}] ${data.exam.title}` : "Loading security telemetry..."} •
                Timestamps &amp; evidence are preserved neutrally for administrator review.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={loadDashboard}
              disabled={loading}
              className="h-8 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 text-xs gap-1"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50">
          {loading && !data ? (
            <div className="space-y-4">
              <KpiGridSkeleton count={5} colsClass="grid-cols-2 md:grid-cols-5" />
              <TableSkeleton rows={5} cols={5} />
            </div>
          ) : (
            <>
              {/* Summary Strip */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Total Attempts</div>
                  <div className="text-xl font-black text-slate-900 mt-0.5">{data?.summary.totalAttempts ?? 0}</div>
                </div>
                <div className="bg-white border border-amber-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-amber-600">Flagged for Review</div>
                  <div className="text-xl font-black text-amber-700 mt-0.5">{data?.summary.flaggedCount ?? 0}</div>
                </div>
                <div className="bg-white border border-red-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-red-600">Locked / Disabled</div>
                  <div className="text-xl font-black text-red-700 mt-0.5">{data?.summary.terminatedCount ?? 0}</div>
                </div>
                <div className="bg-white border border-indigo-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-indigo-600">Pending Events</div>
                  <div className="text-xl font-black text-indigo-700 mt-0.5">{data?.summary.pendingReviewEvents ?? 0}</div>
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-600">Kiosk / SEB Sessions</div>
                  <div className="text-xl font-black text-emerald-700 mt-0.5">{data?.summary.kioskCount ?? 0}</div>
                </div>
              </div>

              {/* Navigation Tabs + Candidate Filter */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={tab === "candidates" ? "default" : "outline"}
                    onClick={() => setTab("candidates")}
                    className="h-8 text-xs font-bold gap-1.5"
                  >
                    <UserCheck className="h-3.5 w-3.5" /> Candidates ({data?.candidates.length ?? 0})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={tab === "events" ? "default" : "outline"}
                    onClick={() => setTab("events")}
                    className="h-8 text-xs font-bold gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5" /> Event Timeline ({filteredEvents.length})
                  </Button>
                </div>

                {filterEmail && (
                  <div className="flex items-center gap-2 text-xs">
                    <Badge className="bg-indigo-100 text-indigo-800">Filtered: {filterEmail}</Badge>
                    <button
                      type="button"
                      onClick={() => setFilterEmail("")}
                      className="text-slate-500 hover:text-slate-800 underline text-[11px]"
                    >
                      Clear filter
                    </button>
                  </div>
                )}
              </div>

              {tab === "candidates" ? (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {data?.candidates.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-400">
                      No candidates have started this coding examination yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-bold">Candidate</th>
                            <th className="px-4 py-3 font-bold">Environment</th>
                            <th className="px-4 py-3 font-bold">Tab / Blur</th>
                            <th className="px-4 py-3 font-bold">Fullscreen Exits</th>
                            <th className="px-4 py-3 font-bold">Clipboard / Keys</th>
                            <th className="px-4 py-3 font-bold">Review Status</th>
                            <th className="px-4 py-3 font-bold text-right">Evidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data?.candidates.map((cand) => (
                            <tr key={cand._id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <div className="font-bold text-slate-900">{cand.candidateName || "Candidate"}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {cand.registerId ? `${cand.registerId} • ` : ""}
                                  {cand.candidateEmail}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <Badge
                                  className={
                                    cand.environmentInfo?.isKioskBrowser
                                      ? "bg-emerald-100 text-emerald-800 text-[10px] gap-1"
                                      : "bg-slate-100 text-slate-700 text-[10px] gap-1"
                                  }
                                >
                                  <Monitor className="h-3 w-3" />
                                  {cand.environmentInfo?.kioskType || "Standard Browser"}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 font-mono font-bold text-slate-700">
                                {cand.tabSwitchCount ?? 0}
                              </td>
                              <td className="px-4 py-3 font-mono font-bold text-slate-700">
                                {cand.fullscreenExitCount ?? 0}
                              </td>
                              <td className="px-4 py-3 font-mono font-bold text-slate-700">
                                {(cand.clipboardViolationCount ?? 0) + (cand.shortcutViolationCount ?? 0)}
                              </td>
                              <td className="px-4 py-3">
                                {cand.isTerminated || cand.attemptsDisabled ? (
                                  <Badge className="bg-red-100 text-red-800 text-[10px]">
                                    Locked ({cand.status})
                                  </Badge>
                                ) : cand.flaggedForReview ? (
                                  <Badge className="bg-amber-100 text-amber-800 text-[10px] gap-1">
                                    <AlertTriangle className="h-3 w-3" /> Needs Review ({cand.violationCount})
                                  </Badge>
                                ) : (
                                  <Badge className="bg-emerald-100 text-emerald-800 text-[10px] gap-1">
                                    <CheckCircle2 className="h-3 w-3" /> Normal ({cand.violationCount})
                                  </Badge>
                                )}
                                {cand.flagReason && (
                                  <div className="text-[10px] text-slate-500 mt-1 max-w-xs">{cand.flagReason}</div>
                                )}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setFilterEmail(cand.candidateEmail);
                                    setTab("events");
                                  }}
                                  className="h-7 text-[11px] gap-1"
                                >
                                  <Eye className="h-3 w-3" /> Inspect Events
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredEvents.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">
                      No security events recorded matching the current filter.
                    </div>
                  ) : (
                    filteredEvents.map((ev) => {
                      const badge = REVIEW_BADGES[ev.reviewStatus] || REVIEW_BADGES.pending_review;
                      return (
                        <div
                          key={ev._id}
                          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className="bg-slate-900 text-white font-mono text-[10px]">
                                {ev.violationType}
                              </Badge>
                              <Badge className={`text-[10px] ${badge.className}`}>{badge.label}</Badge>
                              <span className="text-[11px] font-bold text-slate-800">{ev.candidateEmail}</span>
                              <span className="text-[11px] font-mono text-slate-400">
                                {new Date(ev.occurredAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-slate-700">{ev.details || "Security telemetry event logged."}</p>
                            {ev.environment && (ev.environment.kioskType || ev.environment.visibilityState) && (
                              <div className="text-[10px] font-mono text-slate-400">
                                Env: {ev.environment.kioskType || "Browser"} • Fullscreen:{" "}
                                {String(ev.environment.isFullscreen ?? "n/a")} • Visibility:{" "}
                                {ev.environment.visibilityState || "n/a"}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={updatingId === ev._id || ev.reviewStatus === "cleared"}
                              onClick={() => handleReviewEvent(ev, "cleared")}
                              className="h-7 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                            >
                              Mark Accidental
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={updatingId === ev._id || ev.reviewStatus === "acknowledged"}
                              onClick={() => handleReviewEvent(ev, "acknowledged")}
                              className="h-7 text-[11px] text-blue-700 border-blue-200 hover:bg-blue-50"
                            >
                              Acknowledge
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={updatingId === ev._id || ev.reviewStatus === "confirmed_violation"}
                              onClick={() => handleReviewEvent(ev, "confirmed_violation")}
                              className="h-7 text-[11px] text-red-700 border-red-200 hover:bg-red-50"
                            >
                              Confirm Breach
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default CodingSecurityDashboardModal;
