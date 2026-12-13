import React, { useEffect, useRef } from "react";
import {
  Play,
  Loader2,
  Terminal,
  AlertTriangle,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Cpu,
  Trash2,
  Send,
  Lock,
  CornerDownRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CodingExecutionResult,
  CodingSampleTestCase,
  CodingSubmissionRecord,
  CodingSubmissionResultItem,
  CodingSubmissionSummary,
} from "@/types/coding";

export type ConsoleTab = "terminal" | "input" | "output" | "compile_error" | "details" | "submission";

export interface TerminalEntry {
  id: string;
  timestamp: string;
  input: string;
  result?: CodingExecutionResult;
  error?: string | null;
}

interface CompilerConsoleProps {
  activeTab: ConsoleTab;
  onTabChange: (tab: ConsoleTab) => void;
  stdin: string;
  onStdinChange: (val: string) => void;
  sampleTestCases?: CodingSampleTestCase[];
  isRunning: boolean;
  isSubmittingCode?: boolean;
  result: CodingExecutionResult | null;
  terminalHistory?: TerminalEntry[];
  submissionOutcome?: {
    scoresHidden?: boolean;
    submission: CodingSubmissionRecord;
    results: CodingSubmissionResultItem[];
    summary?: CodingSubmissionSummary;
  } | null;
  networkError: string | null;
  onRunCode: () => void;
  onSubmitCode?: () => void;
  onClear: () => void;
  actionsLocked?: boolean;
  submitLockedByAdmin?: boolean;
}

