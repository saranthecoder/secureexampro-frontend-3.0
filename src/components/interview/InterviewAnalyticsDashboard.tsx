import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Ban,
  BarChart3,
  Download,
  Eye,
  FileSpreadsheet,
  FolderArchive,
  GitCompare,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { isCodingTokenValid, getCodingToken } from "@/services/codingApi";
import { interviewApi } from "@/services/interviewApi";
import {
  InterviewAdminDetailedReportPayload,
  InterviewAnalyticsOverviewPayload,
  InterviewCandidateComparisonPayload,
} from "@/types/interview";
import { InterviewDetailedReportView } from "./InterviewDetailedReportView";
import { useAdminProctorMonitor } from "@/hooks/useAdminProctorMonitor";
import { LiveProctorGridPanel } from "@/components/proctor/LiveProctorGridPanel";
import { LiveProctorViewerModal } from "@/components/proctor/LiveProctorViewerModal";
import Swal from "sweetalert2";

type AnalyticsSubTab = "overview" | "candidates" | "topics" | "compare";

export const InterviewAnalyticsDashboard: React.FC = () => {
  const [hasToken, setHasToken] = useState(() => isCodingTokenValid(getCodingToken()));
  const [resolvingSession, setResolvingSession] = useState(true);

  const [subTab, setSubTabState] = useState<AnalyticsSubTab>(() => {
    const saved =
      typeof window !== "undefined" ? sessionStorage.getItem("sep_interview_analytics_tab") : null;
    return saved === "overview" || saved === "candidates" || saved === "topics" || saved === "compare"
      ? saved
      : "overview";
  });
  const setSubTab = useCallback((next: AnalyticsSubTab) => {
    setSubTabState(next);
    try {
      sessionStorage.setItem("sep_interview_analytics_tab", next);
    } catch {}
  }, []);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const [overview, setOverview] = useState<InterviewAnalyticsOverviewPayload | null>(null);
  const [comparison, setComparison] = useState<InterviewCandidateComparisonPayload | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Filters
  const [templateId, setTemplateId] = useState("");
  const [category, setCategory] = useState("ALL");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const proctorMonitor = useAdminProctorMonitor("__ALL__", subTab === "overview");
  const interviewSnapshots = useMemo(
    () => proctorMonitor.snapshotsList.filter((s) => s.examType === "interview"),
    [proctorMonitor.snapshotsList]
  );

  // Admin Detailed Inspector Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailData, setDetailData] = useState<InterviewAdminDetailedReportPayload | null>(null);
  const [audioPlayingId, setAudioPlayingId] = useState<string | null>(null);
  const [terminatingSessionId, setTerminatingSessionId] = useState<string | null>(null);
  const [resettingSessionId, setResettingSessionId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    let active = true;
    setResolvingSession(true);
    interviewApi.ensureAdminSession().then((ok) => {
      if (!active) return;
      setHasToken(Boolean(ok || isCodingTokenValid(getCodingToken())));
      setResolvingSession(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!getCodingToken()) return;
    setLoading(true);
    try {
      const res = await interviewApi.getAdminAnalyticsOverview({
        templateId: templateId || undefined,
        category: category !== "ALL" ? category : undefined,
        status: status !== "all" ? status : undefined,
        search: search.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setOverview(res);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        const refreshed = await interviewApi.ensureAdminSession(true);
        if (refreshed) {
          try {
            const res = await interviewApi.getAdminAnalyticsOverview({
              templateId: templateId || undefined,
              category: category !== "ALL" ? category : undefined,
              status: status !== "all" ? status : undefined,
              search: search.trim() || undefined,
              dateFrom: dateFrom || undefined,
              dateTo: dateTo || undefined,
            });
            setOverview(res);
            setHasToken(true);
            return;
          } catch {}
        }
        setHasToken(false);
      } else {
        console.error("Failed to load interview analytics:", err);
      }
    } finally {
      setLoading(false);
    }
  }, [templateId, category, status, search, dateFrom, dateTo]);

  useEffect(() => {
    if (hasToken) loadOverview();
  }, [hasToken, loadOverview]);

  const loadComparison = useCallback(async () => {
    if (!getCodingToken()) return;
    setLoadingCompare(true);
    try {
      const res = await interviewApi.compareCandidates({
        templateId: templateId || undefined,
        category: category !== "ALL" ? category : undefined,
        sessionIds: selectedSessionIds.length > 0 ? selectedSessionIds.join(",") : undefined,
      });
      setComparison(res);
    } catch (err: any) {
      Swal.fire("Comparison Error", err?.response?.data?.message || "Unable to load comparison matrix.", "error");
    } finally {
      setLoadingCompare(false);
    }
  }, [templateId, category, selectedSessionIds]);

  useEffect(() => {
    if (hasToken && subTab === "compare") {
      loadComparison();
    }
  }, [hasToken, subTab, loadComparison]);

  const handleExport = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      await interviewApi.downloadAnalyticsExport(
        {
          templateId: templateId || undefined,
          category: category !== "ALL" ? category : undefined,
          status: status !== "all" ? status : undefined,
          search: search.trim() || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        },
        format
      );
    } catch (err: any) {
      Swal.fire("Export Error", err?.response?.data?.message || "Unable to export analytics.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleOpenAdminReport = async (sessionId: string) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailData(null);
    try {
      const res = await interviewApi.getDetailedAdminReport(sessionId);
      setDetailData(res);
    } catch (err: any) {
      Swal.fire("Report Error", err?.response?.data?.message || "Unable to load detailed report.", "error");
      setDetailOpen(false);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleOverrideScore = async (evaluationId: string, currentMax: number, currentMarks: number) => {
    const res = await Swal.fire({
      title: "Calibrate Question Score",
      input: "number",
      inputValue: currentMarks,
      inputAttributes: {
        min: "0",
        max: String(currentMax),
        step: "0.5",
      },
      text: `Enter calibrated score between 0 and ${currentMax}:`,
      showCancelButton: true,
      confirmButtonText: "Save Score Calibration",
    });
    if (!res.isConfirmed) return;
    const numeric = Number(res.value);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > currentMax) {
      Swal.fire("Invalid Marks", `Enter a value between 0 and ${currentMax}.`, "warning");
      return;
    }
    try {
      await interviewApi.overrideEvaluationScore(evaluationId, {
        awardedMarks: numeric,
        reason: "Admin score calibration",
      });
      if (detailData) {
        const refreshed = await interviewApi.getDetailedAdminReport(detailData.report.sessionId);
        setDetailData(refreshed);
      }
      await loadOverview();
    } catch (err: any) {
      Swal.fire("Override Failed", err?.response?.data?.message || "Unable to save calibrated marks.", "error");
    }
  };

  const handlePlayRetainedAudio = async (responseId: string) => {
    setAudioPlayingId(responseId);
    try {
      const blob = await interviewApi.fetchAdminResponseAudioBlob(responseId);
      const url = window.URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => {
        setAudioPlayingId(null);
        window.URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        setAudioPlayingId(null);
        window.URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err: any) {
      setAudioPlayingId(null);
      Swal.fire("Audio Unavailable", err?.response?.data?.message || "No retained recording available.", "info");
    }
  };

  const handleTerminateActiveSession = async (sessionId: string, candidateLabel: string) => {
    const confirm = await Swal.fire({
      title: "Terminate Active Interview?",
      text: `Terminate the ongoing AI Voice Interview session for ${candidateLabel}? Their submitted responses so far will be saved and locked immediately.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Terminate Session",
    });
    if (!confirm.isConfirmed) return;

    setTerminatingSessionId(sessionId);
    try {
      await interviewApi.terminateSession(sessionId, "Terminated by administrator from Analysis & Monitor");
      await loadOverview();
      Swal.fire("Session Terminated", `${candidateLabel}'s AI interview has been terminated.`, "success");
    } catch (err: any) {
      Swal.fire("Terminate Failed", err?.response?.data?.message || "Unable to terminate session.", "error");
    } finally {
      setTerminatingSessionId(null);
    }
  };

  const handleGrantReattempt = async (
    sessionId: string,
    candidateLabel: string,
    interviewTitle: string
  ) => {
    const confirm = await Swal.fire({
      title: "Allow Re-Attempt?",
      text: `Clear ${candidateLabel}'s previous attempt for "${interviewTitle}" so they can retake this AI Voice Interview from scratch?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#d97706",
      confirmButtonText: "Yes, Allow Re-Attempt",
    });
    if (!confirm.isConfirmed) return;

    setResettingSessionId(sessionId);
    try {
      await interviewApi.resetCandidateAttempt(sessionId);
      setSelectedSessionIds((prev) => prev.filter((id) => id !== sessionId));
      await loadOverview();
      Swal.fire(
        "Re-Attempt Enabled",
        `${candidateLabel} can now retake "${interviewTitle}".`,
        "success"
      );
    } catch (err: any) {
      Swal.fire(
        "Re-Attempt Failed",
        err?.response?.data?.message || "Unable to reset candidate attempt.",
        "error"
      );
    } finally {
      setResettingSessionId(null);
    }
  };

  const handleDownloadAllZip = async () => {
    const reportIds = (overview?.candidateReports || [])
      .map((r) => String(r.sessionId || "").trim())
      .filter(Boolean);
    if (reportIds.length === 0) {
      Swal.fire("No Reports", "No completed interview reports available to download.", "info");
      return;
    }
    setDownloadingZip(true);
    try {
      await interviewApi.downloadAllReportsZip(reportIds);
      Swal.fire({
        title: "ZIP Downloaded",
        text: `Downloaded ${reportIds.length} interview report PDF${reportIds.length === 1 ? "" : "s"} in a ZIP archive.`,
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire(
        "ZIP Download Failed",
        err?.response?.data?.message || "Unable to build ZIP file of interview reports.",
        "error"
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const toggleCompareSelection = (sessionId: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [...prev, sessionId]
    );
  };

  if (resolvingSession) {
    return (
      <div className="space-y-3">
        <KpiGridSkeleton count={4} compact />
        <TableSkeleton rows={4} cols={5} />
      </div>
    );
  }

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto mt-10 border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            Admin Session Expired
          </CardTitle>
          <CardDescription className="text-xs">
            Your authorization token has expired. Click below to reconnect your Admin session.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button
            type="button"
            onClick={async () => {
              setResolvingSession(true);
              const ok = await interviewApi.ensureAdminSession(true);
              setHasToken(ok);
              setResolvingSession(false);
              if (!ok) window.location.href = "/coreadmin-login";
            }}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold"
          >
            Reconnect Session
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              window.location.href = "/coreadmin-login";
            }}
            className="text-xs font-bold"
          >
            Go to Login
          </Button>
        </CardContent>
      </Card>
    );
  }

  const s = overview?.summary;

  return (
    <div className="space-y-3.5 text-left">
      {/* Compact Header Strip */}
      <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold tracking-tight truncate">Interview Performance Reports &amp; Candidate Comparison</h2>
            <p className="text-[11px] text-slate-300 truncate hidden sm:block">
              Live sessions, rubric analytics, candidate comparison &amp; CSV/Excel/PDF exports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={loadOverview}
            disabled={loading}
            className="bg-white/10 hover:bg-white/20 border-white/20 text-white text-xs font-bold h-8 px-2.5"
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => handleExport("csv")}
            disabled={exporting !== null}
            className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <Download className="h-3 w-3" /> {exporting === "csv" ? "..." : "CSV"}
          </Button>
          <Button
            size="sm"
            onClick={() => handleExport("xlsx")}
            disabled={exporting !== null}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <FileSpreadsheet className="h-3 w-3" /> {exporting === "xlsx" ? "..." : "Excel (.xlsx)"}
          </Button>
          <Button
            size="sm"
            onClick={handleDownloadAllZip}
            disabled={downloadingZip || (overview?.candidateReports?.length || 0) === 0}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-8 px-2.5 gap-1"
            title="Download all completed candidate PDF reports inside a single ZIP file"
          >
            {downloadingZip ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <FolderArchive className="h-3 w-3" />
            )}
            {downloadingZip ? "Zipping..." : "All PDFs (.zip)"}
          </Button>
        </div>
      </div>

      {/* Slim KPI Strip */}
      {loading && !overview ? (
        <KpiGridSkeleton count={6} compact />
      ) : (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Conducted</span>
            <span className="text-base font-black text-slate-900">{s?.totalInterviewsConducted ?? 0}</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-emerald-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-emerald-600 uppercase">Done</span>
            <span className="text-base font-black text-emerald-600">{s?.completedInterviews ?? 0}</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-amber-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-amber-600 uppercase">Live</span>
            <span className="text-base font-black text-amber-600">{s?.pendingInterviews ?? 0}</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-indigo-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-indigo-600 uppercase">Avg</span>
            <span className="text-base font-black text-indigo-600">{s?.averageScorePercentage ?? 0}%</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">High</span>
            <span className="text-base font-black text-emerald-700">{s?.highestScorePercentage ?? 0}%</span>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase">Low</span>
            <span className="text-base font-black text-rose-600">{s?.lowestScorePercentage ?? 0}%</span>
          </div>
        </div>
      )}

      {/* Compact Sub-Tab Navigation & Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-sm overflow-x-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
          <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
            {(
              [
                ["overview", "Dashboard & Charts"],
                ["candidates", `Candidate Reports (${overview?.candidateReports.length ?? 0})`],
                ["topics", `Topic & Question Analytics (${overview?.topicPerformance.length ?? 0})`],
                ["compare", `Compare Candidates (${selectedSessionIds.length || "All"})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                  subTab === id ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {(templateId || category !== "ALL" || status !== "all" || search || dateFrom || dateTo || selectedSessionIds.length > 0) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTemplateId("");
                setCategory("ALL");
                setStatus("all");
                setSearch("");
                setDateFrom("");
                setDateTo("");
                setSelectedSessionIds([]);
              }}
              className="h-8 text-xs font-bold text-indigo-600 whitespace-nowrap"
            >
              Clear Filters
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center">
          <div className="relative lg:col-span-4">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <Input
              placeholder="Search candidate, ID, or title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs w-full"
            />
          </div>

          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="lg:col-span-4 h-8 px-2.5 rounded-md border border-slate-200 text-xs font-semibold bg-white w-full truncate"
          >
            <option value="">All Interview Templates</option>
            {(overview?.templates || []).map((t) => (
              <option key={t._id} value={t._id}>
                [{t.interviewCode}] {t.title}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="lg:col-span-2 h-8 px-2.5 rounded-md border border-slate-200 text-xs font-semibold bg-white w-full truncate"
          >
            <option value="ALL">All Categories</option>
            {(overview?.categories || []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="lg:col-span-2 h-8 px-2.5 rounded-md border border-slate-200 text-xs font-semibold bg-white w-full"
          >
            <option value="all">All Results</option>
            <option value="passed">Passed Only</option>
            <option value="needs_improvement">Needs Improvement</option>
            <option value="unreleased">Hidden</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-[11px] uppercase tracking-wider text-slate-400">Date Window:</span>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="From Date"
            className="h-8 text-xs w-36"
          />
          <span>to</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="To Date"
            className="h-8 text-xs w-36"
          />
        </div>

        {/* TAB 1: OVERVIEW */}
        {subTab === "overview" && (
          <div className="space-y-6 pt-2">
            {/* Live / Active Interview Sessions with Terminate Control */}
            <div className="p-4 rounded-xl border border-rose-200/80 bg-rose-50/30 space-y-3">
              <LiveProctorGridPanel
                snapshots={interviewSnapshots}
                wsConnected={proctorMonitor.wsConnected}
                onInspectLive={proctorMonitor.openLiveFeed}
                title="Live AI Interview Screen & Camera Snapshots"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-xs font-bold uppercase text-slate-800">
                    Active AI Voice Interview Candidates ({overview?.activeSessions?.length ?? 0})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Admins can terminate any candidate currently attending an interview.
                </span>
              </div>

              {overview?.activeSessions && overview.activeSessions.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-xs text-left text-slate-700">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                        <th className="px-4 py-2.5">Candidate</th>
                        <th className="px-4 py-2.5">Interview</th>
                        <th className="px-4 py-2.5 text-center">Progress</th>
                        <th className="px-4 py-2.5 text-center">State</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.activeSessions.map((act) => (
                        <tr key={act.sessionId} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <div className="font-bold text-slate-900">{act.candidateName}</div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {act.registerId ? `${act.registerId} • ` : ""}
                              {act.candidateEmail}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-800">{act.interviewTitle}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{act.interviewCode}</div>
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono">
                            Q{act.currentQuestionNumber}/{act.totalQuestions}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                              {act.status.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  proctorMonitor.openLiveFeed({
                                    examCode: act.interviewCode,
                                    studentEmail: act.candidateEmail,
                                    studentName: act.candidateName,
                                  })
                                }
                                className="h-7 px-2.5 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-bold gap-1"
                              >
                                <Eye className="h-3 w-3" /> Live Feed
                              </Button>
                              <Button
                                size="sm"
                                disabled={terminatingSessionId === act.sessionId}
                                onClick={() => handleTerminateActiveSession(act.sessionId, act.candidateName)}
                                className="h-7 px-3 bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold gap-1"
                              >
                                <Ban className="h-3 w-3" />
                                {terminatingSessionId === act.sessionId ? "Terminating..." : "Terminate"}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-xs text-slate-400 py-2">
                  No students currently writing an AI Voice Interview right now.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase text-slate-700">Topic-Wise Average Performance (%)</h3>
                  <p className="text-[11px] text-slate-400">Aggregated across completed candidate reports</p>
                </div>
                <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                  Pass Rate: {s?.passRatePercentage ?? 0}%
                </Badge>
              </div>
              {overview && overview.topicPerformance.length > 0 ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.topicPerformance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(val: number) => [`${val}%`, "Average Score"]} />
                      <Bar dataKey="averagePercentage" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  Complete interviews will populate topic performance charts here.
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase text-slate-700">Recent Completed Candidate Reports</h3>
                <p className="text-[11px] text-slate-400">Click Inspect to view answers, rubric breakdown &amp; audio</p>
              </div>
              {overview && overview.candidateReports.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {overview.candidateReports.slice(0, 8).map((r) => (
                    <div
                      key={r._id}
                      className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {r.candidateName || r.candidateEmail}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {r.interviewTitle} • {r.registerId || r.candidateEmail}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          className={`text-[10px] font-bold ${
                            r.passed
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-amber-100 text-amber-800 border-amber-200"
                          }`}
                        >
                          {r.maxScore === 100 ? `${r.totalScore}/100` : `${Number(r.percentage || 0).toFixed(1)}/100 (${r.totalScore}/${r.maxScore})`}
                        </Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenAdminReport(r.sessionId)}
                          className="h-7 px-2.5 text-[11px] font-bold"
                        >
                          Inspect
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  No matching completed interview reports found.
                </div>
              )}
            </div>
            </div>
          </div>
        )}

        {/* TAB 2: CANDIDATE REPORTS TABLE */}
        {subTab === "candidates" && (
          loading ? (
            <TableSkeleton rows={5} cols={7} />
          ) : !overview || overview.candidateReports.length === 0 ? (
            <div className="py-14 text-center text-xs text-slate-400">
              No completed candidate reports match your current filters.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left text-slate-700">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                    <th className="px-3 py-3 text-center">Compare</th>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Interview</th>
                    <th className="px-4 py-3 text-center">Score &amp; %</th>
                    <th className="px-4 py-3 text-center">Questions</th>
                    <th className="px-4 py-3 text-center">Outcome</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview.candidateReports.map((rep) => {
                    const checked = selectedSessionIds.includes(rep.sessionId);
                    return (
                      <tr key={rep._id} className="hover:bg-slate-50/80">
                        <td className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCompareSelection(rep.sessionId)}
                            className="h-4 w-4 accent-indigo-600 rounded cursor-pointer"
                            title="Select for comparison"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{rep.candidateName || "Candidate"}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {rep.registerId ? `${rep.registerId} • ` : ""}
                            {rep.candidateEmail}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{rep.interviewTitle}</div>
                          <div className="text-[10px] text-slate-400">
                            {rep.interviewCategory || rep.category} •{" "}
                            {new Date(rep.generatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center font-black text-slate-900">
                          {rep.maxScore === 100
                            ? `${rep.totalScore} / 100 (${rep.percentage}%)`
                            : `${Number(rep.percentage || 0).toFixed(1)} / 100 (Raw: ${rep.totalScore}/${rep.maxScore})`}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold">
                          {rep.questionsAnswered}/{rep.questionsTotal}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge
                            className={`text-[10px] font-bold ${
                              rep.passed
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                            }`}
                          >
                            {rep.recommendation}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenAdminReport(rep.sessionId)}
                              className="h-7 px-2.5 text-[11px] font-bold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 gap-1"
                            >
                              <Eye className="h-3 w-3" /> Details
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => interviewApi.downloadAdminReportPdf(rep.sessionId)}
                              className="h-7 px-2.5 text-[11px] font-bold gap-1"
                              title="Download PDF"
                            >
                              <Download className="h-3 w-3" /> PDF
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={resettingSessionId === rep.sessionId}
                              onClick={() =>
                                handleGrantReattempt(
                                  rep.sessionId,
                                  rep.candidateName || rep.candidateEmail,
                                  rep.interviewTitle || "AI Interview"
                                )
                              }
                              className="h-7 px-2.5 text-[11px] font-bold text-amber-700 border-amber-200 bg-amber-50 hover:bg-amber-100 gap-1"
                              title="Clear previous attempt and allow candidate to retake"
                            >
                              {resettingSessionId === rep.sessionId ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3 w-3" />
                              )}
                              Re-Attempt
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* TAB 3: TOPIC & QUESTION ANALYTICS */}
        {subTab === "topics" && (
          <div className="space-y-6">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs text-left text-slate-700">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                    <th className="px-4 py-3">Topic / Category</th>
                    <th className="px-4 py-3 text-center">Evaluations</th>
                    <th className="px-4 py-3 text-center">Total Score</th>
                    <th className="px-4 py-3 text-center">Average Score %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.topicPerformance || []).map((t) => (
                    <tr key={t.category}>
                      <td className="px-4 py-3 font-bold text-slate-900">{t.category}</td>
                      <td className="px-4 py-3 text-center">{t.attemptsCount}</td>
                      <td className="px-4 py-3 text-center font-mono">
                        {t.totalScore} / {t.maxScore}
                      </td>
                      <td className="px-4 py-3 text-center font-black text-indigo-700">{t.averagePercentage}%</td>
                    </tr>
                  ))}
                  {(!overview || overview.topicPerformance.length === 0) && (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                        No topic performance data recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase text-slate-600">Question-Wise Difficulty &amp; Review Breakdown</h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left text-slate-700">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                      <th className="px-4 py-3">Question</th>
                      <th className="px-4 py-3">Topic</th>
                      <th className="px-4 py-3 text-center">Attempts</th>
                      <th className="px-4 py-3 text-center">Avg Marks</th>
                      <th className="px-4 py-3 text-center">Avg %</th>
                      <th className="px-4 py-3 text-center">Human Review Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(overview?.questionAnalytics || []).map((q) => (
                      <tr key={q.questionId}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{q.title}</td>
                        <td className="px-4 py-3">{q.category}</td>
                        <td className="px-4 py-3 text-center">{q.attempts}</td>
                        <td className="px-4 py-3 text-center font-mono">
                          {q.averageMarks} / {q.maxMarks}
                        </td>
                        <td className="px-4 py-3 text-center font-black text-emerald-700">{q.averagePercentage}%</td>
                        <td className="px-4 py-3 text-center">
                          {q.needsReviewCount > 0 ? (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                              {q.needsReviewCount} Flagged
                            </Badge>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CANDIDATE COMPARISON MATRIX */}
        {subTab === "compare" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-indigo-900">
                <GitCompare className="h-4 w-4 text-indigo-600" />
                <span>
                  {templateId
                    ? "Comparing candidates evaluated under the selected interview template & consistent rubric."
                    : "Select a specific Interview Template above (or check specific candidates in Candidate Reports) for exact rubric-aligned comparison."}
                </span>
              </div>
              <Button size="sm" variant="outline" onClick={loadComparison} disabled={loadingCompare} className="h-8 text-xs">
                <RefreshCw className={`h-3 w-3 mr-1 ${loadingCompare ? "animate-spin" : ""}`} /> Refresh Matrix
              </Button>
            </div>

            {loadingCompare ? (
              <TableSkeleton rows={4} cols={7} />
            ) : !comparison || comparison.candidates.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No candidate reports found for comparison with the current filter.
              </div>
            ) : (
              <>
                {/* Comparison Chart */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white">
                  <div className="text-xs font-bold uppercase text-slate-600 mb-3">
                    Side-by-Side Overall vs Technical Score Comparison (%)
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={comparison.candidates.map((c) => ({
                          name: c.candidateName || c.registerId || c.candidateEmail,
                          overall: c.percentage,
                          technical: c.technicalScore,
                        }))}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Tooltip formatter={(val: number) => `${val}%`} />
                        <Bar dataKey="overall" name="Overall %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="technical" name="Technical %" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Comparison Matrix Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs text-left text-slate-700">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                        <th className="px-4 py-3">Candidate</th>
                        <th className="px-4 py-3">Interview &amp; Category</th>
                        <th className="px-4 py-3 text-center">Overall %</th>
                        <th className="px-4 py-3 text-center">Technical %</th>
                        <th className="px-4 py-3 text-center">Clarity %</th>
                        {comparison.questionsMeta.map((qm) => (
                          <th key={`${qm.order}-${qm.questionId}`} className="px-3 py-3 text-center" title={qm.title}>
                            Q{qm.order} ({qm.maxMarks})
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {comparison.candidates.map((cand) => (
                        <tr key={cand.sessionId} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{cand.candidateName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {cand.registerId || cand.candidateEmail}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold">{cand.interviewTitle}</div>
                            <div className="text-[10px] text-slate-400">{cand.interviewCategory}</div>
                          </td>
                          <td className="px-4 py-3 text-center font-black text-indigo-700">{cand.percentage}%</td>
                          <td className="px-4 py-3 text-center font-bold text-emerald-700">
                            {cand.technicalScore}%
                          </td>
                          <td className="px-4 py-3 text-center font-semibold">
                            {cand.performanceAnalysis.communicationClarity}%
                          </td>
                          {cand.questionScores.map((qs) => (
                            <td key={`${cand.sessionId}-q${qs.order}`} className="px-3 py-3 text-center font-mono">
                              {qs.awardedMarks !== null ? `${qs.awardedMarks}/${qs.maxMarks}` : "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Admin Detailed Candidate Report Inspector Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto bg-slate-50">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 text-base font-bold text-slate-900 pr-6">
              <span>Admin Detailed Candidate Report &amp; Evaluation Audit</span>
            </DialogTitle>
          </DialogHeader>

          {loadingDetail ? (
            <div className="py-12">
              <TableSkeleton rows={5} cols={4} />
            </div>
          ) : detailData ? (
            <div className="space-y-6">
              <InterviewDetailedReportView
                report={detailData.report}
                onDownloadPdf={(sid) => interviewApi.downloadAdminReportPdf(sid)}
              />

              {/* Admin Protected Audit: Calibration Overrides & Retained Audio Recordings */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 text-left">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase text-slate-700">
                      Protected Transcript, Audio Recordings &amp; Examiner Calibration
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Only authorized Admins/Examiners can inspect retained audio and override rubric scores.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {detailData.responses.map((resp) => {
                    const matchedEval = detailData.evaluations.find((ev) => ev.responseId === resp._id);
                    return (
                      <div
                        key={resp._id}
                        className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 flex-1">
                          <div className="font-bold text-slate-800">
                            Q{resp.questionOrder} ({resp.subTurn}) • STT: {resp.sttSource} • Duration: {resp.audioDurationSeconds}s
                          </div>
                          <p className="text-slate-600">{resp.transcript || "(Empty transcript)"}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {resp.hasRetainedAudio && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handlePlayRetainedAudio(resp._id)}
                              disabled={audioPlayingId === resp._id}
                              className="h-8 text-xs font-bold gap-1"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                              {audioPlayingId === resp._id ? "Playing..." : "Play Audio"}
                            </Button>
                          )}

                          {matchedEval && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleOverrideScore(
                                  matchedEval._id,
                                  matchedEval.maxMarks,
                                  matchedEval.adminOverrideMarks ?? matchedEval.awardedMarks
                                )
                              }
                              className="h-8 text-xs font-bold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                            >
                              Calibrate Score ({matchedEval.adminOverrideMarks ?? matchedEval.awardedMarks}/{matchedEval.maxMarks})
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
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

export default InterviewAnalyticsDashboard;
