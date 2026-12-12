import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  KeyRound,
  CheckCircle2,
  Clock,
  BookOpen,
  Play,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CardListSkeleton, KpiGridSkeleton, TableSkeleton } from "@/components/ui/SkeletonPresets";
import { codingApi, getCodingToken } from "@/services/codingApi";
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
import { InterviewAnalyticsDashboard } from "./InterviewAnalyticsDashboard";
import Swal from "sweetalert2";

type HubTab = "templates" | "questions" | "categories" | "analytics";

export const InterviewManagementHub: React.FC = () => {
  const navigate = useNavigate();
  const [hasToken, setHasToken] = useState(!!getCodingToken());
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authenticating, setAuthenticating] = useState(false);

  const [activeTab, setActiveTab] = useState<HubTab>("templates");
  const [loading, setLoading] = useState(false);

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
        setHasToken(false);
      } else {
        console.error("Failed to load AI Interview hub:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    interviewApi.ensureAdminSession().then((ok) => {
      if (ok || getCodingToken()) {
        setHasToken(true);
      }
    });
  }, []);

  useEffect(() => {
    if (hasToken) loadAll();
  }, [hasToken, loadAll]);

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

  if (!hasToken) {
    return (
      <Card className="max-w-md mx-auto mt-10 border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            Unlock AI Voice Interview Admin
          </CardTitle>
          <CardDescription className="text-xs">
            Sign in with your Examiner or Core Admin password to manage interview templates and confidential evaluation rubrics.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleManualUnlock} className="space-y-3 text-left">
            <Input
              type="email"
              required
              placeholder="Examiner or Admin email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
            />
            <Input
              type="password"
              required
              placeholder="Password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
            />
            <Button type="submit" disabled={authenticating} className="w-full bg-indigo-600 hover:bg-indigo-700">
              {authenticating ? "Authenticating..." : "Authenticate & Open Hub"}
            </Button>
          </form>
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
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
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
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === tabId
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab !== "categories" && activeTab !== "analytics" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <Input
                  placeholder="Search title, code, or topic..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-9 text-xs w-56"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 px-2.5 rounded-md border border-slate-200 text-xs font-semibold bg-white"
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
                className="h-9 px-2.5 rounded-md border border-slate-200 text-xs font-semibold bg-white"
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
                  className="h-9 text-xs font-bold"
                >
                  {showArchivedQuestions ? "Viewing Archived" : "Show Archived"}
                </Button>
              )}
            </div>
          )}
        </div>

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
                      <th className="px-4 py-3">Interview &amp; Category</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3 text-center">Duration / Questions</th>
                      <th className="px-4 py-3 text-center">Marks (Pass / Total)</th>
                      <th className="px-4 py-3 text-center">Assigned / Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTemplates.map((tpl) => (
                      <tr key={tpl._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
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
                        <td className="px-4 py-3.5 font-mono font-bold text-indigo-700">
                          {tpl.interviewCode}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="font-bold text-slate-800">{tpl.totalDurationMinutes} mins</div>
                          <div className="text-[10px] text-slate-500">
                            {tpl.questionSequence?.length || 0} / {tpl.numberOfQuestions} Qs • Max {tpl.maxAnswerDurationSeconds}s
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center font-bold">
                          {tpl.passingMarks} / {tpl.totalMarks}
                        </td>
                        <td className="px-4 py-3.5 text-center space-y-1">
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
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap gap-1.5 justify-end">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => navigate(`/interview/${tpl._id}`)}
                              className="h-8 px-2 text-xs font-semibold text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100"
                              title="Test Saru AI Interview as a Student"
                            >
                              <Play className="h-3.5 w-3.5 mr-1 fill-current" /> Test
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setAssignTargetTemplate(tpl);
                                setAssignModalOpen(true);
                              }}
                              className="h-8 px-2 text-xs font-semibold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100"
                            >
                              <Users className="h-3.5 w-3.5 mr-1" /> Assign
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleToggleTemplate(tpl)}
                              className="h-8 px-2 text-xs font-semibold"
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
                              className="h-8 px-2 text-xs font-semibold text-amber-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteTemplate(tpl)}
                              className="h-8 px-2 text-xs font-semibold text-red-600 hover:bg-red-50"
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
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                          {q.maxMarks} Marks
                        </Badge>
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
    </div>
  );
};

export default InterviewManagementHub;