export const CompilerConsole: React.FC<CompilerConsoleProps> = ({
  activeTab,
  onTabChange,
  stdin,
  onStdinChange,
  sampleTestCases = [],
  isRunning,
  isSubmittingCode = false,
  result,
  terminalHistory = [],
  submissionOutcome = null,
  networkError,
  onRunCode,
  onSubmitCode,
  onClear,
  actionsLocked = false,
  submitLockedByAdmin = false,
}) => {
  const terminalFeedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === "terminal") {
      terminalFeedEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [terminalHistory.length, isRunning, activeTab]);

  const hasCompileError = !!(
    (result && result.verdict === "CE" && result.compileOutput) ||
    (submissionOutcome && submissionOutcome.submission.verdict === "CE" && submissionOutcome.submission.compileOutput)
  );
  const activeCompileOutput =
    submissionOutcome?.submission.verdict === "CE"
      ? submissionOutcome.submission.compileOutput
      : result?.compileOutput || "";

  const hasRuntimeOrStderr = !!(
    result &&
    (result.stderr || result.verdict === "TLE" || result.verdict === "MLE" || result.verdict === "RE")
  );
  const busy = isRunning || isSubmittingCode;

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0d1117] text-slate-200 font-sans">
      {/* Console Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161b22] border-b border-slate-700 px-3 py-1.5">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => onTabChange("terminal")}
            className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "terminal"
                ? "text-white border-emerald-500"
                : "text-slate-400 border-transparent hover:text-white"
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-emerald-400" />
            Terminal
            {terminalHistory.length > 0 && (
              <span className="bg-slate-700 text-slate-200 px-1.5 rounded text-[10px] font-mono">
                {terminalHistory.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange("input")}
            className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
              activeTab === "input"
                ? "text-white border-emerald-500"
                : "text-slate-400 border-transparent hover:text-white"
            }`}
          >
            Input
          </button>

          <button
            type="button"
            onClick={() => onTabChange("output")}
            className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "output"
                ? "text-white border-emerald-500"
                : "text-slate-400 border-transparent hover:text-white"
            }`}
          >
            Output
            {result && result.verdict === "OK" && <span className="w-2 h-2 rounded-full bg-emerald-400" />}
          </button>

          {onSubmitCode && (
            <button
              type="button"
              onClick={() => onTabChange("submission")}
              className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === "submission"
                  ? "text-white border-cyan-500"
                  : "text-slate-400 border-transparent hover:text-white"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
              Submission Status
              {submissionOutcome && (
                <span
                  className={`px-1.5 rounded text-[10px] font-mono ${
                    submissionOutcome.scoresHidden || submissionOutcome.submission.verdict === "SAVED"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : submissionOutcome.submission.verdict === "AC"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {submissionOutcome.scoresHidden || submissionOutcome.submission.verdict === "SAVED"
                    ? "Submitted"
                    : submissionOutcome.submission.verdict}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onTabChange("compile_error")}
            className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "compile_error"
                ? "text-white border-red-500"
                : "text-slate-400 border-transparent hover:text-white"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            Compilation Error
            {hasCompileError && (
              <span className="bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 rounded text-[10px]">
                1
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange("details")}
            className={`px-3 py-1 text-xs font-bold border-b-2 transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "details"
                ? "text-white border-blue-500"
                : "text-slate-400 border-transparent hover:text-white"
            }`}
          >
            <Activity className="h-3.5 w-3.5 text-blue-400" />
            Execution Details
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={onClear}
            disabled={busy}
            variant="ghost"
            className="h-7 px-2 text-[11px] text-slate-400 hover:text-white hover:bg-slate-800 gap-1"
          >
            <Trash2 className="h-3 w-3" /> Clear
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={onRunCode}
            disabled={busy || actionsLocked}
            className="h-7 px-3 text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-300 gap-1.5 rounded-md"
          >
            {isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Run Code
              </>
            )}
          </Button>

          {onSubmitCode && (
            <Button
              type="button"
              size="sm"
              onClick={onSubmitCode}
              disabled={busy || actionsLocked || submitLockedByAdmin}
              title={
                submitLockedByAdmin
                  ? "Locked until Administrator inspects your code and activates Submit access"
                  : "Submit your code for evaluation"
              }
              className={`h-7 px-3 text-xs font-bold gap-1.5 rounded-md shadow-sm ${
                submitLockedByAdmin
                  ? "bg-amber-900/50 border border-amber-600/50 text-amber-200 cursor-not-allowed opacity-80"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white"
              }`}
            >
              {isSubmittingCode ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Evaluating...
                </>
              ) : submitLockedByAdmin ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Submit Locked (Admin Approval)
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Submit Code
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Loading Indicator Strip */}
      {busy && (
        <div className="bg-blue-950/60 border-b border-blue-800/60 px-3 py-1.5 text-xs text-blue-300 flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-400" />
          <span>
            {isSubmittingCode
              ? "Compiling & evaluating against sample and hidden test cases..."
              : "Compiling Java source and executing in isolated sandbox..."}
          </span>
        </div>
      )}

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        {activeTab === "terminal" && (
          <div className="flex flex-col h-full min-h-0 gap-2.5 font-mono text-xs">
            {/* Scrollable Interactive Terminal Log */}
            <div className="flex-1 min-h-0 overflow-y-auto rounded-lg bg-[#090d13] border border-slate-800 p-3 space-y-3">
              <div className="text-[11px] text-slate-400 border-b border-slate-800/80 pb-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="text-emerald-400 font-bold">secureexam@jdk21:~$</span> Pass values below and run to see{" "}
                  <span className="text-cyan-300">System.out</span> prints &amp; <span className="text-emerald-300">Returned</span> values.
                </span>
                <span className="text-[10px] text-slate-500">Shortcut: Ctrl/Cmd + Enter</span>
              </div>

              {terminalHistory.length === 0 && !isRunning && (
                <div className="text-slate-500 text-[11px] py-3">
                  Ready. Enter custom input values below (or load a sample preset) and click{" "}
                  <strong className="text-slate-300">Run in Terminal</strong>.
                </div>
              )}

              {terminalHistory.map((entry) => {
                const res = entry.result;
                const printed = res?.printedOutput !== undefined ? res.printedOutput : (!res?.hasReturnValue ? res?.stdout || "" : "");
                const returned = res?.returnedOutput !== undefined ? res.returnedOutput : (res?.hasReturnValue ? res?.stdout || "" : "");

                return (
                  <div key={entry.id} className="rounded-lg border border-slate-800/90 bg-[#111620] p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-slate-800/70 pb-1">
                      <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                        <span>$ run</span>
                        <span className="text-slate-500 font-normal">{entry.timestamp}</span>
                      </span>
                      {res ? (
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            res.verdict === "OK"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {res.verdict} • {res.executionTimeMs}ms{res.memoryKb ? ` • ${res.memoryKb}KB` : ""}
                        </span>
                      ) : (
                        <span className="text-red-400 font-bold">ERROR</span>
                      )}
                    </div>

                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">Passed Input:</div>
                      <pre className="text-[11px] text-slate-300 bg-black/30 rounded px-2 py-1 whitespace-pre-wrap break-words">
                        {entry.input ? entry.input : "(empty stdin)"}
                      </pre>
                    </div>

                    {entry.error ? (
                      <pre className="text-[11px] text-red-300 bg-red-950/30 border border-red-900/50 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                        {entry.error}
                      </pre>
                    ) : res?.verdict === "CE" ? (
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-red-400 mb-0.5 font-bold">Compilation Error:</div>
                        <pre className="text-[11px] text-red-300 bg-red-950/30 border border-red-900/50 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                          {res.compileOutput || "Compilation failed."}
                        </pre>
                      </div>
                    ) : res ? (
                      <div className="space-y-1.5">
                        {printed && (
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-cyan-400 mb-0.5 font-bold flex items-center gap-1">
                              <CornerDownRight className="h-3 w-3" /> Printed Output (System.out):
                            </div>
                            <pre className="text-[11px] text-cyan-200 bg-cyan-950/20 border border-cyan-900/40 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                              {printed}
                            </pre>
                          </div>
                        )}

                        {res.hasReturnValue && (
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-0.5 font-bold flex items-center gap-1">
                              <CornerDownRight className="h-3 w-3" /> Returned Value:
                            </div>
                            <pre className="text-[11px] text-emerald-200 bg-emerald-950/25 border border-emerald-900/50 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                              {returned || "(empty)"}
                            </pre>
                          </div>
                        )}

                        {!printed && !res.hasReturnValue && res.verdict === "OK" && (
                          <div className="text-[11px] text-slate-500 italic">(No output printed or returned)</div>
                        )}

                        {(res.stderr || res.verdict === "TLE" || res.verdict === "MLE" || res.verdict === "RE") && (
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-red-400 mb-0.5 font-bold">Runtime / stderr:</div>
                            <pre className="text-[11px] text-red-300 bg-red-950/30 border border-red-900/50 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                              {res.stderr || res.statusDescription}
                            </pre>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {isRunning && (
                <div className="flex items-center gap-2 text-xs text-emerald-300 py-1">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Executing code in terminal...</span>
                </div>
              )}
              <div ref={terminalFeedEndRef} />
            </div>

            {/* Inline Terminal Input Prompt */}
            <div className="shrink-0 rounded-lg border border-slate-700 bg-[#161b22] p-2 space-y-1.5">
              {sampleTestCases.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 font-sans font-bold uppercase">Pass Sample:</span>
                  {sampleTestCases.map((tc, idx) => (
                    <button
                      key={tc._id || idx}
                      type="button"
                      onClick={() => onStdinChange(tc.input || "")}
                      className="text-[10px] font-mono bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 px-2 py-0.5 rounded"
                    >
                      Sample #{idx + 1}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <div className="flex-1 flex items-start gap-1.5 bg-[#0d1117] border border-slate-700 rounded-md px-2 py-1.5 focus-within:ring-1 focus-within:ring-emerald-500">
                  <span className="text-emerald-400 font-bold text-xs select-none pt-0.5">&gt;</span>
                  <textarea
                    rows={2}
                    value={stdin}
                    onChange={(e) => onStdinChange(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        if (!busy && !actionsLocked) onRunCode();
                      }
                    }}
                    placeholder="Pass values here (e.g. nums = [2,7,11,15], target = 9  OR  10 20)..."
                    className="flex-1 bg-transparent text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none resize-y min-h-[40px] max-h-[110px]"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={onRunCode}
                  disabled={busy || actionsLocked}
                  className="h-9 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5 rounded-md shrink-0"
                >
                  {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Run
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "input" && (
          <div className="flex flex-col h-full gap-2">
            {sampleTestCases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">Load Sample Input:</span>
                {sampleTestCases.map((tc, idx) => (
                  <button
                    key={tc._id || idx}
                    type="button"
                    onClick={() => onStdinChange(tc.input || "")}
                    className="text-[11px] font-mono bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 px-2 py-0.5 rounded"
                  >
                    Sample #{idx + 1}
                  </button>
                ))}
              </div>
            )}
            <textarea
              value={stdin}
              onChange={(e) => onStdinChange(e.target.value)}
              placeholder="Enter custom standard input (stdin) for your Java Scanner..."
              className="flex-1 w-full min-h-[100px] bg-[#161b22] border border-slate-700 rounded-lg p-2.5 text-xs font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
            />
          </div>
        )}

        {activeTab === "output" && (
          <div className="space-y-3 font-mono text-xs">
            {networkError && (
              <div className="p-3 rounded-lg bg-red-950/50 border border-red-800 text-red-300">
                {networkError}
              </div>
            )}

            {!result && !networkError && !busy && (
              <div className="text-slate-500 py-4 text-center font-sans">
                Click <strong>Run Code</strong> to test against custom input, or <strong>Submit Code</strong> for full grading.
              </div>
            )}

            {result && (
              <>
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold ${
                      result.verdict === "OK"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "bg-red-500/15 text-red-300 border border-red-500/30"
                    }`}
                  >
                    {result.verdict === "OK" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                    {result.statusDescription}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {result.executionTimeMs} ms • {result.memoryKb} KB
                  </span>
                </div>

                {result.verdict === "CE" ? (
                  <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-red-300 whitespace-pre-wrap">
                    Compilation failed. Check the <strong>Compilation Error</strong> tab for compiler diagnostics.
                  </div>
                ) : (
                  <>
                    {result.hasReturnValue ? (
                      <div className="space-y-3">
                        {result.printedOutput && (
                          <div>
                            <div className="text-[10px] uppercase tracking-wider text-cyan-400 mb-1 font-sans font-bold">
                              Printed Output (System.out)
                            </div>
                            <pre className="p-3 rounded-lg bg-[#161b22] border border-slate-800 text-cyan-200 whitespace-pre-wrap break-words">
                              {result.printedOutput}
                            </pre>
                          </div>
                        )}
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-emerald-400 mb-1 font-sans font-bold">
                            Returned Value
                          </div>
                          <pre className="p-3 rounded-lg bg-[#161b22] border border-slate-800 text-emerald-200 whitespace-pre-wrap break-words min-h-[60px]">
                            {result.returnedOutput || result.stdout || "(No returned value)"}
                          </pre>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1 font-sans font-bold">
                          Standard Output (stdout)
                        </div>
                        <pre className="p-3 rounded-lg bg-[#161b22] border border-slate-800 text-emerald-200 whitespace-pre-wrap break-words min-h-[60px]">
                          {result.stdout ? result.stdout : "(No standard output)"}
                        </pre>
                      </div>
                    )}

                    {hasRuntimeOrStderr && (
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-red-400 mb-1 font-sans font-bold">
                          Runtime / Standard Error (stderr)
                        </div>
                        <pre className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-red-300 whitespace-pre-wrap break-words">
                          {result.stderr || "Process terminated abnormally."}
                        </pre>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "submission" && (
          <div className="space-y-3 text-xs">
            {!submissionOutcome ? (
              <div className="text-slate-500 py-4 text-center">
                Click <strong>Submit Code</strong> to submit your solution.
              </div>
            ) : submissionOutcome.scoresHidden || submissionOutcome.submission.verdict === "SAVED" || submissionOutcome.submission.scoreAwarded === null ? (
              <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-700/50 text-emerald-100 flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-white">Submitted Successfully</div>
                  <p className="text-xs text-emerald-200/90 leading-relaxed">
                    Your solution has been securely saved for this question. Detailed test case evaluation and marks will be processed and published by the administrator.
                  </p>
                  <div className="text-[11px] font-mono text-emerald-300/80 pt-1">
                    Language: <span className="uppercase">{submissionOutcome.submission.language}</span> • Recorded:{" "}
                    {new Date(submissionOutcome.submission.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ) : (() => {
              const sub = submissionOutcome.submission;
              const totalCases =
                submissionOutcome.summary?.totalTestCases ??
                sub.sampleTotal + sub.hiddenTotal;
              const passedCases =
                submissionOutcome.summary?.passedTestCases ??
                sub.samplePassed + sub.hiddenPassed;
              const failedCases =
                submissionOutcome.summary?.failedTestCases ??
                Math.max(0, totalCases - passedCases);
              const verdictLabel =
                submissionOutcome.summary?.verdictLabel ?? sub.verdict;
              const memKb = submissionOutcome.summary?.memoryKb ?? sub.memoryKb ?? 0;

              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 rounded-lg bg-[#161b22] border border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Final Verdict</span>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded font-mono font-bold text-xs ${
                          sub.verdict === "AC"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-red-500/20 text-red-300 border border-red-500/30"
                        }`}
                      >
                        {sub.verdict} ({verdictLabel})
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Score</span>
                      <strong className="font-mono text-white text-sm">{sub.scoreAwarded} / {sub.maxMarks}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Total Cases</span>
                      <strong className="font-mono text-white text-sm">{totalCases}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Passed / Failed</span>
                      <strong className="font-mono text-sm">
                        <span className="text-emerald-400">{passedCases}</span>
                        {" / "}
                        <span className="text-red-400">{failedCases}</span>
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Exec Time</span>
                      <strong className="font-mono text-white text-sm">{sub.executionTimeMs} ms</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase block font-bold">Memory</span>
                      <strong className="font-mono text-white text-sm">
                        {memKb > 0 ? `${(memKb / 1024).toFixed(2)} MB` : "N/A"}
                      </strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {submissionOutcome.results.map((r, idx) => (
                      <div
                        key={r._id || idx}
                        className={`p-2.5 rounded-lg border font-mono text-[11px] space-y-1 ${
                          r.passed
                            ? "bg-emerald-950/25 border-emerald-800/50 text-emerald-200"
                            : "bg-red-950/25 border-red-800/50 text-red-200"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold flex items-center gap-1.5">
                            {r.passed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-red-400" />
                            )}
                            {r.isHidden ? (
                              <span className="flex items-center gap-1">
                                <Lock className="h-3 w-3" /> Hidden Case #{idx + 1}
                              </span>
                            ) : (
                              `Sample Case #${idx + 1}`
                            )}
                          </span>
                          <span>
                            {r.status} • {r.marksAwarded}/{r.maxMarks}m • {r.executionTimeMs}ms
                          </span>
                        </div>
                        {!r.isHidden && !r.passed && (
                          <div className="text-[10px] text-slate-300 pt-1 space-y-0.5">
                            {r.expectedOutput !== undefined && <div>Expected: {r.expectedOutput}</div>}
                            {r.actualOutput !== undefined && <div>Actual: {r.actualOutput || "(empty)"}</div>}
                            {r.errorOutput && <div className="text-red-300">Error: {r.errorOutput}</div>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {activeTab === "compile_error" && (
          <div className="font-mono text-xs">
            {hasCompileError ? (
              <pre className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-red-300 whitespace-pre-wrap break-words">
                {activeCompileOutput}
              </pre>
            ) : (
              <div className="text-slate-500 py-4 text-center font-sans">No compilation errors.</div>
            )}
          </div>
        )}

        {activeTab === "details" && (
          <div className="space-y-3 text-xs">
            {!result && !submissionOutcome ? (
              <div className="text-slate-500 py-4 text-center">
                Execution metrics will appear here after running or submitting your code.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-[#161b22] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 block font-bold">Status</span>
                  <strong className="text-sm font-mono text-white">
                    {submissionOutcome?.submission.verdict || result?.verdict}
                  </strong>
                </div>

                <div className="p-3 rounded-lg bg-[#161b22] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 flex items-center gap-1 font-bold">
                    <Clock className="h-3 w-3 text-blue-400" /> Execution Time
                  </span>
                  <strong className="text-sm font-mono text-white">
                    {submissionOutcome?.submission.executionTimeMs ?? result?.executionTimeMs ?? 0} ms
                  </strong>
                </div>

                <div className="p-3 rounded-lg bg-[#161b22] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 flex items-center gap-1 font-bold">
                    <Cpu className="h-3 w-3 text-purple-400" /> Peak Memory
                  </span>
                  <strong className="text-sm font-mono text-white">
                    {(submissionOutcome?.submission.memoryKb ?? result?.memoryKb ?? 0) > 0
                      ? `${(((submissionOutcome?.submission.memoryKb ?? result?.memoryKb ?? 0)) / 1024).toFixed(2)} MB`
                      : "N/A"}
                  </strong>
                </div>

                <div className="p-3 rounded-lg bg-[#161b22] border border-slate-800">
                  <span className="text-[10px] uppercase text-slate-400 block font-bold">Engine</span>
                  <strong className="text-sm font-mono text-cyan-300">
                    {result?.provider === "judge0" ? "Judge0 Sandbox" : "Isolated JDK 21 Sandbox"}
                  </strong>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CompilerConsole;
