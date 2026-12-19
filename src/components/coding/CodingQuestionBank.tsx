import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Code2,
  Plus,
  Search,
  Eye,
  Pencil,
  Archive,
  ArchiveRestore,
  Layers,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Send,
  KeyRound,
  SlidersHorizontal,
  X,
  Shield,
  Users,
  Activity,
  Copy,
  Trash2,
  Play,
  Clock,
  Lock,
  Unlock,
  Mail,
  RotateCcw,
  Loader2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CardListSkeleton, FormModalSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi, ensureAdminCodingSession, isCodingTokenValid, getCodingToken } from "@/services/codingApi";
import {
  CodingAssignableStudent,
  CodingExamSummary,
  CodingQuestionItem,
  CodingSampleTestCase,
} from "@/types/coding";
import CodingQuestionEditorModal from "./CodingQuestionEditorModal";
import { isQaTestCandidateRow } from "@/utils/qaEmailFilter";
import CodingQuestionPreviewModal from "./CodingQuestionPreviewModal";
import CodingSecurityDashboardModal from "./CodingSecurityDashboardModal";
import CodingLiveMonitor from "./CodingLiveMonitor";
import Swal from "sweetalert2";

const toLocalDateTimeInput = (value?: string | Date | number) => {
  const d = value !== undefined ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const CodingQuestionBank: React.FC = () => {
  const navigate = useNavigate();
  const [hasToken, setHasToken] = useState(() => isCodingTokenValid(getCodingToken()));
  const [resolvingSession, setResolvingSession] = useState(true);

  const [questions, setQuestions] = useState<CodingQuestionItem[]>([]);
  const [exams, setExams] = useState<CodingExamSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeSection, setActiveSection] = useState<"drives" | "bank">("drives");

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [showArchived, setShowArchived] = useState(false);

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<CodingQuestionItem | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<CodingQuestionItem | null>(null);
  const [previewCases, setPreviewCases] = useState<CodingSampleTestCase[]>([]);

  // Assign / Reuse in Coding Exam modal state
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [targetExamId, setTargetExamId] = useState("");
  const [attaching, setAttaching] = useState(false);

  // Quick Create Coding Exam modal
  const [showCreateExam, setShowCreateExam] = useState(false);
  const [newExamTitle, setNewExamTitle] = useState("");
  const [newExamCode, setNewExamCode] = useState("");
  const [newExamDuration, setNewExamDuration] = useState(90);
  const [newExamQuestionsPerCandidate, setNewExamQuestionsPerCandidate] = useState(0);
  const [newExamStartTime, setNewExamStartTime] = useState(() => toLocalDateTimeInput(Date.now()));
  const [newExamEndTime, setNewExamEndTime] = useState(() =>
    toLocalDateTimeInput(Date.now() + 2 * 60 * 60 * 1000)
  );
  const [creatingExam, setCreatingExam] = useState(false);
  const [showEditTiming, setShowEditTiming] = useState(false);
  const [editExamDuration, setEditExamDuration] = useState(90);
  const [editExamStartTime, setEditExamStartTime] = useState("");
  const [editExamEndTime, setEditExamEndTime] = useState("");
  const [savingTiming, setSavingTiming] = useState(false);
  const [examQuestionsPerCandidate, setExamQuestionsPerCandidate] = useState(0);
  const [savingExamDrawCount, setSavingExamDrawCount] = useState(false);
  const [togglingRelease, setTogglingRelease] = useState(false);
  const [preparingMailExam, setPreparingMailExam] = useState(false);

  type CodingBankMailStatus = "queued" | "sending" | "success" | "failed";
  interface CodingBankMailItem {
    attemptId: string;
    candidateName: string;
    candidateEmail: string;
    examCode: string;
    status: CodingBankMailStatus;
    score?: number;
    maxScore?: number;
    error?: string;
  }
  const mailAbortRef = useRef(false);
  const [mailModal, setMailModal] = useState<{
    open: boolean;
    sending: boolean;
    stopped: boolean;
    title: string;
    subtitle: string;
    total: number;
    processed: number;
    successCount: number;
    failedCount: number;
    currentName: string;
    currentEmail: string;
    filter: "all" | "success" | "failed" | "remaining";
    items: CodingBankMailItem[];
  }>({
    open: false,
    sending: false,
    stopped: false,
    title: "",
    subtitle: "",
    total: 0,
    processed: 0,
    successCount: 0,
    failedCount: 0,
    currentName: "",
    currentEmail: "",
    filter: "all",
    items: [],
  });

  // Exam Evaluation, Security, Assign & Live Monitor modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"scoring" | "security">("scoring");
  const [securityDashboardOpen, setSecurityDashboardOpen] = useState(false);
  const [liveMonitorOpen, setLiveMonitorOpen] = useState(false);

  // Assign Students modal state
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignableStudents, setAssignableStudents] = useState<CodingAssignableStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentRegIds, setSelectedStudentRegIds] = useState<string[]>([]);
  const [manualAssignInput, setManualAssignInput] = useState("");
  const [manualBatchInput, setManualBatchInput] = useState("");
  const [assigningStudents, setAssigningStudents] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [scoringMode, setScoringMode] = useState<"weighted" | "partial_equal" | "all_or_nothing">("weighted");
  const [submissionAggregation, setSubmissionAggregation] = useState<"best" | "last">("best");
  const [maxSubmissionsPerQuestion, setMaxSubmissionsPerQuestion] = useState<number>(0);
  const [comparisonMode, setComparisonMode] = useState<
    "standard" | "strict" | "ignore_whitespace" | "case_insensitive"
  >("standard");
  const [ignoreTrailingSpaces, setIgnoreTrailingSpaces] = useState(true);
  const [ignoreTrailingNewlines, setIgnoreTrailingNewlines] = useState(true);
  const [normalizeCarriageReturn, setNormalizeCarriageReturn] = useState(true);

  // Phase 7 security settings state
  const [enableFullscreen, setEnableFullscreen] = useState(true);
  const [requireFullscreenBeforeStart, setRequireFullscreenBeforeStart] = useState(true);
  const [enableTabSwitchDetection, setEnableTabSwitchDetection] = useState(true);
  const [maxTabSwitches, setMaxTabSwitches] = useState(3);
  const [maxFullscreenExits, setMaxFullscreenExits] = useState(3);
  const [violationThreshold, setViolationThreshold] = useState(5);
  const [thresholdAction, setThresholdAction] = useState<"warn" | "flag_review" | "disable_attempts" | "auto_submit">(
    "disable_attempts"
  );
  const [keyboardEnabled, setKeyboardEnabled] = useState(true);
  const [blockCopyShortcut, setBlockCopyShortcut] = useState(true);
  const [blockPasteShortcut, setBlockPasteShortcut] = useState(true);
  const [blockCutShortcut, setBlockCutShortcut] = useState(true);
  const [blockSelectAll, setBlockSelectAll] = useState(false);
  const [blockInspectShortcuts, setBlockInspectShortcuts] = useState(true);
  const [blockSavePrint, setBlockSavePrint] = useState(true);
  const [disableCopyQuestion, setDisableCopyQuestion] = useState(true);
  const [disablePasteExternal, setDisablePasteExternal] = useState(true);
  const [disableCutCode, setDisableCutCode] = useState(true);
  const [logRestrictedAttempts, setLogRestrictedAttempts] = useState(true);
  const [enableDevToolsMonitoring, setEnableDevToolsMonitoring] = useState(true);
  const [allowSafeExamBrowser, setAllowSafeExamBrowser] = useState(true);
  const [requireManagedKiosk, setRequireManagedKiosk] = useState(false);

  const loadData = useCallback(async () => {
    if (!getCodingToken()) return;
    setLoading(true);
    try {
      const [qRes, eRes] = await Promise.all([
        codingApi.listBankQuestions({ includeArchived: true }),
        codingApi.listAdminExams(),
      ]);
      setQuestions(qRes.questions || []);
      const examList = eRes.exams || [];
      setExams(examList);
      if (!targetExamId && examList.length > 0) {
        setTargetExamId(examList[0]._id);
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        const refreshed = await ensureAdminCodingSession(true);
        if (refreshed) {
          try {
            const [qRes, eRes, sRes] = await Promise.all([
              codingApi.listBankQuestions({ includeArchived: true }),
              codingApi.listAdminExams(),
              codingApi.listAssignableStudents().catch(() => ({ students: [] })),
            ]);
            setQuestions(qRes.questions || []);
            const examList = eRes.exams || [];
            setExams(examList);
            setStudentsDir(sRes.students || []);
            if (!targetExamId && examList.length > 0) setTargetExamId(examList[0]._id);
            setHasToken(true);
            return;
          } catch {}
        }
        setHasToken(false);
      } else {
        console.error("Failed to load coding bank:", err);
      }
    } finally {
      setLoading(false);
    }
  }, [targetExamId]);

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

  useEffect(() => {
    if (hasToken) loadData();
  }, [hasToken, loadData]);

  const allTopics = useMemo(() => {
    const set = new Set<string>();
    questions.forEach((q) => (q.topicTags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      if (!showArchived && q.isArchived) return false;
      if (showArchived && !q.isArchived) return false;
      if (difficultyFilter !== "ALL" && q.difficulty !== difficultyFilter) return false;
      if (topicFilter !== "ALL" && !(q.topicTags || []).some((t) => t.toLowerCase() === topicFilter.toLowerCase())) {
        return false;
      }
      if (qLower) {
        const match =
          q.title.toLowerCase().includes(qLower) ||
          q.problemStatement.toLowerCase().includes(qLower) ||
          (q.topicTags || []).some((t) => t.toLowerCase().includes(qLower));
        if (!match) return false;
      }
      return true;
    });
  }, [questions, showArchived, difficultyFilter, topicFilter, searchTerm]);

  const selectableQuestions = useMemo(
    () => filteredQuestions.filter((q) => !q.isArchived),
    [filteredQuestions]
  );

  const allSelectableSelected = useMemo(
    () =>
      selectableQuestions.length > 0 &&
      selectableQuestions.every((q) => selectedQuestionIds.includes(q._id)),
    [selectableQuestions, selectedQuestionIds]
  );

  const handleToggleSelectAllQuestions = () => {
    if (selectableQuestions.length === 0) return;
    const visibleIds = selectableQuestions.map((q) => q._id);
    if (allSelectableSelected) {
      setSelectedQuestionIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedQuestionIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleOpenPreview = async (q: CodingQuestionItem) => {
    try {
      const res = await codingApi.getAdminQuestionDetails(q._id);
      setPreviewQuestion(res.question);
      setPreviewCases(res.testCases || []);
      setPreviewOpen(true);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Could not load question preview.", "error");
    }
  };

  const handleToggleArchive = async (q: CodingQuestionItem) => {
    try {
      await codingApi.setQuestionArchived(q._id, !q.isArchived);
      await loadData();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to update archive status.", "error");
    }
  };

  const handleDeleteQuestion = async (q: CodingQuestionItem) => {
    const confirm = await Swal.fire({
      title: "Delete Coding Question?",
      text: `Permanently delete "${q.title}" and all its test cases?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete Question",
    });
    if (!confirm.isConfirmed) return;

    try {
      await codingApi.deleteBankQuestion(q._id);
      setSelectedQuestionIds((prev) => prev.filter((id) => id !== q._id));
      await loadData();
      Swal.fire({
        title: "Question Deleted",
        text: `"${q.title}" was removed.`,
        icon: "success",
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Delete Failed", err?.response?.data?.message || "Failed to delete question.", "error");
    }
  };

  const handleDeleteExam = async () => {
    if (!selectedExam) return;
    const confirm = await Swal.fire({
      title: `Delete [${selectedExam.examCode}]?`,
      text: `Delete coding exam "${selectedExam.title}" (${selectedExam.examCode})?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete Exam",
    });
    if (!confirm.isConfirmed) return;

    try {
      await codingApi.deleteAdminExam(selectedExam._id);
      setTargetExamId("");
      await loadData();
      Swal.fire({
        title: "Exam Deleted",
        text: `[${selectedExam.examCode}] ${selectedExam.title} was deleted.`,
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err: any) {
      if (err?.response?.status === 409) {
        const forceConfirm = await Swal.fire({
          title: "Exam Has Student Attempts",
          text: `${err?.response?.data?.message || "Candidate attempts exist."} Force delete [${selectedExam.examCode}] and its attempt records anyway?`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#dc2626",
          confirmButtonText: "Force Delete Exam",
        });
        if (!forceConfirm.isConfirmed) return;
        try {
          await codingApi.deleteAdminExam(selectedExam._id, true);
          setTargetExamId("");
          await loadData();
          Swal.fire("Exam Deleted", `[${selectedExam.examCode}] and its attempt data were removed.`, "success");
        } catch (forceErr: any) {
          Swal.fire("Delete Failed", forceErr?.response?.data?.message || "Unable to force delete exam.", "error");
        }
        return;
      }
      Swal.fire("Delete Failed", err?.response?.data?.message || "Unable to delete coding exam.", "error");
    }
  };

  const handleAttachSelectedToExam = async () => {
    if (!targetExamId || selectedQuestionIds.length === 0) {
      Swal.fire("Selection Required", "Select a target coding exam and at least one question.", "warning");
      return;
    }
    setAttaching(true);
    try {
      await codingApi.attachQuestionsToExam(targetExamId, selectedQuestionIds);
      setSelectedQuestionIds([]);
      await loadData();
      Swal.fire(
        "Questions Assigned",
        `Validated and attached ${selectedQuestionIds.length} question(s) to the examination.`,
        "success"
      );
    } catch (err: any) {
      const details = err?.response?.data?.details;
      Swal.fire(
        "Validation Failed",
        Array.isArray(details) ? details.join("\n") : err?.response?.data?.message || "Unable to attach questions.",
        "error"
      );
    } finally {
      setAttaching(false);
    }
  };

  const handleCreateCodingExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamTitle.trim() || !newExamCode.trim()) return;
    const duplicateTitle = exams.find(
      (ex) => ex.title.trim().toLowerCase() === newExamTitle.trim().toLowerCase()
    );
    if (duplicateTitle) {
      Swal.fire(
        "Duplicate Exam Title",
        `The title "${duplicateTitle.title}" is already used by exam code ${duplicateTitle.examCode}. Please enter a unique title for each exam code.`,
        "warning"
      );
      return;
    }
    const startMs = newExamStartTime ? new Date(newExamStartTime).getTime() : Date.now();
    const endMs = newExamEndTime ? new Date(newExamEndTime).getTime() : startMs + 2 * 60 * 60 * 1000;
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      Swal.fire(
        "Invalid Exam Window",
        "End date & time must be strictly after Start date & time.",
        "warning"
      );
      return;
    }

    setCreatingExam(true);
    try {
      const res = await codingApi.createAdminExam({
        title: newExamTitle.trim(),
        examCode: newExamCode.trim().toUpperCase(),
        durationMinutes: Number(newExamDuration) || 90,
        questionsPerCandidate: Math.max(0, Number(newExamQuestionsPerCandidate) || 0),
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
        status: "published",
      });
      setTargetExamId(res.exam._id);
      setNewExamTitle("");
      setNewExamCode("");
      setNewExamQuestionsPerCandidate(0);
      setNewExamStartTime(toLocalDateTimeInput(Date.now()));
      setNewExamEndTime(toLocalDateTimeInput(Date.now() + 2 * 60 * 60 * 1000));
      setShowCreateExam(false);
      await loadData();
      Swal.fire("Coding Exam Created", `${res.exam.title} (${res.exam.examCode}) is ready for question assignment.`, "success");
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to create coding exam.", "error");
    } finally {
      setCreatingExam(false);
    }
  };

  const handleToggleReleaseExam = async () => {
    if (!targetExamId || !selectedExam) return;
    setTogglingRelease(true);
    try {
      const res = await codingApi.toggleCodingResultRelease(
        targetExamId,
        !selectedExam.isResultReleased
      );
      await loadData();
      Swal.fire({
        title: res.isResultReleased ? "Scores Released!" : "Scores Hidden!",
        text: res.isResultReleased
          ? `${selectedExam.title} scores are now visible to students.`
          : `${selectedExam.title} scores are now hidden from students.`,
        icon: "success",
        timer: 1700,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Release Update Failed", err?.response?.data?.message || "Failed to update result release state.", "error");
    } finally {
      setTogglingRelease(false);
    }
  };

  const runCodingMailDispatch = async (
    targets: Array<{ attemptId: string; candidateName: string; candidateEmail: string; examCode: string }>,
    title: string,
    subtitle: string
  ) => {
    if (targets.length === 0) return;
    mailAbortRef.current = false;
    const initialItems: CodingBankMailItem[] = targets.map((t) => ({
      attemptId: t.attemptId,
      candidateName: t.candidateName || t.candidateEmail,
      candidateEmail: t.candidateEmail,
      examCode: t.examCode,
      status: "queued",
    }));

    setMailModal({
      open: true,
      sending: true,
      stopped: false,
      title,
      subtitle,
      total: initialItems.length,
      processed: 0,
      successCount: 0,
      failedCount: 0,
      currentName: "",
      currentEmail: "",
      filter: "all",
      items: initialItems,
    });

    for (let i = 0; i < initialItems.length; i++) {
      if (mailAbortRef.current) {
        setMailModal((prev) => ({
          ...prev,
          sending: false,
          stopped: true,
          currentName: "",
          currentEmail: "",
        }));
        return;
      }

      const item = initialItems[i];
      setMailModal((prev) => ({
        ...prev,
        currentName: item.candidateName,
        currentEmail: item.candidateEmail,
        items: prev.items.map((it, idx) => (idx === i ? { ...it, status: "sending" } : it)),
      }));

      try {
        const res = await codingApi.sendCodingReportEmail(item.attemptId);
        setMailModal((prev) => ({
          ...prev,
          processed: prev.processed + 1,
          successCount: prev.successCount + 1,
          items: prev.items.map((it, idx) =>
            idx === i
              ? { ...it, status: "success", score: res.totalScore, maxScore: res.maxScore }
              : it
          ),
        }));
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || "Mail dispatch failed";
        setMailModal((prev) => ({
          ...prev,
          processed: prev.processed + 1,
          failedCount: prev.failedCount + 1,
          items: prev.items.map((it, idx) =>
            idx === i ? { ...it, status: "failed", error: msg } : it
          ),
        }));
      }
    }

    setMailModal((prev) => ({
      ...prev,
      sending: false,
      currentName: "",
      currentEmail: "",
    }));
    void loadAll();
  };

  const handleViewCodingSentMailData = async () => {
    if (!targetExamId || !selectedExam) return;
    setPreparingMailExam(true);
    try {
      const overview = await codingApi.getAdminReportsOverview({ examId: targetExamId });
      const rawRows = overview?.candidateResults || [];
      const rows = rawRows.filter((r) => !isQaTestCandidateRow(r));
      if (rows.length === 0) {
        Swal.fire(
          "No Attempts Found",
          rawRows.length > 0
            ? `Only Admin/Examiner QA test attempts were found for [${selectedExam.examCode}] ${selectedExam.title}.`
            : `No candidate attempts found for [${selectedExam.examCode}] ${selectedExam.title} yet.`,
          "info"
        );
        return;
      }

      const items: CodingBankMailItem[] = rows.map((r) => ({
        attemptId: r.attemptId,
        candidateName: r.candidateName || r.candidateEmail || "Candidate",
        candidateEmail: r.candidateEmail || "",
        examCode: r.examCode || selectedExam.examCode,
        status: r.isEmailed ? "success" : "queued",
        score: r.totalScore,
        maxScore: r.maxScore,
        error: !r.isEmailed && r.emailError ? r.emailError : undefined,
      }));
      const successCount = items.filter((it) => it.status === "success").length;

      setMailModal({
        open: true,
        sending: false,
        stopped: false,
        title: `Mail Delivery Status — [${selectedExam.examCode}] ${selectedExam.title}`,
        subtitle: `${successCount} sent, ${Math.max(0, items.length - successCount)} pending out of ${items.length} eligible candidates`,
        total: items.length,
        processed: successCount,
        successCount,
        failedCount: 0,
        currentName: "",
        currentEmail: "",
        filter: "all",
        items,
      });
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to load sent mail details.", "error");
    } finally {
      setPreparingMailExam(false);
    }
  };

  const handleOpenSendCodingExamMails = async () => {
    if (!targetExamId || !selectedExam) return;
    setPreparingMailExam(true);
    try {
      const overview = await codingApi.getAdminReportsOverview({ examId: targetExamId });
      const rawRows = overview?.candidateResults || [];
      const rows = rawRows.filter((r) => !isQaTestCandidateRow(r));
      if (rows.length === 0) {
        Swal.fire(
          "No Attempts Found",
          rawRows.length > 0
            ? `Only Admin/Examiner QA test attempts were found for [${selectedExam.examCode}] ${selectedExam.title}. No student attempts are eligible for score emails yet.`
            : `No candidate attempts found for [${selectedExam.examCode}] ${selectedExam.title} yet.`,
          "info"
        );
        return;
      }

      const sentCount = rows.filter((r) => r.isEmailed).length;
      const pendingRows = rows.filter((r) => !r.isEmailed);
      let rowsToSend = rows;

      if (sentCount > 0 && pendingRows.length > 0) {
        const choice = await Swal.fire({
          title: `Dispatch Scorecards — [${selectedExam.examCode}]`,
          html: `<b>${sentCount}</b> student(s) have already received their detailed coding scorecard mail, and <b>${pendingRows.length}</b> student(s) are pending.<br/><br/>Choose whether to email pending students only or resend to everyone:`,
          icon: "question",
          showDenyButton: true,
          showCancelButton: true,
          confirmButtonColor: "#4f46e5",
          denyButtonColor: "#0f766e",
          confirmButtonText: `Send Pending Only (${pendingRows.length})`,
          denyButtonText: `Resend All (${rows.length})`,
        });
        if (choice.isConfirmed) {
          rowsToSend = pendingRows;
        } else if (choice.isDenied) {
          rowsToSend = rows;
        } else {
          return;
        }
      } else {
        const confirm = await Swal.fire({
          title:
            sentCount === rows.length
              ? `Resend All Scorecards (${rows.length})?`
              : `Send Detailed Scorecards for [${selectedExam.examCode}]?`,
          html: `This will manually email detailed coding scorecards &amp; test-case breakdowns to <b>${rows.length}</b> candidate(s) one by one.`,
          icon: "question",
          showCancelButton: true,
          confirmButtonColor: "#4f46e5",
          confirmButtonText: `Yes, Send Scorecards (${rows.length})`,
        });
        if (!confirm.isConfirmed) return;
      }

      await runCodingMailDispatch(
        rowsToSend.map((r) => ({
          attemptId: r.attemptId,
          candidateName: r.candidateName,
          candidateEmail: r.candidateEmail,
          examCode: r.examCode,
        })),
        `Dispatching Scorecards — [${selectedExam.examCode}] ${selectedExam.title}`,
        "Sending detailed coding reports & test case results sequentially"
      );
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to load candidates for mail dispatch.", "error");
    } finally {
      setPreparingMailExam(false);
    }
  };

  const handleSaveExamTiming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetExamId || !selectedExam) return;
    const startMs = new Date(editExamStartTime).getTime();
    const endMs = new Date(editExamEndTime).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      Swal.fire("Invalid Exam Timing", "End time must be after Start time.", "warning");
      return;
    }
    setSavingTiming(true);
    try {
      await codingApi.updateAdminExam(targetExamId, {
        durationMinutes: Math.max(1, Number(editExamDuration) || 90),
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
      });
      setShowEditTiming(false);
      await loadData();
      Swal.fire("Schedule Updated", `${selectedExam.examCode} start/end timing saved.`, "success");
    } catch (err: any) {
      Swal.fire("Update Failed", err?.response?.data?.message || "Unable to update exam timing.", "error");
    } finally {
      setSavingTiming(false);
    }
  };

  const handleOpenSettings = async (initialTab: "scoring" | "security" = "scoring") => {
    if (!targetExamId) return;
    setSettingsTab(initialTab);
    setSettingsOpen(true);
    setLoadingSettings(true);
    try {
      const res = await codingApi.getAdminExamDetails(targetExamId);
      const s = res.settings || {};
      setScoringMode(s.scoringMode || "weighted");
      setSubmissionAggregation(s.submissionAggregation || "best");
      setMaxSubmissionsPerQuestion(Number(s.maxSubmissionsPerQuestion ?? 0));
      setExamQuestionsPerCandidate(Number(res.exam?.questionsPerCandidate ?? 0));
      setComparisonMode(s.outputComparison?.mode || "standard");
      setIgnoreTrailingSpaces(s.outputComparison?.ignoreTrailingSpaces ?? true);
      setIgnoreTrailingNewlines(s.outputComparison?.ignoreTrailingNewlines ?? true);
      setNormalizeCarriageReturn(s.outputComparison?.normalizeCarriageReturn ?? true);

      // Security settings hydration
      setEnableFullscreen(s.enableFullscreen ?? true);
      setRequireFullscreenBeforeStart(s.requireFullscreenBeforeStart ?? true);
      setEnableTabSwitchDetection(s.enableTabSwitchDetection ?? true);
      setMaxTabSwitches(Number(s.maxTabSwitches ?? 3));
      setMaxFullscreenExits(Number(s.maxFullscreenExits ?? 3));
      setViolationThreshold(Number(s.violationThreshold ?? 5));
      setThresholdAction(s.thresholdAction || "disable_attempts");
      setKeyboardEnabled(s.keyboardRestrictions?.enabled ?? true);
      setBlockCopyShortcut(s.keyboardRestrictions?.blockCopyShortcut ?? true);
      setBlockPasteShortcut(s.keyboardRestrictions?.blockPasteShortcut ?? true);
      setBlockCutShortcut(s.keyboardRestrictions?.blockCutShortcut ?? true);
      setBlockSelectAll(s.keyboardRestrictions?.blockSelectAll ?? false);
      setBlockInspectShortcuts(s.keyboardRestrictions?.blockInspectShortcuts ?? true);
      setBlockSavePrint(s.keyboardRestrictions?.blockSavePrint ?? true);
      setDisableCopyQuestion(s.clipboardRestrictions?.disableCopyQuestion ?? s.disableClipboard ?? true);
      setDisablePasteExternal(s.clipboardRestrictions?.disablePasteExternal ?? s.disableClipboard ?? true);
      setDisableCutCode(s.clipboardRestrictions?.disableCutCode ?? s.disableClipboard ?? true);
      setLogRestrictedAttempts(s.clipboardRestrictions?.logRestrictedAttempts ?? true);
      setEnableDevToolsMonitoring(s.enableDevToolsMonitoring ?? true);
      setAllowSafeExamBrowser(s.kioskMode?.allowSafeExamBrowser ?? true);
      setRequireManagedKiosk(s.kioskMode?.requireManagedKiosk ?? false);
    } catch (err: any) {
      setSettingsOpen(false);
      Swal.fire("Error", err?.response?.data?.message || "Failed to load exam settings.", "error");
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetExamId) return;
    setSavingSettings(true);
    try {
      await Promise.all([
        codingApi.updateAdminExam(targetExamId, {
          questionsPerCandidate: Math.max(0, Number(examQuestionsPerCandidate) || 0),
        }),
        codingApi.configureExamSettings(targetExamId, {
          scoringMode,
          submissionAggregation,
          maxSubmissionsPerQuestion: Math.max(0, Number(maxSubmissionsPerQuestion) || 0),
          outputComparison: {
            mode: comparisonMode,
            ignoreTrailingSpaces,
            ignoreTrailingNewlines,
            normalizeCarriageReturn,
          },
          enableFullscreen,
          requireFullscreenBeforeStart,
          enableTabSwitchDetection,
          maxTabSwitches: Math.max(1, Number(maxTabSwitches) || 3),
          maxFullscreenExits: Math.max(1, Number(maxFullscreenExits) || 3),
          violationThreshold: Math.max(1, Number(violationThreshold) || 5),
          thresholdAction,
          autoDisqualifyOnMaxViolations: thresholdAction === "disable_attempts",
          disableClipboard: disableCopyQuestion || disablePasteExternal || disableCutCode,
          clipboardRestrictions: {
            disableCopyQuestion,
            disablePasteExternal,
            disableCutCode,
            logRestrictedAttempts,
          },
          keyboardRestrictions: {
            enabled: keyboardEnabled,
            blockCopyShortcut,
            blockPasteShortcut,
            blockCutShortcut,
            blockSelectAll,
            blockInspectShortcuts,
            blockSavePrint,
          },
          enableDevToolsMonitoring,
          kioskMode: {
            allowSafeExamBrowser,
            requireManagedKiosk,
          },
        }),
      ]);
      await loadData();
      setSettingsOpen(false);
      Swal.fire("Settings Saved", "Random question draw count, evaluation rules, and security controls updated.", "success");
    } catch (err: any) {
      Swal.fire("Save Failed", err?.response?.data?.message || "Unable to update settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const selectedExam = useMemo(
    () => exams.find((ex) => ex._id === targetExamId) || null,
    [exams, targetExamId]
  );

  useEffect(() => {
    setExamQuestionsPerCandidate(Number(selectedExam?.questionsPerCandidate ?? 0));
    if (selectedExam) {
      setEditExamDuration(Number(selectedExam.durationMinutes || 90));
      setEditExamStartTime(toLocalDateTimeInput(selectedExam.startTime));
      setEditExamEndTime(toLocalDateTimeInput(selectedExam.endTime));
    } else {
      setShowEditTiming(false);
    }
  }, [selectedExam]);

  const handleSaveRandomQuestionCount = async () => {
    if (!targetExamId) return;
    setSavingExamDrawCount(true);
    try {
      const val = Math.max(0, Number(examQuestionsPerCandidate) || 0);
      await codingApi.updateAdminExam(targetExamId, { questionsPerCandidate: val });
      await loadData();
      Swal.fire({
        title: "Random Draw Updated",
        text:
          val > 0
            ? `Each student will randomly receive ${val} question(s) from the ${selectedExam?.questionIds?.length || 0}-question pool.`
            : "Students will receive all questions attached to this exam.",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Update Failed", err?.response?.data?.message || "Failed to update random draw count.", "error");
    } finally {
      setSavingExamDrawCount(false);
    }
  };

  const assignedTotalForExam =
    (selectedExam?.assignedCandidates?.length || 0) +
    (selectedExam?.assignedRegisterIds?.length || 0) +
    (selectedExam?.assignedBatches?.length || 0);

  const handleOpenAssignModal = async () => {
    if (!targetExamId) return;
    setAssignOpen(true);
    setSelectedStudentRegIds([]);
    setManualAssignInput("");
    setManualBatchInput("");
    setLoadingStudents(true);
    try {
      const res = await codingApi.listAssignableStudents();
      setAssignableStudents(res.students || []);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Could not load student directory.", "error");
    } finally {
      setLoadingStudents(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetExamId) return;

    const manualTokens = manualAssignInput
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    const candidateEmails = manualTokens.filter((t) => t.includes("@"));
    const manualRegs = manualTokens.filter((t) => !t.includes("@")).map((t) => t.toUpperCase());

    // Also include selected students' emails if registerId is absent
    const extraEmails: string[] = [];
    const selectedRegs: string[] = [];
    for (const id of selectedStudentRegIds) {
      if (id.includes("@")) extraEmails.push(id);
      else selectedRegs.push(id);
    }

    const batches = manualBatchInput
      .split(/[,;]+/)
      .map((b) => b.trim())
      .filter(Boolean);

    const finalEmails = [...new Set([...candidateEmails, ...extraEmails])];
    const finalRegs = [...new Set([...selectedRegs, ...manualRegs])];

    if (finalEmails.length === 0 && finalRegs.length === 0 && batches.length === 0) {
      Swal.fire("Select Students", "Select at least one student, register ID, email, or batch.", "info");
      return;
    }

    setAssigningStudents(true);
    try {
      await codingApi.assignAdminExam(targetExamId, {
        candidateEmails: finalEmails,
        registerIds: finalRegs,
        batches,
      });
      setAssignOpen(false);
      await loadData();
      Swal.fire(
        "Students Assigned",
        `Candidates can now launch [${selectedExam?.examCode}] from their Student Dashboard.`,
        "success"
      );
    } catch (err: any) {
      Swal.fire("Assignment Failed", err?.response?.data?.message || "Failed to assign students.", "error");
    } finally {
      setAssigningStudents(false);
    }
  };

  if (resolvingSession) {
    return (
      <div className="space-y-3">
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto border border-slate-200 shadow-sm bg-white rounded-2xl text-left">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-600" /> Admin Session Expired
          </CardTitle>
          <CardDescription className="text-xs">
            Your authorization token has expired. Click below to reconnect your logged-in Admin session or sign in again.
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
              if (!ok) navigate("/coreadmin-login");
            }}
            className="flex-1 bg-blue-600 hover:bg-blue-700 text-xs font-bold"
          >
            Reconnect Session
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/coreadmin-login")}
            className="text-xs font-bold"
          >
            Go to Login
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3.5 text-left">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white px-4 py-3 rounded-xl border border-slate-800 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-400 flex items-center justify-center shrink-0">
            <Code2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold tracking-tight text-white truncate">
              LeetCode-Style Problem Studio &amp; Question Bank
            </h2>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              Author or import public LeetCode problems, manage test cases, preview &amp; attach to coding drives
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={loadData}
            disabled={loading}
            className="bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 text-xs font-bold h-8 px-2.5 gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setActiveSection("drives");
              setShowCreateExam((v) => !v);
            }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <Layers className="h-3.5 w-3.5" /> New Exam
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingQuestion(null);
              setEditorOpen(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8 px-2.5 gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> New Question
          </Button>
        </div>
      </div>

      {/* Segmented Sub-Tabs (Matches NotePad Code & Lobby style) */}
      <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
        <button
          type="button"
          onClick={() => setActiveSection("drives")}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeSection === "drives"
              ? "bg-white text-indigo-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Coding Drives ({exams.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection("bank")}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeSection === "bank"
              ? "bg-white text-emerald-700 shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Question Bank ({questions.filter((q) => !q.isArchived).length})
        </button>
      </div>

      {/* Quick Create Coding Exam Panel */}
      {showCreateExam && activeSection === "drives" && (
        <Card className="border border-indigo-200 bg-indigo-50/40 rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-slate-900">Create Coding Examination</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCodingExam} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-2">
                <Label className="text-xs font-bold">Exam Title</Label>
                <Input value={newExamTitle} onChange={(e) => setNewExamTitle(e.target.value)} placeholder="Java SDE-1 Drive" required className="bg-white text-xs h-9" />
              </div>
              <div>
                <Label className="text-xs font-bold">Exam Code</Label>
                <Input value={newExamCode} onChange={(e) => setNewExamCode(e.target.value.toUpperCase())} placeholder="JAVA2026" required className="bg-white text-xs h-9 font-mono" />
              </div>
              <div>
                <Label className="text-xs font-bold">Duration (Mins)</Label>
                <Input type="number" min={10} value={newExamDuration} onChange={(e) => setNewExamDuration(Number(e.target.value))} className="bg-white text-xs h-9" />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs font-bold" title="0 = assign all questions in pool">
                  Random Qs / Student (0 = All)
                </Label>
                <Input
                  type="number"
                  min={0}
                  max={200}
                  value={newExamQuestionsPerCandidate}
                  onChange={(e) => setNewExamQuestionsPerCandidate(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0 = All"
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs font-bold">Start Date &amp; Time</Label>
                <Input
                  type="datetime-local"
                  value={newExamStartTime}
                  onChange={(e) => setNewExamStartTime(e.target.value)}
                  required
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs font-bold">End Date &amp; Time</Label>
                <Input
                  type="datetime-local"
                  value={newExamEndTime}
                  onChange={(e) => setNewExamEndTime(e.target.value)}
                  required
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="md:col-span-2">
                <Button type="submit" disabled={creatingExam} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-9">
                  {creatingExam ? "Creating..." : "Create & Publish Exam"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 1: ALL CREATED CODING DRIVES */}
      {activeSection === "drives" && (
        <div className="space-y-3.5">
          <Card className="border border-slate-200 bg-white rounded-2xl shadow-sm overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-black text-slate-900">
                  Created Coding Examinations ({exams.length})
                </CardTitle>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Select a coding drive below to manage its question pool, timing, results, or live monitor.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setShowCreateExam(true)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-8 px-3 gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> Create Coding Drive
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {exams.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No coding examinations created yet. Click <strong>Create Coding Drive</strong> to get started.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                        <th className="px-4 py-2.5">Exam Title</th>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Schedule Window</th>
                        <th className="px-4 py-2.5 text-center">Duration</th>
                        <th className="px-4 py-2.5 text-center">Pool / Draw</th>
                        <th className="px-4 py-2.5 text-center">Status</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {exams.map((ex) => {
                        const isSelected = ex._id === targetExamId;
                        const poolLen = ex.questionIds?.length || 0;
                        const drawLabel = ex.questionsPerCandidate ? `${ex.questionsPerCandidate}/Stu` : "All";
                        return (
                          <tr
                            key={ex._id}
                            onClick={() => setTargetExamId(ex._id)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? "bg-indigo-50/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <td className="px-4 py-2.5 font-bold text-slate-900">
                              <div className="flex items-center gap-2">
                                {isSelected && (
                                  <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                                )}
                                <span>{ex.title}</span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge className="bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[10px]">
                                {ex.examCode}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                              {ex.startTime
                                ? new Date(ex.startTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                                : "N/A"}
                              {" → "}
                              {ex.endTime
                                ? new Date(ex.endTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                                : "N/A"}
                            </td>
                            <td className="px-4 py-2.5 text-center font-semibold text-slate-700 whitespace-nowrap">
                              {ex.durationMinutes} min
                            </td>
                            <td className="px-4 py-2.5 text-center whitespace-nowrap">
                              <Badge variant="outline" className="text-[10px] font-bold border-blue-200 bg-blue-50 text-blue-700">
                                {poolLen} Pool · {drawLabel}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <Badge
                                className={
                                  ex.isResultReleased
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]"
                                    : "bg-slate-100 text-slate-600 border border-slate-200 text-[10px]"
                                }
                              >
                                {ex.isResultReleased ? "Released" : "Active"}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              <Button
                                type="button"
                                size="sm"
                                variant={isSelected ? "default" : "outline"}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTargetExamId(ex._id);
                                }}
                                className={`h-7 px-2.5 text-[10px] font-bold ${
                                  isSelected ? "bg-indigo-600 text-white" : ""
                                }`}
                              >
                                {isSelected ? "Selected" : "Manage"}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

      {/* Selected Exam Controls Card */}
      <Card className="border border-slate-200 bg-white rounded-xl shadow-sm">
        <CardContent className="p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                4-Step Coding Exam Setup
              </h3>
              <span className="text-[11px] text-slate-400 hidden md:inline">
                Create/select exam -&gt; attach checked questions -&gt; share code -&gt; monitor live
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={targetExamId}
                onChange={(e) => setTargetExamId(e.target.value)}
                className="h-8 px-2.5 rounded-lg border border-indigo-300 bg-indigo-50/50 text-xs font-bold text-slate-900 min-w-[220px]"
              >
                <option value="">-- Select Target Coding Exam --</option>
                {exams.map((ex) => (
                  <option key={ex._id} value={ex._id}>
                    [{ex.examCode}] {ex.title} ({ex.questionIds?.length || 0} Pool
                    {ex.questionsPerCandidate ? ` • ${ex.questionsPerCandidate}/Student` : " • All"})
                  </option>
                ))}
              </select>
              {selectedExam && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowEditTiming((v) => !v)}
                    title="Edit Exam Start Time, End Time, and Duration"
                    className="h-8 px-2 text-xs font-bold text-indigo-700 border-indigo-200 hover:bg-indigo-50 gap-1"
                  >
                    <Clock className="h-3 w-3" /> {showEditTiming ? "Close Timing" : "Edit Timing"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleDeleteExam}
                    title={`Delete ${selectedExam.examCode}`}
                    className="h-8 px-2 text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 gap-1"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </Button>
                </>
              )}
            </div>
          </div>

          {selectedExam && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                  <Clock className="h-3.5 w-3.5 text-indigo-600" /> Schedule:
                </span>
                <span>
                  Start:{" "}
                  <strong className="text-slate-900">
                    {selectedExam.startTime ? new Date(selectedExam.startTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "N/A"}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  End:{" "}
                  <strong className="text-slate-900">
                    {selectedExam.endTime ? new Date(selectedExam.endTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "N/A"}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Duration: <strong className="text-slate-900">{selectedExam.durationMinutes} mins</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!targetExamId || togglingRelease}
                  onClick={handleToggleReleaseExam}
                  className={`h-7 text-[11px] font-bold gap-1 px-2.5 whitespace-nowrap ${
                    selectedExam?.isResultReleased
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                      : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                  }`}
                  title="Release or hide coding scores in Student Portal"
                >
                  {selectedExam?.isResultReleased ? <Unlock className="h-3 w-3 shrink-0" /> : <Lock className="h-3 w-3 shrink-0" />}
                  <span>{selectedExam?.isResultReleased ? "Released" : "Release Results"}</span>
                </Button>
                {(selectedExam?.mailStats?.emailedCount || 0) > 0 && (
                  <button
                    type="button"
                    disabled={!targetExamId || preparingMailExam || mailModal.sending}
                    onClick={handleViewCodingSentMailData}
                    title="View sent & pending mail delivery details"
                    className={`h-7 px-2.5 text-[11px] gap-1 font-bold rounded-md border inline-flex items-center whitespace-nowrap transition ${
                      (selectedExam?.mailStats?.pendingCount || 0) === 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    <span>
                      Mails Sent: {selectedExam.mailStats?.emailedCount}/{selectedExam.mailStats?.totalResults}
                    </span>
                  </button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!targetExamId || preparingMailExam || mailModal.sending}
                  onClick={handleOpenSendCodingExamMails}
                  className={`h-7 text-[11px] font-bold gap-1 px-2.5 whitespace-nowrap ${
                    (selectedExam?.mailStats?.emailedCount || 0) > 0
                      ? "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                      : "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                  }`}
                  title={
                    (selectedExam?.mailStats?.emailedCount || 0) > 0
                      ? "Resend coding scorecards or email pending candidates"
                      : "Send detailed coding scorecards & test case results via email one by one"
                  }
                >
                  {preparingMailExam ? (
                    <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                  ) : (selectedExam?.mailStats?.emailedCount || 0) > 0 ? (
                    <RotateCcw className="h-3 w-3 shrink-0" />
                  ) : (
                    <Mail className="h-3 w-3 shrink-0" />
                  )}
                  <span>{(selectedExam?.mailStats?.emailedCount || 0) > 0 ? "Resend Mail" : "Send Mails"}</span>
                </Button>
              </div>
              {showEditTiming && (
                <form onSubmit={handleSaveExamTiming} className="w-full pt-2 mt-1 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                  <div>
                    <Label className="text-[11px] font-bold">Start Date &amp; Time</Label>
                    <Input
                      type="datetime-local"
                      value={editExamStartTime}
                      onChange={(e) => setEditExamStartTime(e.target.value)}
                      required
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold">End Date &amp; Time</Label>
                    <Input
                      type="datetime-local"
                      value={editExamEndTime}
                      onChange={(e) => setEditExamEndTime(e.target.value)}
                      required
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold">Duration (Minutes)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={editExamDuration}
                      onChange={(e) => setEditExamDuration(Math.max(1, Number(e.target.value) || 90))}
                      required
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={savingTiming}
                    size="sm"
                    className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    {savingTiming ? "Saving..." : "Save Timing"}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 items-stretch">
            {/* Step 1 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase text-indigo-600">1 • Exam</span>
                <Badge className={selectedExam ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0.5" : "bg-slate-200 text-slate-600 text-[9px] px-1.5 py-0.5"}>
                  {selectedExam ? selectedExam.examCode : "None"}
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCreateExam((v) => !v)}
                className="w-full h-8 text-[11px] font-bold gap-1 bg-white whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span>{showCreateExam ? "Close Form" : "Create Exam"}</span>
              </Button>
            </div>

            {/* Step 2 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase text-blue-600">2 • Pool &amp; Draw</span>
                <Badge className={(selectedExam?.questionIds?.length || 0) > 0 ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0.5" : "bg-amber-100 text-amber-800 text-[9px] px-1.5 py-0.5"}>
                  {selectedExam?.questionIds?.length || 0} Pool ·{" "}
                  {(selectedExam?.questionsPerCandidate || 0) > 0 ? `${selectedExam?.questionsPerCandidate}/Stu` : "All"}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  disabled={attaching || selectedQuestionIds.length === 0 || !targetExamId}
                  onClick={handleAttachSelectedToExam}
                  className="flex-1 h-8 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold gap-1 px-2 whitespace-nowrap"
                >
                  <Send className="h-3 w-3 shrink-0" />
                  <span>{attaching ? "Saving..." : `Add (${selectedQuestionIds.length})`}</span>
                </Button>
                {selectedExam && (
                  <div className="flex items-center gap-1 shrink-0" title="Random questions served per student (0 = all)">
                    <Input
                      type="number"
                      min={0}
                      max={200}
                      value={examQuestionsPerCandidate}
                      onChange={(e) => setExamQuestionsPerCandidate(Math.max(0, Number(e.target.value) || 0))}
                      className="w-12 h-8 text-[11px] px-1.5 bg-white text-center font-bold"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingExamDrawCount}
                      onClick={handleSaveRandomQuestionCount}
                      className="h-8 px-2 text-[10px] font-bold bg-white border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                      {savingExamDrawCount ? "..." : "Set"}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Step 3 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase text-amber-700">3 • Share &amp; Test</span>
                <Badge className={assignedTotalForExam > 0 ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0.5" : "bg-slate-200 text-slate-700 text-[9px] px-1.5 py-0.5"}>
                  {assignedTotalForExam} Joined
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedExam}
                  onClick={async () => {
                    if (!selectedExam) return;
                    try {
                      await navigator.clipboard.writeText(selectedExam.examCode);
                      Swal.fire({
                        title: "Exam Code Copied",
                        text: `Students join on Student Dashboard using code: ${selectedExam.examCode}`,
                        icon: "success",
                        timer: 1800,
                        showConfirmButton: false,
                      });
                    } catch {
                      Swal.fire("Share Exam Code", `Students join using code: ${selectedExam.examCode}`, "info");
                    }
                  }}
                  className="h-8 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold gap-1 px-2 whitespace-nowrap"
                >
                  <Copy className="h-3 w-3 shrink-0" />
                  <span className="truncate">{selectedExam ? selectedExam.examCode : "Select"}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!selectedExam}
                  onClick={() => {
                    if (!selectedExam) return;
                    navigate(`/coding-exam/${selectedExam._id}`);
                  }}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1 px-2 whitespace-nowrap"
                  title="Launch this coding exam as a student to test compiler & workflow"
                >
                  <Play className="h-3 w-3 fill-current shrink-0" />
                  <span>Test IDE</span>
                </Button>
              </div>
            </div>

            {/* Step 4 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase text-emerald-700">4 • Monitor &amp; Rules</span>
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!targetExamId}
                  onClick={() => handleOpenSettings("scoring")}
                  className="h-8 text-[11px] font-bold gap-1 bg-white px-2 whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3 w-3 text-indigo-600 shrink-0" />
                  <span>Rules</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!targetExamId}
                  onClick={() => setLiveMonitorOpen(true)}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1 px-2 whitespace-nowrap"
                >
                  <Activity className="h-3 w-3 shrink-0" />
                  <span>Live</span>
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
        </div>
      )}

      {/* TAB 2: QUESTION BANK */}
      {activeSection === "bank" && (
        <div className="space-y-3.5">
          {selectedQuestionIds.length > 0 && (
            <div className="p-3 rounded-xl border border-blue-200 bg-blue-50 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-blue-900">
                {selectedQuestionIds.length} question{selectedQuestionIds.length === 1 ? "" : "s"} selected — attach to a Coding Drive:
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={targetExamId}
                  onChange={(e) => setTargetExamId(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border border-blue-300 bg-white text-xs font-bold text-slate-900 min-w-[210px]"
                >
                  <option value="">-- Choose Coding Drive --</option>
                  {exams.map((ex) => (
                    <option key={ex._id} value={ex._id}>
                      [{ex.examCode}] {ex.title}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  disabled={attaching || !targetExamId}
                  onClick={handleAttachSelectedToExam}
                  className="h-8 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1 px-3"
                >
                  <Send className="h-3 w-3" />
                  {attaching ? "Attaching..." : `Attach (${selectedQuestionIds.length})`}
                </Button>
              </div>
            </div>
          )}

      {/* Search & Filters Bar */}
      <Card className="border border-slate-200 shadow-sm bg-white rounded-2xl">
        <CardContent className="pt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search questions by title, description, or topic..."
                className="pl-9 text-xs"
              />
            </div>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">All Topics</option>
              {allTopics.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={!showArchived ? "default" : "outline"}
                onClick={() => setShowArchived(false)}
                className="h-8 text-xs font-bold"
              >
                Active Questions ({questions.filter((q) => !q.isArchived).length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showArchived ? "default" : "outline"}
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs font-bold"
              >
                Archived ({questions.filter((q) => q.isArchived).length})
              </Button>
              {!showArchived && selectableQuestions.length > 0 && (
                <label className="inline-flex items-center gap-2 h-8 px-2.5 rounded-md border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 cursor-pointer text-xs font-bold text-blue-800 select-none">
                  <input
                    type="checkbox"
                    checked={allSelectableSelected}
                    onChange={handleToggleSelectAllQuestions}
                    className="h-4 w-4 rounded border-blue-300 text-blue-600"
                  />
                  <span>
                    {allSelectableSelected ? "Deselect All" : "Select All"} ({selectableQuestions.length})
                  </span>
                </label>
              )}
              {selectedQuestionIds.length > 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
                  <span>{selectedQuestionIds.length} Selected</span>
                  <button
                    type="button"
                    onClick={() => setSelectedQuestionIds([])}
                    className="text-red-600 hover:text-red-700 underline text-[11px]"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!targetExamId}
                onClick={() => setSecurityDashboardOpen(true)}
                className="h-8 text-xs font-bold gap-1.5"
              >
                <Shield className="h-3.5 w-3.5 text-emerald-600" />
                Violation Audit
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Questions List */}
      <div className="grid grid-cols-1 gap-3">
        {loading && questions.length === 0 ? (
          <CardListSkeleton count={4} />
        ) : filteredQuestions.length === 0 ? (
          <Card className="border border-slate-200 bg-white rounded-2xl p-10 text-center text-slate-500 text-sm">
            No coding questions match your filters. Click <strong>Create Coding Question</strong> to add one.
          </Card>
        ) : (
          filteredQuestions.map((q) => {
            const isSelected = selectedQuestionIds.includes(q._id);
            const isReady = q.validation?.valid !== false;

            return (
              <Card key={q._id} className="border border-slate-200 bg-white rounded-2xl shadow-xs hover:border-slate-300 transition-all">
                <CardContent className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={!!q.isArchived}
                      onChange={() =>
                        setSelectedQuestionIds((prev) =>
                          prev.includes(q._id) ? prev.filter((id) => id !== q._id) : [...prev, q._id]
                        )
                      }
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-black text-slate-900">{q.title}</h3>
                        <Badge
                          className={
                            q.difficulty === "Easy"
                              ? "bg-emerald-100 text-emerald-800 text-[10px]"
                              : q.difficulty === "Hard"
                              ? "bg-red-100 text-red-800 text-[10px]"
                              : "bg-amber-100 text-amber-800 text-[10px]"
                          }
                        >
                          {q.difficulty}
                        </Badge>
                        <Badge className="bg-slate-100 text-slate-700 text-[10px] font-mono">
                          {q.maxMarks} Marks
                        </Badge>
                        {isReady ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Java Validated
                          </Badge>
                        ) : (
                          <Badge
                            title={(q.validation?.issues || []).join(" • ")}
                            className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] gap-1"
                          >
                            <AlertTriangle className="h-3 w-3" /> {(q.validation?.issues || [])[0] || "Needs Review"}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>Sample/Visible Cases: <strong>{q.sampleCount ?? 0}</strong></span>
                        <span>•</span>
                        <span>Hidden Cases: <strong>{q.hiddenCount ?? 0}</strong></span>
                        <span>•</span>
                        <span>TL: {q.timeLimitMs}ms / ML: {q.memoryLimitMb}MB</span>
                        {(q.topicTags || []).map((tag, i) => (
                          <span key={i} className="bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenPreview(q)}
                      className="h-8 text-xs font-bold gap-1"
                    >
                      <Eye className="h-3.5 w-3.5 text-blue-600" /> Preview
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingQuestion(q);
                        setEditorOpen(true);
                      }}
                      className="h-8 text-xs font-bold gap-1"
                    >
                      <Pencil className="h-3.5 w-3.5 text-amber-600" /> Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleArchive(q)}
                      className="h-8 text-xs font-bold gap-1"
                    >
                      {q.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" /> Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5 text-slate-500" /> Archive
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteQuestion(q)}
                      className="h-8 text-xs font-bold gap-1 text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <CodingQuestionEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingQuestion={editingQuestion}
        onSaved={loadData}
      />

      {/* Student-View Preview Modal */}
      <CodingQuestionPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        question={previewQuestion}
        testCases={previewCases}
      />

      {/* Exam Evaluation & Security Engine Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden text-left">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-black text-slate-900">
                  Evaluation &amp; Security Policy Settings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 px-5 pt-3 border-b border-slate-100 bg-white">
              <button
                type="button"
                onClick={() => setSettingsTab("scoring")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors ${
                  settingsTab === "scoring"
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                Scoring &amp; Output Comparison
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab("security")}
                className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 ${
                  settingsTab === "security"
                    ? "border-emerald-600 text-emerald-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Shield className="h-3.5 w-3.5" /> Security &amp; Proctoring Controls
              </button>
            </div>

            {loadingSettings ? (
              <FormModalSkeleton rows={6} />
            ) : (
              <form onSubmit={handleSaveSettings} className="p-5 space-y-4 overflow-y-auto">
                {settingsTab === "scoring" ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Scoring Mode</Label>
                        <select
                          value={scoringMode}
                          onChange={(e) => setScoringMode(e.target.value as any)}
                          className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="weighted">Weighted Test Cases (Full/Partial)</option>
                          <option value="partial_equal">Partial Equal Split (Passed / Total)</option>
                          <option value="all_or_nothing">All or Nothing (Full or Zero)</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Submission Aggregation</Label>
                        <select
                          value={submissionAggregation}
                          onChange={(e) => setSubmissionAggregation(e.target.value as any)}
                          className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="best">Best Submission Score</option>
                          <option value="last">Last Submission Score</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <Label className="text-xs font-bold text-indigo-950">
                          Randomized Questions Per Student (Pool Draw)
                        </Label>
                        <p className="text-[11px] text-slate-600">
                          Set how many random questions each candidate receives from the attached question pool (
                          {selectedExam?.questionIds?.length || 0} in pool). Use <strong>0</strong> to serve all attached questions.
                        </p>
                      </div>
                      <Input
                        type="number"
                        min={0}
                        max={200}
                        value={examQuestionsPerCandidate}
                        onChange={(e) => setExamQuestionsPerCandidate(Math.max(0, Number(e.target.value) || 0))}
                        className="w-24 h-9 text-xs font-bold bg-white text-center shrink-0"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Max Submissions / Question</Label>
                        <Input
                          type="number"
                          min={0}
                          value={maxSubmissionsPerQuestion}
                          onChange={(e) => setMaxSubmissionsPerQuestion(Math.max(0, Number(e.target.value) || 0))}
                          className="h-9 text-xs"
                        />
                        <p className="text-[11px] text-slate-400">Set 0 for unlimited submissions.</p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Output Comparison Mode</Label>
                        <select
                          value={comparisonMode}
                          onChange={(e) => setComparisonMode(e.target.value as any)}
                          className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="standard">Standard (Line-safe whitespace normalization)</option>
                          <option value="strict">Strict (Byte-exact match)</option>
                          <option value="ignore_whitespace">Ignore Whitespace / Blank Lines</option>
                          <option value="case_insensitive">Case Insensitive + Standard Whitespace</option>
                        </select>
                      </div>
                    </div>

                    {comparisonMode !== "strict" && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Normalization Rules
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={normalizeCarriageReturn}
                            onChange={(e) => setNormalizeCarriageReturn(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Normalize Windows carriage returns (\r\n -&gt; \n)
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ignoreTrailingSpaces}
                            onChange={(e) => setIgnoreTrailingSpaces(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Ignore trailing spaces on each line
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ignoreTrailingNewlines}
                            onChange={(e) => setIgnoreTrailingNewlines(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Ignore trailing blank lines at EOF
                        </label>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Max Tab / Focus Switches</Label>
                        <Input
                          type="number"
                          min={1}
                          value={maxTabSwitches}
                          onChange={(e) => setMaxTabSwitches(Math.max(1, Number(e.target.value) || 1))}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Max Fullscreen Exits</Label>
                        <Input
                          type="number"
                          min={1}
                          value={maxFullscreenExits}
                          onChange={(e) => setMaxFullscreenExits(Math.max(1, Number(e.target.value) || 1))}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Overall Violation Threshold</Label>
                        <Input
                          type="number"
                          min={1}
                          value={violationThreshold}
                          onChange={(e) => setViolationThreshold(Math.max(1, Number(e.target.value) || 1))}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-slate-700">Action After Threshold</Label>
                        <select
                          value={thresholdAction}
                          onChange={(e) => setThresholdAction(e.target.value as any)}
                          className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="warn">Issue Warning Only</option>
                          <option value="flag_review">Flag for Administrator Review</option>
                          <option value="disable_attempts">Terminate Directly &amp; Disable Attempts</option>
                          <option value="auto_submit">Automatically Submit Exam</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Fullscreen &amp; Focus Monitoring
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={enableFullscreen} onChange={(e) => setEnableFullscreen(e.target.checked)} />
                          Enable fullscreen monitoring
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={requireFullscreenBeforeStart} onChange={(e) => setRequireFullscreenBeforeStart(e.target.checked)} />
                          Require fullscreen before starting
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={enableTabSwitchDetection} onChange={(e) => setEnableTabSwitchDetection(e.target.checked)} />
                          Monitor tab switching &amp; window blur
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={enableDevToolsMonitoring} onChange={(e) => setEnableDevToolsMonitoring(e.target.checked)} />
                          Best-effort DevTools monitoring
                        </label>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Copy / Paste &amp; Kiosk Controls
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={disableCopyQuestion} onChange={(e) => setDisableCopyQuestion(e.target.checked)} />
                          Disable copying question text
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={disablePasteExternal} onChange={(e) => setDisablePasteExternal(e.target.checked)} />
                          Disable pasting external code
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={disableCutCode} onChange={(e) => setDisableCutCode(e.target.checked)} />
                          Disable cutting code
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={logRestrictedAttempts} onChange={(e) => setLogRestrictedAttempts(e.target.checked)} />
                          Log restricted clipboard/shortcut attempts
                        </label>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Keyboard Shortcuts &amp; Kiosk Mode
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={keyboardEnabled} onChange={(e) => setKeyboardEnabled(e.target.checked)} />
                          Enable keyboard shortcut restrictions
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={blockInspectShortcuts} onChange={(e) => setBlockInspectShortcuts(e.target.checked)} />
                          Block F12 / DevTools / View Source (Ctrl/Cmd+U)
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={blockSavePrint} onChange={(e) => setBlockSavePrint(e.target.checked)} />
                          Block Save &amp; Print (Ctrl/Cmd+S/P)
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={blockSelectAll} onChange={(e) => setBlockSelectAll(e.target.checked)} />
                          Restrict Select All (Ctrl/Cmd+A)
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={allowSafeExamBrowser} onChange={(e) => setAllowSafeExamBrowser(e.target.checked)} />
                          Safe Exam Browser (SEB) compatible mode
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={requireManagedKiosk} onChange={(e) => setRequireManagedKiosk(e.target.checked)} />
                          Recommend managed kiosk advisory banner
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button type="button" variant="outline" size="sm" onClick={() => setSettingsOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={savingSettings} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                    {savingSettings ? "Saving..." : "Save Policy Settings"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Admin Security Audit Dashboard Modal */}
      <CodingSecurityDashboardModal
        open={securityDashboardOpen}
        examId={targetExamId}
        onClose={() => setSecurityDashboardOpen(false)}
      />

      {/* Live Student Monitor Modal */}
      {liveMonitorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-50 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden text-left">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5">
                <Activity className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-black">Live Student Examination Monitor</h3>
                  <p className="text-[11px] text-slate-400">
                    Real-time attendance, active question progress, remaining time, and proctor intervention.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveMonitorOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <CodingLiveMonitor exams={exams} initialExamId={targetExamId} />
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Simple Assign Students Modal */}
      {assignOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden text-left">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-amber-600" />
                <h3 className="text-sm font-black text-slate-900">
                  Assign Students to [{selectedExam?.examCode}] {selectedExam?.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-5 space-y-4 overflow-y-auto">
              {/* Already Assigned Summary */}
              {assignedTotalForExam > 0 && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                  <div className="font-bold">Currently Assigned Targets:</div>
                  {selectedExam?.assignedRegisterIds?.length ? (
                    <div className="font-mono text-[11px]">
                      Register IDs ({selectedExam.assignedRegisterIds.length}):{" "}
                      {selectedExam.assignedRegisterIds.slice(0, 12).join(", ")}
                      {selectedExam.assignedRegisterIds.length > 12 ? "..." : ""}
                    </div>
                  ) : null}
                  {selectedExam?.assignedCandidates?.length ? (
                    <div className="font-mono text-[11px]">
                      Emails ({selectedExam.assignedCandidates.length}):{" "}
                      {selectedExam.assignedCandidates.slice(0, 8).join(", ")}
                      {selectedExam.assignedCandidates.length > 8 ? "..." : ""}
                    </div>
                  ) : null}
                  {selectedExam?.assignedBatches?.length ? (
                    <div className="font-mono text-[11px]">
                      Batches: {selectedExam.assignedBatches.join(", ")}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Registered Students Directory Picker */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-bold text-slate-700">
                    Pick Registered Students ({selectedStudentRegIds.length} selected)
                  </Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const allKeys = assignableStudents
                          .map((s) => (s.registerId || s.rollNumber || s.email || "").trim())
                          .filter(Boolean);
                        setSelectedStudentRegIds(allKeys);
                      }}
                      className="h-7 text-[11px]"
                    >
                      Select All ({assignableStudents.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedStudentRegIds([])}
                      className="h-7 text-[11px]"
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                <Input
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Filter student by name, register ID, or email..."
                  className="h-8 text-xs"
                />

                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                  {loadingStudents ? (
                    <div className="p-2">
                      <TableSkeleton rows={4} cols={2} />
                    </div>
                  ) : assignableStudents.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No students in directory yet. Enter Register IDs or emails manually below.
                    </div>
                  ) : (
                    assignableStudents
                      .filter((s) => {
                        const q = studentSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${s.name || ""} ${s.registerId || ""} ${s.rollNumber || ""} ${s.email || ""}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .map((s) => {
                        const key = (s.registerId || s.rollNumber || s.email || "").trim();
                        if (!key) return null;
                        const checked = selectedStudentRegIds.includes(key);
                        return (
                          <label
                            key={s._id}
                            className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedStudentRegIds((prev) => [...prev, key]);
                                  } else {
                                    setSelectedStudentRegIds((prev) => prev.filter((k) => k !== key));
                                  }
                                }}
                              />
                              <div>
                                <div className="font-bold text-slate-800">{s.name || key}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {s.registerId || s.rollNumber || "No RegID"} • {s.email || "No Email"}
                                </div>
                              </div>
                            </div>
                            {s.batch && (
                              <Badge className="bg-slate-100 text-slate-700 text-[10px]">{s.batch}</Badge>
                            )}
                          </label>
                        );
                      })
                  )}
                </div>
              </div>

              {/* Quick Paste / Batch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-slate-700">
                    Or Paste Register IDs / Emails
                  </Label>
                  <Input
                    value={manualAssignInput}
                    onChange={(e) => setManualAssignInput(e.target.value)}
                    placeholder="e.g. 23691A3343, student@college.edu"
                    className="h-9 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-slate-700">Assign Batches (Optional)</Label>
                  <Input
                    value={manualBatchInput}
                    onChange={(e) => setManualBatchInput(e.target.value)}
                    placeholder="e.g. CSE-2026, ECE-A"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <Button type="button" variant="outline" size="sm" onClick={() => setAssignOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={assigningStudents}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                  {assigningStudents ? "Assigning..." : "Assign Students Now"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live One-by-One Coding Scorecard Mail Dispatch Modal */}
      {mailModal.open && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden text-left">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                {mailModal.sending ? (
                  <Loader2 className="h-5 w-5 text-blue-400 animate-spin" />
                ) : mailModal.failedCount > 0 ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                )}
                <div>
                  <h3 className="text-sm font-black">{mailModal.title}</h3>
                  <p className="text-[11px] text-slate-400">{mailModal.subtitle}</p>
                </div>
              </div>
              <Badge className="bg-blue-500/20 text-blue-200 border border-blue-400/30 font-mono text-xs">
                {mailModal.processed} / {mailModal.total}
              </Badge>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span>
                    {mailModal.sending
                      ? "Sending coding scorecard emails sequentially..."
                      : mailModal.stopped
                        ? "Mail dispatch stopped by admin"
                        : "Mail delivery log"}
                  </span>
                  <span>
                    {mailModal.total > 0
                      ? Math.round((mailModal.processed / mailModal.total) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{
                      width: `${
                        mailModal.total > 0
                          ? Math.round((mailModal.processed / mailModal.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMailModal((prev) => ({ ...prev, filter: "all" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      mailModal.filter === "all"
                        ? "bg-slate-800 text-white border-slate-800"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    All: {mailModal.total}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMailModal((prev) => ({ ...prev, filter: "success" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      mailModal.filter === "success"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    Sent: {mailModal.successCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMailModal((prev) => ({ ...prev, filter: "failed" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      mailModal.filter === "failed"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    Failed: {mailModal.failedCount}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMailModal((prev) => ({ ...prev, filter: "remaining" }))}
                    className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${
                      mailModal.filter === "remaining"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-blue-50 text-blue-700 border-blue-200"
                    }`}
                  >
                    Remaining: {Math.max(0, mailModal.total - mailModal.successCount)}
                  </button>
                </div>
              </div>

              {mailModal.sending && mailModal.currentEmail && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-3">
                  <Loader2 className="h-5 w-5 text-blue-600 animate-spin shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-blue-900 uppercase">
                      Sending ({mailModal.processed + 1} of {mailModal.total})
                    </div>
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {mailModal.currentName}{" "}
                      <span className="font-mono text-[11px] text-blue-700">
                        ({mailModal.currentEmail})
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {mailModal.items
                  .map((it, idx) => ({ it, idx }))
                  .filter(({ it }) => {
                    if (mailModal.filter === "success") return it.status === "success";
                    if (mailModal.filter === "failed") return it.status === "failed";
                    if (mailModal.filter === "remaining") return it.status === "queued" || it.status === "sending";
                    return true;
                  })
                  .map(({ it, idx }) => (
                    <div
                      key={`${it.attemptId}-${idx}`}
                      className={`px-3 py-2 flex items-center justify-between gap-3 text-xs ${
                        it.status === "sending" ? "bg-blue-50/70" : "bg-white"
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
                        {it.score !== undefined && it.maxScore !== undefined && (
                          <span className="font-mono text-[11px] font-bold text-slate-700">
                            {it.score}/{it.maxScore}
                          </span>
                        )}
                        {it.status === "sending" && (
                          <Badge className="bg-blue-100 text-blue-700 text-[10px] gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" /> Sending
                          </Badge>
                        )}
                        {it.status === "success" && (
                          <Badge className="bg-emerald-100 text-emerald-800 text-[10px] gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Sent
                          </Badge>
                        )}
                        {it.status === "failed" && (
                          <Badge className="bg-red-100 text-red-800 text-[10px] gap-1">
                            <XCircle className="h-3 w-3" /> Failed
                          </Badge>
                        )}
                        {it.status === "queued" && (
                          <Badge className="bg-slate-100 text-slate-500 text-[10px] gap-1">
                            <Clock className="h-3 w-3" /> Pending
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                {mailModal.sending ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      mailAbortRef.current = true;
                    }}
                    className="text-xs font-bold rounded-xl"
                  >
                    Stop Sending
                  </Button>
                ) : (
                  <>
                    {mailModal.items.some((it) => it.status === "failed" || it.status === "queued") && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const pendingTargets = mailModal.items
                            .filter((it) => it.status === "failed" || it.status === "queued")
                            .map((it) => ({
                              attemptId: it.attemptId,
                              candidateName: it.candidateName,
                              candidateEmail: it.candidateEmail,
                              examCode: it.examCode,
                            }));
                          runCodingMailDispatch(
                            pendingTargets,
                            "Retrying Pending & Failed Scorecards",
                            "Dispatching coding reports one-by-one"
                          );
                        }}
                        className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl gap-1.5"
                      >
                        <Mail className="h-3.5 w-3.5" /> Send Pending / Retry (
                        {mailModal.items.filter((it) => it.status === "failed" || it.status === "queued").length})
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setMailModal((prev) => ({ ...prev, open: false }))}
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

export default CodingQuestionBank;
