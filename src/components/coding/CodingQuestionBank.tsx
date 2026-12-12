import React, { useState, useEffect, useMemo, useCallback } from "react";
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CardListSkeleton, FormModalSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi, getCodingToken } from "@/services/codingApi";
import {
  CodingAssignableStudent,
  CodingExamSummary,
  CodingQuestionItem,
  CodingSampleTestCase,
} from "@/types/coding";
import CodingQuestionEditorModal from "./CodingQuestionEditorModal";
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
  const [hasToken, setHasToken] = useState(!!getCodingToken());
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authenticating, setAuthenticating] = useState(false);

  const [questions, setQuestions] = useState<CodingQuestionItem[]>([]);
  const [exams, setExams] = useState<CodingExamSummary[]>([]);
  const [loading, setLoading] = useState(false);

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
    "flag_review"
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
        setHasToken(false);
      } else {
        console.error("Failed to load coding bank:", err);
      }
    } finally {
      setLoading(false);
    }
  }, [targetExamId]);

  useEffect(() => {
    // Attempt silent token issue for default coreadmin session if token missing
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
      if (getCodingToken()) {
        setHasToken(true);
      }
    };
    ensureSession();
  }, []);

  useEffect(() => {
    if (hasToken) loadData();
  }, [hasToken, loadData]);

  const handleManualUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthenticating(true);
    try {
      await codingApi.issueToken({ email: authEmail.trim(), password: authPassword });
      setHasToken(true);
    } catch (err: any) {
      Swal.fire("Authentication Failed", err?.response?.data?.message || "Invalid credentials.", "error");
    } finally {
      setAuthenticating(false);
    }
  };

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
      setThresholdAction(s.thresholdAction || "flag_review");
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

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto border border-slate-200 shadow-sm bg-white rounded-2xl text-left">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-blue-600" /> Verify Coding Bank Session
          </CardTitle>
          <CardDescription className="text-xs">
            Sign in with your Examiner or Admin credentials to access the protected Coding Question Bank API.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManualUnlock} className="space-y-3">
            <div>
              <Label className="text-xs font-bold">Email</Label>
              <Input type="email" value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} required className="text-xs" />
            </div>
            <div>
              <Label className="text-xs font-bold">Password</Label>
              <Input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} required className="text-xs" />
            </div>
            <Button type="submit" disabled={authenticating} className="w-full bg-blue-600 hover:bg-blue-700 text-xs font-bold">
              {authenticating ? "Authenticating..." : "Unlock Coding Question Bank"}
            </Button>
          </form>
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
            onClick={() => setShowCreateExam((v) => !v)}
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

      {/* Quick Create Coding Exam Panel */}
      {showCreateExam && (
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

      {/* Compact 4-Step Exam Workflow Strip */}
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
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-3">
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

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {/* Step 1 */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-indigo-600">1 • Exam</span>
                <Badge className={selectedExam ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0" : "bg-slate-200 text-slate-600 text-[9px] px-1.5 py-0"}>
                  {selectedExam ? selectedExam.examCode : "None"}
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCreateExam((v) => !v)}
                className="h-7 text-[11px] font-bold gap-1 bg-white"
              >
                <Layers className="h-3 w-3 text-indigo-600" />
                {showCreateExam ? "Close Form" : "Create Exam"}
              </Button>
            </div>

            {/* Step 2 */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase text-blue-600">2 • Pool &amp; Draw</span>
                <Badge className={(selectedExam?.questionIds?.length || 0) > 0 ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0" : "bg-amber-100 text-amber-800 text-[9px] px-1.5 py-0"}>
                  {selectedExam?.questionIds?.length || 0} Pool ·{" "}
                  {(selectedExam?.questionsPerCandidate || 0) > 0 ? `${selectedExam?.questionsPerCandidate}/Stu` : "All"}
                </Badge>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={attaching || selectedQuestionIds.length === 0 || !targetExamId}
                  onClick={handleAttachSelectedToExam}
                  className="flex-1 h-7 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold gap-1 px-2"
                >
                  <Send className="h-3 w-3" />
                  {attaching ? "Saving..." : `Add (${selectedQuestionIds.length})`}
                </Button>
                {selectedExam && (
                  <div className="flex items-center gap-1 shrink-0" title="Random questions served per student (0 = all)">
                    <Input
                      type="number"
                      min={0}
                      max={200}
                      value={examQuestionsPerCandidate}
                      onChange={(e) => setExamQuestionsPerCandidate(Math.max(0, Number(e.target.value) || 0))}
                      className="w-12 h-7 text-[11px] px-1.5 bg-white text-center font-bold"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={savingExamDrawCount}
                      onClick={handleSaveRandomQuestionCount}
                      className="h-7 px-1.5 text-[10px] font-bold bg-white border-blue-200 text-blue-700 hover:bg-blue-50"
                    >
                      {savingExamDrawCount ? "..." : "Set"}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Step 3 */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-amber-700">3 • Share &amp; Test</span>
                <Badge className={assignedTotalForExam > 0 ? "bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0" : "bg-slate-200 text-slate-700 text-[9px] px-1.5 py-0"}>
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
                  className="h-8 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold gap-1 px-2"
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
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1 px-2"
                  title="Launch this coding exam as a student to test compiler & workflow"
                >
                  <Play className="h-3 w-3 fill-current shrink-0" />
                  <span>Test IDE</span>
                </Button>
              </div>
            </div>

            {/* Step 4 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-emerald-700">Step 4 • Monitor &amp; Rules</span>
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!targetExamId}
                  onClick={() => handleOpenSettings("scoring")}
                  className="h-8 text-[11px] font-bold gap-1 bg-white px-2"
                >
                  <SlidersHorizontal className="h-3 w-3 text-indigo-600" /> Rules
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!targetExamId}
                  onClick={() => setLiveMonitorOpen(true)}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1 px-2"
                >
                  <Activity className="h-3 w-3" /> Live
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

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
                          <option value="disable_attempts">Disable Further Attempts</option>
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
    </div>
  );
};

export default CodingQuestionBank;
