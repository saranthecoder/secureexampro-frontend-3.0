import React, { useState, useEffect } from "react";
import { Code2, Eye, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import JavaCodeEditor, { DEFAULT_JAVA_TEMPLATE } from "./JavaCodeEditor";
import CompilerConsole, { ConsoleTab } from "./CompilerConsole";
import CodingProblemStatementView from "./CodingProblemStatementView";
import { codingApi } from "@/services/codingApi";
import {
  CodingQuestionItem,
  CodingSampleTestCase,
  CodingExecutionResult,
} from "@/types/coding";

interface CodingQuestionPreviewModalProps {
  open: boolean;
  onClose: () => void;
  question: CodingQuestionItem | null;
  testCases: CodingSampleTestCase[];
}

export const CodingQuestionPreviewModal: React.FC<CodingQuestionPreviewModalProps> = ({
  open,
  onClose,
  question,
  testCases,
}) => {
  const visibleCases = testCases.filter(
    (tc) => !tc.isHidden && tc.visibility !== "hidden"
  );

  const [code, setCode] = useState(DEFAULT_JAVA_TEMPLATE);
  const [stdin, setStdin] = useState("");
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("input");
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<CodingExecutionResult | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (open && question) {
      setCode(question.starterTemplates?.java || DEFAULT_JAVA_TEMPLATE);
      setStdin(visibleCases[0]?.input || "");
      setResult(null);
      setNetworkError(null);
      setConsoleTab("input");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, question?._id]);

  if (!open || !question) return null;

  const handleRunCode = async () => {
    setIsRunning(true);
    setNetworkError(null);
    setResult(null);
    try {
      const exec = await codingApi.runAdminPlaygroundCode({
        language: "java",
        sourceCode: code,
        stdin,
        leetcodeMeta: question.leetcodeMeta || null,
      });
      setResult(exec);
      setConsoleTab(exec.verdict === "CE" ? "compile_error" : "output");
    } catch (err: any) {
      setNetworkError(err?.response?.data?.message || err.message || "Execution failed.");
      setConsoleTab("output");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 flex flex-col">
      {/* Top Preview Banner matching Student Examination Header */}
      <header className="h-12 px-4 bg-[#161b22] border-b border-slate-800 flex items-center justify-between text-white flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center">
            <Code2 className="h-4 w-4" />
          </div>
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Student Examination View Preview
          </span>
          <Badge className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] gap-1">
            <Eye className="h-3 w-3" /> Hidden Test Cases Excluded ({testCases.length - visibleCases.length} hidden)
          </Badge>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onClose}
          className="text-slate-300 hover:text-white hover:bg-slate-800 h-8 gap-1 text-xs"
        >
          <X className="h-4 w-4" /> Close Preview
        </Button>
      </header>

      {/* Student Split Workspace Layout */}
      <div className="flex-1 flex min-h-0 bg-[#1e1e1e] text-slate-200 overflow-hidden">
        {!isFullscreen && (
          <aside className="w-[42%] border-r border-slate-800 overflow-y-auto p-5 space-y-4 text-left">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                className={
                  question.difficulty === "Easy"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : question.difficulty === "Hard"
                    ? "bg-red-500/20 text-red-300"
                    : "bg-amber-500/20 text-amber-300"
                }
              >
                {question.difficulty}
              </Badge>
              <Badge className="bg-blue-500/20 text-blue-300">{question.maxMarks} Marks</Badge>
              <span className="text-xs font-mono text-slate-400">
                TL: {question.timeLimitMs}ms • ML: {question.memoryLimitMb}MB
              </span>
            </div>

            <h2 className="text-xl font-bold text-white">{question.title}</h2>

            {question.topicTags?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {question.topicTags.map((tag, i) => (
                  <span
                    key={i}
                    className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="text-xs text-slate-300">
              <CodingProblemStatementView question={question} visibleCases={visibleCases} />
            </div>
          </aside>
        )}

        <section className={`${isFullscreen ? "w-full" : "w-[58%]"} flex flex-col min-h-0`}>
          <div className="h-[60%] min-h-0 border-b border-slate-800">
            <JavaCodeEditor
              value={code}
              onChange={setCode}
              defaultTemplate={question.starterTemplates?.java || DEFAULT_JAVA_TEMPLATE}
              disableClipboard={false}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            />
          </div>
          <div className="h-[40%] min-h-0">
            <CompilerConsole
              activeTab={consoleTab}
              onTabChange={setConsoleTab}
              stdin={stdin}
              onStdinChange={setStdin}
              sampleTestCases={visibleCases}
              isRunning={isRunning}
              result={result}
              networkError={networkError}
              onRunCode={handleRunCode}
              onClear={() => {
                setResult(null);
                setNetworkError(null);
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

export default CodingQuestionPreviewModal;
