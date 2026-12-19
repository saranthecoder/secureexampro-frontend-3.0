import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Lock, Sparkles, Mic, Loader2 } from "lucide-react";
import { interviewApi } from "@/services/interviewApi";
import {
  InterviewCategoryItem,
  InterviewDifficulty,
  InterviewEvaluationCriteria,
  InterviewFollowUpTrigger,
  InterviewKeyConcept,
  InterviewQuestionItem,
} from "@/types/interview";
import Swal from "sweetalert2";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingQuestion: InterviewQuestionItem | null;
  categories: InterviewCategoryItem[];
  onCategoryAdded?: (cat: InterviewCategoryItem) => void;
  onSaved: () => void;
}

const DEFAULT_CRITERIA: InterviewEvaluationCriteria = {
  conceptualCorrectness: { weight: 30, guidance: "Core understanding of the fundamental principle." },
  technicalAccuracy: { weight: 30, guidance: "Accurate terminology, behavior, and technical details." },
  explanationClarity: { weight: 20, guidance: "Structured, coherent verbal explanation." },
  completeness: { weight: 20, guidance: "Covers expected concepts, edge cases, or practical examples." },
};

export const InterviewQuestionEditorModal: React.FC<Props> = ({
  open,
  onOpenChange,
  editingQuestion,
  categories,
  onCategoryAdded,
  onSaved,
}) => {
  const [saving, setSaving] = useState(false);

  // Question fields
  const [title, setTitle] = useState("");
  const [questionDescription, setQuestionDescription] = useState("");
  const [category, setCategory] = useState("Object-Oriented Programming");
  const [difficulty, setDifficulty] = useState<InterviewDifficulty>("Medium");
  const [groupTag, setGroupTag] = useState("Core");
  const [maxMarks, setMaxMarks] = useState<number>(10);
  const [expectedDuration, setExpectedDuration] = useState<number>(90);

  // Inline custom category
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  // Follow-up
  const [followUpEnabled, setFollowUpEnabled] = useState(false);
  const [followUpPrompt, setFollowUpPrompt] = useState("");
  const [followUpTrigger, setFollowUpTrigger] = useState<InterviewFollowUpTrigger>("on_partial");

  // Confidential Answer Rubric
  const [referenceAnswer, setReferenceAnswer] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [keyConcepts, setKeyConcepts] = useState<InterviewKeyConcept[]>([
    { concept: "", description: "", weight: 3, required: true },
  ]);
  const [criteria, setCriteria] = useState<InterviewEvaluationCriteria>(DEFAULT_CRITERIA);
  const [semanticNotes, setSemanticNotes] = useState(
    "Evaluate conceptual correctness, technical accuracy, clarity, and completeness semantically; do not grade solely by exact keyword matching."
  );

  useEffect(() => {
    if (!open) return;
    if (editingQuestion) {
      setTitle(editingQuestion.title || "");
      setQuestionDescription(editingQuestion.questionDescription || "");
      setCategory(editingQuestion.category || categories[0]?.name || "Java Fundamentals");
      setDifficulty(editingQuestion.difficulty || "Medium");
      setGroupTag(editingQuestion.groupTag || "Core");
      setMaxMarks(editingQuestion.maxMarks || 10);
      setExpectedDuration(editingQuestion.expectedAnswerDurationSeconds || 90);
      setFollowUpEnabled(Boolean(editingQuestion.followUpQuestion?.enabled));
      setFollowUpPrompt(editingQuestion.followUpQuestion?.prompt || "");
      setFollowUpTrigger(editingQuestion.followUpQuestion?.triggerCondition || "on_partial");

      const r = editingQuestion.rubric;
      setReferenceAnswer(r?.referenceAnswer || "");
      setKeywordsText((r?.expectedKeywords || []).join(", "));
      setKeyConcepts(
        r?.keyConcepts && r.keyConcepts.length > 0
          ? r.keyConcepts.map((kc) => ({ ...kc }))
          : [{ concept: "", description: "", weight: 3, required: true }]
      );
      setCriteria(
        r?.evaluationCriteria
          ? {
              conceptualCorrectness: { ...DEFAULT_CRITERIA.conceptualCorrectness, ...r.evaluationCriteria.conceptualCorrectness },
              technicalAccuracy: { ...DEFAULT_CRITERIA.technicalAccuracy, ...r.evaluationCriteria.technicalAccuracy },
              explanationClarity: { ...DEFAULT_CRITERIA.explanationClarity, ...r.evaluationCriteria.explanationClarity },
              completeness: { ...DEFAULT_CRITERIA.completeness, ...r.evaluationCriteria.completeness },
            }
          : DEFAULT_CRITERIA
      );
      setSemanticNotes(
        r?.semanticEvaluationNotes ||
          "Evaluate conceptual correctness, technical accuracy, clarity, and completeness semantically; do not grade solely by exact keyword matching."
      );
    } else {
      setTitle("");
      setQuestionDescription("");
      setCategory(categories[0]?.name || "Java Fundamentals");
      setDifficulty("Medium");
      setGroupTag("Core");
      setMaxMarks(10);
      setExpectedDuration(90);
      setFollowUpEnabled(false);
      setFollowUpPrompt("");
      setFollowUpTrigger("on_partial");
      setReferenceAnswer("");
      setKeywordsText("");
      setKeyConcepts([{ concept: "", description: "", weight: 3, required: true }]);
      setCriteria(DEFAULT_CRITERIA);
      setSemanticNotes(
        "Evaluate conceptual correctness, technical accuracy, clarity, and completeness semantically; do not grade solely by exact keyword matching."
      );
    }
    setNewCatOpen(false);
    setNewCatName("");
  }, [open, editingQuestion, categories]);

  const criteriaWeightSum =
    Number(criteria.conceptualCorrectness.weight || 0) +
    Number(criteria.technicalAccuracy.weight || 0) +
    Number(criteria.explanationClarity.weight || 0) +
    Number(criteria.completeness.weight || 0);

  const handleQuickCreateCategory = async () => {
    const clean = newCatName.trim();
    if (!clean) return;
    setAddingCat(true);
    try {
      const res = await interviewApi.createCategory({ name: clean });
      setCategory(res.category.name);
      onCategoryAdded?.(res.category);
      setNewCatOpen(false);
      setNewCatName("");
    } catch (err: any) {
      Swal.fire("Category Error", err?.response?.data?.message || "Failed to add category.", "error");
    } finally {
      setAddingCat(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedConcepts = keyConcepts.filter((k) => k.concept.trim().length > 0);
    if (cleanedConcepts.length === 0) {
      Swal.fire("Validation Error", "Add at least one key concept for semantic answer evaluation.", "warning");
      return;
    }
    if (!Number.isFinite(Number(maxMarks)) || Number(maxMarks) < 1 || Number(maxMarks) > 1000) {
      Swal.fire("Validation Error", "Question Marks must be between 1 and 1000.", "warning");
      return;
    }
    if (Math.round(criteriaWeightSum) !== 100) {
      Swal.fire("Validation Error", `Evaluation criteria weights must total 100% (currently ${criteriaWeightSum}%).`, "warning");
      return;
    }

    const payload = {
      title: title.trim(),
      questionDescription: questionDescription.trim(),
      category,
      difficulty,
      groupTag: groupTag.trim() || "Core",
      maxMarks: Number(maxMarks),
      expectedAnswerDurationSeconds: Number(expectedDuration),
      followUpQuestion: {
        enabled: followUpEnabled,
        prompt: followUpPrompt.trim(),
        triggerCondition: followUpTrigger,
      },
      rubric: {
        referenceAnswer: referenceAnswer.trim(),
        expectedKeywords: keywordsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        keyConcepts: cleanedConcepts,
        evaluationCriteria: criteria,
        semanticEvaluationNotes: semanticNotes.trim(),
      },
    };

    setSaving(true);
    try {
      if (editingQuestion) {
        await interviewApi.updateQuestion(editingQuestion._id, payload);
      } else {
        await interviewApi.createQuestion(payload);
      }
      onOpenChange(false);
      onSaved();
    } catch (err: any) {
      const details = err?.response?.data?.details;
      Swal.fire(
        "Save Failed",
        Array.isArray(details) ? details.join("\n") : err?.response?.data?.message || "Could not save question.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Mic className="h-5 w-5 text-indigo-600" />
            {editingQuestion ? "Edit Interview Question & Rubric" : "Create AI Interview Question & Rubric"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Configure the spoken prompt visible during interviews alongside the confidential AI semantic evaluation rubric.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-6 pt-2 text-left">
          {/* SECTION 1: QUESTION PROMPT */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-4">
            <div className="text-xs font-black uppercase tracking-wider text-slate-700">
              1. Interview Question Details
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Question Title *</Label>
                <Input
                  required
                  placeholder="e.g. What is OOP in Java?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-white text-xs h-9"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-700">Interview Category *</Label>
                  <button
                    type="button"
                    onClick={() => setNewCatOpen((v) => !v)}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                  >
                    + New Category
                  </button>
                </div>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 px-3 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {newCatOpen && (
                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      placeholder="Custom category name..."
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      className="h-8 text-xs bg-white"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={addingCat}
                      onClick={handleQuickCreateCategory}
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700"
                    >
                      {addingCat ? <Loader2 className="h-3 w-3 animate-spin" /> : "Add"}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                Question Description / Spoken Prompt *
              </Label>
              <textarea
                required
                rows={3}
                placeholder="Write the exact question Saru (AI Voice Interviewer) will ask the student..."
                value={questionDescription}
                onChange={(e) => setQuestionDescription(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Difficulty</Label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as InterviewDifficulty)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Group Tag</Label>
                <Input
                  placeholder="e.g. Core, OOP Basics"
                  value={groupTag}
                  onChange={(e) => setGroupTag(e.target.value)}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Max Marks</Label>
                <Input
                  type="number"
                  min={1}
                  max={1000}
                  value={maxMarks || ""}
                  onChange={(e) => setMaxMarks(e.target.value === "" ? 0 : Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Expected Answer (sec)</Label>
                <Input
                  type="number"
                  min={15}
                  max={600}
                  value={expectedDuration}
                  onChange={(e) => setExpectedDuration(Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
            </div>

            {/* Follow-up question config */}
            <div className="p-3 rounded-lg border border-indigo-200/70 bg-indigo-50/40 space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={followUpEnabled}
                    onChange={(e) => setFollowUpEnabled(e.target.checked)}
                    className="rounded border-indigo-300"
                  />
                  Configure Optional Follow-Up Question
                </label>
                {followUpEnabled && (
                  <select
                    value={followUpTrigger}
                    onChange={(e) => setFollowUpTrigger(e.target.value as InterviewFollowUpTrigger)}
                    className="h-7 px-2 rounded border border-indigo-200 bg-white text-[11px] font-semibold text-indigo-900"
                  >
                    <option value="on_partial">Ask if answer is partial</option>
                    <option value="on_shallow_explanation">Ask if explanation is brief</option>
                    <option value="always">Always ask follow-up</option>
                  </select>
                )}
              </div>
              {followUpEnabled && (
                <Input
                  required={followUpEnabled}
                  placeholder="e.g. Can you give a practical Java example showing polymorphism vs inheritance?"
                  value={followUpPrompt}
                  onChange={(e) => setFollowUpPrompt(e.target.value)}
                  className="bg-white text-xs h-9"
                />
              )}
            </div>
          </div>

          {/* SECTION 2: CONFIDENTIAL ANSWER RUBRIC */}
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/30 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-700" />
                <span className="text-xs font-black uppercase tracking-wider text-amber-950">
                  2. Reference Answer &amp; Semantic Evaluation Rubric (Admin Only)
                </span>
              </div>
              <Badge className="bg-amber-100 text-amber-800 border border-amber-200 text-[10px]">
                Hidden from Students
              </Badge>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Reference / Ideal Answer *</Label>
              <textarea
                required
                rows={3}
                placeholder="e.g. Object-Oriented Programming is a programming paradigm based on objects and classes emphasizing modularity, encapsulation, inheritance, polymorphism, and abstraction..."
                value={referenceAnswer}
                onChange={(e) => setReferenceAnswer(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">
                Important Expected Keywords <span className="font-normal text-slate-400">(comma-separated supporting terms)</span>
              </Label>
              <Input
                placeholder="e.g. class, object, encapsulation, inheritance, polymorphism, abstraction"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                className="bg-white text-xs h-9"
              />
            </div>

            {/* Key Concepts List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-700">
                  Expected Key Concepts * <span className="font-normal text-slate-500">(concept coverage rubric)</span>
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setKeyConcepts((prev) => [...prev, { concept: "", description: "", weight: 2, required: true }])
                  }
                  className="h-7 px-2.5 text-[11px] font-bold bg-white"
                >
                  <Plus className="h-3 w-3 mr-1" /> Add Concept
                </Button>
              </div>
              <div className="space-y-2">
                {keyConcepts.map((kc, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
                    <div className="col-span-4">
                      <Input
                        placeholder="Concept (e.g. Encapsulation)"
                        value={kc.concept}
                        onChange={(e) => {
                          const next = [...keyConcepts];
                          next[idx].concept = e.target.value;
                          setKeyConcepts(next);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-4">
                      <Input
                        placeholder="What explanation shows mastery"
                        value={kc.description || ""}
                        onChange={(e) => {
                          const next = [...keyConcepts];
                          next[idx].description = e.target.value;
                          setKeyConcepts(next);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-2 flex items-center gap-1">
                      <span className="text-[10px] text-slate-500 font-bold">Wt:</span>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={kc.weight}
                        onChange={(e) => {
                          const next = [...keyConcepts];
                          next[idx].weight = Number(e.target.value);
                          setKeyConcepts(next);
                        }}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-2 flex items-center justify-end gap-1.5">
                      <label className="flex items-center gap-1 text-[10px] font-bold text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={kc.required}
                          onChange={(e) => {
                            const next = [...keyConcepts];
                            next[idx].required = e.target.checked;
                            setKeyConcepts(next);
                          }}
                        />
                        Req
                      </label>
                      {keyConcepts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setKeyConcepts((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4-Dimension Evaluation Criteria Weights */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  Evaluation Criteria Weights (Must Sum to 100%)
                </Label>
                <Badge
                  className={`text-[10px] font-bold ${
                    Math.round(criteriaWeightSum) === 100
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : "bg-red-100 text-red-700 border-red-200"
                  }`}
                >
                  Total: {criteriaWeightSum}%
                </Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ["conceptualCorrectness", "Conceptual Correctness"],
                    ["technicalAccuracy", "Technical Accuracy"],
                    ["explanationClarity", "Explanation Clarity"],
                    ["completeness", "Completeness"],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="p-2.5 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">{label}</span>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={criteria[key].weight}
                          onChange={(e) =>
                            setCriteria((prev) => ({
                              ...prev,
                              [key]: { ...prev[key], weight: Number(e.target.value) },
                            }))
                          }
                          className="w-16 h-7 text-xs text-center font-bold"
                        />
                        <span className="text-xs font-bold text-slate-400">%</span>
                      </div>
                    </div>
                    <Input
                      placeholder="Guidance note..."
                      value={criteria[key].guidance}
                      onChange={(e) =>
                        setCriteria((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], guidance: e.target.value },
                        }))
                      }
                      className="h-7 text-[11px] text-slate-600"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Semantic Evaluation Instructions</Label>
              <Input
                value={semanticNotes}
                onChange={(e) => setSemanticNotes(e.target.value)}
                className="bg-white text-xs h-9"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="text-xs font-bold">
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 text-xs font-bold px-5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingQuestion ? "Update Question & Rubric" : "Save Question to Bank"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
