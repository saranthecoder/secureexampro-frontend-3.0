import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Mic,
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  Users,
  Power,
  Archive,
  ArchiveRestore,
  RefreshCw,
  Tag,
  Layers,
  Lock,
  Unlock,
  KeyRound,
  CheckCircle2,
  Clock,
  BookOpen,
  Play,
  Mail,
  RotateCcw,
  Loader2,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardListSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { isCodingTokenValid, getCodingToken } from "@/services/codingApi";
import { interviewApi } from "@/services/interviewApi";
import {
  InterviewCategoryItem,
  InterviewQuestionItem,
  InterviewQuestionPreviewPayload,
  InterviewTemplateItem,
} from "@/types/interview";
import { InterviewQuestionEditorModal } from "./InterviewQuestionEditorModal";
import { InterviewQuestionPreviewModal } from "./InterviewQuestionPreviewModal";
import { InterviewTemplateModal } from "./InterviewTemplateModal";
import { InterviewAssignModal } from "./InterviewAssignModal";
import { isQaTestCandidateRow } from "@/utils/qaEmailFilter";
import { InterviewAnalyticsDashboard } from "./InterviewAnalyticsDashboard";
import Swal from "sweetalert2";

type HubTab = "templates" | "questions" | "categories" | "analytics";

