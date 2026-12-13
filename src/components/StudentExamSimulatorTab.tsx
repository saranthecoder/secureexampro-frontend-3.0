import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import BASE_URL from "@/config/api";
import axiosInstance from "@/config/axiosClient";
import {
  codingApi,
  ensureAdminCodingSession,
  ensureStudentCodingToken,
  getCodingToken,
  isCodingTokenValid,
} from "@/services/codingApi";
import { interviewApi } from "@/services/interviewApi";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { CardListSkeleton } from "@/components/ui/SkeletonPresets";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Play,
  RotateCcw,
  Search,
  ExternalLink,
  Code2,
  FileText,
  Layers,
  Mic,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  MonitorCheck,
} from "lucide-react";

interface StudentExamSimulatorTabProps {
  standardAndPaperExams: any[];
  loadingParent?: boolean;
  onRefreshParent?: () => void;
}

type SimulatorCategory = "all" | "standard" | "paper_code" | "coding" | "interview";

const isPaperCodeType = (type?: string) =>
  ["coding_hybrid", "paper_code", "paper"].includes((type || "").toLowerCase());

export const StudentExamSimulatorTab: React.FC<StudentExamSimulatorTabProps> = ({
  standardAndPaperExams,
  loadingParent = false,
  onRefreshParent,
}) => {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();

  const currentUser = useMemo(() => {
    if (authUser?.email) return authUser;
    try {
      const stored = JSON.parse(localStorage.getItem("user") || "{}");
      if (stored?.email) return stored;
    } catch {
      // ignore
    }
    if (localStorage.getItem("coreAdmin") === "true") {
      return { email: "coreadmin@secureexam.com", name: "Core System Admin", role: "admin" };
    }
    return {};
  }, [authUser]);

  const [examCodeInput, setExamCodeInput] = useState("");
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState("");

  const [category, setCategory] = useState<SimulatorCategory>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingModules, setLoadingModules] = useState(true);
  const [hasCodingToken, setHasCodingToken] = useState(() => isCodingTokenValid(getCodingToken()));

  const [codingExams, setCodingExams] = useState<any[]>([]);
  const [interviewTemplates, setInterviewTemplates] = useState<any[]>([]);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const loadModuleDrives = useCallback(async () => {
    setLoadingModules(true);
    try {
      let ok = await ensureAdminCodingSession();
      if (!ok) {
        ok = await ensureAdminCodingSession(true);
      }
      setHasCodingToken(ok || isCodingTokenValid(getCodingToken()));
      if (ok || isCodingTokenValid(getCodingToken())) {
        try {
          const [codingRes, ivRes] = await Promise.all([
            codingApi.listAdminExams(),
            interviewApi.listTemplates(),
          ]);
          setCodingExams(Array.isArray(codingRes?.exams) ? codingRes.exams : []);
          setInterviewTemplates(Array.isArray(ivRes?.templates) ? ivRes.templates : []);
        } catch (firstErr: any) {
          if (firstErr?.response?.status === 401 && (await ensureAdminCodingSession(true))) {
            const [codingRes, ivRes] = await Promise.all([
              codingApi.listAdminExams().catch(() => ({ exams: [] })),
              interviewApi.listTemplates().catch(() => ({ templates: [] })),
            ]);
            setCodingExams(Array.isArray(codingRes?.exams) ? codingRes.exams : []);
            setInterviewTemplates(Array.isArray(ivRes?.templates) ? ivRes.templates : []);
            setHasCodingToken(true);
          } else {
            const [codingRes, ivRes] = await Promise.all([
              codingApi.listAdminExams().catch(() => ({ exams: [] })),
              interviewApi.listTemplates().catch(() => ({ templates: [] })),
            ]);
            setCodingExams(Array.isArray(codingRes?.exams) ? codingRes.exams : []);
            setInterviewTemplates(Array.isArray(ivRes?.templates) ? ivRes.templates : []);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load QA test drives:", err);
    } finally {
      setLoadingModules(false);
    }
  }, []);

  useEffect(() => {
    loadModuleDrives();
  }, [loadModuleDrives]);

  const standardList = useMemo(
    () =>
      (standardAndPaperExams || []).filter(
        (ex) => !isPaperCodeType(ex.assessmentType) && ex.assessmentType !== "online_coding"
      ),
    [standardAndPaperExams]
  );

  const paperCodeList = useMemo(
    () => (standardAndPaperExams || []).filter((ex) => isPaperCodeType(ex.assessmentType)),
    [standardAndPaperExams]
  );

  const handleResetStandardOrPaper = async (examCode: string, silent = false) => {
    const email = (currentUser?.email || "").toLowerCase().trim();
    if (!email) {
      Swal.fire("Session Missing", "Admin email not found in session.", "warning");
      return false;
    }
    setBusyActionId(`reset_std_${examCode}`);
    try {
      const res = await axiosInstance.post(`/exam/reset-attempt/${encodeURIComponent(examCode)}`, {
        studentEmail: email,
      });
      if (!silent) {
        Swal.fire(
          "Test Attempt Reset",
          res.data?.message || `Your test submission for ${examCode} was cleared.`,
          "success"
        );
      }
      return true;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        if (!silent) {
          Swal.fire("Clean Slate", `No prior test submission found for ${examCode}.`, "info");
        }
        return true;
      }
      if (!silent) {
        Swal.fire("Reset Failed", err?.response?.data?.message || "Unable to reset test attempt.", "error");
      }
      return false;
    } finally {
      setBusyActionId(null);
    }
  };

  const handleLaunchStandardOrPaper = async (examCode: string) => {
    const email = (currentUser?.email || "").toLowerCase().trim();
    setBusyActionId(`launch_std_${examCode}`);
    try {
      const res = await fetch(
        `${BASE_URL}/exam/${encodeURIComponent(examCode)}?email=${encodeURIComponent(email)}&preview=1`
      );
      const data = await res.json();
      if (res.ok) {
        localStorage.setItem("currentExamCode", examCode);
        navigate(`/exam/${examCode}`);
        return;
      }

      if (res.status === 403 && String(data?.message || "").toLowerCase().includes("already submitted")) {
        const confirm = await Swal.fire({
          title: "Previous Test Submission Found",
          text: `You already completed a test run of ${examCode}. Reset your test submission and launch fresh?`,
          icon: "question",
          showCancelButton: true,
          confirmButtonText: "Reset & Attend",
          confirmButtonColor: "#2563eb",
        });
        if (confirm.isConfirmed) {
          const ok = await handleResetStandardOrPaper(examCode, true);
          if (ok) {
            localStorage.setItem("currentExamCode", examCode);
            navigate(`/exam/${examCode}`);
          }
        }
        return;
      }

      Swal.fire("Cannot Launch Test", data?.message || "Exam is currently unavailable.", "warning");
    } catch (err: any) {
      Swal.fire("Network Error", err?.message || "Failed to probe exam state.", "error");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleResetCoding = async (examId: string, examCode: string, silent = false) => {
    setBusyActionId(`reset_cod_${examId}`);
    try {
      await ensureStudentCodingToken();
      const res = await codingApi.resetTestAttempt(examId);
      if (!silent) {
        Swal.fire(
          res.deletedCount > 0 ? "Coding Test Reset" : "Clean Slate",
          res.deletedCount > 0
            ? `Cleared your prior coding attempt for ${examCode}.`
            : `No prior test attempt existed for ${examCode}.`,
          res.deletedCount > 0 ? "success" : "info"
        );
      }
      return true;
    } catch (err: any) {
      if (!silent) {
        Swal.fire("Reset Failed", err?.response?.data?.message || "Unable to reset coding test attempt.", "error");
      }
      return false;
    } finally {
      setBusyActionId(null);
    }
  };

  const handleLaunchCoding = async (exam: any) => {
    setBusyActionId(`launch_cod_${exam._id}`);
    try {
      await ensureStudentCodingToken();
      if (!getCodingToken()) {
        Swal.fire("Token Missing", "Unlock Coding/Interview admin session first.", "warning");
        return;
      }
      navigate(`/coding-exam/${exam._id}`);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleResetInterview = async (templateId: string, code: string, silent = false) => {
    setBusyActionId(`reset_iv_${templateId}`);
    try {
      await ensureStudentCodingToken();
      const res = await interviewApi.resetTestAttempt(templateId);
      if (!silent) {
        Swal.fire(
          res.deletedCount > 0 ? "Interview Test Reset" : "Clean Slate",
          res.deletedCount > 0
            ? `Cleared your prior AI interview session for ${code}.`
            : `No prior interview test session existed for ${code}.`,
          res.deletedCount > 0 ? "success" : "info"
        );
      }
      return true;
    } catch (err: any) {
      if (!silent) {
        Swal.fire("Reset Failed", err?.response?.data?.message || "Unable to reset interview session.", "error");
      }
      return false;
    } finally {
      setBusyActionId(null);
    }
  };

  const handleLaunchInterview = async (tpl: any) => {
    setBusyActionId(`launch_iv_${tpl._id}`);
    try {
      await ensureStudentCodingToken();
      if (!getCodingToken()) {
        Swal.fire("Token Missing", "Unlock Coding/Interview admin session first.", "warning");
        return;
      }
      navigate(`/interview/${tpl._id}`);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = examCodeInput.trim().toUpperCase();
    if (!trimmedCode) {
      setJoinError("Please enter an exam or interview access code.");
      return;
    }
    setJoinError("");
    setJoinLoading(true);
    try {
      const email = (currentUser?.email || "").toLowerCase().trim();
      const stdRes = await fetch(
        `${BASE_URL}/exam/${encodeURIComponent(trimmedCode)}?email=${encodeURIComponent(email)}&preview=1`
      );
      const stdData = await stdRes.json();
      if (stdRes.ok) {
        localStorage.setItem("currentExamCode", trimmedCode);
        navigate(`/exam/${trimmedCode}`);
        return;
      }

      if (stdRes.status === 403 && String(stdData?.message || "").toLowerCase().includes("already submitted")) {
        const confirm = await Swal.fire({
          title: "Previous Test Submission Found",
          text: `Reset your admin test submission for ${trimmedCode} and launch fresh?`,
          icon: "question",
          showCancelButton: true,
          confirmButtonText: "Reset & Attend",
          confirmButtonColor: "#2563eb",
        });
        if (confirm.isConfirmed) {
          const ok = await handleResetStandardOrPaper(trimmedCode, true);
          if (ok) {
            localStorage.setItem("currentExamCode", trimmedCode);
            navigate(`/exam/${trimmedCode}`);
          }
        }
        return;
      }

      if (stdRes.status !== 404) {
        setJoinError(stdData?.message || "Exam is currently unavailable.");
        return;
      }

      // Check Coding Exam
      try {
        await ensureStudentCodingToken();
        const codingRes = await codingApi.joinExamByCode(trimmedCode);
        if (codingRes?.exam?._id) {
          navigate(`/coding-exam/${codingRes.exam._id}`);
          return;
        }
      } catch (codingErr: any) {
        if (codingErr?.response?.status !== 404) {
          setJoinError(codingErr?.response?.data?.message || codingErr?.message || "Cannot join coding exam.");
          return;
        }
      }

      // Check AI Voice Interview
      try {
        const ivRes = await interviewApi.joinByCode(trimmedCode);
        if (ivRes?.interview?._id) {
          navigate(`/interview/${ivRes.interview._id}`);
          return;
        }
      } catch (ivErr: any) {
        setJoinError(ivErr?.response?.data?.message || ivErr?.message || "Invalid exam or interview access code.");
        return;
      }

      setJoinError("Invalid exam or interview access code.");
    } catch {
      setJoinError("Server error while resolving exam code.");
    } finally {
      setJoinLoading(false);
    }
  };

  const qLower = searchTerm.trim().toLowerCase();

  const filteredStandard = useMemo(
    () =>
      standardList.filter(
        (ex) =>
          !qLower ||
          String(ex.title || "").toLowerCase().includes(qLower) ||
          String(ex.examCode || "").toLowerCase().includes(qLower)
      ),
    [standardList, qLower]
  );

  const filteredPaper = useMemo(
    () =>
      paperCodeList.filter(
        (ex) =>
          !qLower ||
          String(ex.title || "").toLowerCase().includes(qLower) ||
          String(ex.examCode || "").toLowerCase().includes(qLower)
      ),
    [paperCodeList, qLower]
  );

  const filteredCoding = useMemo(
    () =>
      codingExams.filter(
        (ex) =>
          !qLower ||
          String(ex.title || "").toLowerCase().includes(qLower) ||
          String(ex.examCode || "").toLowerCase().includes(qLower)
      ),
    [codingExams, qLower]
  );

  const filteredInterviews = useMemo(
    () =>
      interviewTemplates.filter(
        (t) =>
          !qLower ||
          String(t.title || "").toLowerCase().includes(qLower) ||
          String(t.interviewCode || "").toLowerCase().includes(qLower) ||
          String(t.category || "").toLowerCase().includes(qLower)
      ),
    [interviewTemplates, qLower]
  );

  return (
    <div className="space-y-4 text-left">
      {/* Top QA Command Strip */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <MonitorCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-extrabold tracking-tight">
              Student Exam Attendance Simulator &amp; QA Mode
            </h2>
            <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px]">
              Live Verification
            </Badge>
          </div>
          <p className="text-xs text-slate-300 max-w-2xl">
            Attend any assessment, NotePad Code set, Java coding round, or Saru AI Voice interview exactly as a student experiences it — without logging out of Admin ({currentUser?.email || "admin"}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadModuleDrives();
              onRefreshParent?.();
            }}
            className="h-9 bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 text-xs font-bold gap-1.5"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${loadingModules ? "animate-spin" : ""}`} />
            Refresh Drives
          </Button>
          <Button
            size="sm"
            onClick={() => navigate("/student?tab=join")}
            className="h-9 bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold gap-1.5 px-4 shadow-md"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Full Student Portal
          </Button>
        </div>
      </div>

      {/* Access Code Simulator + Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form
          onSubmit={handleJoinByCode}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                1. Simulate Student Join by Access Code
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Enter any Standard Assessment, NotePad Code, Coding Exam, or AI Interview code (e.g. JAVAHR01).
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              value={examCodeInput}
              onChange={(e) => {
                setExamCodeInput(e.target.value.toUpperCase());
                setJoinError("");
              }}
              placeholder="Enter Exam / Interview Code..."
              className="h-10 font-mono font-bold uppercase tracking-wider bg-slate-50 border-slate-200 text-sm"
            />
            <Button
              type="submit"
              disabled={joinLoading}
              className="h-10 px-5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold gap-1.5 shrink-0"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {joinLoading ? "Checking..." : "Attend as Student"}
            </Button>
          </div>

          {joinError && (
            <div className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{joinError}</span>
            </div>
          )}
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-2.5">
          <div className="space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Active QA Identity &amp; Auth Status
            </div>
            <div className="text-xs font-bold text-slate-800 truncate">{currentUser?.name || "System Admin"}</div>
            <div className="text-[11px] font-mono text-slate-500 truncate">{currentUser?.email || "coreadmin@secureexam.com"}</div>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              {hasCodingToken ? (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Coding &amp; AI Ready
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-600">
                  <KeyRound className="h-3.5 w-3.5" /> Token Locked
                </span>
              )}
            </div>
            {!hasCodingToken && (
              <Button
                size="sm"
                variant="outline"
                onClick={loadModuleDrives}
                className="h-7 text-[11px] font-bold"
              >
                Unlock Session
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Directory Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {loadingModules || loadingParent ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {[110, 120, 115, 130, 115].map((w, idx) => (
                <Skeleton key={idx} className="h-8 rounded-lg" style={{ width: `${w}px` }} />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All Drives (${standardList.length + paperCodeList.length + codingExams.length + interviewTemplates.length})`],
                  ["standard", `Assessments (${standardList.length})`],
                  ["paper_code", `NotePad Code (${paperCodeList.length})`],
                  ["coding", `Coding Platform (${codingExams.length})`],
                  ["interview", `AI Interviews (${interviewTemplates.length})`],
                ] as [SimulatorCategory, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    category === key
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <div className="relative w-full md:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title or code..."
              className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
            />
          </div>
        </div>

        {loadingModules || loadingParent ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-48 rounded" />
              <CardListSkeleton count={3} />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-44 rounded" />
              <CardListSkeleton count={2} />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Standard Assessments */}
            {(category === "all" || category === "standard") && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-blue-700">
                  <FileText className="h-3.5 w-3.5" /> Standard Assessments ({filteredStandard.length})
                </div>
                {filteredStandard.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No standard assessments found.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {filteredStandard.map((ex) => (
                      <div key={ex._id} className="p-3 bg-white hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{ex.title}</span>
                            <Badge className="font-mono text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                              {ex.examCode}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {ex.duration || 60} mins • {Array.isArray(ex.questions) ? ex.questions.length : (ex.questionCount || 0)} Questions
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyActionId === `reset_std_${ex.examCode}`}
                            onClick={() => handleResetStandardOrPaper(ex.examCode)}
                            className="h-8 px-2.5 text-[11px] font-semibold text-slate-600 gap-1"
                            title="Clear your previous test attempt"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset My Test
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyActionId === `launch_std_${ex.examCode}`}
                            onClick={() => handleLaunchStandardOrPaper(ex.examCode)}
                            className="h-8 px-3 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white gap-1"
                          >
                            <Play className="h-3 w-3 fill-current" /> Attend as Student
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* NotePad Code Drives */}
            {(category === "all" || category === "paper_code") && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-purple-700">
                  <Layers className="h-3.5 w-3.5" /> NotePad Code Drives ({filteredPaper.length})
                </div>
                {filteredPaper.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No NotePad Code drives found.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {filteredPaper.map((ex) => (
                      <div key={ex._id} className="p-3 bg-white hover:bg-purple-50/30 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{ex.title}</span>
                            <Badge className="font-mono text-[10px] bg-purple-50 text-purple-700 border-purple-200">
                              {ex.examCode}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {Number(ex.duration) > 0 ? `${ex.duration} mins` : "Untimed"} • {ex.questionSets?.length || 4} Sets (allocate set in Lobby Set Allocation to test PDF unlock)
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyActionId === `reset_std_${ex.examCode}`}
                            onClick={() => handleResetStandardOrPaper(ex.examCode)}
                            className="h-8 px-2.5 text-[11px] font-semibold text-slate-600 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset My Test
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyActionId === `launch_std_${ex.examCode}`}
                            onClick={() => handleLaunchStandardOrPaper(ex.examCode)}
                            className="h-8 px-3 text-[11px] font-bold bg-purple-600 hover:bg-purple-700 text-white gap-1"
                          >
                            <Play className="h-3 w-3 fill-current" /> Attend NotePad Code
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Coding Platform Exams */}
            {(category === "all" || category === "coding") && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-700">
                  <Code2 className="h-3.5 w-3.5" /> Coding Platform — Java Sandbox ({filteredCoding.length})
                </div>
                {filteredCoding.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No coding platform exams found.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {filteredCoding.map((ce) => (
                      <div key={ce._id} className="p-3 bg-white hover:bg-emerald-50/30 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{ce.title}</span>
                            <Badge className="font-mono text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200">
                              {ce.examCode}
                            </Badge>
                            <Badge className="text-[10px] bg-slate-100 text-slate-700 border-slate-200">
                              {ce.status}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {ce.durationMinutes} mins • {ce.questionIds?.length || 0} Pool Qs
                            {ce.questionsPerCandidate > 0 ? ` (${ce.questionsPerCandidate} drawn/student)` : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyActionId === `reset_cod_${ce._id}`}
                            onClick={() => handleResetCoding(ce._id, ce.examCode)}
                            className="h-8 px-2.5 text-[11px] font-semibold text-slate-600 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset My Test
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyActionId === `launch_cod_${ce._id}`}
                            onClick={() => handleLaunchCoding(ce)}
                            className="h-8 px-3 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                          >
                            <Play className="h-3 w-3 fill-current" /> Attend Coding IDE
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Saru AI Voice Interviews */}
            {(category === "all" || category === "interview") && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-indigo-700">
                  <Mic className="h-3.5 w-3.5" /> Saru AI Voice Interviews ({filteredInterviews.length})
                </div>
                {filteredInterviews.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No Saru AI interview templates found.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {filteredInterviews.map((tpl) => (
                      <div key={tpl._id} className="p-3 bg-white hover:bg-indigo-50/30 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900">{tpl.title}</span>
                            <Badge className="font-mono text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200">
                              {tpl.interviewCode}
                            </Badge>
                            <Badge
                              className={`text-[10px] ${
                                tpl.isEnabled
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-100 text-slate-600 border-slate-200"
                              }`}
                            >
                              {tpl.isEnabled ? "Enabled" : "Disabled"}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {tpl.category} • {tpl.totalDurationMinutes} mins • {tpl.questionSequence?.length || tpl.numberOfQuestions} Spoken Qs ({tpl.totalMarks} Marks)
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyActionId === `reset_iv_${tpl._id}`}
                            onClick={() => handleResetInterview(tpl._id, tpl.interviewCode)}
                            className="h-8 px-2.5 text-[11px] font-semibold text-slate-600 gap-1"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset My Test
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyActionId === `launch_iv_${tpl._id}`}
                            onClick={() => handleLaunchInterview(tpl)}
                            className="h-8 px-3 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                          >
                            <Play className="h-3 w-3 fill-current" /> Attend AI Interview
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentExamSimulatorTab;
