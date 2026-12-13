import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Mic,
  Clock,
  CheckCircle2,
  Play,
  Calendar,
  Award,
  Eye,
  Download,
  RefreshCw,
  BookOpen,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CardListSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { interviewApi } from "@/services/interviewApi";
import { InterviewReportPayload, StudentAssignedInterviewCard } from "@/types/interview";
import { InterviewDetailedReportView } from "./InterviewDetailedReportView";

export const StudentInterviewDashboardTab: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [assigned, setAssigned] = useState<StudentAssignedInterviewCard[]>([]);
  const [reports, setReports] = useState<InterviewReportPayload[]>([]);
  const [selectedReport, setSelectedReport] = useState<InterviewReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ivRes, repRes] = await Promise.all([
        interviewApi.listCandidateInterviews(),
        interviewApi.listCandidateReports(),
      ]);
      setAssigned(ivRes.interviews || []);
      setReports(repRes.reports || []);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Unable to load assigned AI Voice Interviews.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const statusPill = (iv: StudentAssignedInterviewCard) => {
    if (iv.completionStatus === "in_progress") {
      return <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px] font-bold">In Progress</Badge>;
    }
    if (iv.completionStatus === "completed") {
      return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold">Completed</Badge>;
    }
    return <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px] font-bold">Not Started</Badge>;
  };

  const availabilityText = (iv: StudentAssignedInterviewCard) => {
    if (iv.availabilityStatus === "upcoming" && iv.availableFrom) {
      return `Opens ${new Date(iv.availableFrom).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`;
    }
    if (iv.availabilityStatus === "expired" && iv.deadline) {
      return `Closed ${new Date(iv.deadline).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`;
    }
    if (iv.deadline) {
      return `Open until ${new Date(iv.deadline).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`;
    }
    return "Available Now";
  };

  return (
    <div className="space-y-6 text-left">
      {/* Assigned Interviews Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Assigned AI Voice Interviews (Saru)</h2>
              <p className="text-xs text-slate-500">
                Launch scheduled technical interviews with Saru or join an active interview from your assigned queue.
              </p>
            </div>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={loadData}
            disabled={loading}
            className="h-9 text-xs font-bold gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}

        {loading ? (
          <CardListSkeleton count={3} />
        ) : assigned.length === 0 ? (
          <div className="text-center py-12 bg-slate-50/70 rounded-xl border border-slate-200/70 space-y-2 text-xs text-slate-500">
            <Mic className="h-8 w-8 mx-auto text-slate-300" />
            <div className="font-bold text-slate-700">No AI Voice Interviews assigned yet</div>
            <p>Use Join Assessment Drive above if your examiner shared an interview access code.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assigned.map((iv) => {
              const attemptsExhausted =
                iv.completionStatus !== "in_progress" && iv.attemptsUsed >= (iv.allowedAttempts || 1);
              const disabledLaunch =
                iv.availabilityStatus !== "available" || attemptsExhausted;

              return (
                <div
                  key={iv._id}
                  className="p-5 rounded-xl border border-slate-200 hover:border-indigo-300 transition-all bg-white flex flex-col justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{iv.title}</h3>
                        <span className="font-mono text-[10px] text-slate-400">Code: {iv.interviewCode}</span>
                      </div>
                      {statusPill(iv)}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                        {iv.category}
                      </Badge>
                      <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px]">
                        {iv.difficultyLevel}
                      </Badge>
                      <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">
                        {iv.allowedLanguage}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" /> {iv.totalDurationMinutes} min
                      </div>
                      <div className="flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5 text-slate-400" /> {iv.numberOfQuestions} Qs
                      </div>
                      <div className="font-semibold text-slate-700">
                        Attempts: {iv.attemptsUsed}/{iv.allowedAttempts}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>{availabilityText(iv)}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    {iv.latestReport ? (
                      <div className="text-[11px] font-bold text-emerald-700">
                        Last Score: {iv.latestReport.maxScore === 100 ? `${iv.latestReport.totalScore}/100` : `${Number(iv.latestReport.percentage || 0).toFixed(1)}/100`} ({iv.latestReport.percentage}%)
                      </div>
                    ) : iv.completionStatus === "completed" ? (
                      <span className="text-[11px] font-semibold text-amber-700">
                        Submitted • Pending Release
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Total Marks: {iv.totalMarks}</span>
                    )}

                    <Button
                      size="sm"
                      disabled={disabledLaunch}
                      onClick={() => navigate(`/interview/${iv._id}`)}
                      className="h-8 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {iv.completionStatus === "in_progress"
                        ? "Resume Interview"
                        : attemptsExhausted
                          ? "Completed"
                          : "Open Instructions"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Previous Interview Results Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Previous AI Voice Interview Results</h3>
          <p className="text-xs text-slate-400">
            Completed interview scorecards, concept evaluations, and constructive improvement feedback.
          </p>
        </div>

        {loading ? (
          <TableSkeleton rows={3} cols={5} />
        ) : reports.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            No completed interview scorecards recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-slate-700 text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400">
                  <th className="px-5 py-3">Interview</th>
                  <th className="px-5 py-3 text-center">Score</th>
                  <th className="px-5 py-3 text-center">Questions Answered</th>
                  <th className="px-5 py-3 text-center">Recommendation</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((rep) => {
                  const released = rep.isReleasedToCandidate !== false;
                  return (
                    <tr key={rep._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{rep.interviewTitle || "AI Technical Interview"}</div>
                        <div className="text-[10px] text-slate-400">
                          {rep.category || "Technical"} • {new Date(rep.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-center font-black text-slate-900">
                        {!released ? (
                          <span className="text-xs font-semibold text-amber-700">Pending Release</span>
                        ) : rep.maxScore === 100 ? (
                          `${rep.totalScore} / 100 (${rep.percentage}%)`
                        ) : (
                          `${Number(rep.percentage || 0).toFixed(1)} / 100 (${rep.totalScore}/${rep.maxScore})`
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-center font-semibold">
                        {rep.questionsAnswered} / {rep.questionsTotal}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <Badge
                          className={`text-[10px] font-bold ${
                            !released
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : rep.passed
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                          }`}
                        >
                          {!released ? "Pending Examiner" : rep.recommendation}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {released ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedReport(rep)}
                              className="h-8 px-3 text-xs font-bold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 gap-1"
                            >
                              <Eye className="h-3.5 w-3.5" /> View Report
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => interviewApi.downloadCandidateReportPdf(rep.sessionId)}
                              className="h-8 px-2.5 text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-100 gap-1"
                              title="Download PDF Report"
                            >
                              <Download className="h-3.5 w-3.5" /> PDF
                            </Button>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                            <Clock className="h-3.5 w-3.5" /> Awaiting Score Release
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Report Detail Modal */}
      <Dialog open={!!selectedReport} onOpenChange={(v) => !v && setSelectedReport(null)}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto bg-slate-50">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 text-base font-bold text-slate-900 pr-6">
              <span>{selectedReport?.interviewTitle || "Interview Evaluation Scorecard"}</span>
              {selectedReport && (
                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs">
                  {selectedReport.maxScore === 100
                    ? `${selectedReport.totalScore} / 100 (${selectedReport.percentage}%)`
                    : `${Number(selectedReport.percentage || 0).toFixed(1)} / 100 (Raw: ${selectedReport.totalScore}/${selectedReport.maxScore})`}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedReport && (
            <InterviewDetailedReportView
              report={selectedReport}
              onDownloadPdf={(sessionId) => interviewApi.downloadCandidateReportPdf(sessionId)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
