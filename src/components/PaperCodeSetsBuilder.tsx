import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Code2, CheckCircle2, Calculator, AlertTriangle, ShieldCheck } from "lucide-react";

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
  logicHint?: string;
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
  logicHint?: string;
  testCases?: PaperCodeTestCase[];
  problems: PaperCodeProblem[];
}

interface PaperCodeSetsBuilderProps {
  questionSets: PaperCodeSet[];
  onChange: (nextSets: PaperCodeSet[]) => void;
  accentColor?: "purple" | "emerald";
  heading?: string;
  subheading?: string;
  syntaxWeightPercent?: number;
  logicWeightPercent?: number;
}

export function createDefaultProblem(problemNumber = 1, setLabel = "Set A", marks = 50): PaperCodeProblem {
  return {
    title: `Problem ${problemNumber}`,
    language: "java",
    marks,
    problemStatement: `${setLabel} — Problem ${problemNumber}: Write a Java program to solve the task below.`,
    sampleInputOutput: "Sample Input:\n5\nSample Output:\n5",
    instructions: "Write complete compilable code inside the notepad. Evaluated strictly on Syntax/Compilation (50%) and Logic (50%).",
    logicHint: "",
    testCases: [],
  };
}

export function normalizeSetProblems(setObj: PaperCodeSet): PaperCodeProblem[] {
  if (Array.isArray(setObj.problems) && setObj.problems.length > 0) {
    return setObj.problems.map((p, idx) => ({
      ...p,
      title: p.title || `Problem ${idx + 1}`,
      language: p.language || "java",
      marks: Number(p.marks || 0) > 0 ? Number(p.marks) : 50,
      logicHint: p.logicHint || setObj.logicHint || "",
      testCases: [],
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
      logicHint: setObj.logicHint || "",
      testCases: [],
    },
  ];
}

function recalcSetMarks(setObj: PaperCodeSet): number {
  return (setObj.problems || []).reduce((sum, pr) => sum + Math.max(0, Number(pr.marks || 0)), 0);
}

export const PaperCodeSetsBuilder: React.FC<PaperCodeSetsBuilderProps> = ({
  questionSets,
  onChange,
  accentColor = "purple",
  heading = "Set-Wise Coding Questions (Syntax & Logic Evaluation)",
  subheading = "No test cases required. Submissions are checked for Syntax & Compilation (50%) and Logic (50%). Any syntax/compile error receives 0 marks.",
  syntaxWeightPercent = 50,
  logicWeightPercent = 50,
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
      testCases: [],
      problems: normalizeSetProblems(s).map((p) => ({
        ...p,
        testCases: [],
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
        testCases: [],
      }));
      return {
        ...s,
        problems: updatedProblems,
        marks: updatedProblems.reduce((sum, p) => sum + Number(p.marks || 0), 0),
      };
    });
    onChange(next);
  };

  const handleAddSet = () => {
    const nextLetter = String.fromCharCode(65 + questionSets.length);
    const setName = `Set ${nextLetter}`;
    const qMarks = Math.max(1, Math.round(Number(globalMarksPerQuestion) || 50));
    const next = cloneSets();
    next.push({
      setName,
      title: `${setName} NotePad Coding Paper`,
      marks: qMarks * 2,
      testCases: [],
      problems: [
        createDefaultProblem(1, setName, qMarks),
        createDefaultProblem(2, setName, qMarks),
      ],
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
    next[sIdx].problems.push(createDefaultProblem(next[sIdx].problems.length + 1, setLabel, qMarks));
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
    next[sIdx].marks = recalcSetMarks(next[sIdx]);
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

      {/* Grading Policy Banner + Overall Marks Calculator */}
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
              Apply to All Sets
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold gap-1">
              <ShieldCheck className="h-3 w-3" /> {syntaxWeightPercent}% Syntax &amp; Compile + {logicWeightPercent}% Logic (0 if syntax error)
            </Badge>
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
                  const pMarks = Number(p.marks || 0);
                  const syntaxPart = Number(((pMarks * syntaxWeightPercent) / 100).toFixed(2));
                  const logicPart = Number((pMarks - syntaxPart).toFixed(2));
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
                            {pMarks} Marks ({syntaxPart} Syntax + {logicPart} Logic)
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
                            placeholder={`e.g. Problem ${pIdx + 1}: Reverse a String`}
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
                            Sample Input / Output Example (Optional, Shown to Student)
                          </Label>
                          <textarea
                            value={p.sampleInputOutput || ""}
                            onChange={(e) =>
                              handleProblemField(sIdx, pIdx, "sampleInputOutput", e.target.value)
                            }
                            placeholder={"Input:\nJava\nOutput:\navaJ"}
                            rows={2}
                            className="w-full p-2 rounded-lg border border-slate-200 text-[11px] bg-white font-mono"
                          />
                        </div>
                        <div>
                          <Label className="text-[11px] font-bold text-slate-700 block mb-1">
                            Expected Logic / Evaluation Hint (Optional, For Logic Grader)
                          </Label>
                          <textarea
                            value={p.logicHint || ""}
                            onChange={(e) => handleProblemField(sIdx, pIdx, "logicHint", e.target.value)}
                            placeholder="e.g. loop, charAt, reverse, Scanner input"
                            rows={2}
                            className="w-full p-2 rounded-lg border border-slate-200 text-[11px] bg-white font-sans"
                          />
                        </div>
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
