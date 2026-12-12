import React from "react";
import { Shield } from "lucide-react";
import { CodingQuestionItem, CodingSampleTestCase } from "@/types/coding";

interface CodingProblemStatementViewProps {
  question: CodingQuestionItem;
  visibleCases: CodingSampleTestCase[];
}

const BOILERPLATE_PREFIXES = [
  "Standard input (stdin)",
  "Standard output (stdout)",
  "Implement `",
  "Implement `class Solution`",
  "Return the expected Java type directly",
];

function isBoilerplate(val?: string): boolean {
  if (!val || !val.trim()) return true;
  return BOILERPLATE_PREFIXES.some((p) => val.trim().startsWith(p));
}

export const CodingProblemStatementView: React.FC<CodingProblemStatementViewProps> = ({
  question,
  visibleCases,
}) => {
  return (
    <div className="space-y-4 text-left">
      {/* Description (Rich sanitized LeetCode HTML with images, or plain text fallback) */}
      {question.problemHtml ? (
        <div
          className="text-xs text-slate-200 leading-relaxed [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_li]:mb-1 [&_code]:bg-[#2d2d2d] [&_code]:text-slate-100 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:font-mono [&_code]:text-[11px] [&_pre]:bg-[#252526] [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-slate-700 [&_pre]:overflow-x-auto [&_pre]:font-mono [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_img]:bg-white [&_img]:p-2 [&_img]:my-3 [&_img]:border [&_img]:border-slate-700 [&_strong]:text-white [&_em]:italic"
          dangerouslySetInnerHTML={{ __html: question.problemHtml }}
        />
      ) : (
        <div className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
          {question.problemStatement}
        </div>
      )}

      {/* Examples (with LeetCode Diagram Images!) */}
      {(question.examples || []).map((ex, i) => (
        <div key={i} className="space-y-2 pt-1">
          <div className="text-xs font-bold text-white">Example {i + 1}:</div>
          {ex.imageUrl && (
            <div className="inline-block rounded-lg bg-white p-2 border border-slate-700 max-w-full overflow-hidden">
              <img
                src={ex.imageUrl}
                alt={`Example ${i + 1} diagram`}
                className="max-w-full h-auto block"
                loading="lazy"
              />
            </div>
          )}
          <div className="rounded-lg bg-[#252526] border-l-2 border-slate-600 px-3.5 py-2.5 font-mono text-xs space-y-1">
            <div>
              <span className="text-slate-400 font-bold">Input: </span>
              <span className="text-slate-100 whitespace-pre-wrap">{ex.input}</span>
            </div>
            <div>
              <span className="text-slate-400 font-bold">Output: </span>
              <span className="text-emerald-300 whitespace-pre-wrap">{ex.output}</span>
            </div>
            {ex.explanation && (
              <div className="text-slate-300 font-sans pt-1 leading-relaxed">
                <strong className="text-slate-200">Explanation: </strong>
                {ex.explanation}
              </div>
            )}
          </div>
        </div>
      ))}

      {/* Constraints */}
      {question.constraints && (
        <div className="space-y-1.5 pt-2">
          <div className="text-xs font-bold text-white">Constraints:</div>
          <div className="p-3 rounded-lg bg-[#252526] border border-slate-700 font-mono text-xs text-slate-300 whitespace-pre-line leading-relaxed">
            {question.constraints}
          </div>
        </div>
      )}

      {/* Custom Input / Output Format (shown only when custom non-boilerplate authored) */}
      {(!isBoilerplate(question.inputFormat) || !isBoilerplate(question.outputFormat)) && (
        <div className="grid grid-cols-1 gap-2 text-xs pt-1">
          {!isBoilerplate(question.inputFormat) && (
            <div className="p-3 rounded-lg bg-[#252526] border border-slate-700">
              <strong className="text-slate-100 block mb-1">Input Format:</strong>
              <span className="text-slate-300 whitespace-pre-line">{question.inputFormat}</span>
            </div>
          )}
          {!isBoilerplate(question.outputFormat) && (
            <div className="p-3 rounded-lg bg-[#252526] border border-slate-700">
              <strong className="text-slate-100 block mb-1">Output Format:</strong>
              <span className="text-slate-300 whitespace-pre-line">{question.outputFormat}</span>
            </div>
          )}
        </div>
      )}

      {/* Runnable Sample Test Cases */}
      {visibleCases.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Runnable Sample Test Cases
          </div>
          {visibleCases.map((tc, i) => (
            <div key={tc._id || i} className="rounded-lg bg-[#252526] border border-slate-700 overflow-hidden">
              <div className="px-3 py-1.5 bg-[#2d2d2d] border-b border-slate-700 text-xs font-bold text-slate-300 flex items-center justify-between">
                <span>{tc.visibility === "visible" ? `Visible Case ${i + 1}` : `Case ${i + 1}`}</span>
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="p-3 font-mono text-xs space-y-1">
                <div>
                  <span className="text-slate-400">Input: </span>
                  <span className="text-slate-100 whitespace-pre-wrap">{tc.input}</span>
                </div>
                <div>
                  <span className="text-slate-400">Expected Output: </span>
                  <span className="text-emerald-300 whitespace-pre-wrap">{tc.expectedOutput}</span>
                </div>
                {tc.explanation && (
                  <div className="text-slate-400 font-sans pt-1">{tc.explanation}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CodingProblemStatementView;