export const InterviewManagementHub: React.FC = () => {
  const navigate = useNavigate();
  const [hasToken, setHasToken] = useState(() => isCodingTokenValid(getCodingToken()));
  const [resolvingSession, setResolvingSession] = useState(true);

  const [activeTab, setActiveTabState] = useState<HubTab>(() => {
    const saved =
      typeof window !== "undefined" ? sessionStorage.getItem("sep_interview_hub_tab") : null;
    return saved === "templates" || saved === "questions" || saved === "categories" || saved === "analytics"
      ? saved
      : "templates";
  });
  const setActiveTab = useCallback((next: HubTab) => {
    setActiveTabState(next);
    try {
      sessionStorage.setItem("sep_interview_hub_tab", next);
    } catch {}
  }, []);
  const [loading, setLoading] = useState(false);
  const [togglingReleaseId, setTogglingReleaseId] = useState<string | null>(null);
  const [preparingMailTplId, setPreparingMailTplId] = useState<string | null>(null);

  type HubMailStatus = "queued" | "sending" | "success" | "failed";
  interface HubMailItem {
    sessionId: string;
    candidateName: string;
    candidateEmail: string;
    interviewCode: string;
    status: HubMailStatus;
    totalScore?: number | null;
    maxScore?: number | null;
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
    items: HubMailItem[];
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

  const [categories, setCategories] = useState<InterviewCategoryItem[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [templates, setTemplates] = useState<InterviewTemplateItem[]>([]);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [showArchivedQuestions, setShowArchivedQuestions] = useState(false);

  // Modals
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<InterviewQuestionItem | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPayload, setPreviewPayload] = useState<InterviewQuestionPreviewPayload | null>(null);

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<InterviewTemplateItem | null>(null);

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignTargetTemplate, setAssignTargetTemplate] = useState<InterviewTemplateItem | null>(null);

  // Category creation bar
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);

  const loadAll = useCallback(async () => {
    if (!getCodingToken()) return;
    setLoading(true);
    try {
      const [catRes, qRes, tplRes] = await Promise.all([
        interviewApi.listCategories(),
        interviewApi.listQuestions({ includeArchived: true }),
        interviewApi.listTemplates(),
      ]);
      setCategories(catRes.categories || []);
      setQuestions(qRes.questions || []);
      setTemplates(tplRes.templates || []);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        const refreshed = await interviewApi.ensureAdminSession(true);
        if (refreshed) {
          try {
            const [catRes, qRes, tplRes] = await Promise.all([
              interviewApi.listCategories(),
              interviewApi.listQuestions({ includeArchived: true }),
              interviewApi.listTemplates(),
            ]);
            setCategories(catRes.categories || []);
            setQuestions(qRes.questions || []);
            setTemplates(tplRes.templates || []);
            setHasToken(true);
            return;
          } catch {}
        }
        setHasToken(false);
      } else {
        console.error("Failed to load AI Interview hub:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (hasToken) loadAll();
  }, [hasToken, loadAll]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return questions.filter((q) => {
      if (!showArchivedQuestions && q.isArchived) return false;
      if (showArchivedQuestions && !q.isArchived) return false;
      if (categoryFilter !== "ALL" && q.category !== categoryFilter) return false;
      if (difficultyFilter !== "ALL" && q.difficulty !== difficultyFilter) return false;
      if (qLower) {
        const hit =
          q.title.toLowerCase().includes(qLower) ||
          q.questionDescription.toLowerCase().includes(qLower) ||
          q.category.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });
  }, [questions, showArchivedQuestions, categoryFilter, difficultyFilter, searchTerm]);

  const filteredTemplates = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return templates.filter((t) => {
      if (categoryFilter !== "ALL" && t.category !== categoryFilter) return false;
      if (difficultyFilter !== "ALL" && t.difficultyLevel !== difficultyFilter) return false;
      if (qLower) {
        const hit =
          t.title.toLowerCase().includes(qLower) ||
          t.interviewCode.toLowerCase().includes(qLower) ||
          t.category.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });
  }, [templates, categoryFilter, difficultyFilter, searchTerm]);

  const handleOpenQuestionPreview = async (questionId: string) => {
    try {
      const res = await interviewApi.getQuestionPreview(questionId);
      setPreviewPayload(res.preview);
      setPreviewOpen(true);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Unable to load preview.", "error");
    }
  };

  const handleToggleArchiveQuestion = async (q: InterviewQuestionItem) => {
    try {
      await interviewApi.setQuestionArchived(q._id, !q.isArchived);
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to update archive state.", "error");
    }
  };

  const handleQuickEditQuestionMarks = async (q: InterviewQuestionItem) => {
    const result = await Swal.fire({
      title: "Set Question Marks",
      text: q.title,
      input: "number",
      inputValue: String(q.maxMarks || 10),
      inputAttributes: { min: "1", max: "1000", step: "1" },
      showCancelButton: true,
      confirmButtonText: "Save Marks",
      confirmButtonColor: "#059669",
      inputValidator: (value) => {
        const num = Math.round(Number(value));
        if (!value || !Number.isFinite(num) || num < 1 || num > 1000) {
          return "Enter valid marks between 1 and 1000.";
        }
        return null;
      },
    });
    if (!result.isConfirmed) return;
    const nextMarks = Math.round(Number(result.value));
    try {
      await interviewApi.updateQuestion(q._id, { maxMarks: nextMarks });
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Could not update question marks.", "error");
    }
  };

  const handleDeleteQuestion = async (q: InterviewQuestionItem) => {
    const confirm = await Swal.fire({
      title: "Delete Interview Question?",
      text: `Delete "${q.title}" and its evaluation rubric permanently?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete",
    });
    if (!confirm.isConfirmed) return;
    try {
      await interviewApi.deleteQuestion(q._id);
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Delete failed.", "error");
    }
  };

  const handleToggleTemplate = async (tpl: InterviewTemplateItem) => {
    try {
      await interviewApi.toggleTemplateEnabled(tpl._id, !tpl.isEnabled);
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Toggle failed.", "error");
    }
  };

  const handleToggleTemplateRelease = async (tpl: InterviewTemplateItem) => {
    setTogglingReleaseId(tpl._id);
    try {
      const res = await interviewApi.toggleTemplateResultRelease(tpl._id, !tpl.isResultReleased);
      await loadAll();
      Swal.fire({
        title: res.isResultReleased ? "Scores Released!" : "Scores Hidden!",
        text: res.isResultReleased
          ? `${tpl.title} interview scores & reports are now visible to candidates.`
          : `${tpl.title} interview scores are now hidden from candidates.`,
        icon: "success",
        timer: 1700,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Release Update Failed", err?.response?.data?.message || "Unable to update score release status.", "error");
    } finally {
      setTogglingReleaseId(null);
    }
  };

  const runInterviewMailDispatch = async (
    targets: Array<{ sessionId: string; candidateName: string; candidateEmail: string; interviewCode: string }>,
    title: string,
    subtitle: string
  ) => {
    if (targets.length === 0) return;
    mailAbortRef.current = false;
    const initialItems: HubMailItem[] = targets.map((t) => ({
      sessionId: t.sessionId,
      candidateName: t.candidateName || t.candidateEmail,
      candidateEmail: t.candidateEmail,
      interviewCode: t.interviewCode,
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
        const res = await interviewApi.sendCandidateReportEmail(item.sessionId);
        setMailModal((prev) => ({
          ...prev,
          processed: prev.processed + 1,
          successCount: prev.successCount + 1,
          items: prev.items.map((it, idx) =>
            idx === i
              ? { ...it, status: "success", totalScore: res.totalScore, maxScore: res.maxScore }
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

  const handleViewTemplateSentMailData = async (tpl: InterviewTemplateItem) => {
    setPreparingMailTplId(tpl._id);
    try {
      const ov = await interviewApi.getAdminAnalyticsOverview({ templateId: tpl._id });
      const rawRows = ov?.candidateReports || [];
      const rows = rawRows.filter((r) => !isQaTestCandidateRow(r));
      if (rows.length === 0) {
        Swal.fire(
          "No Completed Interviews",
          rawRows.length > 0
            ? `Only Admin/Examiner QA test interviews were found for [${tpl.interviewCode}] ${tpl.title}.`
            : `No completed AI interview reports found for [${tpl.interviewCode}] ${tpl.title} yet.`,
          "info"
        );
        return;
      }

      const items: HubMailItem[] = rows.map((r) => ({
        sessionId: r.sessionId,
        candidateName: r.candidateName || r.candidateEmail || "Candidate",
        candidateEmail: r.candidateEmail || "",
        interviewCode: r.interviewCode || tpl.interviewCode,
        status: r.isEmailed ? "success" : "queued",
        totalScore: r.totalScore,
        maxScore: r.maxScore,
        error: !r.isEmailed && r.emailError ? r.emailError : undefined,
      }));
      const successCount = items.filter((it) => it.status === "success").length;

      setMailModal({
        open: true,
        sending: false,
        stopped: false,
        title: `Mail Delivery Status — [${tpl.interviewCode}] ${tpl.title}`,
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
      setPreparingMailTplId(null);
    }
  };

  const handleSendTemplateScoreMails = async (tpl: InterviewTemplateItem) => {
    setPreparingMailTplId(tpl._id);
    try {
      const ov = await interviewApi.getAdminAnalyticsOverview({ templateId: tpl._id });
      const rawRows = ov?.candidateReports || [];
      const rows = rawRows.filter((r) => !isQaTestCandidateRow(r));
      if (rows.length === 0) {
        Swal.fire(
          "No Completed Interviews",
          rawRows.length > 0
            ? `Only Admin/Examiner QA test interviews were found for [${tpl.interviewCode}] ${tpl.title}. No student reports are eligible for score emails yet.`
            : `No completed AI interview reports found for [${tpl.interviewCode}] ${tpl.title} yet.`,
          "info"
        );
        return;
      }

      const sentCount = rows.filter((r) => r.isEmailed).length;
      const pendingRows = rows.filter((r) => !r.isEmailed);
      let rowsToSend = rows;

      if (sentCount > 0 && pendingRows.length > 0) {
        const choice = await Swal.fire({
          title: `Dispatch Interview Scorecards — [${tpl.interviewCode}]`,
          html: `<b>${sentCount}</b> candidate(s) have already received their interview scorecard mail, and <b>${pendingRows.length}</b> candidate(s) are pending.<br/><br/>Choose whether to email pending students only or resend to everyone:`,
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
              ? `Resend All Interview Scorecards (${rows.length})?`
              : `Send Detailed Scorecards for [${tpl.interviewCode}]?`,
          html: `This will manually email detailed Saru AI interview scorecards &amp; rubric feedback to <b>${rows.length}</b> candidate(s) one by one.`,
          icon: "question",
          showCancelButton: true,
          confirmButtonColor: "#4f46e5",
          confirmButtonText: `Yes, Send Scorecards (${rows.length})`,
        });
        if (!confirm.isConfirmed) return;
      }

      await runInterviewMailDispatch(
        rowsToSend.map((r) => ({
          sessionId: r.sessionId,
          candidateName: r.candidateName || r.candidateEmail || "Candidate",
          candidateEmail: r.candidateEmail || "",
          interviewCode: r.interviewCode || tpl.interviewCode,
        })),
        `Dispatching Scorecards — [${tpl.interviewCode}] ${tpl.title}`,
        "Sending detailed AI interview scorecards & feedback sequentially"
      );
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to load candidates for mail dispatch.", "error");
    } finally {
      setPreparingMailTplId(null);
    }
  };

  const handleDeleteTemplate = async (tpl: InterviewTemplateItem) => {
    const confirm = await Swal.fire({
      title: "Delete Interview Template?",
      text: `Permanently delete "${tpl.title}" (${tpl.interviewCode})?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#dc2626",
      confirmButtonText: "Yes, Delete",
    });
    if (!confirm.isConfirmed) return;
    try {
      await interviewApi.deleteTemplate(tpl._id);
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Delete failed.", "error");
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setCreatingCategory(true);
    try {
      await interviewApi.createCategory({ name: newCategoryName.trim(), description: newCategoryDesc.trim() });
      setNewCategoryName("");
      setNewCategoryDesc("");
      await loadAll();
    } catch (err: any) {
      Swal.fire("Category Error", err?.response?.data?.message || "Failed to create category.", "error");
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleDeleteCategory = async (cat: InterviewCategoryItem) => {
    try {
      await interviewApi.deleteCategory(cat._id);
      await loadAll();
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Cannot delete category.", "error");
    }
  };

  if (resolvingSession) {
    return (
      <div className="space-y-3">
        <KpiGridSkeleton count={4} compact />
        <CardListSkeleton rows={4} />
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
              if (!ok) navigate("/coreadmin-login");
            }}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold"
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
      <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
            <Mic className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold tracking-tight truncate">Saru AI Interview Question Bank &amp; Templates</h2>
            <p className="text-[11px] text-slate-300 truncate hidden sm:block">
              Configure Saru&apos;s multi-topic interviews, semantic rubrics &amp; batch availability
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={loadAll}
            disabled={loading}
            className="bg-white/10 hover:bg-white/20 border-white/20 text-white text-xs font-bold h-8 px-2.5"
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingQuestion(null);
              setQuestionModalOpen(true);
            }}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold h-8 px-2.5"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> New Question
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingTemplate(null);
              setTemplateModalOpen(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-8 px-2.5"
          >
            <Plus className="h-3.5 w-3.5 mr-1" /> New Template
          </Button>
        </div>
      </div>

      {/* Slim KPI Strip */}
      {loading && templates.length === 0 ? (
        <KpiGridSkeleton count={4} compact />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-500" />
              <span className="text-[11px] font-bold text-slate-500 uppercase">Templates</span>
            </div>
            <span className="text-lg font-black text-slate-900">{templates.length}</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <span className="text-[11px] font-bold text-slate-500 uppercase">Active</span>
            </div>
            <span className="text-lg font-black text-emerald-600">
              {templates.filter((t) => t.isEnabled).length}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-blue-500" />
              <span className="text-[11px] font-bold text-slate-500 uppercase">Questions</span>
            </div>
            <span className="text-lg font-black text-slate-900">
              {questions.filter((q) => !q.isArchived).length}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-purple-500" />
              <span className="text-[11px] font-bold text-slate-500 uppercase">Categories</span>
            </div>
            <span className="text-lg font-black text-purple-600">{categories.length}</span>
          </div>
        </div>
      )}

      {/* Subtab Navigation + Search Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
          <div className="inline-flex flex-wrap bg-slate-100 p-1 rounded-xl gap-1">
            {(
              [
                ["templates", `Interview Templates (${templates.length})`],
                ["questions", `Question Bank & Rubrics (${questions.filter((q) => !q.isArchived).length})`],
                ["categories", `Categories (${categories.length})`],
                ["analytics", "Analytics & Reports"],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                onClick={() => setActiveTab(tabId)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === tabId
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {activeTab !== "categories" && activeTab !== "analytics" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                placeholder="Search title, code, or topic..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 h-9 text-xs w-full"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-200 text-xs font-semibold bg-white min-w-[160px]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c._id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="h-9 px-3 rounded-md border border-slate-200 text-xs font-semibold bg-white min-w-[140px]"
            >
              <option value="ALL">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
              {activeTab === "templates" && <option value="Mixed">Mixed</option>}
            </select>
            {activeTab === "questions" && (
              <Button
                type="button"
                size="sm"
                variant={showArchivedQuestions ? "default" : "outline"}
                onClick={() => setShowArchivedQuestions((v) => !v)}
                className="h-9 text-xs font-bold whitespace-nowrap"
              >
                {showArchivedQuestions ? "Viewing Archived" : "Show Archived"}
              </Button>
            )}
          </div>
        )}

        {/* TAB 1: INTERVIEW TEMPLATES */}
        {activeTab === "templates" && (
          <>
            {loading ? (
              <TableSkeleton rows={4} cols={6} />
            ) : filteredTemplates.length === 0 ? (
              <div className="text-center py-12 text-slate-400 space-y-2 text-xs">
                <Mic className="h-8 w-8 mx-auto text-slate-300" />
                <div className="font-bold text-slate-600">No AI Voice Interview templates found.</div>
                <p>Create interview questions first, then assemble them into an ordered interview template.</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-slate-700">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 text-left">
                      <th className="px-3 py-3">Interview &amp; Category</th>
                      <th className="px-3 py-3 whitespace-nowrap">Code</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Duration / Qs</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Marks</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Status</th>
                      <th className="px-3 py-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTemplates.map((tpl) => (
                      <tr key={tpl._id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900">{tpl.title}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                              {tpl.category}
                            </Badge>
                            <Badge className="bg-slate-100 text-slate-600 border-slate-200 text-[10px]">
                              {tpl.difficultyLevel}
                            </Badge>
                            <span className="text-[10px] text-slate-400">
                              {tpl.allowedLanguage} • {tpl.sequenceMode === "fixed" ? "Fixed Order" : "Group Pool"}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {tpl.interviewCode}
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <div className="font-bold text-slate-800">{tpl.totalDurationMinutes} mins</div>
                          <div className="text-[10px] text-slate-500">
                            {tpl.questionSequence?.length || 0} / {tpl.numberOfQuestions} Qs • Max {tpl.maxAnswerDurationSeconds}s
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center font-bold whitespace-nowrap">
                          {tpl.passingMarks} / {tpl.totalMarks}
                        </td>
                        <td className="px-3 py-3 text-center space-y-1 whitespace-nowrap">
                          <div>
                            <Badge
                              className={`text-[10px] ${
                                tpl.isEnabled
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                  : "bg-slate-200 text-slate-600 border-slate-300"
                              }`}
                            >
                              {tpl.isEnabled ? "Enabled" : "Disabled"}
                            </Badge>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {tpl.assignedCandidates?.length || 0} students • {tpl.assignedBatches?.length || 0} batches
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1 justify-end whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => navigate(`/interview/${tpl._id}`)}
                              className="h-7 px-2 text-[11px] font-semibold text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 gap-1"
                              title="Test Saru AI Interview as a Student"
                            >
                              <Play className="h-3 w-3 fill-current" /> Test
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setAssignTargetTemplate(tpl);
                                setAssignModalOpen(true);
                              }}
                              className="h-7 px-2 text-[11px] font-semibold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 gap-1"
                            >
                              <Users className="h-3 w-3" /> Assign
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={togglingReleaseId === tpl._id}
                              onClick={() => handleToggleTemplateRelease(tpl)}
                              className={`h-7 px-2 text-[11px] font-bold gap-1 ${
                                tpl.isResultReleased
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                  : "bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100"
                              }`}
                              title="Release or hide AI interview scores in Student Portal"
                            >
                              {tpl.isResultReleased ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                              {tpl.isResultReleased ? "Released" : "Release"}
                            </Button>
                            {(tpl.mailStats?.emailedCount || 0) > 0 && (
                              <button
                                type="button"
                                disabled={preparingMailTplId === tpl._id || mailModal.sending}
                                onClick={() => handleViewTemplateSentMailData(tpl)}
                                title="View sent & pending mail delivery details"
                                className={`h-7 px-2 text-[11px] gap-1 font-bold rounded-md border inline-flex items-center whitespace-nowrap transition ${
                                  (tpl.mailStats?.pendingCount || 0) === 0
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3 shrink-0" />
                                <span>
                                  Mails Sent: {tpl.mailStats?.emailedCount}/{tpl.mailStats?.totalResults}
                                </span>
                              </button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={preparingMailTplId === tpl._id || mailModal.sending}
                              onClick={() => handleSendTemplateScoreMails(tpl)}
                              className={`h-7 px-2 text-[11px] font-bold gap-1 ${
                                (tpl.mailStats?.emailedCount || 0) > 0
                                  ? "bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100"
                                  : "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                              }`}
                              title={
                                (tpl.mailStats?.emailedCount || 0) > 0
                                  ? "Resend interview scorecards or email pending candidates"
                                  : "Send detailed AI interview scorecards to candidates via email"
                              }
                            >
                              {preparingMailTplId === tpl._id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (tpl.mailStats?.emailedCount || 0) > 0 ? (
                                <RotateCcw className="h-3 w-3" />
                              ) : (
                                <Mail className="h-3 w-3" />
                              )}
                              <span>{(tpl.mailStats?.emailedCount || 0) > 0 ? "Resend Mail" : "Send Mails"}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleToggleTemplate(tpl)}
                              className="h-7 w-7 p-0 text-xs font-semibold"
                              title={tpl.isEnabled ? "Disable Interview" : "Enable Interview"}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingTemplate(tpl);
                                setTemplateModalOpen(true);
                              }}
                              className="h-7 w-7 p-0 text-xs font-semibold text-amber-700"
                              title="Edit Template"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteTemplate(tpl)}
                              className="h-7 w-7 p-0 text-xs font-semibold text-red-600 hover:bg-red-50"
                              title="Delete Template"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* TAB 2: QUESTION BANK & RUBRICS */}
        {activeTab === "questions" && (
          <>
            {loading ? (
              <CardListSkeleton count={4} />
            ) : filteredQuestions.length === 0 ? (
              <div className="text-center py-12 text-slate-400 space-y-2 text-xs">
                <Lock className="h-8 w-8 mx-auto text-slate-300" />
                <div className="font-bold text-slate-600">No interview questions match your filter.</div>
                <p>Add questions with semantic reference answers and evaluation rubrics.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredQuestions.map((q) => (
                  <div
                    key={q._id}
                    className="p-4 rounded-xl border border-slate-200 hover:border-indigo-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{q.title}</span>
                        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px]">
                          {q.category}
                        </Badge>
                        <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px]">
                          {q.difficulty}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => handleQuickEditQuestionMarks(q)}
                          title="Click to edit default marks for this question"
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 transition cursor-pointer"
                        >
                          {q.maxMarks} Marks <Pencil className="h-2.5 w-2.5" />
                        </button>
                        {q.followUpQuestion?.enabled && (
                          <Badge className="bg-cyan-50 text-cyan-800 border-cyan-200 text-[10px]">
                            Follow-up Configured
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{q.questionDescription}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-0.5">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {q.expectedAnswerDurationSeconds}s target
                        </span>
                        <span>Group: <strong>{q.groupTag || "Core"}</strong></span>
                        <span className="text-amber-700 font-semibold flex items-center gap-1">
                          <Lock className="h-3 w-3" /> {q.rubric?.keyConcepts?.length || 0} Rubric Concepts
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenQuestionPreview(q._id)}
                        className="h-8 px-2.5 text-xs font-semibold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" /> Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingQuestion(q);
                          setQuestionModalOpen(true);
                        }}
                        className="h-8 px-2.5 text-xs font-semibold"
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" /> Edit Rubric
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleArchiveQuestion(q)}
                        className="h-8 px-2 text-xs font-semibold"
                        title={q.isArchived ? "Restore" : "Archive"}
                      >
                        {q.isArchived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteQuestion(q)}
                        className="h-8 px-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 3: CATEGORIES MANAGER */}
        {activeTab === "categories" && (
          <div className="space-y-4">
            <form
              onSubmit={handleCreateCategory}
              className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 flex flex-col sm:flex-row gap-2.5 items-end"
            >
              <div className="flex-1 w-full space-y-1">
                <span className="text-[11px] font-bold text-indigo-950">New Custom Category Name *</span>
                <Input
                  required
                  placeholder="e.g. Microservices Architecture, Cloud Computing, Linux..."
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="bg-white h-9 text-xs"
                />
              </div>
              <div className="flex-1 w-full space-y-1">
                <span className="text-[11px] font-bold text-indigo-950">Description (Optional)</span>
                <Input
                  placeholder="Topics and skills covered..."
                  value={newCategoryDesc}
                  onChange={(e) => setNewCategoryDesc(e.target.value)}
                  className="bg-white h-9 text-xs"
                />
              </div>
              <Button
                type="submit"
                disabled={creatingCategory}
                className="h-9 px-4 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 shrink-0"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Category
              </Button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {categories.map((cat) => (
                <div
                  key={cat._id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900">{cat.name}</span>
                      <Badge
                        className={`text-[9px] ${
                          cat.isDefault
                            ? "bg-slate-100 text-slate-600 border-slate-200"
                            : "bg-indigo-100 text-indigo-800 border-indigo-200"
                        }`}
                      >
                        {cat.isDefault ? "Built-in" : "Custom"}
                      </Badge>
                    </div>
                    {cat.description && <p className="text-[11px] text-slate-500">{cat.description}</p>}
                  </div>
                  {!cat.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      className="text-red-500 hover:text-red-700 p-1"
                      title="Delete custom category"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "analytics" && (
          <div className="pt-2">
            <InterviewAnalyticsDashboard />
          </div>
        )}
      </div>

      {/* Modals */}
      <InterviewQuestionEditorModal
        open={questionModalOpen}
        onOpenChange={setQuestionModalOpen}
        editingQuestion={editingQuestion}
        categories={categories}
        onCategoryAdded={(cat) => setCategories((prev) => [...prev, cat])}
        onSaved={loadAll}
      />

      <InterviewQuestionPreviewModal
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        preview={previewPayload}
      />

      <InterviewTemplateModal
        open={templateModalOpen}
        onOpenChange={setTemplateModalOpen}
        editingTemplate={editingTemplate}
        categories={categories}
        questionsBank={questions}
        onSaved={loadAll}
      />

      <InterviewAssignModal
        open={assignModalOpen}
        onOpenChange={setAssignModalOpen}
        template={assignTargetTemplate}
        onSaved={loadAll}
      />

      {/* Live One-by-One AI Interview Scorecard Mail Dispatch Modal */}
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
                      ? "Sending AI interview scorecard emails sequentially..."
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
                      key={`${it.sessionId}-${idx}`}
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
                          {it.candidateEmail} • {it.interviewCode}
                        </div>
                        {it.error && <div className="text-[10px] text-red-600 mt-0.5">{it.error}</div>}
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        {it.totalScore !== undefined && it.totalScore !== null && it.maxScore && (
                          <span className="font-mono text-[11px] font-bold text-slate-700">
                            {it.totalScore}/{it.maxScore}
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
                              sessionId: it.sessionId,
                              candidateName: it.candidateName,
                              candidateEmail: it.candidateEmail,
                              interviewCode: it.interviewCode,
                            }));
                          runInterviewMailDispatch(
                            pendingTargets,
                            "Retrying Pending & Failed Scorecards",
                            "Dispatching AI interview reports one-by-one"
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

export default InterviewManagementHub;
