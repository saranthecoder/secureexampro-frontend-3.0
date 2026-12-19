import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  Search,
  Eye,
  Shield,
  Code2,
  Users,
  CheckCircle2,
  XCircle,
  Loader2,
  Activity,
  X,
  Clock,
  Cpu,
  AlertTriangle,
  KeyRound,
  FileCode2,
  SlidersHorizontal,
  RotateCcw,
  Play,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AnalysisSkeleton, FormModalSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi, ensureAdminCodingSession, isCodingTokenValid, getCodingToken } from "@/services/codingApi";
import {
  CodingCandidateResultRow,
  CodingDetailedCandidateReportPayload,
  CodingExamSummary,
  CodingReportsOverviewPayload,
} from "@/types/coding";
import CodingLiveMonitor from "./CodingLiveMonitor";
import Swal from "sweetalert2";

type ReportTab = "live" | "candidates" | "questions" | "security";

export const CodingAdminReports: React.FC = () => {
  const [hasToken, setHasToken] = useState(() => isCodingTokenValid(getCodingToken()));
  const [resolvingSession, setResolvingSession] = useState(true);

  const [activeTab, setActiveTabState] = useState<ReportTab>(() => {
    const saved =
      typeof window !== "undefined" ? sessionStorage.getItem("sep_coding_reports_tab") : null;
    return saved === "live" || saved === "candidates" || saved === "questions" || saved === "security"
      ? saved
      : "live";
  });
  const setActiveTab = useCallback((next: ReportTab) => {
    setActiveTabState(next);
    try {
      sessionStorage.setItem("sep_coding_reports_tab", next);
    } catch {}
  }, []);
  const [loading, setLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [data, setData] = useState<CodingReportsOverviewPayload | null>(null);

  // Filters
  const [examId, setExamId] = useState("");
  const [batch, setBatch] = useState("");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [resultStatus, setResultStatus] = useState("all");
  const [minScore, setMinScore] = useState("");
  const [maxScore, setMaxScore] = useState("");
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  // Candidate Detailed Report Modal State
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailData, setDetailData] = useState<CodingDetailedCandidateReportPayload | null>(null);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState(0);
  const [selectedResultIds, setSelectedResultIds] = useState<string[]>([]);
  const [reattemptingId, setReattemptingId] = useState<string | null>(null);
  const [bulkReattempting, setBulkReattempting] = useState(false);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  type EvalQueueStatus = "queued" | "running" | "done" | "failed";
  interface EvalQueueItem {
    attemptId: string;
    candidateName: string;
    candidateEmail: string;
    examCode: string;
    status: EvalQueueStatus;
    score?: number;
    maxScore?: number;
    passedTC?: number;
    totalTC?: number;
    error?: string;
  }
  const evalAbortRef = useRef(false);
  const [evalModal, setEvalModal] = useState<{
    open: boolean;
    running: boolean;
    stopped: boolean;
    total: number;
    processed: number;
    doneCount: number;
    failedCount: number;
    currentName: string;
    currentEmail: string;
    filter: "all" | "done" | "failed" | "queued";
    items: EvalQueueItem[];
  }>({
    open: false,
    running: false,
    stopped: false,
    total: 0,
    processed: 0,
    doneCount: 0,
    failedCount: 0,
    currentName: "",
    currentEmail: "",
    filter: "all",
    items: [],
  });

  useEffect(() => {
    let active = true;
    const ensureSession = async () => {
      setResolvingSession(true);
      const ok = await ensureAdminCodingSession();
      if (!active) return;
      setHasToken(ok);
      setResolvingSession(false);
    };
    ensureSession();
    return () => {
      active = false;
    };
  }, []);

  const buildFilterParams = useCallback(() => {
    const p: Record<string, string> = {};
    if (examId) p.examId = examId;
    if (batch) p.batch = batch;
    if (search.trim()) p.search = search.trim();
    if (dateFrom) p.dateFrom = dateFrom;
    if (dateTo) p.dateTo = dateTo;
    if (resultStatus && resultStatus !== "all") p.resultStatus = resultStatus;
    if (minScore !== "") p.minScore = minScore;
    if (maxScore !== "") p.maxScore = maxScore;
    return p;
  }, [batch, dateFrom, dateTo, examId, maxScore, minScore, resultStatus, search]);

  const loadReports = useCallback(async () => {
    if (!getCodingToken()) return;
    setLoading(true);
    try {
      const res = await codingApi.getAdminReportsOverview(buildFilterParams());
      setData(res);
      const validIds = new Set((res?.candidateResults || []).map((r) => String(r.attemptId)));
      setSelectedResultIds((prev) => prev.filter((id) => validIds.has(id)));
    } catch (err: any) {
      if (err?.response?.status === 401) {
        const refreshed = await ensureAdminCodingSession(true);
        if (refreshed) {
          try {
            const res = await codingApi.getAdminReportsOverview(buildFilterParams());
            setData(res);
            setHasToken(true);
            return;
          } catch {}
        }
        setHasToken(false);
      } else {
        Swal.fire("Report Error", err?.response?.data?.message || "Failed to load coding analytics.", "error");
      }
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams]);

  useEffect(() => {
    if (hasToken) loadReports();
  }, [hasToken, loadReports]);

  const handleResetFilters = () => {
    setExamId("");
    setBatch("");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setResultStatus("all");
    setMinScore("");
    setMaxScore("");
  };

  const handleOpenCandidateDetail = async (row: CodingCandidateResultRow) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailData(null);
    setSelectedQuestionIdx(0);
    try {
      const detail = await codingApi.getAdminCandidateReport(row.attemptId);
      setDetailData(detail);
    } catch (err: any) {
      setDetailOpen(false);
      Swal.fire("Access Denied / Error", err?.response?.data?.message || "Unable to fetch candidate detailed report.", "error");
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAllowReattempt = async (
    attemptId: string,
    candidateName: string,
    examCodeLabel: string
  ) => {
    const confirm = await Swal.fire({
      title: "Allow Student Reattempt?",
      text: `Reset ${candidateName}'s previous attempt, submissions, and violation logs for [${examCodeLabel}] so they can re-enter with the exam code and start fresh?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#059669",
      confirmButtonText: "Yes, Allow Reattempt",
    });
    if (!confirm.isConfirmed) return;

    setReattemptingId(attemptId);
    try {
      await codingApi.executeProctorAction(attemptId, { action: "allow_reattempt" });
      if (detailOpen && detailData?.attempt?._id === attemptId) {
        setDetailOpen(false);
        setDetailData(null);
      }
      await loadReports();
      Swal.fire({
        title: "Reattempt Enabled",
        text: `${candidateName} can now start a fresh attempt for [${examCodeLabel}].`,
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Reattempt Failed", err?.response?.data?.message || "Unable to reset candidate attempt.", "error");
    } finally {
      setReattemptingId(null);
    }
  };

  const handleBulkReattempt = async () => {
    if (selectedResultIds.length === 0) return;
    const confirm = await Swal.fire({
      title: `Allow Reattempt for ${selectedResultIds.length} Student(s)?`,
      text: "This clears the selected candidates' previous attempts, submissions, and violation logs so they can start fresh.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#059669",
      confirmButtonText: `Yes, Allow Reattempt (${selectedResultIds.length})`,
    });
    if (!confirm.isConfirmed) return;

    setBulkReattempting(true);
    try {
      const res = await codingApi.bulkAllowReattempt(selectedResultIds);
      setSelectedResultIds([]);
      await loadReports();
      Swal.fire({
        title: "Bulk Reattempt Enabled",
        text: `${res.deletedCount} student attempt(s) cleared for reattempt.`,
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Bulk Reattempt Failed", err?.response?.data?.message || "Unable to reset selected attempts.", "error");
    } finally {
      setBulkReattempting(false);
    }
  };

  const handleEvaluateSingleAttempt = async (attemptId: string, candidateName: string) => {
    setEvaluatingId(attemptId);
    try {
      const res = await codingApi.evaluateAdminAttempt(attemptId);
      await loadReports();
      if (detailOpen && detailData?.attempt?._id === attemptId) {
        const refreshed = await codingApi.getAdminCandidateReport(attemptId);
        setDetailData(refreshed);
      }
      Swal.fire({
        title: "Evaluation Complete",
        text: `${candidateName}: ${res.summary.totalScore}/${res.summary.maxScore} (${res.summary.percentage}%) • Test Cases Passed: ${res.summary.passedTestCases}/${res.summary.totalTestCases}`,
        icon: "success",
        confirmButtonColor: "#4f46e5",
      });
    } catch (err: any) {
      Swal.fire(
        "Evaluation Failed",
        err?.response?.data?.message || err?.message || "Could not evaluate candidate code.",
        "error"
      );
    } finally {
      setEvaluatingId(null);
    }
  };

  const runSequentialEvaluation = async (rows: Array<{ attemptId: string; candidateName: string; candidateEmail: string; examCode: string }>) => {
    if (rows.length === 0) return;
    evalAbortRef.current = false;
    const initialItems: EvalQueueItem[] = rows.map((r) => ({
      attemptId: r.attemptId,
      candidateName: r.candidateName || r.candidateEmail,
      candidateEmail: r.candidateEmail,
      examCode: r.examCode,
      status: "queued",
    }));

    setEvalModal({
      open: true,
      running: true,
      stopped: false,
      total: initialItems.length,
      processed: 0,
      doneCount: 0,
      failedCount: 0,
      currentName: "",
      currentEmail: "",
      filter: "all",
      items: initialItems,
    });

    for (let i = 0; i < initialItems.length; i++) {
      if (evalAbortRef.current) {
        setEvalModal((prev) => ({
          ...prev,
          running: false,
          stopped: true,
          currentName: "",
          currentEmail: "",
        }));
        await loadReports();
        return;
      }

      const target = initialItems[i];
      setEvalModal((prev) => ({
        ...prev,
        currentName: target.candidateName,
        currentEmail: target.candidateEmail,
        items: prev.items.map((it, idx) => (idx === i ? { ...it, status: "running" } : it)),
      }));

      try {
        const res = await codingApi.evaluateAdminAttempt(target.attemptId);
        setEvalModal((prev) => ({
          ...prev,
          processed: prev.processed + 1,
          doneCount: prev.doneCount + 1,
          items: prev.items.map((it, idx) =>
            idx === i
              ? {
                  ...it,
                  status: "done",
                  score: res.summary.totalScore,
                  maxScore: res.summary.maxScore,
                  passedTC: res.summary.passedTestCases,
                  totalTC: res.summary.totalTestCases,
                }
              : it
          ),
        }));
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || "Evaluation failed";
        setEvalModal((prev) => ({
          ...prev,
          processed: prev.processed + 1,
          failedCount: prev.failedCount + 1,
          items: prev.items.map((it, idx) => (idx === i ? { ...it, status: "failed", error: msg } : it)),
        }));
      }
    }

    setEvalModal((prev) => ({
      ...prev,
      running: false,
      currentName: "",
      currentEmail: "",
    }));
    await loadReports();
  };

  const handleBulkReEvaluate = async (targetRows?: CodingCandidateResultRow[]) => {
    const candidatesToRun = targetRows || data?.candidateResults || [];
    if (candidatesToRun.length === 0) return;

    const confirm = await Swal.fire({
      title: `Re-Run & Evaluate ${candidatesToRun.length} Candidate(s)?`,
      html: `This will re-run every selected student's saved/submitted Java code against <b>all sample &amp; hidden test cases</b> one by one and update exact marks &amp; detailed test case reports.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#4f46e5",
      confirmButtonText: `Start Evaluation (${candidatesToRun.length})`,
    });
    if (!confirm.isConfirmed) return;

    await runSequentialEvaluation(
      candidatesToRun.map((r) => ({
        attemptId: r.attemptId,
        candidateName: r.candidateName,
        candidateEmail: r.candidateEmail,
        examCode: r.examCode,
      }))
    );
  };

  const handleExportCandidateDetailExcel = (detail: CodingDetailedCandidateReportPayload) => {
    const wb = XLSX.utils.book_new();
    const summarySheet = XLSX.utils.json_to_sheet([
      {
        "Candidate Name": detail.candidate.name,
        "Candidate ID": detail.candidate.registerId || detail.candidate.rollNumber,
        Email: detail.candidate.email,
        "Exam Code": detail.exam.examCode,
        "Exam Title": detail.exam.title,
        "Total Score": detail.attempt.totalScore,
        "Max Score": detail.attempt.maxScore,
        "Percentage (%)": detail.attempt.percentage,
        "Test Cases Passed": detail.attempt.passedTestCases ?? 0,
        "Test Cases Failed": detail.attempt.failedTestCases ?? 0,
        "Total Test Cases": detail.attempt.totalTestCases ?? 0,
        Status: detail.attempt.status,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, "Candidate Summary");

    const qRows = detail.questionReports.map((qr, idx) => ({
      "#": idx + 1,
      Question: qr.title,
      Difficulty: qr.difficulty,
      Verdict: qr.bestVerdict,
      "Marks Awarded": qr.awardedScore,
      "Max Marks": qr.maxMarks,
      "Test Cases Passed": qr.passedCases ?? 0,
      "Test Cases Failed": qr.failedCases ?? 0,
      "Total Test Cases": qr.totalCases ?? 0,
      "Exec Time (ms)": qr.executionTimeMs,
      "Memory (KB)": qr.memoryKb,
      "Compile Error": qr.compilationErrors[0]?.compileOutput || "",
      "Final Source Code": qr.finalSourceCode,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(qRows), "Question Wise Report");

    const tcRows: any[] = [];
    detail.questionReports.forEach((qr, qIdx) => {
      (qr.testCaseBreakdown || []).forEach((tc) => {
        tcRows.push({
          "Q#": qIdx + 1,
          Question: qr.title,
          "Case #": tc.caseNumber,
          Visibility: tc.isHidden ? "Hidden" : "Sample",
          Status: tc.status,
          Passed: tc.passed ? "PASS" : "FAIL",
          "Marks Awarded": tc.marksAwarded,
          "Max Marks": tc.maxMarks,
          "Time (ms)": tc.executionTimeMs,
          Input: tc.input,
          "Expected Output": tc.expectedOutput,
          "Actual Output": tc.actualOutput,
          Error: tc.errorOutput,
        });
      });
    });
    if (tcRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tcRows), "Test Case Breakdown");
    }

    XLSX.writeFile(
      wb,
      `${detail.exam.examCode}_${(detail.candidate.registerId || detail.candidate.email).replace(/[^a-zA-Z0-9_-]/g, "_")}_detailed_report.xlsx`
    );
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      await codingApi.downloadAdminReportsCsv({
        ...buildFilterParams(),
        reportType: activeTab === "live" ? "candidates" : activeTab,
      });
    } catch (err: any) {
      Swal.fire("CSV Export Failed", err?.response?.data?.message || "Could not generate CSV export.", "error");
    } finally {
      setExportingCsv(false);
    }
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const candSheet = XLSX.utils.json_to_sheet(
      data.candidateResults.map((c) => ({
        "Candidate Name": c.candidateName,
        "Candidate ID": c.candidateId,
        Email: c.candidateEmail,
        Batch: c.batch,
        "Exam Code": c.examCode,
        "Examination Name": c.examTitle,
        "Total Score": c.totalScore,
        "Max Score": c.maxScore,
        "Percentage (%)": c.percentage,
        "Questions Attempted": c.questionsAttempted,
        "Questions Passed": c.questionsPassed,
        "Questions Failed": c.questionsFailed,
        "Test Cases Passed": c.passedTestCases ?? 0,
        "Test Cases Failed": c.failedTestCases ?? 0,
        "Total Test Cases": c.totalTestCases ?? 0,
        "Completion Status": c.completionStatus,
        "Last Evaluated At": c.lastEvaluatedAt ? new Date(c.lastEvaluatedAt).toLocaleString() : "",
        "Security Events": c.violationCount,
        "Flagged Review": c.flaggedForReview ? "Yes" : "No",
        "Submitted At": c.submittedAt ? new Date(c.submittedAt).toLocaleString() : "",
      }))
    );
    XLSX.utils.book_append_sheet(wb, candSheet, "Candidate Results");

    const qSheet = XLSX.utils.json_to_sheet(
      data.questionAnalytics.map((q) => ({
        "Exam Code": q.examCode,
        "Exam Title": q.examTitle,
        Question: q.title,
        Difficulty: q.difficulty,
        "Max Marks": q.maxMarks,
        "Total Attempts": q.totalAttempts,
        "Total Submissions": q.totalSubmissions,
        "Accepted (AC)": q.acceptedSubmissions,
        "Wrong Answers (WA)": q.wrongAnswers,
        "Compilation Errors (CE)": q.compilationErrors,
        "Average Score": q.averageScore,
        "Success Rate (%)": q.successRate,
      }))
    );
    XLSX.utils.book_append_sheet(wb, qSheet, "Question Analytics");

    const secSheet = XLSX.utils.json_to_sheet(
      data.securityReport.events.map((ev) => ({
        Timestamp: new Date(ev.occurredAt).toLocaleString(),
        "Exam Code": ev.examCode,
        "Candidate Name": ev.candidateName,
        "Candidate ID": ev.candidateId,
        Email: ev.candidateEmail,
        "Event Type": ev.violationType,
        Severity: ev.severity,
        "Review Status": ev.reviewStatus,
        Details: ev.details,
      }))
    );
    XLSX.utils.book_append_sheet(wb, secSheet, "Security Events");

    XLSX.writeFile(wb, `coding_assessment_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const monitorExams = useMemo(
    () =>
      (data?.filterOptions.exams || []).map(
        (e) =>
          ({
            _id: e._id,
            examCode: e.examCode,
            title: e.title,
            durationMinutes: 0,
            startTime: "",
            endTime: "",
            status: "published",
            totalMarks: 0,
          } as CodingExamSummary)
      ),
    [data?.filterOptions.exams]
  );

  if (resolvingSession) {
    return (
      <div className="space-y-3">
        <KpiGridSkeleton count={6} compact />
        <TableSkeleton rows={5} cols={7} />
      </div>
    );
  }

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto border border-slate-200 shadow-sm bg-white rounded-2xl text-left">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" /> Admin Session Expired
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
              const ok = await ensureAdminCodingSession(true);
              setHasToken(ok);
              setResolvingSession(false);
              if (!ok) window.location.href = "/coreadmin-login";
            }}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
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

  const stats = data?.dashboardStats;
  const secSum = data?.securityReport.summary;
  const activeDetailQuestion = detailData?.questionReports?.[selectedQuestionIdx] || null;

  return (
    <div className="space-y-3 text-left">
      {/* Compact Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
            <Code2 className="h-4 w-4 text-indigo-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black tracking-tight truncate">
              Coding Examination Reports &amp; Live Monitor
            </h2>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              Live attendance, candidate source inspection, analytics, security logs &amp; exports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadReports}
            disabled={loading}
            className="bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 text-xs font-bold h-8 px-2.5 gap-1"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => handleBulkReEvaluate()}
            disabled={!data?.candidateResults.length || evalModal.running}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-8 px-2.5 gap-1"
            title="Re-run every candidate's code against all sample & hidden test cases"
          >
            <Play className="h-3.5 w-3.5" /> Re-Evaluate All ({data?.candidateResults.length ?? 0})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={exportingCsv || !data}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <Download className="h-3.5 w-3.5" /> {exportingCsv ? "Exporting..." : "CSV"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleExportExcel}
            disabled={!data}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
          </Button>
        </div>
      </div>

      {/* Slim KPI Strip */}
      {loading && !data ? (
        <KpiGridSkeleton count={6} compact />
      ) : (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-slate-400">Exams</span>
            <span className="text-base font-black text-slate-900">{stats?.totalExams ?? 0}</span>
          </div>
          <div className="bg-white border border-emerald-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-emerald-600">Active</span>
            <span className="text-base font-black text-emerald-700">{stats?.activeExams ?? 0}</span>
          </div>
          <div className="bg-white border border-blue-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-blue-600">Done</span>
            <span className="text-base font-black text-blue-700">{stats?.completedExams ?? 0}</span>
          </div>
          <div className="bg-white border border-indigo-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-indigo-600">Students</span>
            <span className="text-base font-black text-indigo-700">{stats?.totalCandidates ?? 0}</span>
          </div>
          <div className="bg-white border border-amber-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-amber-600">Live Now</span>
            <span className="text-base font-black text-amber-700">{stats?.candidatesAttempting ?? 0}</span>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase text-slate-500">Submits</span>
            <span className="text-base font-black text-slate-900">{stats?.totalSubmissions ?? 0}</span>
          </div>
        </div>
      )}

      {/* Sub-Section Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "live" ? "default" : "outline"}
          onClick={() => setActiveTab("live")}
          className={`h-8 text-xs font-bold gap-1.5 ${
            activeTab === "live" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Live Exam Monitor
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "candidates" ? "default" : "outline"}
          onClick={() => setActiveTab("candidates")}
          className="h-8 text-xs font-bold gap-1.5"
        >
          <Users className="h-3.5 w-3.5" /> Candidate Results ({data?.candidateResults.length ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "questions" ? "default" : "outline"}
          onClick={() => setActiveTab("questions")}
          className="h-8 text-xs font-bold gap-1.5"
        >
          <Activity className="h-3.5 w-3.5" /> Question Analytics ({data?.questionAnalytics.length ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "security" ? "default" : "outline"}
          onClick={() => setActiveTab("security")}
          className="h-8 text-xs font-bold gap-1.5"
        >
          <Shield className="h-3.5 w-3.5" /> Security Reports ({secSum?.totalEvents ?? 0})
        </Button>
      </div>

      {/* Compact Filters Bar (Shown on Results, Analytics & Security tabs) */}
      {activeTab !== "live" && (
        <div className="bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 min-w-[165px]"
            >
              <option value="">All Examinations</option>
              {(data?.filterOptions.exams || []).map((ex) => (
                <option key={ex._id} value={ex._id}>
                  [{ex.examCode}] {ex.title}
                </option>
              ))}
            </select>

            <select
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 min-w-[120px]"
            >
              <option value="">All Batches</option>
              {(data?.filterOptions.batches || []).map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[160px]">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name, ID, or email..."
                className="pl-8 h-8 text-xs"
              />
            </div>

            <select
              value={resultStatus}
              onChange={(e) => setResultStatus(e.target.value)}
              className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="passed">Passed (&gt;= 40% &amp; Submitted)</option>
              <option value="failed">Not Passed / Incomplete</option>
              <option value="submitted">Submitted</option>
              <option value="in_progress">In Progress</option>
              <option value="terminated">Terminated / Disabled</option>
              <option value="expired">Expired</option>
            </select>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowMoreFilters((v) => !v)}
              className="h-8 text-xs font-bold gap-1"
            >
              <SlidersHorizontal className="h-3 w-3" /> {showMoreFilters ? "Less" : "More"}
            </Button>

            <Button type="button" onClick={loadReports} size="sm" className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3">
              Apply
            </Button>
            <Button type="button" onClick={handleResetFilters} size="sm" variant="outline" className="h-8 text-xs px-2.5">
              Reset
            </Button>
          </div>

          {showMoreFilters && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-500 uppercase">Date From</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-500 uppercase">Date To</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-500 uppercase">Min Score (%)</Label>
                <Input type="number" min={0} max={100} value={minScore} onChange={(e) => setMinScore(e.target.value)} placeholder="0" className="h-8 text-xs" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold text-slate-500 uppercase">Max Score (%)</Label>
                <Input type="number" min={0} max={100} value={maxScore} onChange={(e) => setMaxScore(e.target.value)} placeholder="100" className="h-8 text-xs" />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Content */}
      {activeTab === "live" && (
        <CodingLiveMonitor
          exams={monitorExams}
          initialExamId={examId}
        />
      )}

      {activeTab === "candidates" && (
        <Card className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-2xs">
          {loading && !data ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={7} />
            </div>
          ) : (data?.candidateResults.length || 0) === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No candidate records match the selected filters.
            </div>
          ) : (
            <>
              {selectedResultIds.length > 0 && (
                <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-900">
                    {selectedResultIds.length} candidate(s) selected for Admin action
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={evalModal.running}
                      onClick={() =>
                        handleBulkReEvaluate(
                          (data?.candidateResults || []).filter((r) =>
                            selectedResultIds.includes(String(r.attemptId))
                          )
                        )
                      }
                      className="h-7 text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white font-bold gap-1"
                    >
                      <Play className="h-3 w-3" /> Re-Evaluate Selected ({selectedResultIds.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={bulkReattempting}
                      onClick={handleBulkReattempt}
                      className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1"
                    >
                      <RotateCcw className="h-3 w-3" /> Allow Reattempt ({selectedResultIds.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={bulkReattempting}
                      onClick={() => setSelectedResultIds([])}
                      className="h-7 px-2 text-[11px] text-slate-600"
                    >
                      Clear
                    </Button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="pl-4 pr-2 py-3 w-9">
                        <input
                          type="checkbox"
                          checked={
                            (data?.candidateResults.length || 0) > 0 &&
                            (data?.candidateResults || []).every((r) =>
                              selectedResultIds.includes(String(r.attemptId))
                            )
                          }
                          onChange={() => {
                            const allIds = (data?.candidateResults || []).map((r) => String(r.attemptId));
                            const allChecked =
                              allIds.length > 0 && allIds.every((id) => selectedResultIds.includes(id));
                            setSelectedResultIds(allChecked ? [] : allIds);
                          }}
                          aria-label="Select all candidate attempts"
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                        />
                      </th>
                      <th className="px-4 py-3 font-bold">Candidate</th>
                      <th className="px-4 py-3 font-bold">Examination</th>
                      <th className="px-4 py-3 font-bold">Score</th>
                      <th className="px-4 py-3 font-bold">%</th>
                      <th className="px-4 py-3 font-bold">Questions (Att / Pass / Fail)</th>
                      <th className="px-4 py-3 font-bold">Test Cases (Pass / Fail / Total)</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data?.candidateResults.map((row) => {
                      const isRowChecked = selectedResultIds.includes(String(row.attemptId));
                      return (
                        <tr key={row.attemptId} className={`hover:bg-slate-50/70 ${isRowChecked ? "bg-emerald-50/40" : ""}`}>
                          <td className="pl-4 pr-2 py-3">
                            <input
                              type="checkbox"
                              checked={isRowChecked}
                              onChange={() =>
                                setSelectedResultIds((prev) =>
                                  prev.includes(String(row.attemptId))
                                    ? prev.filter((id) => id !== String(row.attemptId))
                                    : [...prev, String(row.attemptId)]
                                )
                              }
                              aria-label={`Select ${row.candidateName}`}
                              className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{row.candidateName}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {row.candidateId} • {row.candidateEmail}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-800">{row.examTitle}</div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {row.examCode} {row.batch ? `• ${row.batch}` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">
                            {row.totalScore} / {row.maxScore}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-indigo-700">{row.percentage}%</td>
                          <td className="px-4 py-3 font-mono text-[11px]">
                            <span className="text-slate-700">{row.questionsAttempted} Att</span> /{" "}
                            <span className="text-emerald-700 font-bold">{row.questionsPassed} Pass</span> /{" "}
                            <span className="text-red-600 font-bold">{row.questionsFailed} Fail</span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px]">
                            <span className="text-emerald-700 font-bold">{row.passedTestCases ?? 0}</span> /{" "}
                            <span className="text-red-600 font-bold">{row.failedTestCases ?? 0}</span> /{" "}
                            <span className="text-slate-600">{row.totalTestCases ?? 0}</span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              className={
                                row.completionStatus === "submitted"
                                  ? "bg-emerald-100 text-emerald-800 text-[10px]"
                                  : row.completionStatus === "terminated"
                                  ? "bg-red-100 text-red-800 text-[10px]"
                                  : "bg-amber-100 text-amber-800 text-[10px]"
                              }
                            >
                              {row.completionStatus}
                            </Badge>
                            {row.violationCount > 0 && (
                              <span className="ml-1.5 text-[10px] font-mono text-amber-700 font-bold">
                                ({row.violationCount} ev)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={evaluatingId === row.attemptId || evalModal.running}
                                onClick={() =>
                                  handleEvaluateSingleAttempt(row.attemptId, row.candidateName)
                                }
                                className="h-7 text-[11px] font-bold text-indigo-700 border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 gap-1"
                                title="Re-run candidate code against all sample & hidden test cases"
                              >
                                {evaluatingId === row.attemptId ? (
                                  <><Loader2 className="h-3 w-3 animate-spin" /> Evaluating...</>
                                ) : (
                                  <><Play className="h-3 w-3" /> Re-Run Tests</>
                                )}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={reattemptingId === row.attemptId}
                                onClick={() =>
                                  handleAllowReattempt(row.attemptId, row.candidateName, row.examCode)
                                }
                                className="h-7 text-[11px] font-bold text-emerald-700 border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 gap-1"
                                title="Reset previous attempt so this student can attend again"
                              >
                                <RotateCcw className={`h-3 w-3 ${reattemptingId === row.attemptId ? "animate-spin" : ""}`} />
                                Allow Reattempt
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenCandidateDetail(row)}
                                className="h-7 text-[11px] gap-1"
                              >
                                <Eye className="h-3.5 w-3.5 text-indigo-600" /> Detailed Report
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      {activeTab === "questions" && (
        loading && !data ? (
          <AnalysisSkeleton />
        ) : (
          <div className="space-y-4">
            {(data?.questionAnalytics.length || 0) > 0 && (
              <Card className="border border-slate-200 bg-white rounded-2xl p-4 shadow-2xs">
                <div className="text-xs font-bold text-slate-700 mb-3">Question Success Rate (%) Overview</div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data?.questionAnalytics || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="title" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="successRate" name="Success Rate (%)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            <Card className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-2xs">
              {(data?.questionAnalytics.length || 0) === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">No question analytics available.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-bold">Question</th>
                        <th className="px-4 py-3 font-bold">Exam</th>
                        <th className="px-4 py-3 font-bold">Attempts</th>
                        <th className="px-4 py-3 font-bold">Accepted (AC)</th>
                        <th className="px-4 py-3 font-bold">Wrong Ans (WA)</th>
                        <th className="px-4 py-3 font-bold">Compile Err (CE)</th>
                        <th className="px-4 py-3 font-bold">Avg Score</th>
                        <th className="px-4 py-3 font-bold">Success Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data?.questionAnalytics.map((q) => (
                        <tr key={`${q.examId}_${q.questionId}`} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{q.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {q.difficulty} • {q.maxMarks} Marks
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{q.examCode}</td>
                          <td className="px-4 py-3 font-mono font-bold">{q.totalAttempts} ({q.totalSubmissions} subs)</td>
                          <td className="px-4 py-3 font-mono font-bold text-emerald-700">{q.acceptedSubmissions}</td>
                          <td className="px-4 py-3 font-mono font-bold text-amber-700">{q.wrongAnswers}</td>
                          <td className="px-4 py-3 font-mono font-bold text-red-700">{q.compilationErrors}</td>
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">
                            {q.averageScore} / {q.maxMarks}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-indigo-700">{q.successRate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        )
      )}

      {activeTab === "security" && (
        loading && !data ? (
          <div className="space-y-4">
            <KpiGridSkeleton count={5} colsClass="grid-cols-2 md:grid-cols-5" />
            <TableSkeleton rows={4} cols={7} />
          </div>
        ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Tab Switches</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">{secSum?.tabSwitches ?? 0}</div>
            </div>
            <div className="bg-white border border-amber-200 rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase text-amber-600">Fullscreen Exits</div>
              <div className="text-xl font-black text-amber-700 mt-0.5">{secSum?.fullscreenExits ?? 0}</div>
            </div>
            <div className="bg-white border border-indigo-200 rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase text-indigo-600">Restricted Shortcuts</div>
              <div className="text-xl font-black text-indigo-700 mt-0.5">{secSum?.restrictedShortcuts ?? 0}</div>
            </div>
            <div className="bg-white border border-blue-200 rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase text-blue-600">Copy / Paste Attempts</div>
              <div className="text-xl font-black text-blue-700 mt-0.5">{secSum?.copyPasteAttempts ?? 0}</div>
            </div>
            <div className="bg-white border border-red-200 rounded-xl p-3">
              <div className="text-[10px] font-bold uppercase text-red-600">Window Blur / DevTools</div>
              <div className="text-xl font-black text-red-700 mt-0.5">
                {(secSum?.windowBlurs ?? 0) + (secSum?.suspiciousActivities ?? 0)}
              </div>
            </div>
          </div>

          <Card className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-2xs">
            <CardHeader className="py-3 border-b border-slate-100">
              <CardTitle className="text-xs font-black uppercase text-slate-600">
                Candidate-Wise Violation Summaries
              </CardTitle>
            </CardHeader>
            {(data?.securityReport.candidateSummaries.length || 0) === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No security events recorded for current filters.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-bold">Candidate</th>
                      <th className="px-4 py-2.5 font-bold">Exam</th>
                      <th className="px-4 py-2.5 font-bold">Tab Switches</th>
                      <th className="px-4 py-2.5 font-bold">FS Exits</th>
                      <th className="px-4 py-2.5 font-bold">Shortcuts</th>
                      <th className="px-4 py-2.5 font-bold">Copy/Paste</th>
                      <th className="px-4 py-2.5 font-bold">Total Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data?.securityReport.candidateSummaries.map((c) => (
                      <tr key={c.attemptId} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900">{c.candidateName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{c.candidateId}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{c.examCode}</td>
                        <td className="px-4 py-2.5 font-mono">{c.tabSwitches}</td>
                        <td className="px-4 py-2.5 font-mono">{c.fullscreenExits}</td>
                        <td className="px-4 py-2.5 font-mono">{c.restrictedShortcuts}</td>
                        <td className="px-4 py-2.5 font-mono">{c.copyPasteAttempts}</td>
                        <td className="px-4 py-2.5 font-mono font-bold text-amber-700">{c.totalEvents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="border border-slate-200 bg-white rounded-2xl overflow-hidden shadow-2xs">
            <CardHeader className="py-3 border-b border-slate-100">
              <CardTitle className="text-xs font-black uppercase text-slate-600">
                Chronological Violation Timestamps
              </CardTitle>
            </CardHeader>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {(data?.securityReport.events || []).map((ev) => (
                <div key={ev._id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-slate-900 text-white font-mono text-[10px]">{ev.violationType}</Badge>
                    <span className="font-bold text-slate-800">{ev.candidateName}</span>
                    <span className="text-slate-500">{ev.details}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(ev.occurredAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
        )
      )}

      {/* 3. Candidate Detailed Report Modal */}
      {detailOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden text-left">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
              <div className="flex items-center gap-3">
                <FileCode2 className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-black">
                    Candidate Detailed Report
                    {detailData ? ` — ${detailData.candidate.name} (${detailData.candidate.registerId || detailData.candidate.email})` : ""}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {detailData ? `[${detailData.exam.examCode}] ${detailData.exam.title} • Score: ${detailData.attempt.totalScore}/${detailData.attempt.maxScore} (${detailData.attempt.percentage}%)` : "Loading..."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {detailData && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={evaluatingId === detailData.attempt._id}
                      onClick={() =>
                        handleEvaluateSingleAttempt(
                          detailData.attempt._id,
                          detailData.candidate.name
                        )
                      }
                      className="h-8 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold gap-1.5"
                    >
                      {evaluatingId === detailData.attempt._id ? (
                        <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Evaluating All Cases...</>
                      ) : (
                        <><Play className="h-3.5 w-3.5" /> Re-Run All Test Cases</>
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleExportCandidateDetailExcel(detailData)}
                      className="h-8 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold gap-1.5"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Extract Detail Excel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={reattemptingId === detailData.attempt._id}
                      onClick={() =>
                        handleAllowReattempt(
                          detailData.attempt._id,
                          detailData.candidate.name,
                          detailData.exam.examCode
                        )
                      }
                      className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold gap-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Allow Reattempt
                    </Button>
                  </>
                )}
                <button type="button" onClick={() => setDetailOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {loadingDetail || !detailData ? (
              <div className="p-6 bg-slate-50">
                <FormModalSkeleton rows={6} />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50">
                {/* Summary Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Candidate Information</div>
                    <div className="font-black text-sm text-slate-900">{detailData.candidate.name}</div>
                    <div className="font-mono text-slate-600">{detailData.candidate.registerId || detailData.candidate.rollNumber || "N/A"}</div>
                    <div className="text-slate-500">{detailData.candidate.email}</div>
                    <div className="text-[11px] text-slate-400">
                      Env: {detailData.candidate.environmentInfo?.kioskType || "Standard Browser"}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-1">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Examination Details</div>
                    <div className="font-black text-sm text-slate-900">{detailData.exam.title}</div>
                    <div className="font-mono text-slate-600">
                      {detailData.exam.examCode} • {detailData.exam.durationMinutes}m • {detailData.exam.scoringMode}
                    </div>
                    <div className="text-slate-500">
                      Status: <strong>{detailData.attempt.status}</strong> ({detailData.attempt.submissionMode})
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Started: {new Date(detailData.attempt.startedAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="bg-white border border-indigo-200 rounded-xl p-4 text-xs space-y-1">
                    <div className="text-[10px] font-bold uppercase text-indigo-600">Evaluated Outcome</div>
                    <div className="text-2xl font-black text-indigo-700 font-mono">
                      {detailData.attempt.totalScore} / {detailData.attempt.maxScore} ({detailData.attempt.percentage}%)
                    </div>
                    <div className="text-slate-700 font-mono text-[11px]">
                      Test Cases:{" "}
                      <strong className="text-emerald-700">{detailData.attempt.passedTestCases ?? 0} Passed</strong>
                      {" • "}
                      <strong className="text-red-600">{detailData.attempt.failedTestCases ?? 0} Failed</strong>
                      {" / "}
                      <span>{detailData.attempt.totalTestCases ?? 0} Total</span>
                    </div>
                    <div className="text-slate-600">
                      Security Events: <strong>{detailData.attempt.violationCount}</strong>
                    </div>
                    {detailData.attempt.flaggedForReview && (
                      <Badge className="bg-amber-100 text-amber-800 text-[10px] gap-1">
                        <AlertTriangle className="h-3 w-3" /> Flagged: {detailData.attempt.flagReason || "Review"}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Question Selector + Code / Error / Telemetry Inspection */}
                {detailData.questionReports.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {detailData.questionReports.map((qr, idx) => (
                        <button
                          key={qr.questionId}
                          type="button"
                          onClick={() => setSelectedQuestionIdx(idx)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-2 ${
                            idx === selectedQuestionIdx
                              ? "bg-indigo-600 text-white border-indigo-600"
                              : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <span>Q{idx + 1}: {qr.title}</span>
                          <span className="font-mono text-[11px]">
                            ({qr.awardedScore}/{qr.maxMarks} • {qr.bestVerdict})
                          </span>
                        </button>
                      ))}
                    </div>

                    {activeDetailQuestion && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Final Source Code */}
                        <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden flex flex-col">
                          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-200">
                              Final Source Code ({activeDetailQuestion.finalLanguage})
                            </span>
                            <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-cyan-400" /> {activeDetailQuestion.executionTimeMs}ms
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Cpu className="h-3 w-3 text-indigo-400" /> {activeDetailQuestion.memoryKb}KB
                              </span>
                            </div>
                          </div>
                          <pre className="p-4 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-96 leading-relaxed">
                            {activeDetailQuestion.finalSourceCode || "// No source code saved for this question."}
                          </pre>
                        </div>

                        {/* Errors + Submission History + Test Cases */}
                        <div className="space-y-3">
                          {activeDetailQuestion.compilationErrors.length > 0 && (
                            <div className="bg-red-950 text-red-200 rounded-xl border border-red-800 p-3 text-xs space-y-1">
                              <div className="font-bold">Compilation Errors ({activeDetailQuestion.compilationErrors.length})</div>
                              <pre className="text-[11px] font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                                {activeDetailQuestion.compilationErrors[0].compileOutput}
                              </pre>
                            </div>
                          )}

                          {activeDetailQuestion.runtimeErrors.length > 0 && (
                            <div className="bg-amber-950 text-amber-200 rounded-xl border border-amber-800 p-3 text-xs space-y-1">
                              <div className="font-bold">Runtime / Limit Errors ({activeDetailQuestion.runtimeErrors.length})</div>
                              <pre className="text-[11px] font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                                {activeDetailQuestion.runtimeErrors[0].status}: {activeDetailQuestion.runtimeErrors[0].errorOutput}
                              </pre>
                            </div>
                          )}

                          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                            <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                              <span>Test Case Execution Results ({activeDetailQuestion.passedCases ?? 0}/{activeDetailQuestion.totalCases ?? 0} Passed)</span>
                              <span className="font-mono text-[11px] text-indigo-700">
                                {activeDetailQuestion.awardedScore} / {activeDetailQuestion.maxMarks} Marks
                              </span>
                            </div>
                            {(activeDetailQuestion.testCaseBreakdown || []).length === 0 ? (
                              <div className="text-xs text-slate-400">No test cases executed yet. Click Re-Run All Test Cases above.</div>
                            ) : (
                              <div className="overflow-x-auto max-h-60 overflow-y-auto border border-slate-100 rounded-lg">
                                <table className="w-full text-[11px] text-left">
                                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                    <tr>
                                      <th className="px-2.5 py-1.5 font-bold">Case</th>
                                      <th className="px-2.5 py-1.5 font-bold">Status</th>
                                      <th className="px-2.5 py-1.5 font-bold">Marks</th>
                                      <th className="px-2.5 py-1.5 font-bold">Input</th>
                                      <th className="px-2.5 py-1.5 font-bold">Expected</th>
                                      <th className="px-2.5 py-1.5 font-bold">Actual / Error</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {(activeDetailQuestion.testCaseBreakdown || []).map((tc) => (
                                      <tr key={tc.testCaseId} className={tc.passed ? "bg-emerald-50/30" : "bg-red-50/30"}>
                                        <td className="px-2.5 py-1.5 font-mono whitespace-nowrap">
                                          #{tc.caseNumber}{" "}
                                          <span className="text-[9px] uppercase text-slate-400">
                                            ({tc.isHidden ? "Hidden" : "Sample"})
                                          </span>
                                        </td>
                                        <td className="px-2.5 py-1.5">
                                          <Badge
                                            className={
                                              tc.passed
                                                ? "bg-emerald-100 text-emerald-800 text-[9px]"
                                                : "bg-red-100 text-red-800 text-[9px]"
                                            }
                                          >
                                            {tc.status}
                                          </Badge>
                                        </td>
                                        <td className="px-2.5 py-1.5 font-mono font-bold whitespace-nowrap">
                                          {tc.marksAwarded}/{tc.maxMarks}
                                        </td>
                                        <td className="px-2.5 py-1.5 font-mono max-w-[140px] truncate" title={tc.input}>
                                          {tc.input || "—"}
                                        </td>
                                        <td className="px-2.5 py-1.5 font-mono max-w-[140px] truncate" title={tc.expectedOutput}>
                                          {tc.expectedOutput || "—"}
                                        </td>
                                        <td className="px-2.5 py-1.5 font-mono max-w-[180px] truncate text-slate-700" title={tc.errorOutput || tc.actualOutput}>
                                          {tc.errorOutput ? (
                                            <span className="text-red-700">{tc.errorOutput}</span>
                                          ) : (
                                            tc.actualOutput || "—"
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>

                          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                            <div className="text-xs font-bold text-slate-800">
                              Submission History ({activeDetailQuestion.submissionHistory.length})
                            </div>
                            {activeDetailQuestion.submissionHistory.length === 0 ? (
                              <div className="text-xs text-slate-400">No submissions recorded.</div>
                            ) : (
                              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                                {activeDetailQuestion.submissionHistory.map((sub, i) => (
                                  <div key={sub._id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                                    <div className="flex items-center gap-2">
                                      <Badge className={sub.verdict === "AC" ? "bg-emerald-100 text-emerald-800 text-[10px]" : "bg-red-100 text-red-800 text-[10px]"}>
                                        #{activeDetailQuestion.submissionHistory.length - i} {sub.verdict}
                                      </Badge>
                                      <span className="font-mono font-bold">
                                        {sub.scoreAwarded}/{sub.maxMarks}
                                      </span>
                                      <span className="text-slate-500 font-mono">
                                        Sample {sub.samplePassed}/{sub.sampleTotal} • Hidden {sub.hiddenPassed}/{sub.hiddenTotal}
                                      </span>
                                    </div>
                                    <span className="font-mono text-slate-400">{sub.executionTimeMs}ms</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Candidate Security Violations */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Shield className="h-4 w-4 text-indigo-600" /> Security Violation History ({detailData.securityViolations.length})
                  </div>
                  {detailData.securityViolations.length === 0 ? (
                    <div className="text-xs text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> No security events recorded for this attempt.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {detailData.securityViolations.map((v) => (
                        <div key={v._id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-slate-900 text-white font-mono text-[10px]">{v.violationType}</Badge>
                            <span className="text-slate-700">{v.details}</span>
                          </div>
                          <span className="font-mono text-slate-400">{new Date(v.occurredAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Live One-by-One Admin Re-Evaluation Progress Modal */}
      {evalModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden text-left">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                {evalModal.running ? (
                  <Loader2 className="h-5 w-5 text-indigo-400 animate-spin" />
                ) : evalModal.failedCount > 0 ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                )}
                <div>
                  <h3 className="text-sm font-black">Re-Running Code Against All Test Cases</h3>
                  <p className="text-[11px] text-slate-400">
                    Executing saved &amp; submitted Java solutions sequentially and calculating exact marks
                  </p>
                </div>
              </div>
              <Badge className="bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 font-mono text-xs">
                {evalModal.processed} / {evalModal.total}
              </Badge>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>
                    {evalModal.running
                      ? "Evaluating candidates sequentially..."
                      : evalModal.stopped
                        ? "Evaluation stopped by admin"
                        : "Evaluation completed"}
                  </span>
                  <span>
                    {evalModal.total > 0
                      ? Math.round((evalModal.processed / evalModal.total) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{
                      width: `${
                        evalModal.total > 0
                          ? Math.round((evalModal.processed / evalModal.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEvalModal((prev) => ({ ...prev, filter: "all" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      evalModal.filter === "all"
                        ? "bg-slate-800 text-white border-slate-800"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    All: {evalModal.total}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalModal((prev) => ({ ...prev, filter: "done" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      evalModal.filter === "done"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    Evaluated: {evalModal.doneCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalModal((prev) => ({ ...prev, filter: "failed" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      evalModal.filter === "failed"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    Failed: {evalModal.failedCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalModal((prev) => ({ ...prev, filter: "queued" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      evalModal.filter === "queued"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-blue-50 text-blue-700 border-blue-200"
                    }`}
                  >
                    Remaining: {Math.max(0, evalModal.total - evalModal.processed)}
                  </button>
                </div>
              </div>

              {evalModal.running && evalModal.currentEmail && (
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center gap-3">
                  <Loader2 className="h-5 w-5 text-indigo-600 animate-spin shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-indigo-900 uppercase">
                      Evaluating ({evalModal.processed + 1} of {evalModal.total})
                    </div>
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {evalModal.currentName}{" "}
                      <span className="font-mono text-[11px] text-indigo-700">
                        ({evalModal.currentEmail})
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {evalModal.items
                  .map((it, idx) => ({ it, idx }))
                  .filter(({ it }) => {
                    if (evalModal.filter === "done") return it.status === "done";
                    if (evalModal.filter === "failed") return it.status === "failed";
                    if (evalModal.filter === "queued") return it.status === "queued" || it.status === "running";
                    return true;
                  })
                  .map(({ it, idx }) => (
                    <div
                      key={`${it.attemptId}-${idx}`}
                      className={`px-3 py-2 flex items-center justify-between gap-3 text-xs ${
                        it.status === "running" ? "bg-indigo-50/70" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800 truncate">
                          <span className="text-[10px] font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                          {it.candidateName}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 truncate">
                          {it.candidateEmail} • {it.examCode}
                        </div>
                        {it.error && <div className="text-[10px] text-red-600 mt-0.5">{it.error}</div>}
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {it.status === "done" && (
                          <span className="font-mono text-[11px] font-bold text-slate-800">
                            {it.score}/{it.maxScore} ({it.passedTC}/{it.totalTC} TC)
                          </span>
                        )}
                        {it.status === "running" && (
                          <Badge className="bg-indigo-100 text-indigo-700 text-[10px] gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" /> Running
                          </Badge>
                        )}
                        {it.status === "done" && (
                          <Badge className="bg-emerald-100 text-emerald-800 text-[10px] gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Done
                          </Badge>
                        )}
                        {it.status === "failed" && (
                          <Badge className="bg-red-100 text-red-800 text-[10px] gap-1">
                            <XCircle className="h-3 w-3" /> Failed
                          </Badge>
                        )}
                        {it.status === "queued" && (
                          <Badge className="bg-slate-100 text-slate-500 text-[10px] gap-1">
                            <Clock className="h-3 w-3" /> Queued
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {evalModal.running ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      evalAbortRef.current = true;
                    }}
                    className="text-xs font-bold rounded-xl"
                  >
                    Stop Evaluation
                  </Button>
                ) : (
                  <>
                    {evalModal.failedCount > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const failedRows = evalModal.items
                            .filter((it) => it.status === "failed" || it.status === "queued")
                            .map((it) => ({
                              attemptId: it.attemptId,
                              candidateName: it.candidateName,
                              candidateEmail: it.candidateEmail,
                              examCode: it.examCode,
                            }));
                          runSequentialEvaluation(failedRows);
                        }}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl gap-1.5"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Retry Failed ({evalModal.failedCount})
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEvalModal((prev) => ({ ...prev, open: false }))}
                      className="text-xs font-bold rounded-xl"
                    >
                      Close
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CodingAdminReports;
