import React, { useEffect, useMemo, useState } from "react";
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
import { ArrowDown, ArrowUp, Plus, Trash2, Loader2, Mic } from "lucide-react";
import { interviewApi } from "@/services/interviewApi";
import {
  InterviewCategoryItem,
  InterviewQuestionItem,
  InterviewSequenceItem,
  InterviewSequenceMode,
  InterviewTemplateDifficulty,
  InterviewTemplateItem,
} from "@/types/interview";
import Swal from "sweetalert2";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate: InterviewTemplateItem | null;
  categories: InterviewCategoryItem[];
  questionsBank: InterviewQuestionItem[];
  onSaved: () => void;
}

const QuestionMarksInput: React.FC<{
  value: number;
  label: string;
  onCommit: (nextVal: number) => void;
}> = ({ value, label, onCommit }) => {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Math.round(Number(raw));
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000) {
      onCommit(parsed);
      setText(String(parsed));
    } else {
      setText(String(value));
    }
  };

  return (
    <input
      type="number"
      min={1}
      max={1000}
      value={text}
      onChange={(e) => {
        const nextRaw = e.target.value;
        setText(nextRaw);
        const parsed = Math.round(Number(nextRaw));
        if (nextRaw !== "" && Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000) {
          onCommit(parsed);
        }
      }}
      onBlur={() => commit(text)}
      aria-label={label}
      className="w-12 h-4 text-[11px] font-extrabold text-center text-slate-900 bg-transparent focus:outline-none"
    />
  );
};

