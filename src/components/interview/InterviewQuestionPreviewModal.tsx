import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Volume2, Lock, CheckCircle2, Clock, Award, HelpCircle, Pause, Play, Loader2 } from "lucide-react";
import { InterviewQuestionPreviewPayload } from "@/types/interview";
import { useInterviewTtsPlayer } from "@/hooks/useInterviewTtsPlayer";
import { interviewApi } from "@/services/interviewApi";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preview: InterviewQuestionPreviewPayload | null;
}

export const InterviewQuestionPreviewModal: React.FC<Props> = ({ open, onOpenChange, preview }) => {
  const tts = useInterviewTtsPlayer();

  if (!preview) return null;

  const speakPreview = () => {
    tts.playStream(
      (signal) =>
        interviewApi.fetchAdminPreviewTtsBlob(
          { text: preview.spokenQuestionText, accent: "en-IN" },
          signal
        ),
      preview.spokenQuestionText
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) tts.stop();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 text-base font-bold text-slate-900 pr-6">
            <span>Admin Question &amp; Rubric Preview</span>
            <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-xs font-bold">
              {preview.maxMarks} Marks
            </Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 text-left pt-1">
          {/* Spoken Question Simulation */}
          <div className="p-4 rounded-xl border border-indigo-200 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge className="bg-indigo-500/20 text-indigo-200 border border-indigo-400/30 text-[10px]">
                  {preview.category}
                </Badge>
                <Badge className="bg-slate-800 text-slate-200 border-slate-700 text-[10px]">
                  {preview.difficulty}
                </Badge>
                <span className="text-[11px] text-slate-300 flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {preview.expectedAnswerDurationSeconds}s expected
                </span>
              </div>
              {tts.status === "playing" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={tts.pause}
                  className="h-7 px-3 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 gap-1.5"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause Voice
                </Button>
              ) : tts.status === "paused" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={tts.resume}
                  className="h-7 px-3 text-[11px] font-bold bg-emerald-500 hover:bg-emerald-400 text-white gap-1.5"
                >
                  <Play className="h-3.5 w-3.5" /> Resume Voice
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  disabled={tts.status === "loading"}
                  onClick={speakPreview}
                  className="h-7 px-3 text-[11px] font-bold bg-indigo-500 hover:bg-indigo-400 text-white gap-1.5"
                >
                  {tts.status === "loading" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  Test AI Voice Prompt
                </Button>
              )}
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">
                Spoken Question Prompt ({preview.title})
              </div>
              <p className="text-sm font-semibold leading-relaxed text-white mt-1">
                &ldquo;{preview.spokenQuestionText}&rdquo;
              </p>
            </div>
            {preview.followUpQuestion?.enabled && preview.followUpQuestion.prompt && (
              <div className="pt-2 border-t border-slate-800 text-xs text-indigo-200 flex items-start gap-2">
                <HelpCircle className="h-4 w-4 shrink-0 mt-0.5 text-cyan-400" />
                <div>
                  <span className="font-bold text-cyan-300">Configured Follow-Up ({preview.followUpQuestion.triggerCondition}): </span>
                  {preview.followUpQuestion.prompt}
                </div>
              </div>
            )}
          </div>

          {/* Confidential Admin Rubric */}
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-950">
                <Lock className="h-4 w-4 text-amber-700" /> Reference Answer &amp; Evaluation Rubric
              </div>
              <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                Hidden from Candidates
              </span>
            </div>

            <div className="p-3 rounded-lg bg-white border border-amber-100 space-y-1">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Reference Answer</div>
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">{preview.referenceAnswer}</p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600 uppercase">Expected Key Concepts</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(preview.keyConcepts || []).map((kc, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">{kc.concept}</div>
                        {kc.description && <div className="text-[11px] text-slate-500">{kc.description}</div>}
                      </div>
                    </div>
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200 text-[10px] shrink-0">
                      Wt {kc.weight} {kc.required ? "• Req" : ""}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {preview.expectedKeywords && preview.expectedKeywords.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-600 uppercase">Supporting Expected Keywords</div>
                <div className="flex flex-wrap gap-1.5">
                  {preview.expectedKeywords.map((kw, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono text-slate-700">
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-indigo-600" /> Rubric Scoring Weights
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  ["Conceptual", preview.evaluationCriteria?.conceptualCorrectness?.weight ?? 30],
                  ["Technical Accuracy", preview.evaluationCriteria?.technicalAccuracy?.weight ?? 30],
                  ["Clarity", preview.evaluationCriteria?.explanationClarity?.weight ?? 20],
                  ["Completeness", preview.evaluationCriteria?.completeness?.weight ?? 20],
                ].map(([label, wt]) => (
                  <div key={String(label)} className="p-2 rounded-lg bg-white border border-slate-200 text-center">
                    <div className="text-[10px] font-bold text-slate-500">{label}</div>
                    <div className="text-sm font-black text-indigo-700">{wt}%</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
