import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Code2, Shield, CheckCircle2, Calculator, AlertTriangle } from "lucide-react";

export interface PaperCodeTestCase {
  input: string;
  expectedOutput: string;
  explanation?: string;
  isHidden: boolean;
  weightage: number;
  marks?: number;
}

export interface PaperCodeProblem {
  title: string;
  language?: string;
  marks?: number;
  problemStatement: string;
  sampleInputOutput?: string;
  instructions?: string;
  starterTemplates?: {
    java?: string;
    python?: string;
    cpp?: string;
    c?: string;
    javascript?: string;
  };
  testCases: PaperCodeTestCase[];
}

export interface PaperCodeSet {
  setName: string;
  title?: string;
  marks?: number;
  driveUrl?: string;
  problemStatement?: string;
  sampleInputOutput?: string;
  instructions?: string;
  testCases?: PaperCodeTestCase[];
  problems: PaperCodeProblem[];
}

interface PaperCodeSetsBuilderProps {
  questionSets: PaperCodeSet[];
  onChange: (nextSets: PaperCodeSet[]) => void;
  accentColor?: "purple" | "emerald";
  heading?: string;
  subheading?: string;
}

export function createDefaultProblem(problemNumber = 1, setLabel = "Set A"): PaperCodeProblem {
  return {
    title: `Problem ${problemNumber}`,
    language: "java",
    marks: 50,
    problemStatement: `${setLabel} — Problem ${problemNumber}: Write a Java program to solve the task below.`,
    sampleInputOutput: "Sample Input:\n5\nSample Output:\n5",
    instructions: "Write complete executable Java code (with Solution/Main class) inside the notepad.",
    testCases: [
      {
        input: "5",
        expectedOutput: "5",
        explanation: "Open Sample Test Case 1",
        isHidden: false,
        weightage: 25,
      },
      {
        input: "10",
        expectedOutput: "10",
        explanation: "Hidden Evaluation Case 1",
        isHidden: true,
        weightage: 25,
      },
    ],
  };
}

export function normalizeSetProblems(setObj: PaperCodeSet): PaperCodeProblem[] {
  if (Array.isArray(setObj.problems) && setObj.problems.length > 0) {
    return setObj.problems.map((p, idx) => ({
      ...p,
      title: p.title || `Problem ${idx + 1}`,
      language: p.language || "java",
      marks:
        Number(p.marks || 0) > 0
          ? Number(p.marks)
          : (p.testCases || []).reduce((s, tc) => s + Number(tc.weightage ?? tc.marks ?? 0), 0) || 50,
      testCases:
        Array.isArray(p.testCases) && p.testCases.length > 0
          ? p.testCases
          : Array.isArray(setObj.testCases) && setObj.testCases.length > 0
            ? setObj.testCases
            : createDefaultProblem(idx + 1, setObj.setName).testCases,
    }));
  }
  return [
    {
      title: setObj.title || `${setObj.setName || "Set"} Problem 1`,
      language: "java",
      marks: Number(setObj.marks || 0) || 50,
      problemStatement: setObj.problemStatement || "",
      sampleInputOutput: setObj.sampleInputOutput || "",
      instructions: setObj.instructions || "",
      testCases:
        Array.isArray(setObj.testCases) && setObj.testCases.length > 0
          ? setObj.testCases
          : createDefaultProblem(1, setObj.setName).testCases,
    },
  ];
}

function splitMarksAcrossTestCases(testCases: PaperCodeTestCase[], totalMarks: number): PaperCodeTestCase[] {
  const safeTotal = Math.max(0, Math.round(Number(totalMarks) || 0));
  if (!Array.isArray(testCases) || testCases.length === 0) return [];
  const base = Math.floor(safeTotal / testCases.length);
  const rem = safeTotal - base * testCases.length;
  return testCases.map((tc, i) => {
    const share = base + (i === testCases.length - 1 ? rem : 0);
    return { ...tc, weightage: share, marks: share };
  });
}

function recalcSetMarks(setObj: PaperCodeSet): number {
  return (setObj.problems || []).reduce((sum, pr) => sum + Math.max(0, Number(pr.marks || 0)), 0);
}

