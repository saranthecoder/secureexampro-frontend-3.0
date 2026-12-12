import React, { useState } from "react";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lightbulb,
  TrendingDown,
  TrendingUp,
  User,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InterviewReportPayload } from "@/types/interview";

interface InterviewDetailedReportViewProps {
  report: InterviewReportPayload;
  onDownloadPdf?: (sessionId: string) => Promise<void> | void;
  showSubmittedAnswers?: boolean;
}

function formatDurationSeconds(seconds = 0): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${rem}s`;
}

export const InterviewDetailedReportView: React.FC<InterviewDetailedReportViewProps> = ({
  report,
  onDownloadPdf,
  showSubmittedAnswers = true,
}) => {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const handleDownload = async () => {
    if (!onDownloadPdf) return;
    setDownloadingPdf(true);
    try {
      await onDownloadPdf(report.sessionId);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const pa = report.performanceAnalysis || {
    technicalKnowledge: 0,
    conceptualUnderstanding: 0,
    answerCompleteness: 0,
    communicationClarity: 0,
    problemSolvingExplanation: 0,
  };

  const radarData = [
    { metric: "Technical", score: pa.technicalKnowledge ?? 0, fullMark: 100 },
    { metric: "Conceptual", score: pa.conceptualUnderstanding ?? 0, fullMark: 100 },
    { metric: "Completeness", score: pa.answerCompleteness ?? 0, fullMark: 100 },
    { metric: "Clarity", score: pa.communicationClarity ?? 0, fullMark: 100 },
    { metric: "Problem-Solving", score: pa.problemSolvingExplanation ?? 0, fullMark: 100 },
  ];

  const categoryChartData = (report.categoryBreakdown || []).map((cb) => ({
    name: cb.category,
    score: cb.score,
    maxScore: cb.maxScore,
    percentage: cb.maxScore > 0 ? Number(((cb.score / cb.maxScore) * 100).toFixed(1)) : 0,
  }));

  const questionChartData = (report.questionWiseResults || []).map((q) => ({
    label: `Q${q.order}`,
    title: q.title,
    awarded: q.awardedMarks,
    max: q.maxMarks,
    percentage: q.maxMarks > 0 ? Number(((q.awardedMarks / q.maxMarks) * 100).toFixed(1)) : 0,
  }));

  const weaknessesList =
    report.weaknesses && report.weaknesses.length > 0
      ? report.weaknesses
      : report.areasForImprovement || [];

  const studyList =
    report.studyRecommendations && report.studyRecommendations.length > 0
      ? report.studyRecommendations
      : report.areasForImprovement || [];

  return (
    <div className="space-y-6 text-left text-slate-900">
      {/* Top Interview Summary Banner */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-md space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-indigo-500/20 text-indigo-200 border-indigo-400/30 text-[10px] font-bold">
                {report.interviewCategory || report.category || "Technical Interview"}
              </Badge>
              {report.interviewCode && (
                <span className="font-mono text-[10px] text-slate-300 bg-white/10 px-2 py-0.5 rounded">
                  Code: {report.interviewCode}
                </span>
              )}
              <Badge
                className={`text-[10px] font-bold ${
                  report.passed
                    ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                    : "bg-amber-500/20 text-amber-200 border-amber-400/30"
                }`}
              >
                {report.recommendation}
              </Badge>
            </div>
            <h2 className="text-lg font-black tracking-tight">
              {report.interviewTitle || "AI Technical Interview Performance Report"}
            </h2>
            <p className="text-xs text-slate-300">{report.overallFeedback}</p>
          </div>

          {onDownloadPdf && (
            <Button
              size="sm"
              onClick={handleDownload}
              disabled={downloadingPdf}
              className="bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold gap-1.5 h-9 shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingPdf ? "Generating PDF..." : "Download PDF Report"}
            </Button>
          )}
        </div>

        {/* Candidate Metadata + Key Scoreboard */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] uppercase text-slate-300 font-semibold flex items-center gap-1">
              <User className="h-3 w-3" /> Candidate
            </div>
            <div className="text-xs font-bold mt-1 truncate">{report.candidateName || "Candidate"}</div>
            <div className="text-[10px] text-slate-300 font-mono truncate">
              ID: {report.registerId || report.candidateEmail || "N/A"}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] uppercase text-slate-300 font-semibold flex items-center gap-1">
              <Award className="h-3 w-3 text-emerald-300" /> Overall Score (Out of 100)
            </div>
            <div className="text-xl font-black text-emerald-300 mt-0.5">
              {report.maxScore === 100 ? report.totalScore : Number(report.percentage || 0).toFixed(1)} / 100
            </div>
            <div className="text-[10px] text-slate-200 font-semibold">
              {report.maxScore !== 100 ? `Raw: ${report.totalScore}/${report.maxScore} • ` : ""}
              {report.percentage}% (Pass: {report.maxScore === 100 ? report.passingMarks : 50}/100)
            </div>
          </div>

          <div className="p-3 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] uppercase text-slate-300 font-semibold flex items-center gap-1">
              <BookOpen className="h-3 w-3 text-indigo-300" /> Questions
            </div>
            <div className="text-xl font-black mt-0.5">
              {report.questionsAnswered} / {report.questionsTotal}
            </div>
            <div className="text-[10px] text-slate-300">Completed</div>
          </div>

          <div className="p-3 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] uppercase text-slate-300 font-semibold flex items-center gap-1">
              <Clock className="h-3 w-3 text-amber-300" /> Duration &amp; Date
            </div>
            <div className="text-xs font-bold mt-1">
              {formatDurationSeconds(report.totalDurationSeconds || 0)}
            </div>
            <div className="text-[10px] text-slate-300 flex items-center gap-1 truncate">
              <Calendar className="h-2.5 w-2.5" />
              {new Date(report.interviewDate || report.generatedAt).toLocaleDateString("en-IN", {
                dateStyle: "medium",
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Charts & 5-Dimension Performance Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 5-Axis Competence Radar + Dimension Progress Bars */}
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Performance Analysis (Rubric Dimensions)
            </h3>
            <p className="text-[11px] text-slate-400">
              Communication clarity reflects structured, understandable explanation rather than accent.
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 9, fill: "#94a3b8" }} />
                <Radar
                  name="Score %"
                  dataKey="score"
                  stroke="#4f46e5"
                  fill="#6366f1"
                  fillOpacity={0.35}
                />
                <Tooltip formatter={(v: number) => `${v}%`} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
            {radarData.map((d) => (
              <div key={d.metric} className="space-y-1">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>{d.metric}</span>
                  <span className="text-indigo-700 font-bold">{d.score}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all"
                    style={{ width: `${Math.min(100, d.score)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Question-Wise & Category Score Visualizations */}
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Question-Wise Score Distribution
            </h3>
            <p className="text-[11px] text-slate-400">Marks awarded vs maximum marks per question</p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={questionChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    value,
                    name === "awarded" ? "Awarded Marks" : "Max Marks",
                  ]}
                />
                <Bar dataKey="max" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="awarded" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {categoryChartData.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="text-[11px] font-bold uppercase text-slate-500">Category-Wise Performance</div>
              <div className="space-y-1.5">
                {categoryChartData.map((c) => (
                  <div key={c.name} className="space-y-1 text-[11px]">
                    <div className="flex justify-between font-semibold text-slate-700">
                      <span>{c.name}</span>
                      <span>
                        {c.score} / {c.maxScore} ({c.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.min(100, c.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Strengths, Weaknesses & Study Recommendations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 uppercase">
            <TrendingUp className="h-4 w-4" /> Strengths
          </div>
          {report.strengths && report.strengths.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-emerald-900 list-disc pl-4">
              {report.strengths.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">Complete additional technical depth to highlight strengths.</p>
          )}
        </div>

        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 uppercase">
            <TrendingDown className="h-4 w-4" /> Weaknesses
          </div>
          {weaknessesList.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-rose-900 list-disc pl-4">
              {weaknessesList.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No major conceptual gaps detected.</p>
          )}
        </div>

        <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800 uppercase">
            <Lightbulb className="h-4 w-4" /> Study Recommendations
          </div>
          {studyList.length > 0 ? (
            <ul className="space-y-1.5 text-xs text-indigo-900 list-disc pl-4">
              {studyList.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">Review system architecture examples and edge-case reasoning.</p>
          )}
        </div>
      </div>

      {/* Question-Wise Detailed Evaluation */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
          <FileText className="h-4 w-4 text-indigo-600" />
          Question-Wise Evaluation &amp; Submitted Responses
        </div>
        {(report.questionWiseResults || []).map((qr) => (
          <div
            key={`${qr.questionId}-${qr.order}`}
            className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-900">
                  Q{qr.order}. {qr.title}
                </div>
                {qr.questionPrompt && qr.questionPrompt !== qr.title && (
                  <p className="text-[11px] text-slate-500">{qr.questionPrompt}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {qr.category && (
                  <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px]">
                    {qr.category}
                  </Badge>
                )}
                <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs font-black">
                  {qr.awardedMarks} / {qr.maxMarks} Marks
                </Badge>
              </div>
            </div>

            {showSubmittedAnswers && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="text-[10px] uppercase font-bold text-slate-400">Your Submitted Answer</div>
                <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {qr.submittedAnswer || "No response recorded for this question."}
                </p>
              </div>
            )}

            <div className="text-xs text-slate-700">
              <span className="font-bold text-slate-800">Evaluation Summary: </span>
              {qr.feedbackSummary}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
              {qr.matchedConcepts && qr.matchedConcepts.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-emerald-700">Correct Concepts Covered</div>
                  <div className="flex flex-wrap gap-1">
                    {qr.matchedConcepts.map((c, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3 w-3" /> {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {qr.missingConcepts && qr.missingConcepts.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-rose-700">Missing Concepts</div>
                  <div className="flex flex-wrap gap-1">
                    {qr.missingConcepts.map((c, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 inline-flex items-center gap-1"
                      >
                        <XCircle className="h-3 w-3" /> {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {qr.improvementSuggestions && qr.improvementSuggestions.length > 0 && (
              <div className="text-[11px] bg-amber-50/60 border border-amber-200/80 rounded-lg p-2.5 text-amber-900">
                <span className="font-bold">Areas for Improvement: </span>
                {qr.improvementSuggestions.join(" • ")}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
