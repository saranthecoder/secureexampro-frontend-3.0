import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { CodingWorkspaceSkeleton } from "@/components/ui/SkeletonPresets";
import CodingCompilerWorkspace from "@/components/coding/CodingCompilerWorkspace";
import { codingApi, ensureStudentCodingToken, getCodingToken } from "@/services/codingApi";
import { CodingExamWorkspacePayload } from "@/types/coding";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

const CodingExamWorkspacePage = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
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
          <Button variant="outline" onClick={() => navigate("/student")} className="border-slate-700 text-slate-200 hover:bg-slate-800">
            Back to Student Dashboard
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
        <Button onClick={() => navigate("/student")} className="bg-blue-600 hover:bg-blue-500">
          Back to Student Dashboard
        </Button>
      </div>
    );
  }

  return (
    <CodingCompilerWorkspace
      workspace={workspace}
      onAttemptFinished={() => navigate("/student")}
    />
  );
};

export default CodingExamWorkspacePage;