export const PaperCodeSetsBuilder: React.FC<PaperCodeSetsBuilderProps> = ({
  questionSets,
  onChange,
  accentColor = "purple",
  heading = "Set-Wise Coding Questions & Compiler Test Cases",
  subheading = "Configure sets (Set A, Set B, ...) with Java coding questions and open/hidden test cases for post-exam compiler evaluation.",
}) => {
  const isPurple = accentColor === "purple";
  const initialMarksPerQ = (() => {
    const firstSet = questionSets[0];
    if (!firstSet) return 50;
    const firstProb = normalizeSetProblems(firstSet)[0];
    return Math.max(1, Number(firstProb?.marks || 50));
  })();
  const [globalMarksPerQuestion, setGlobalMarksPerQuestion] = useState<number>(initialMarksPerQ);

  const cloneSets = () =>
    questionSets.map((s) => ({
      ...s,
      problems: normalizeSetProblems(s).map((p) => ({
        ...p,
        testCases: (p.testCases || []).map((tc) => ({ ...tc })),
      })),
    }));

  const setTotals = questionSets.map((s) => ({
    label: s.setName || "Set",
    marks: normalizeSetProblems(s).reduce((sum, p) => sum + Number(p.marks || 0), 0),
    count: normalizeSetProblems(s).length,
  }));
  const minSetMarks = setTotals.length ? Math.min(...setTotals.map((t) => t.marks)) : 0;
  const maxSetMarks = setTotals.length ? Math.max(...setTotals.map((t) => t.marks)) : 0;
  const setsBalanced = setTotals.length > 0 && minSetMarks === maxSetMarks;

  const handleApplyGlobalMarks = () => {
    const targetMarks = Math.max(1, Math.round(Number(globalMarksPerQuestion) || 0));
    const next = cloneSets().map((s) => {
      const updatedProblems = s.problems.map((p) => ({
        ...p,
        marks: targetMarks,
        testCases: splitMarksAcrossTestCases(p.testCases, targetMarks),
      }));
      return {
        ...s,
        problems: updatedProblems,
        marks: updatedProblems.reduce((sum, p) => sum + Number(p.marks || 0), 0),
      };
    });
    onChange(next);
  };

  const handleAutoSplitProblemWeights = (sIdx: number, pIdx: number) => {
    const next = cloneSets();
    const prob = next[sIdx].problems[pIdx];
    const target = Math.max(0, Number(prob.marks || 0));
    prob.testCases = splitMarksAcrossTestCases(prob.testCases, target);
    next[sIdx].marks = recalcSetMarks(next[sIdx]);
    onChange(next);
  };

  const handleAddSet = () => {
    const nextLetter = String.fromCharCode(65 + questionSets.length);
    const setName = `Set ${nextLetter}`;
    const qMarks = Math.max(1, Math.round(Number(globalMarksPerQuestion) || 50));
    const p1 = createDefaultProblem(1, setName);
    const p2 = createDefaultProblem(2, setName);
    p1.marks = qMarks;
    p1.testCases = splitMarksAcrossTestCases(p1.testCases, qMarks);
    p2.marks = qMarks;
    p2.testCases = splitMarksAcrossTestCases(p2.testCases, qMarks);
    const next = cloneSets();
    next.push({
      setName,
      title: `${setName} Notepad Coding Paper`,
      marks: qMarks * 2,
      problems: [p1, p2],
    });
    onChange(next);
  };

  const handleRemoveSet = (sIdx: number) => {
    const next = cloneSets().filter((_, i) => i !== sIdx);
    onChange(next);
  };

  const handleAddProblem = (sIdx: number) => {
    const next = cloneSets();
    const setLabel = next[sIdx].setName || `Set ${String.fromCharCode(65 + sIdx)}`;
    const qMarks = Math.max(1, Math.round(Number(globalMarksPerQuestion) || 50));
    const prob = createDefaultProblem(next[sIdx].problems.length + 1, setLabel);
    prob.marks = qMarks;
    prob.testCases = splitMarksAcrossTestCases(prob.testCases, qMarks);
    next[sIdx].problems.push(prob);
    next[sIdx].marks = recalcSetMarks(next[sIdx]);
    onChange(next);
  };

  const handleRemoveProblem = (sIdx: number, pIdx: number) => {
    const next = cloneSets();
    next[sIdx].problems = next[sIdx].problems.filter((_, i) => i !== pIdx);
    next[sIdx].marks = recalcSetMarks(next[sIdx]);
    onChange(next);
  };

  const handleProblemField = (sIdx: number, pIdx: number, field: keyof PaperCodeProblem, value: any) => {
    const next = cloneSets();
    (next[sIdx].problems[pIdx] as any)[field] = value;
    next[sIdx].marks = next[sIdx].problems.reduce((sum, pr) => sum + Number(pr.marks || 0), 0);
    onChange(next);
  };

  const handleAddTestCase = (sIdx: number, pIdx: number) => {
    const next = cloneSets();
    next[sIdx].problems[pIdx].testCases.push({
      input: "",
      expectedOutput: "",
      explanation: "Evaluation Test Case",
      isHidden: true,
      weightage: 25,
    });
    onChange(next);
  };

  const handleRemoveTestCase = (sIdx: number, pIdx: number, tcIdx: number) => {
    const next = cloneSets();
    next[sIdx].problems[pIdx].testCases = next[sIdx].problems[pIdx].testCases.filter((_, i) => i !== tcIdx);
    onChange(next);
  };

  const handleTestCaseField = (
    sIdx: number,
    pIdx: number,
    tcIdx: number,
    field: keyof PaperCodeTestCase,
    value: any
  ) => {
    const next = cloneSets();
    (next[sIdx].problems[pIdx].testCases[tcIdx] as any)[field] = value;
    if (field === "weightage") {
      (next[sIdx].problems[pIdx].testCases[tcIdx] as any).marks = Number(value) || 0;
    }
    onChange(next);
  };

  return (
    <div
      className={`p-4 rounded-xl border space-y-4 text-left ${
        isPurple ? "bg-purple-50/40 border-purple-200/80" : "bg-emerald-50/40 border-emerald-200/80"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            className={`text-xs font-black uppercase tracking-widest flex items-center gap-1.5 ${
              isPurple ? "text-purple-800" : "text-emerald-800"
            }`}
          >
            <Code2 className="h-4 w-4 shrink-0" /> {heading}
          </h3>
          <p className="text-[11px] text-slate-500 font-medium mt-0.5">{subheading}</p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleAddSet}
          className={`text-white font-extrabold text-xs h-8 px-3 rounded-lg flex items-center gap-1 shadow-sm ${
            isPurple ? "bg-purple-600 hover:bg-purple-700" : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          <Plus className="h-3.5 w-3.5" /> Add Set
        </Button>
      </div>

      {/* Overall Marks per Question & Set-Wise Total Calculator */}
      <div className="p-3 rounded-xl bg-white border border-slate-200 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Calculator className={`h-4 w-4 ${isPurple ? "text-purple-600" : "text-emerald-600"}`} />
            <Label className="text-[11px] font-black uppercase tracking-wide text-slate-700">
              Overall Marks / Question
            </Label>
            <Input
              type="number"
              min={1}
              value={globalMarksPerQuestion}
              onChange={(e) => setGlobalMarksPerQuestion(Math.max(1, Number(e.target.value) || 0))}
              className="w-20 h-8 text-xs font-black text-center border-slate-300"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleApplyGlobalMarks}
              className={`h-8 px-3 text-[11px] font-bold text-white rounded-lg ${
                isPurple ? "bg-purple-600 hover:bg-purple-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              Apply to All Sets &amp; Balance Weights
            </Button>
          </div>

          {setTotals.length > 0 && (
            <Badge
              className={
                setsBalanced
                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold gap-1"
                  : "bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold gap-1"
              }
            >
              {setsBalanced ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> All Sets Balanced ({minSetMarks} Marks each)
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3 w-3" /> Set Marks Vary ({minSetMarks}–{maxSetMarks})
                </>
              )}
            </Badge>
          )}
        </div>

        {setTotals.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400">Set Totals:</span>
            {setTotals.map((t, idx) => (
              <span
                key={`${t.label}-${idx}`}
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border ${
                  isPurple
                    ? "bg-purple-50 text-purple-900 border-purple-200"
                    : "bg-emerald-50 text-emerald-900 border-emerald-200"
                }`}
              >
                {t.label}: <strong className="font-mono">{t.marks}</strong> Marks ({t.count} Q{t.count === 1 ? "" : "s"})
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-5">
        {questionSets.map((rawSet, sIdx) => {
          const problemsInSet = normalizeSetProblems(rawSet);
          const setTotalMarks = problemsInSet.reduce((sum, p) => sum + Number(p.marks || 0), 0);

          return (
            <div
              key={`${rawSet.setName}-${sIdx}`}
              className={`p-4 bg-white rounded-2xl border space-y-4 shadow-xs ${
                isPurple ? "border-purple-200" : "border-emerald-300/80"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={rawSet.setName || `Set ${String.fromCharCode(65 + sIdx)}`}
                    onChange={(e) => {
                      const next = cloneSets();
                      next[sIdx].setName = e.target.value;
                      onChange(next);
                    }}
                    className={`w-28 h-7 text-xs font-black px-2.5 ${
                      isPurple
                        ? "bg-purple-50 border-purple-200 text-purple-900"
                        : "bg-emerald-50 border-emerald-200 text-emerald-900"
                    }`}
                  />
                  <Badge variant="outline" className="text-[11px] font-bold text-slate-600 border-slate-200">
                    {problemsInSet.length} {problemsInSet.length === 1 ? "Question" : "Questions"}
                  </Badge>
                  <Badge className="bg-slate-900 text-white text-[11px] font-mono">
                    {setTotalMarks} Total Marks
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleAddProblem(sIdx)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] h-7 px-2.5 rounded-lg gap-1"
                  >
                    <Plus className="h-3 w-3" /> Add Question
                  </Button>
                  {questionSets.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleRemoveSet(sIdx)}
                      className="h-7 px-2.5 text-[11px] font-bold text-red-600 border-red-200 hover:bg-red-50 gap-1"
                    >
                      <Trash2 className="h-3 w-3" /> Remove Set
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {problemsInSet.map((p, pIdx) => {
                  const pTestCases = p.testCases || [];
                  const pMarks = Number(p.marks || 0);
                  const tcWeightSum = pTestCases.reduce(
                    (sum, tc) => sum + Number(tc.weightage ?? tc.marks ?? 0),
                    0
                  );
                  const weightsMatch = tcWeightSum === pMarks;
                  return (
                    <div
                      key={pIdx}
                      className="p-3.5 border border-slate-200 rounded-xl bg-slate-50/60 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-black text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-md">
                            Question #{pIdx + 1}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                            {(p.language || "java").toUpperCase()}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-900 text-white font-mono">
                            {pMarks} Marks
                          </span>
                        </div>
                        {problemsInSet.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProblem(sIdx, pIdx)}
                            className="text-red-600 hover:text-red-700 text-[11px] font-bold flex items-center gap-1"
                          >
                            <Trash2 className="h-3 w-3" /> Remove Question
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div className="md:col-span-2">
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Question Title
                          </Label>
                          <Input
                            value={p.title}
                            onChange={(e) => handleProblemField(sIdx, pIdx, "title", e.target.value)}
                            placeholder={`e.g. Problem ${pIdx + 1}: Valid Parentheses`}
                            className="h-9 text-xs bg-white font-semibold border-slate-200"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Compiler Language
                          </Label>
                          <select
                            value={p.language || "java"}
                            onChange={(e) => handleProblemField(sIdx, pIdx, "language", e.target.value)}
                            className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-800"
                          >
                            <option value="java">Java (Default)</option>
                            <option value="python">Python 3</option>
                            <option value="cpp">C++</option>
                            <option value="c">C</option>
                            <option value="javascript">JavaScript</option>
                          </select>
                        </div>
                        <div>
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Max Marks
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            value={p.marks ?? 50}
                            onChange={(e) =>
                              handleProblemField(sIdx, pIdx, "marks", Math.max(1, Number(e.target.value) || 0))
                            }
                            className="h-9 text-xs bg-white font-bold border-slate-200"
                          />
                        </div>
                      </div>

                      <div>
                        <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                          Problem Statement &amp; Constraints
                        </Label>
                        <textarea
                          value={p.problemStatement || ""}
                          onChange={(e) => handleProblemField(sIdx, pIdx, "problemStatement", e.target.value)}
                          placeholder="Describe the coding problem, input format, output format, and constraints..."
                          rows={3}
                          className="w-full p-2.5 rounded-lg border border-slate-200 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-purple-500 font-sans"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Sample Input / Output Example (Shown to Student)
                          </Label>
                          <textarea
                            value={p.sampleInputOutput || ""}
                            onChange={(e) =>
                              handleProblemField(sIdx, pIdx, "sampleInputOutput", e.target.value)
                            }
                            placeholder={"Input:\nnums = [2, 7, 11, 15], target = 9\nOutput:\n[0, 1]"}
                            rows={2}
                            className="w-full p-2 rounded-lg border border-slate-200 text-[11px] bg-white font-mono"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Instructions / Starter Guidance
                          </Label>
                          <textarea
                            value={p.instructions || ""}
                            onChange={(e) => handleProblemField(sIdx, pIdx, "instructions", e.target.value)}
                            placeholder="Write complete Java solution in the right-side notepad."
                            rows={2}
                            className="w-full p-2 rounded-lg border border-slate-200 text-[11px] bg-white font-sans"
                          />
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Compiler Evaluation Test Cases ({pTestCases.length})
                            </span>
                            <Badge
                              className={
                                weightsMatch
                                  ? "bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-mono"
                                  : "bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-mono"
                              }
                            >
                              Weight Sum: {tcWeightSum} / {pMarks}
                            </Badge>
                            {!weightsMatch && pTestCases.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleAutoSplitProblemWeights(sIdx, pIdx)}
                                className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 underline"
                              >
                                Auto-Split {pMarks} Marks
                              </button>
                            )}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleAddTestCase(sIdx, pIdx)}
                            className="bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 font-extrabold text-[10px] h-6 px-2.5 rounded"
                          >
                            + Add Test Case
                          </Button>
                        </div>

                        {pTestCases.map((tc, tcIdx) => (
                          <div
                            key={tcIdx}
                            className={`p-3 rounded-xl border space-y-2 text-xs ${
                              tc.isHidden
                                ? "bg-amber-50/50 border-amber-200"
                                : "bg-emerald-50/50 border-emerald-200"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-1.5">
                              <span
                                className={`text-[10px] font-black px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                                  tc.isHidden
                                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                                    : "bg-emerald-100 text-emerald-900 border border-emerald-300"
                                }`}
                              >
                                {tc.isHidden ? (
                                  <>
                                    <Shield className="h-2.5 w-2.5" /> Hidden Case #{tcIdx + 1}
                                  </>
                                ) : (
                                  `Open Sample Case #${tcIdx + 1}`
                                )}
                              </span>

                              <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                                  <span>Weight:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={tc.weightage ?? tc.marks ?? 25}
                                    onChange={(e) =>
                                      handleTestCaseField(
                                        sIdx,
                                        pIdx,
                                        tcIdx,
                                        "weightage",
                                        Math.max(0, Number(e.target.value) || 0)
                                      )
                                    }
                                    className="w-14 h-6 px-1 rounded border border-slate-300 text-xs font-bold bg-white text-center"
                                  />
                                </div>

                                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(tc.isHidden)}
                                    onChange={(e) =>
                                      handleTestCaseField(sIdx, pIdx, tcIdx, "isHidden", e.target.checked)
                                    }
                                    className="rounded text-amber-600 focus:ring-amber-500 h-3.5 w-3.5"
                                  />
                                  Hidden Case
                                </label>

                                {pTestCases.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveTestCase(sIdx, pIdx, tcIdx)}
                                    className="text-red-500 hover:text-red-700 text-[10px] font-bold"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <Label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                                  Input (Stdin / Parameters)
                                </Label>
                                <textarea
                                  value={tc.input}
                                  onChange={(e) =>
                                    handleTestCaseField(sIdx, pIdx, tcIdx, "input", e.target.value)
                                  }
                                  rows={2}
                                  className="w-full p-2 rounded-lg border border-slate-200 font-mono text-[11px] bg-white"
                                />
                              </div>
                              <div>
                                <Label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                                  Expected Output (Stdout / Return Value)
                                </Label>
                                <textarea
                                  value={tc.expectedOutput}
                                  onChange={(e) =>
                                    handleTestCaseField(
                                      sIdx,
                                      pIdx,
                                      tcIdx,
                                      "expectedOutput",
                                      e.target.value
                                    )
                                  }
                                  rows={2}
                                  className="w-full p-2 rounded-lg border border-slate-200 font-mono text-[11px] bg-white"
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
