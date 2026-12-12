import React, { useCallback, useEffect, useState } from "react";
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
  Activity,
  X,
  Clock,
  Cpu,
  AlertTriangle,
  KeyRound,
  FileCode2,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AnalysisSkeleton, FormModalSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi, getCodingToken } from "@/services/codingApi";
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
  const [hasToken, setHasToken] = useState(!!getCodingToken());
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authenticating, setAuthenticating] = useState(false);

  const [activeTab, setActiveTab] = useState<ReportTab>("live");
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

  useEffect(() => {
    const ensureSession = async () => {
      if (!getCodingToken()) {
        try {
          const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
          const savedAdmin = JSON.parse(localStorage.getItem("adminCredentials") || "{}");
          if (
            (localStorage.getItem("coreAdmin") === "true" || storedUser?.role === "admin") &&
            (savedAdmin?.email || storedUser?.email)
          ) {
            await codingApi.issueToken({
              email: savedAdmin.email || storedUser.email || "coreadmin@secureexam.com",
              password: savedAdmin.password || "Secure@123",
            });
            setHasToken(true);
            return;
          }
        } catch {}
      }
      if (getCodingToken()) setHasToken(true);
    };
    ensureSession();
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

  const handleManualUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthenticating(true);
    try {
      await codingApi.issueToken({ email: authEmail, password: authPassword });
      setHasToken(true);
    } catch (err: any) {
      Swal.fire("Authentication Failed", err?.response?.data?.message || "Invalid credentials.", "error");
    } finally {
      setAuthenticating(false);
    }
  };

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
        "Completion Status": c.completionStatus,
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

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto border border-slate-200 shadow-sm bg-white rounded-2xl text-left">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" /> Authenticate Coding Reports Portal
          </CardTitle>
          <CardDescription className="text-xs">
            Sign in with authorized Admin or Examiner credentials to inspect candidate code, analytics, and security audits.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManualUnlock} className="space-y-3">
            <div>
              <Label className="text-xs font-bold">Email</Label>
              <Input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs font-bold">Password</Label>
              <Input type="password" required value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} />
            </div>
            <Button type="submit" disabled={authenticating} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white">
              {authenticating ? "Verifying..." : "Unlock Reports Dashboard"}
            </Button>
          </form>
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
          exams={(data?.filterOptions.exams || []).map(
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
          )}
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
                      <th className="px-4 py-3 font-bold">Attempted / Pass / Fail</th>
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
    </div>
  );
};

export default CodingAdminReports;
