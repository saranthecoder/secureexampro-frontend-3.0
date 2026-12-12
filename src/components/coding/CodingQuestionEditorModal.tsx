import React, { useState, useEffect } from "react";
import {
  X,
  Link2,
  Plus,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { codingApi } from "@/services/codingApi";
import { DEFAULT_JAVA_TEMPLATE } from "./JavaCodeEditor";
import {
  CodingExample,
  CodingLeetCodeMeta,
  CodingQuestionItem,
  CodingSampleTestCase,
} from "@/types/coding";
import Swal from "sweetalert2";

interface CodingQuestionEditorModalProps {
  open: boolean;
  onClose: () => void;
  editingQuestion: CodingQuestionItem | null;
  onSaved: () => void;
}

export const CodingQuestionEditorModal: React.FC<CodingQuestionEditorModalProps> = ({
  open,
  onClose,
  editingQuestion,
  onSaved,
}) => {
  const [leetcodeUrl, setLeetcodeUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importBanner, setImportBanner] = useState<{ type: "success" | "warn"; text: string } | null>(null);

  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState<"Easy" | "Medium" | "Hard">("Medium");
  const [topicTagsText, setTopicTagsText] = useState("");
  const [problemStatement, setProblemStatement] = useState("");
  const [problemHtml, setProblemHtml] = useState("");
  const [leetcodeMeta, setLeetcodeMeta] = useState<CodingLeetCodeMeta | null>(null);
  const [inputFormat, setInputFormat] = useState("");
  const [outputFormat, setOutputFormat] = useState("");
  const [constraints, setConstraints] = useState("");
  const [maxMarks, setMaxMarks] = useState(100);
  const [timeLimitMs, setTimeLimitMs] = useState(2000);
  const [memoryLimitMb, setMemoryLimitMb] = useState(256);
  const [javaTemplate, setJavaTemplate] = useState(DEFAULT_JAVA_TEMPLATE);
  const [sourceUrl, setSourceUrl] = useState("");
  const [examples, setExamples] = useState<CodingExample[]>([
    { input: "", output: "", explanation: "" },
  ]);
  const [testCases, setTestCases] = useState<CodingSampleTestCase[]>([
    { input: "", expectedOutput: "", explanation: "", visibility: "sample", weightage: 20 },
  ]);
  const [deletedTestCaseIds, setDeletedTestCaseIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    if (!open) return;
    setImportBanner(null);
    setLeetcodeUrl("");
    setDeletedTestCaseIds([]);

    if (editingQuestion) {
      setLoadingDetails(true);
      codingApi
        .getAdminQuestionDetails(editingQuestion._id)
        .then((res) => {
          const q: CodingQuestionItem = res.question;
          setTitle(q.title || "");
          setDifficulty(q.difficulty || "Medium");
          setTopicTagsText((q.topicTags || []).join(", "));
          setProblemStatement(q.problemStatement || "");
          setProblemHtml(q.problemHtml || "");
          setLeetcodeMeta(q.leetcodeMeta || null);
          setInputFormat(q.inputFormat || "");
          setOutputFormat(q.outputFormat || "");
          setConstraints(q.constraints || "");
          setMaxMarks(q.maxMarks ?? 100);
          setTimeLimitMs(q.timeLimitMs ?? 2000);
          setMemoryLimitMb(q.memoryLimitMb ?? 256);
          setJavaTemplate(q.starterTemplates?.java || DEFAULT_JAVA_TEMPLATE);
          setSourceUrl(q.sourceUrl || "");
          setExamples(
            q.examples && q.examples.length > 0
              ? q.examples
              : [{ input: "", output: "", explanation: "" }]
          );
          const loadedCases: CodingSampleTestCase[] = (res.testCases || []).map((tc: any) => ({
            _id: tc._id,
            input: tc.input || "",
            expectedOutput: tc.expectedOutput || "",
            explanation: tc.explanation || "",
            visibility: tc.visibility || (tc.isHidden ? "hidden" : "sample"),
            weightage: tc.weightage ?? 10,
          }));
          setTestCases(
            loadedCases.length > 0
              ? loadedCases
              : [{ input: "", expectedOutput: "", explanation: "", visibility: "sample", weightage: 20 }]
          );
        })
        .catch(() => {
          Swal.fire("Error", "Failed to load question details.", "error");
        })
        .finally(() => setLoadingDetails(false));
    } else {
      setTitle("");
      setDifficulty("Medium");
      setTopicTagsText("");
      setProblemStatement("");
      setProblemHtml("");
      setLeetcodeMeta(null);
      setInputFormat("");
      setOutputFormat("");
      setConstraints("");
      setMaxMarks(100);
      setTimeLimitMs(2000);
      setMemoryLimitMb(256);
      setJavaTemplate(DEFAULT_JAVA_TEMPLATE);
      setSourceUrl("");
      setExamples([{ input: "", output: "", explanation: "" }]);
      setTestCases([
        { input: "", expectedOutput: "", explanation: "", visibility: "sample", weightage: 25 },
      ]);
    }
  }, [open, editingQuestion]);

  if (!open) return null;

  const handleLeetCodeImport = async () => {
    if (!leetcodeUrl.trim()) {
      setImportBanner({ type: "warn", text: "Please enter a valid LeetCode problem URL." });
      return;
    }
    setImporting(true);
    setImportBanner(null);
    try {
      const res = await codingApi.importFromLeetCode(leetcodeUrl.trim());
      const imp = res.imported;
      setTitle(imp.title || "");
      setDifficulty(imp.difficulty || "Medium");
      setTopicTagsText((imp.topicTags || []).join(", "));
      setProblemStatement(imp.problemStatement || "");
      setProblemHtml(imp.problemHtml || "");
      setLeetcodeMeta(imp.leetcodeMeta || null);
      setInputFormat(imp.inputFormat || "");
      setOutputFormat(imp.outputFormat || "");
      setConstraints(imp.constraints || "");
      setSourceUrl(imp.sourceUrl || leetcodeUrl.trim());
      if (imp.starterTemplates?.java) {
        setJavaTemplate(imp.starterTemplates.java);
      }
      if (Array.isArray(imp.examples) && imp.examples.length > 0) {
        setExamples(imp.examples);
      }
      if (Array.isArray(imp.sampleTestCases) && imp.sampleTestCases.length > 0) {
        setTestCases(imp.sampleTestCases);
      }
      setImportBanner({
        type: "success",
        text: imp.reviewNote || "Imported public LeetCode problem. Review Java stdin/stdout test cases before saving.",
      });
    } catch (err: any) {
      setImportBanner({
        type: "warn",
        text:
          err?.response?.data?.message ||
          "Could not import from LeetCode. Please use the manual fields below as fallback.",
      });
    } finally {
      setImporting(false);
    }
  };

  const isLeetCodeSolutionMode =
    Boolean(leetcodeMeta?.methodName) ||
    (/\bclass\s+Solution\b/.test(javaTemplate) && !/\bpublic\s+static\s+void\s+main\s*\(/.test(javaTemplate));

  const javaCompatibilityWarnings = testCases
    .map((tc, i) => {
      if (!tc.expectedOutput.trim()) return `Test case #${i + 1}: Expected output is empty.`;
      if (!isLeetCodeSolutionMode && /^\s*[a-zA-Z_]\w*\s*=\s*\[/m.test(tc.input || "")) {
        return `Test case #${i + 1}: Input looks like 'var = [...]' instead of Java Scanner stdin.`;
      }
      return null;
    })
    .filter(Boolean) as string[];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !problemStatement.trim()) {
      Swal.fire("Validation Error", "Problem title and description are required.", "warning");
      return;
    }
    if (javaCompatibilityWarnings.length > 0) {
      Swal.fire("Java Compatibility Check", javaCompatibilityWarnings.join("\n"), "warning");
      return;
    }

    const topicTags = topicTagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const validExamples = examples.filter((ex) => ex.input.trim() || ex.output.trim());
    const validTestCases = testCases.filter((tc) => tc.expectedOutput.trim());

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        difficulty,
        topicTags,
        problemStatement,
        problemHtml,
        leetcodeMeta,
        inputFormat,
        outputFormat,
        constraints,
        examples: validExamples,
        maxMarks: Number(maxMarks) || 100,
        timeLimitMs: Number(timeLimitMs) || 2000,
        memoryLimitMb: Number(memoryLimitMb) || 256,
        sourceUrl,
        starterTemplates: {
          ...(editingQuestion?.starterTemplates || {}),
          java: javaTemplate,
        },
      };

      if (editingQuestion) {
        await codingApi.updateBankQuestion(editingQuestion._id, payload);

        for (const delId of deletedTestCaseIds) {
          await codingApi.deleteTestCase(delId);
        }
        const existingToUpdate = validTestCases.filter((tc) => tc._id);
        const newCases = validTestCases.filter((tc) => !tc._id);

        await Promise.all(
          existingToUpdate.map((tc) =>
            codingApi.updateTestCase(tc._id!, {
              input: tc.input,
              expectedOutput: tc.expectedOutput,
              explanation: tc.explanation,
              visibility: tc.visibility || "sample",
              weightage: Number(tc.weightage ?? 10),
            })
          )
        );

        if (newCases.length > 0) {
          await codingApi.addQuestionTestCases(editingQuestion._id, newCases);
        }
      } else {
        await codingApi.createBankQuestion({
          ...payload,
          testCases: validTestCases,
        });
      }

      Swal.fire({
        title: editingQuestion ? "Question Updated" : "Question Saved",
        text: "Coding question and test cases saved to the Question Bank.",
        icon: "success",
        timer: 1600,
        showConfirmButton: false,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      const details = err?.response?.data?.details;
      Swal.fire(
        "Save Failed",
        Array.isArray(details) ? details.join("\n") : err?.response?.data?.message || "Failed to save question.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-left">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="font-black text-base">
              {editingQuestion ? "Edit Coding Question & Test Cases" : "Create LeetCode-Style Coding Question"}
            </h3>
            <p className="text-[11px] text-slate-400">
              Import public metadata from a LeetCode URL or author manually with Java-compatible test cases.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {loadingDetails ? (
            <div className="py-12 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading question details...
            </div>
          ) : (
            <>
              {/* LeetCode URL Import Box */}
              <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
                <Label className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                  <Link2 className="h-4 w-4 text-indigo-600" /> Optional: Import Public Problem from LeetCode URL
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    value={leetcodeUrl}
                    onChange={(e) => setLeetcodeUrl(e.target.value)}
                    placeholder="https://leetcode.com/problems/two-sum/"
                    className="bg-white text-xs font-mono"
                  />
                  <Button
                    type="button"
                    onClick={handleLeetCodeImport}
                    disabled={importing}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 gap-1.5"
                  >
                    {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                    {importing ? "Importing..." : "Import Public Info"}
                  </Button>
                </div>
                {importBanner && (
                  <div
                    className={`p-2.5 rounded-lg text-xs flex items-start gap-2 ${
                      importBanner.type === "success"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-amber-50 text-amber-800 border border-amber-200"
                    }`}
                  >
                    {importBanner.type === "success" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <span>{importBanner.text}</span>
                  </div>
                )}
              </div>

              {/* Core Fields */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Problem Title *</Label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Two Sum Target"
                    required
                    className="text-sm font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Difficulty *</Label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as any)}
                    className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm font-bold text-slate-800"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-1 space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Topic / Category Tags</Label>
                  <Input
                    value={topicTagsText}
                    onChange={(e) => setTopicTagsText(e.target.value)}
                    placeholder="Arrays, HashMap, DP"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Marks *</Label>
                  <Input
                    type="number"
                    min={1}
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(Number(e.target.value))}
                    className="text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Time Limit (ms)</Label>
                  <Input
                    type="number"
                    min={100}
                    max={30000}
                    value={timeLimitMs}
                    onChange={(e) => setTimeLimitMs(Number(e.target.value))}
                    className="text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Memory Limit (MB)</Label>
                  <Input
                    type="number"
                    min={16}
                    max={1024}
                    value={memoryLimitMb}
                    onChange={(e) => setMemoryLimitMb(Number(e.target.value))}
                    className="text-xs font-mono"
                  />
                </div>
              </div>

              {/* Description & Formats */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Problem Description *</Label>
                <textarea
                  rows={5}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  placeholder="Describe the problem statement clearly..."
                  required
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs leading-relaxed focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Input Format</Label>
                  <textarea
                    rows={3}
                    value={inputFormat}
                    onChange={(e) => setInputFormat(e.target.value)}
                    placeholder="First line contains n..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Output Format</Label>
                  <textarea
                    rows={3}
                    value={outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value)}
                    placeholder="Print two space-separated indices..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700">Constraints</Label>
                  <textarea
                    rows={3}
                    value={constraints}
                    onChange={(e) => setConstraints(e.target.value)}
                    placeholder="2 <= n <= 10^5"
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Examples */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                    Problem Statement Examples
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setExamples((prev) => [...prev, { input: "", output: "", explanation: "" }])
                    }
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Example
                  </Button>
                </div>
                {examples.map((ex, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                    <div className="md:col-span-4 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500">Example Input</span>
                      <textarea
                        rows={2}
                        value={ex.input}
                        onChange={(e) => {
                          const next = [...examples];
                          next[idx] = { ...next[idx], input: e.target.value };
                          setExamples(next);
                        }}
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div className="md:col-span-4 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500">Example Output</span>
                      <textarea
                        rows={2}
                        value={ex.output}
                        onChange={(e) => {
                          const next = [...examples];
                          next[idx] = { ...next[idx], output: e.target.value };
                          setExamples(next);
                        }}
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <div className="md:col-span-3 space-y-1">
                      <span className="text-[10px] font-bold text-slate-500">Explanation &amp; Diagram Image</span>
                      <textarea
                        rows={2}
                        value={ex.explanation || ""}
                        onChange={(e) => {
                          const next = [...examples];
                          next[idx] = { ...next[idx], explanation: e.target.value };
                          setExamples(next);
                        }}
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      {ex.imageUrl && (
                        <div className="mt-1 flex items-center gap-2 bg-white p-1.5 rounded border border-slate-200">
                          <img src={ex.imageUrl} alt={`Example ${idx + 1}`} className="h-12 w-auto rounded" />
                          <span className="text-[10px] text-emerald-700 font-semibold truncate">{ex.imageUrl}</span>
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-1 flex justify-end pt-5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setExamples((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-8 w-8 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Test Cases Manager (Sample / Visible / Hidden) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                      Evaluation Test Cases (Java stdin / stdout)
                    </Label>
                    <p className="text-[11px] text-slate-500">
                      Hidden test cases are stored securely and never returned to candidate APIs.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setTestCases((prev) => [
                          ...prev,
                          { input: "", expectedOutput: "", explanation: "", visibility: "sample", weightage: 20 },
                        ])
                      }
                      className="h-7 text-xs gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Sample
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setTestCases((prev) => [
                          ...prev,
                          { input: "", expectedOutput: "", explanation: "", visibility: "hidden", weightage: 30 },
                        ])
                      }
                      className="h-7 text-xs gap-1 border-purple-300 text-purple-700 hover:bg-purple-50"
                    >
                      <EyeOff className="h-3.5 w-3.5" /> Add Hidden
                    </Button>
                  </div>
                </div>

                {javaCompatibilityWarnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                    {javaCompatibilityWarnings.map((w, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {testCases.map((tc, idx) => (
                  <div key={tc._id || idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          className={
                            tc.visibility === "hidden"
                              ? "bg-purple-100 text-purple-800"
                              : tc.visibility === "visible"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-emerald-100 text-emerald-800"
                          }
                        >
                          {tc.visibility === "hidden" ? (
                            <span className="flex items-center gap-1"><EyeOff className="h-3 w-3" /> Hidden</span>
                          ) : (
                            <span className="flex items-center gap-1"><Eye className="h-3 w-3" /> {tc.visibility === "visible" ? "Visible" : "Sample"}</span>
                          )}
                        </Badge>
                        <select
                          value={tc.visibility || "sample"}
                          onChange={(e) => {
                            const next = [...testCases];
                            next[idx] = { ...next[idx], visibility: e.target.value as any };
                            setTestCases(next);
                          }}
                          className="h-7 px-2 rounded border border-slate-300 bg-white text-xs font-bold"
                        >
                          <option value="sample">Sample (Shown + Pre-filled)</option>
                          <option value="visible">Visible (Shown to Student)</option>
                          <option value="hidden">Hidden (Server Grading Only)</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <Label className="text-[11px] text-slate-500">Weight:</Label>
                        <Input
                          type="number"
                          min={0}
                          value={tc.weightage ?? 10}
                          onChange={(e) => {
                            const next = [...testCases];
                            next[idx] = { ...next[idx], weightage: Number(e.target.value) };
                            setTestCases(next);
                          }}
                          className="w-16 h-7 text-xs font-mono bg-white"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (tc._id) setDeletedTestCaseIds((d) => [...d, tc._id!]);
                            setTestCases((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="h-7 w-7 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500">Standard Input (stdin)</span>
                        <textarea
                          rows={2}
                          value={tc.input}
                          onChange={(e) => {
                            const next = [...testCases];
                            next[idx] = { ...next[idx], input: e.target.value };
                            setTestCases(next);
                          }}
                          placeholder="e.g. 4 9\n2 7 11 15"
                          className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-slate-500">Expected Output (stdout) *</span>
                        <textarea
                          rows={2}
                          value={tc.expectedOutput}
                          onChange={(e) => {
                            const next = [...testCases];
                            next[idx] = { ...next[idx], expectedOutput: e.target.value };
                            setTestCases(next);
                          }}
                          placeholder="e.g. 0 1"
                          className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Java Starter Template */}
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Default Java Starter Template</Label>
                <textarea
                  rows={7}
                  value={javaTemplate}
                  onChange={(e) => setJavaTemplate(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 bg-slate-950 text-emerald-300 font-mono text-xs"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={onClose} className="text-xs font-bold">
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving || loadingDetails}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold gap-1.5 px-5"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : editingQuestion ? "Save Question Changes" : "Save to Question Bank"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CodingQuestionEditorModal;
