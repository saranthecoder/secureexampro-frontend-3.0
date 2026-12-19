import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { CodingWorkspaceSkeleton } from "@/components/ui/SkeletonPresets";
import CodingCompilerWorkspace from "@/components/coding/CodingCompilerWorkspace";
import { codingApi, ensureStudentCodingToken, getCodingToken } from "@/services/codingApi";
import { classroomApi } from "@/services/classroomApi";
import { CodingExamWorkspacePayload } from "@/types/coding";
import { Button } from "@/components/ui/button";
import { AlertTriangle, RotateCcw, Shield } from "lucide-react";

const CodingExamWorkspacePage = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const classroomCode = (searchParams.get("classroom") || "").trim().toUpperCase();
  const classroomRound = Number(searchParams.get("round") || 0);

  const storedRole = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}")?.role || "";
    } catch {
      return "";
    }
  })();
  const isQaAdmin = storedRole === "admin" || storedRole === "examiner";
  const backHomePath = classroomCode
    ? `/classroom/${classroomCode}`
    : isQaAdmin
      ? (storedRole === "examiner" ? "/examiner" : "/coreadmin")
      : "/student";
  const backHomeLabel = classroomCode
    ? "Return to Classroom Hall"
    : isQaAdmin
      ? "Back to Admin Panel"
      : "Back to Student Dashboard";

  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [concurrentConflict, setConcurrentConflict] = useState(false);
  const [workspace, setWorkspace] = useState<CodingExamWorkspacePayload | null>(null);

  const loadWorkspace = async (forceTakeover = false) => {
    if (!examId) return;
    setLoading(true);
    setError(null);
    setConcurrentConflict(false);
    try {
      await ensureStudentCodingToken();
      if (!getCodingToken()) {
        throw new Error("Coding session token missing. Please log in again.");
      }
      await codingApi.startExam(examId, { forceTakeover });
      const payload = await codingApi.getExamQuestions(examId, { forceTakeover });
      setWorkspace(payload);
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.details?.code;
      if (status === 409 && code === "CONCURRENT_SESSION_DETECTED") {
        setConcurrentConflict(true);
      }
      setError(err?.response?.data?.message || err.message || "Unable to load coding examination.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetAndRetry = async () => {
    if (!examId) return;
    setResetting(true);
    try {
      await codingApi.resetTestAttempt(examId);
      await loadWorkspace(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to reset test attempt.");
    } finally {
      setResetting(false);
    }
  };

  useEffect(() => {
    loadWorkspace(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId]);

  if (loading) {
    return <CodingWorkspaceSkeleton />;
  }

  if (concurrentConflict) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-400" />
        <h2 className="text-xl font-bold">Active Examination Session Detected</h2>
        <p className="text-sm text-slate-300 max-w-md leading-relaxed">
          {error || "This examination is currently open in another tab or browser window. Concurrent attempts are restricted."}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button onClick={() => loadWorkspace(true)} className="bg-emerald-600 hover:bg-emerald-500">
            Resume Session Here
          </Button>
          <Button variant="outline" onClick={() => navigate(backHomePath)} className="border-slate-700 text-slate-200 hover:bg-slate-800">
            {backHomeLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (error || !workspace) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-400" />
        <h2 className="text-xl font-bold">Cannot Open Coding Workspace</h2>
        <p className="text-sm text-slate-400 max-w-md">{error || "Workspace unavailable."}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {isQaAdmin && (
            <Button
              onClick={handleResetAndRetry}
              disabled={resetting}
              className="bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
            >
              <RotateCcw className={`h-4 w-4 ${resetting ? "animate-spin" : ""}`} />
              {resetting ? "Resetting..." : "Reset My Test Attempt & Start Fresh"}
            </Button>
          )}
          <Button onClick={() => navigate(backHomePath)} className="bg-blue-600 hover:bg-blue-500">
            {backHomeLabel}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {isQaAdmin && (
        <div className="bg-indigo-700 text-white px-4 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 shrink-0 z-50">
          <span className="flex items-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-amber-300" />
            Admin QA Test Mode — Live Student Coding Workspace
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              disabled={resetting}
              onClick={handleResetAndRetry}
              className="h-6 px-2.5 text-[11px] font-bold text-white hover:bg-indigo-600 gap-1"
            >
              <RotateCcw className={`h-3 w-3 ${resetting ? "animate-spin" : ""}`} /> Reset Test
            </Button>
            <Button
              size="sm"
              onClick={() => navigate(backHomePath)}
              className="h-6 px-2.5 bg-white text-indigo-800 hover:bg-indigo-50 text-[11px] font-extrabold rounded"
            >
              Exit to Admin Panel
            </Button>
          </div>
        </div>
      )}
      <div className="flex-1 min-h-0">
        <CodingCompilerWorkspace
          workspace={workspace}
          classroomCode={classroomCode}
          onAttemptFinished={async () => {
            if (classroomCode && workspace?.candidate?.email) {
              await classroomApi
                .updateParticipantStatus(classroomCode, {
                  studentEmail: workspace.candidate.email,
                  roundStatus: "submitted",
                  roundIndex: classroomRound || 0,
                })
                .catch(() => {});
            }
            navigate(backHomePath);
          }}
        />
      </div>
    </div>
  );
};

export default CodingExamWorkspacePage;