export const InterviewTemplateModal: React.FC<Props> = ({
  open,
  onOpenChange,
  editingTemplate,
  categories,
  questionsBank,
  onSaved,
}) => {
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [interviewCode, setInterviewCode] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Object-Oriented Programming");
  const [totalDurationMinutes, setTotalDurationMinutes] = useState(5);
  const [numberOfQuestions, setNumberOfQuestions] = useState(5);
  const [difficultyLevel, setDifficultyLevel] = useState<InterviewTemplateDifficulty>("Medium");
  const [allowedLanguage, setAllowedLanguage] = useState("English");
  const [totalMarks, setTotalMarks] = useState(50);
  const [passingMarks, setPassingMarks] = useState(25);
  const [sequenceMode, setSequenceMode] = useState<InterviewSequenceMode>("fixed");
  const [allowFollowUpQuestions, setAllowFollowUpQuestions] = useState(true);
  const [allowQuestionSkip, setAllowQuestionSkip] = useState(false);
  const [maxAnswerDurationSeconds, setMaxAnswerDurationSeconds] = useState(120);
  const [silenceTimeoutSeconds, setSilenceTimeoutSeconds] = useState(10);
  const [audioRetentionPolicy, setAudioRetentionPolicy] = useState<"delete_after_transcription" | "retain_for_review">(
    "delete_after_transcription"
  );
  const [instructions, setInstructions] = useState(
    "Ensure you are in a quiet environment with a working microphone. Listen to each question carefully and explain your concepts clearly."
  );
  const [status, setStatus] = useState<"draft" | "published" | "archived">("published");

  // Ordered sequence items
  const [sequenceItems, setSequenceItems] = useState<InterviewSequenceItem[]>([]);
  const [bankFilterCategory, setBankFilterCategory] = useState("ALL");
  const [bankFilterGroup, setBankFilterGroup] = useState("ALL");
  const [uniformMarksInput, setUniformMarksInput] = useState("10");

  useEffect(() => {
    if (!open) return;
    if (editingTemplate) {
      setTitle(editingTemplate.title);
      setInterviewCode(editingTemplate.interviewCode);
      setDescription(editingTemplate.description || "");
      setCategory(editingTemplate.category);
      setTotalDurationMinutes(editingTemplate.totalDurationMinutes);
      setNumberOfQuestions(editingTemplate.numberOfQuestions);
      setDifficultyLevel(editingTemplate.difficultyLevel);
      setAllowedLanguage(editingTemplate.allowedLanguage || "English");
      setTotalMarks(editingTemplate.totalMarks);
      setPassingMarks(editingTemplate.passingMarks);
      setSequenceMode(editingTemplate.sequenceMode || "fixed");
      setAllowFollowUpQuestions(Boolean(editingTemplate.allowFollowUpQuestions));
      setAllowQuestionSkip(Boolean(editingTemplate.allowQuestionSkip));
      setMaxAnswerDurationSeconds(editingTemplate.maxAnswerDurationSeconds || 120);
      setSilenceTimeoutSeconds(editingTemplate.silenceTimeoutSeconds || 10);
      setAudioRetentionPolicy(editingTemplate.audioRetentionPolicy || "delete_after_transcription");
      setInstructions(editingTemplate.instructions || "");
      setStatus(editingTemplate.status || "published");
      setSequenceItems(
        (editingTemplate.questionSequence || []).map((item, idx) => ({
          ...item,
          order: idx + 1,
        }))
      );
    } else {
      setTitle("");
      setInterviewCode("");
      setDescription("");
      setCategory(categories[0]?.name || "Object-Oriented Programming");
      setTotalDurationMinutes(5);
      setNumberOfQuestions(5);
      setDifficultyLevel("Medium");
      setAllowedLanguage("English");
      setTotalMarks(50);
      setPassingMarks(25);
      setSequenceMode("fixed");
      setAllowFollowUpQuestions(true);
      setAllowQuestionSkip(false);
      setMaxAnswerDurationSeconds(120);
      setSilenceTimeoutSeconds(10);
      setAudioRetentionPolicy("delete_after_transcription");
      setInstructions(
        "Ensure you are in a quiet environment with a working microphone. Listen to each question carefully and explain your concepts clearly."
      );
      setStatus("published");
      setSequenceItems([]);
    }
    setBankFilterCategory("ALL");
    setBankFilterGroup("ALL");
    setUniformMarksInput("10");
  }, [open, editingTemplate, categories]);

  const questionMap = useMemo(
    () => new Map(questionsBank.map((q) => [q._id, q])),
    [questionsBank]
  );

  const getItemMarks = (item: InterviewSequenceItem) => {
    const q = questionMap.get(item.questionId) || item.question;
    return Number(item.marksOverride ?? q?.maxMarks ?? 10);
  };

  const sequenceMarksSum = useMemo(
    () => sequenceItems.reduce((acc, item) => acc + getItemMarks(item), 0),
    [sequenceItems, questionMap]
  );

  const applyTotalsForSequence = (nextSeq: InterviewSequenceItem[]) => {
    if (nextSeq.length === 0) return;
    const sum = nextSeq.reduce((acc, item) => acc + getItemMarks(item), 0);
    const prevRatio = totalMarks > 0 ? passingMarks / totalMarks : 0.5;
    const clampedRatio = Math.min(1, Math.max(0, Number.isFinite(prevRatio) ? prevRatio : 0.5));
    setNumberOfQuestions(nextSeq.length);
    setTotalMarks(sum);
    setPassingMarks(Math.min(sum, Math.round(sum * clampedRatio)));
  };

  const distributeTotalAcrossSequence = (targetTotal: number, seq: InterviewSequenceItem[] = sequenceItems) => {
    if (seq.length === 0) return seq;
    const safeTotal = Math.max(seq.length, Math.round(Number(targetTotal) || seq.length));
    const base = Math.floor(safeTotal / seq.length);
    const remainder = safeTotal % seq.length;
    return seq.map((item, idx) => ({
      ...item,
      order: idx + 1,
      marksOverride: base + (idx < remainder ? 1 : 0),
    }));
  };

  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    questionsBank.forEach((q) => {
      if (q.groupTag) set.add(q.groupTag);
    });
    return Array.from(set).sort();
  }, [questionsBank]);

  const filteredBank = useMemo(() => {
    return questionsBank.filter((q) => {
      if (q.isArchived) return false;
      if (bankFilterCategory !== "ALL" && q.category !== bankFilterCategory) return false;
      if (bankFilterGroup !== "ALL" && q.groupTag !== bankFilterGroup) return false;
      return true;
    });
  }, [questionsBank, bankFilterCategory, bankFilterGroup]);

  const addQuestionToSequence = (q: InterviewQuestionItem) => {
    if (sequenceItems.some((item) => item.questionId === q._id)) return;
    const next = [
      ...sequenceItems,
      {
        questionId: q._id,
        order: sequenceItems.length + 1,
        groupName: q.groupTag || "Core",
        enableFollowUp: Boolean(q.followUpQuestion?.enabled),
        marksOverride: Number(q.maxMarks || 10),
      },
    ];
    setSequenceItems(next);
    applyTotalsForSequence(next);
  };

  const removeItemFromSequence = (idx: number) => {
    const next = sequenceItems
      .filter((_, i) => i !== idx)
      .map((it, i) => ({ ...it, order: i + 1 }));
    setSequenceItems(next);
    if (next.length > 0) {
      applyTotalsForSequence(next);
    }
  };

  const updateItemMarks = (idx: number, parsed: number) => {
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.min(1000, Math.round(parsed));
    const next = sequenceItems.map((item, i) =>
      i === idx ? { ...item, marksOverride: clamped } : item
    );
    setSequenceItems(next);
    applyTotalsForSequence(next);
  };

  const applyUniformMarksToAll = () => {
    if (sequenceItems.length === 0) return;
    const parsed = Number(uniformMarksInput);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1000) {
      Swal.fire("Invalid Marks", "Enter a mark value between 1 and 1000 per question.", "warning");
      return;
    }
    const val = Math.round(parsed);
    const next = sequenceItems.map((item, i) => ({
      ...item,
      order: i + 1,
      marksOverride: val,
    }));
    setSequenceItems(next);
    applyTotalsForSequence(next);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sequenceItems.length) return;
    const next = [...sequenceItems];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSequenceItems(next.map((item, i) => ({ ...item, order: i + 1 })));
  };

  const syncTotalsFromSequence = () => {
    if (sequenceItems.length === 0) return;
    applyTotalsForSequence(sequenceItems);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    let finalTotalMarks = Number(totalMarks);
    let finalPassingMarks = Number(passingMarks);
    let finalSequence = sequenceItems.map((item, idx) => ({
      questionId: item.questionId,
      order: idx + 1,
      groupName: item.groupName || "Core",
      enableFollowUp: Boolean(item.enableFollowUp),
      marksOverride: getItemMarks(item),
    }));

    if (finalSequence.length > 0 && sequenceMarksSum !== finalTotalMarks) {
      const choice = await Swal.fire({
        title: "Align Question Marks & Total Marks?",
        html: `
          <div style="text-align:left;font-size:13px;line-height:1.5;color:#334155;">
            <p style="margin-bottom:8px;">
              Your selected questions sum to <strong>${sequenceMarksSum} Marks</strong>, while <strong>Total Marks</strong> is set to <strong>${finalTotalMarks} Marks</strong>.
            </p>
            <p>Choose which value should be applied so scores and question weights match accurately:</p>
          </div>
        `,
        icon: "question",
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: `Use Sequence Sum (${sequenceMarksSum} Marks)`,
        denyButtonText: `Split ${finalTotalMarks}m Across ${finalSequence.length} Qs`,
        cancelButtonText: "Cancel",
        confirmButtonColor: "#4f46e5",
        denyButtonColor: "#059669",
      });

      if (choice.isConfirmed) {
        finalTotalMarks = sequenceMarksSum;
        if (finalPassingMarks > finalTotalMarks) {
          finalPassingMarks = Math.ceil(finalTotalMarks * 0.5);
        }
        setTotalMarks(finalTotalMarks);
        setPassingMarks(finalPassingMarks);
      } else if (choice.isDenied) {
        if (finalTotalMarks < finalSequence.length) {
          Swal.fire(
            "Total Marks Too Small",
            `Minimum 1 mark is required per question (${finalSequence.length} questions need at least ${finalSequence.length} total marks).`,
            "warning"
          );
          return;
        }
        const distributed = distributeTotalAcrossSequence(finalTotalMarks, sequenceItems);
        setSequenceItems(distributed);
        finalSequence = distributed.map((item, idx) => ({
          questionId: item.questionId,
          order: idx + 1,
          groupName: item.groupName || "Core",
          enableFollowUp: Boolean(item.enableFollowUp),
          marksOverride: getItemMarks(item),
        }));
      } else {
        return;
      }
    }

    if (!Number.isFinite(finalTotalMarks) || finalTotalMarks < 1) {
      Swal.fire("Validation Error", "Total Marks must be at least 1.", "warning");
      return;
    }
    if (!Number.isFinite(finalPassingMarks) || finalPassingMarks < 0 || finalPassingMarks > finalTotalMarks) {
      Swal.fire("Validation Error", "Passing marks must be between 0 and Total marks.", "warning");
      return;
    }

    const payload = {
      title: title.trim(),
      interviewCode: interviewCode.trim().toUpperCase(),
      description: description.trim(),
      category,
      totalDurationMinutes: Number(totalDurationMinutes),
      numberOfQuestions: Number(numberOfQuestions),
      difficultyLevel,
      allowedLanguage: allowedLanguage.trim() || "English",
      allowedLanguages: [allowedLanguage.trim() || "English"],
      totalMarks: finalTotalMarks,
      passingMarks: finalPassingMarks,
      sequenceMode,
      allowFollowUpQuestions,
      allowQuestionSkip,
      maxAnswerDurationSeconds: Number(maxAnswerDurationSeconds),
      silenceTimeoutSeconds: Number(silenceTimeoutSeconds),
      audioRetentionPolicy,
      instructions: instructions.trim(),
      status,
      questionSequence: finalSequence,
    };

    setSaving(true);
    try {
      if (editingTemplate) {
        await interviewApi.updateTemplate(editingTemplate._id, payload);
      } else {
        await interviewApi.createTemplate(payload);
      }
      onOpenChange(false);
      onSaved();
    } catch (err: any) {
      const details = err?.response?.data?.details;
      Swal.fire(
        "Save Failed",
        Array.isArray(details) ? details.join("\n") : err?.response?.data?.message || "Failed to save interview template.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Mic className="h-5 w-5 text-indigo-600" />
            {editingTemplate ? "Edit Interview Configuration" : "Create AI Voice Interview Template"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Configure duration, marks, instructions, follow-up policy, and fixed question sequence.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-5 pt-1 text-left">
          {/* Core Details */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2 space-y-1">
                <Label className="text-xs font-bold text-slate-700">Interview Title *</Label>
                <Input
                  required
                  placeholder="e.g. Java Full Stack Technical Interview Round 1"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Interview Code *</Label>
                <Input
                  required
                  disabled={!!editingTemplate}
                  placeholder="e.g. JAVAIV2026"
                  value={interviewCode}
                  onChange={(e) => setInterviewCode(e.target.value.toUpperCase())}
                  className="bg-white text-xs h-9 font-mono uppercase"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Interview Description</Label>
              <Input
                placeholder="Brief summary of skills assessed in this voice interview..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="bg-white text-xs h-9"
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Category *</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Difficulty Level</Label>
                <select
                  value={difficultyLevel}
                  onChange={(e) => setDifficultyLevel(e.target.value as InterviewTemplateDifficulty)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                  <option value="Mixed">Mixed</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Allowed Language</Label>
                <select
                  value={allowedLanguage}
                  onChange={(e) => setAllowedLanguage(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="English">English</option>
                  <option value="English (India)">English (India)</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Tamil">Tamil</option>
                  <option value="Telugu">Telugu</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Status</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "draft" | "published" | "archived")}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Total Duration (min)</Label>
                <Input
                  type="number"
                  min={1}
                  max={300}
                  value={totalDurationMinutes}
                  onChange={(e) => setTotalDurationMinutes(Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">No. of Questions</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={numberOfQuestions}
                  onChange={(e) => setNumberOfQuestions(Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Max Answer (sec)</Label>
                <Input
                  type="number"
                  min={15}
                  max={600}
                  value={maxAnswerDurationSeconds}
                  onChange={(e) => setMaxAnswerDurationSeconds(Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Total Marks</Label>
                <Input
                  type="number"
                  min={1}
                  max={5000}
                  value={totalMarks}
                  onChange={(e) => {
                    const nextVal = e.target.value === "" ? 0 : Number(e.target.value);
                    setTotalMarks(nextVal);
                  }}
                  className="bg-white text-xs h-9 font-bold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Passing Marks</Label>
                <Input
                  type="number"
                  min={0}
                  max={5000}
                  value={passingMarks}
                  onChange={(e) => {
                    const nextVal = e.target.value === "" ? 0 : Number(e.target.value);
                    setPassingMarks(nextVal);
                  }}
                  className="bg-white text-xs h-9 font-bold"
                />
              </div>
            </div>

            {sequenceItems.length > 0 && sequenceMarksSum !== totalMarks && (
              <div className="px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-amber-900 font-semibold">
                  Selected questions sum to <strong>{sequenceMarksSum} Marks</strong>, while Total Marks is{" "}
                  <strong>{totalMarks} Marks</strong>.
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={syncTotalsFromSequence}
                    className="h-6 px-2 text-[10px] font-bold bg-white border-amber-300 text-amber-900"
                  >
                    Use Sequence Sum ({sequenceMarksSum}m)
                  </Button>
                  {totalMarks >= sequenceItems.length && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const distributed = distributeTotalAcrossSequence(totalMarks);
                        setSequenceItems(distributed);
                        setNumberOfQuestions(distributed.length);
                      }}
                      className="h-6 px-2 text-[10px] font-bold bg-white border-emerald-300 text-emerald-800"
                    >
                      Split {totalMarks}m Across {sequenceItems.length} Qs
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Question Sequence Mode</Label>
                <select
                  value={sequenceMode}
                  onChange={(e) => setSequenceMode(e.target.value as InterviewSequenceMode)}
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="fixed">Fixed Question Order (Recommended for consistent evaluation)</option>
                  <option value="predefined_groups">Predefined Topic Groups</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Silence Timeout Prompt (sec)</Label>
                <Input
                  type="number"
                  min={3}
                  max={60}
                  value={silenceTimeoutSeconds}
                  onChange={(e) => setSilenceTimeoutSeconds(Number(e.target.value))}
                  className="bg-white text-xs h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Audio Privacy Retention</Label>
                <select
                  value={audioRetentionPolicy}
                  onChange={(e) =>
                    setAudioRetentionPolicy(e.target.value as "delete_after_transcription" | "retain_for_review")
                  }
                  className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="delete_after_transcription">Discard Audio After STT (Strict Privacy)</option>
                  <option value="retain_for_review">Retain Audio for Admin Review</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-white px-3 py-2 rounded-md border border-slate-200 w-full">
                <input
                  type="checkbox"
                  checked={allowFollowUpQuestions}
                  onChange={(e) => setAllowFollowUpQuestions(e.target.checked)}
                />
                Allow Optional Follow-Up Questions during Interview
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-white px-3 py-2 rounded-md border border-slate-200 w-full">
                <input
                  type="checkbox"
                  checked={allowQuestionSkip}
                  onChange={(e) => setAllowQuestionSkip(e.target.checked)}
                />
                Allow Candidates to Skip Questions
              </label>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Interview Instructions (Shown Before Start)</Label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
              />
            </div>
          </div>

          {/* Question Sequence Builder */}
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-indigo-950">
                  Question Sequence Builder ({sequenceItems.length} Selected • {sequenceMarksSum} Marks)
                </div>
                <p className="text-[11px] text-slate-500">
                  Select questions from the bank, arrange order, and edit marks per question or apply uniform marks.
                </p>
              </div>
              {sequenceItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center gap-1 bg-white border border-indigo-200 rounded-md px-1.5 py-0.5">
                    <span className="text-[10px] font-bold text-slate-600">Set all Qs:</span>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={uniformMarksInput}
                      onChange={(e) => setUniformMarksInput(e.target.value)}
                      className="w-12 h-6 px-1 text-[11px] font-bold text-center border border-slate-200 rounded bg-slate-50"
                      aria-label="Uniform marks per question"
                    />
                    <button
                      type="button"
                      onClick={applyUniformMarksToAll}
                      className="h-6 px-2 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold"
                    >
                      Apply
                    </button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={syncTotalsFromSequence}
                    className="h-7 text-[11px] font-bold bg-white border-indigo-200 text-indigo-700"
                  >
                    Sync Total Marks ({sequenceMarksSum}m)
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Available Question Bank */}
              <div className="border border-slate-200 bg-white rounded-xl p-3 space-y-2">
                <div className="flex gap-2">
                  <select
                    value={bankFilterCategory}
                    onChange={(e) => setBankFilterCategory(e.target.value)}
                    className="flex-1 h-8 px-2 rounded border border-slate-200 text-[11px] font-semibold"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={bankFilterGroup}
                    onChange={(e) => setBankFilterGroup(e.target.value)}
                    className="w-32 h-8 px-2 rounded border border-slate-200 text-[11px] font-semibold"
                  >
                    <option value="ALL">All Groups</option>
                    {availableGroups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {filteredBank.length === 0 ? (
                    <div className="text-center py-8 text-[11px] text-slate-400">
                      No questions match filter. Create questions in the Question Bank tab first.
                    </div>
                  ) : (
                    filteredBank.map((q) => {
                      const alreadyAdded = sequenceItems.some((s) => s.questionId === q._id);
                      return (
                        <div
                          key={q._id}
                          className="p-2 rounded-lg border border-slate-100 hover:border-indigo-200 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 truncate">{q.title}</div>
                            <div className="text-[10px] text-slate-400">
                              {q.category} • {q.difficulty} • {q.maxMarks}m
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            disabled={alreadyAdded}
                            onClick={() => addQuestionToSequence(q)}
                            className="h-7 px-2 text-[11px] bg-indigo-600 hover:bg-indigo-700 shrink-0"
                          >
                            {alreadyAdded ? "Added" : <Plus className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Ordered Fixed Sequence */}
              <div className="border border-indigo-200 bg-white rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase text-indigo-800">
                  Ordered Sequence ({sequenceMode === "fixed" ? "Fixed Order" : "Group Sequence"})
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {sequenceItems.length === 0 ? (
                    <div className="text-center py-8 text-[11px] text-slate-400">
                      Click + on questions from the left to build the interview sequence.
                    </div>
                  ) : (
                    sequenceItems.map((item, idx) => {
                      const q = questionMap.get(item.questionId) || item.question;
                      const currentMarks = getItemMarks(item);
                      return (
                        <div
                          key={item.questionId}
                          className="p-2 rounded-lg border border-indigo-100 bg-indigo-50/40 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge className="bg-indigo-600 text-white text-[10px] px-1.5 shrink-0">
                              Q{idx + 1}
                            </Badge>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">
                                {q?.title || item.questionId}
                              </div>
                              <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                                <label className="inline-flex items-center gap-1 font-bold text-indigo-800 bg-white border border-indigo-200 rounded px-1.5 py-0.5">
                                  <span>Marks:</span>
                                  <QuestionMarksInput
                                    value={currentMarks}
                                    label={`Marks for question ${idx + 1}`}
                                    onCommit={(val) => updateItemMarks(idx, val)}
                                  />
                                </label>
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(item.enableFollowUp)}
                                    onChange={(e) => {
                                      const next = sequenceItems.map((it, i) =>
                                        i === idx ? { ...it, enableFollowUp: e.target.checked } : it
                                      );
                                      setSequenceItems(next);
                                    }}
                                  />
                                  Follow-up
                                </label>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-slate-500 hover:text-indigo-700 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, 1)}
                              disabled={idx === sequenceItems.length - 1}
                              className="p-1 text-slate-500 hover:text-indigo-700 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItemFromSequence(idx)}
                              className="p-1 text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="text-xs font-bold">
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 text-xs font-bold px-5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              {editingTemplate ? "Save Interview Configuration" : "Create Interview Template"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
