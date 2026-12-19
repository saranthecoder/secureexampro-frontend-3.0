import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, KeyRound, Radio } from "lucide-react";
import { classroomApi } from "@/services/classroomApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface ClassroomExamAssignment {
  classroomCode: string;
  title: string;
  classroomStatus: string;
  roundIndex: number;
  roundStatus: string;
  examType: string;
}

let cachedMap: Record<string, ClassroomExamAssignment> | null = null;
let cachedAt = 0;
let inFlight: Promise<Record<string, ClassroomExamAssignment>> | null = null;

async function fetchExamMapCached(): Promise<Record<string, ClassroomExamAssignment>> {
  const now = Date.now();
  if (cachedMap && now - cachedAt < 10000) {
    return cachedMap;
  }
  if (!inFlight) {
    inFlight = classroomApi
      .getExamMap()
      .then((res) => {
        const next = (res?.examMap || {}) as Record<string, ClassroomExamAssignment>;
        cachedMap = next;
        cachedAt = Date.now();
        return next;
      })
      .catch(() => cachedMap || {})
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export function useClassroomExamOverride(examCode?: string | null): ClassroomExamAssignment | null {
  const clean = String(examCode || "").trim().toUpperCase();
  const [assignment, setAssignment] = useState<ClassroomExamAssignment | null>(() =>
    clean && cachedMap ? cachedMap[clean] || null : null
  );

  useEffect(() => {
    if (!clean) {
      setAssignment(null);
      return;
    }
    let alive = true;
    void fetchExamMapCached().then((map) => {
      if (alive) setAssignment(map[clean] || null);
    });
    return () => {
      alive = false;
    };
  }, [clean]);

  return assignment;
}

interface ClassroomOverrideBannerProps {
  assignment: ClassroomExamAssignment;
}

export const ClassroomOverrideBanner: React.FC<ClassroomOverrideBannerProps> = ({ assignment }) => {
  const navigate = useNavigate();

  return (
    <div className="rounded-2xl border-2 border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-slate-50 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="text-left">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-black uppercase text-indigo-950">
              Live Monitor Overridden by Classroom
            </span>
            <Badge className="bg-indigo-600 text-white font-mono text-[10px]">
              {assignment.classroomCode}
            </Badge>
            <Badge variant="outline" className="text-[10px] font-bold uppercase border-indigo-200 text-indigo-700">
              Round {assignment.roundIndex} • {assignment.roundStatus}
            </Badge>
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-1.5">
            <Radio className="h-3 w-3 text-emerald-600 animate-pulse" />
            Proctoring, screen share, webcam, and seating are managed centrally inside{" "}
            <strong>{assignment.title}</strong>. Evaluation and score release remain available here.
          </p>
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        onClick={() => navigate("/coreadmin?tab=classroom_seating")}
        className="h-8 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5 shrink-0"
      >
        Open Classroom Monitor
        <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};
