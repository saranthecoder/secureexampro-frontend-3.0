import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Grid3X3,
  KeyRound,
  Layers,
  Monitor,
  Play,
  Radio,
  RefreshCw,
  Shield,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useClassroomProctor } from "@/contexts/ClassroomProctorContext";
import { classroomApi, ClassroomSessionData } from "@/services/classroomApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

function formatWindow(start?: string | null, end?: string | null): string {
  if (!start && !end) return "Triggered by Admin";
  const fmt = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      : "Open";
  return `${fmt(start)} → ${fmt(end)}`;
}

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string {
  if (!targetIso) return "";
  const diffSec = Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000);
  if (!Number.isFinite(diffSec) || diffSec <= 0) return "Starting...";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const StudentClassroomPage: React.FC = () => {
  const { code = "" } = useParams<{ code: string }>();
  const cleanCode = code.trim().toUpperCase();
  const navigate = useNavigate();
  const { user } = useAuth();
  const proctor = useClassroomProctor();

  const storedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const studentEmail = String(user?.email || storedUser?.email || "").trim().toLowerCase();
  const studentName = String(user?.name || storedUser?.name || studentEmail.split("@")[0] || "Candidate").trim();
  const registerId = String((user as any)?.registerId || storedUser?.registerId || storedUser?.rollNumber || "").trim().toUpperCase();

  const [classroom, setClassroom] = useState<ClassroomSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joiningRequest, setJoiningRequest] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const serverOffsetMsRef = useRef<number>(0);
  const [removedForMediaLoss, setRemovedForMediaLoss] = useState(false);
  const autoStartedRoundRef = useRef<number>(0);
  const hadMediaActiveRef = useRef<boolean>(false);
  const navigatingToExamRef = useRef<boolean>(false);
  const mediaRemovalSentRef = useRef<boolean>(false);

  const camVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now() + serverOffsetMsRef.current), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (camVideoRef.current && proctor?.cameraStream) {
      if (camVideoRef.current.srcObject !== proctor.cameraStream) {
        camVideoRef.current.srcObject = proctor.cameraStream;
      }
    }
  }, [proctor?.cameraStream]);

  const fetchState = useCallback(async () => {
    if (!cleanCode) return;
    try {
      const res = await classroomApi.getClassroomState(cleanCode);
      if ((res as any)?.serverTime) {
        const srv = new Date((res as any).serverTime).getTime();
        if (Number.isFinite(srv)) serverOffsetMsRef.current = srv - Date.now();
      }
      setClassroom(res.classroom);
      setError(null);
    } catch (err: any) {
      setError(err?.message || "Unable to load classroom.");
    } finally {
      setLoading(false);
    }
  }, [cleanCode]);

  useEffect(() => {
    void fetchState();
    const timer = setInterval(() => {
      void fetchState();
    }, 2500);
    return () => clearInterval(timer);
  }, [fetchState]);

  const myParticipant = useMemo(
    () => (classroom?.participants || []).find((p) => p.studentEmail === studentEmail) || null,
    [classroom, studentEmail]
  );

  const mediaReady = Boolean(
    proctor &&
      proctor.activeClassroomCode === cleanCode &&
      proctor.isScreenShared &&
      proctor.isCameraReady
  );

  const handleEnableMediaAndJoin = async () => {
    if (!proctor || !studentEmail) return;
    setJoiningRequest(true);
    setError(null);
    setRemovedForMediaLoss(false);
    mediaRemovalSentRef.current = false;
    try {
      // Classroom lobby requires Entire Screen Share + Webcam only.
      // Fullscreen & tab-switch protocols activate once the actual exam starts.
      const ok = await proctor.startClassroomSession({
        classroomCode: cleanCode,
        studentEmail,
        studentName,
      });
      if (!ok) {
        setJoiningRequest(false);
        return;
      }
      hadMediaActiveRef.current = true;
      const res = await classroomApi.joinClassroom(cleanCode, {
        studentEmail,
        studentName,
        registerId,
      });
      if (res?.classroom) setClassroom(res.classroom);
      await classroomApi
        .updateParticipantStatus(cleanCode, {
          studentEmail,
          screenShareActive: true,
          cameraActive: true,
        })
        .catch(() => {});
    } catch (err: any) {
      setError(err?.message || "Failed to enter classroom.");
    } finally {
      setJoiningRequest(false);
    }
  };

  // Track when both entire screen share and webcam are live for this classroom session
  useEffect(() => {
    if (mediaReady && myParticipant && myParticipant.status !== "terminated" && myParticipant.status !== "rejected") {
      hadMediaActiveRef.current = true;
    }
  }, [mediaReady, myParticipant?.status]);

  // If student stops entire screen sharing or removes webcam inside the classroom lobby, remove them
  useEffect(() => {
    if (!hadMediaActiveRef.current) return;
    if (navigatingToExamRef.current || mediaRemovalSentRef.current) return;
    if (!cleanCode || !studentEmail || !classroom || classroom.status === "completed") return;
    if (!myParticipant || myParticipant.status === "terminated" || myParticipant.status === "rejected") return;
    if (proctor?.isRequestingMedia) return;
    // Ignore if proctor session was intentionally torn down (e.g., drive completed or left classroom)
    if (proctor?.activeClassroomCode !== cleanCode) return;

    const screenLost = !proctor?.isScreenShared;
    const cameraLost = !proctor?.isCameraReady;
    if (screenLost || cameraLost) {
      mediaRemovalSentRef.current = true;
      hadMediaActiveRef.current = false;
      setRemovedForMediaLoss(true);
      void classroomApi
        .admitParticipants(cleanCode, {
          action: "remove",
          emails: [studentEmail],
        })
        .catch(() => {});
      proctor?.stopClassroomProctor();
    }
  }, [
    cleanCode,
    studentEmail,
    classroom,
    myParticipant,
    proctor,
    proctor?.activeClassroomCode,
    proctor?.isScreenShared,
    proctor?.isCameraReady,
    proctor?.isRequestingMedia,
  ]);

  // Keep backend media compliance flags in sync while student is in classroom
  useEffect(() => {
    if (!cleanCode || !studentEmail || !myParticipant || myParticipant.status === "terminated") return;
    if (classroom?.status === "completed" || mediaRemovalSentRef.current) return;
    void classroomApi
      .updateParticipantStatus(cleanCode, {
        studentEmail,
        screenShareActive: Boolean(proctor?.isScreenShared),
        cameraActive: Boolean(proctor?.isCameraReady),
      })
      .catch(() => {});
  }, [cleanCode, studentEmail, proctor?.isScreenShared, proctor?.isCameraReady, myParticipant?.status, classroom?.status]);

  // Cleanly stop continuous proctoring streams when admin ends the entire classroom drive
  useEffect(() => {
    if (classroom?.status === "completed") {
      hadMediaActiveRef.current = false;
      proctor?.stopClassroomProctor();
    }
  }, [classroom?.status, proctor]);

  const handleStartRound = async (roundIndex: number, examType: string, examCode: string, examId: string) => {
    // Strictly block starting any exam without both live Webcam AND Entire Screen Share
    if (!mediaReady) {
      setError("Please enable both Webcam Access and Entire Screen Share before starting the exam.");
      return;
    }

    try {
      sessionStorage.removeItem(`sep_cls_blocked_${cleanCode}_${roundIndex}`);
    } catch {}

    navigatingToExamRef.current = true;
    await classroomApi
      .updateParticipantStatus(cleanCode, {
        studentEmail,
        roundStatus: "in_exam",
        roundIndex,
      })
      .catch(() => {});

    const qs = `?classroom=${encodeURIComponent(cleanCode)}&round=${roundIndex}`;
    if (examType === "coding") {
      navigate(`/coding-exam/${encodeURIComponent(examId)}${qs}`);
    } else if (examType === "interview") {
      navigate(`/interview/${encodeURIComponent(examId)}${qs}`);
    } else {
      navigate(`/exam/${encodeURIComponent(examCode)}${qs}`);
    }
  };

  const handleLeaveClassroom = () => {
    proctor?.stopClassroomProctor();
    navigate("/student");
  };

  const liveRound = (classroom?.rounds || []).find((r) => r.status === "live");
  const mySeatAlloc = classroom?.activeSeatMap?.[studentEmail];

  // Auto-start exam immediately when an autoLaunch round turns live at its scheduled start time
  useEffect(() => {
    if (!liveRound || !myParticipant || myParticipant.status !== "admitted" || !mediaReady) return;
    if (!liveRound.autoLaunch) return;
    const examStatus = classroom?.submittedByExam?.[liveRound.examCode.toUpperCase()]?.[studentEmail];
    if (examStatus === "submitted" || examStatus === "terminated") return;
    if ((myParticipant.lastRoundSubmitted || 0) >= liveRound.roundIndex) return;
    if (autoStartedRoundRef.current === liveRound.roundIndex) return;
    // Prevent infinite ping-pong redirect loop if round already rejected/terminated this session
    try {
      if (sessionStorage.getItem(`sep_cls_blocked_${cleanCode}_${liveRound.roundIndex}`) === "1") {
        return;
      }
    } catch {}

    autoStartedRoundRef.current = liveRound.roundIndex;
    void handleStartRound(liveRound.roundIndex, liveRound.examType, liveRound.examCode, liveRound.examId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveRound?.roundIndex, liveRound?.status, liveRound?.autoLaunch, liveRound?.examCode, myParticipant?.status, myParticipant?.lastRoundSubmitted, classroom?.submittedByExam, studentEmail, mediaReady]);

  if (loading && !classroom) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-300">Connecting to Classroom {cleanCode}...</p>
      </div>
    );
  }

  if (error && !classroom) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertTriangle className="h-12 w-12 text-amber-400" />
        <h2 className="text-xl font-black">Classroom Not Found</h2>
        <p className="text-sm text-slate-400 max-w-md">{error}</p>
        <Button onClick={() => navigate("/student")} className="bg-indigo-600 hover:bg-indigo-500">
          Back to Student Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {removedForMediaLoss && (
          <Card className="bg-rose-950 border-2 border-rose-500 text-white rounded-2xl">
            <CardContent className="p-6 text-center space-y-3">
              <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
              <h2 className="text-lg font-black">Removed from Classroom</h2>
              <p className="text-xs text-rose-200 max-w-md mx-auto">
                Entire screen sharing or webcam access was stopped while inside{" "}
                <strong>{cleanCode}</strong>. You have been automatically removed from the classroom.
              </p>
              <Button onClick={handleLeaveClassroom} className="bg-rose-600 hover:bg-rose-500">
                Return to Student Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
        {classroom?.status === "completed" && (
          <Card className="bg-emerald-950/60 border border-emerald-500/50 text-white rounded-2xl">
            <CardContent className="p-6 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto" />
              <h2 className="text-lg font-black">Classroom Drive Completed</h2>
              <p className="text-xs text-emerald-100/80">
                All rounds in <strong>{classroom.classroomCode}</strong> have ended and your camera/screen proctoring streams have been stopped.
              </p>
              <Button onClick={handleLeaveClassroom} className="bg-emerald-600 hover:bg-emerald-500">
                Return to Student Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
        {/* Top Classroom Header */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className="bg-indigo-600 text-white font-mono font-black tracking-widest">
                  {classroom?.classroomCode}
                </Badge>
                <span className="text-xs text-slate-400 font-semibold">{classroom?.roomName}</span>
                {mediaReady && (
                  <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] gap-1">
                    <Radio className="h-3 w-3 animate-pulse" /> Camera + Screen Live
                  </Badge>
                )}
              </div>
              <h1 className="text-lg font-black text-white mt-0.5">{classroom?.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {myParticipant?.seatLabel && (
              <div className="px-3.5 py-2 rounded-xl bg-indigo-950 border border-indigo-700 text-center">
                <div className="text-[9px] uppercase font-bold text-indigo-300">Your Seat</div>
                <div className="text-sm font-mono font-black text-white">{myParticipant.seatLabel}</div>
              </div>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={handleLeaveClassroom}
              className="border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs font-bold gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Leave Classroom
            </Button>
          </div>
        </div>

        {/* Step 1: Hardware Check-In & Join Request */}
        {(!myParticipant || !mediaReady) && myParticipant?.status !== "terminated" && (
          <Card className="bg-slate-900 border-2 border-indigo-500/40 text-white rounded-2xl shadow-xl">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Shield className="h-6 w-6 text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-black">
                    Classroom Check-In: Camera &amp; Entire Screen Proctoring
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Your screen &amp; webcam stay connected continuously across every round inside this classroom so the administrator can monitor you live and auto-allocate papers when each round starts.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <Camera className="h-4 w-4 text-indigo-400" /> Webcam Access
                  </span>
                  <Badge className={proctor?.isCameraReady ? "bg-emerald-600" : "bg-amber-600"}>
                    {proctor?.isCameraReady ? "Active" : "Required"}
                  </Badge>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <Monitor className="h-4 w-4 text-indigo-400" /> Entire Screen Share
                  </span>
                  <Badge className={proctor?.isScreenShared ? "bg-emerald-600" : "bg-amber-600"}>
                    {proctor?.isScreenShared ? "Active" : "Required"}
                  </Badge>
                </div>
              </div>

              {(proctor?.cameraError || proctor?.screenError || error) && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700 text-xs text-rose-200">
                  {proctor?.screenError || proctor?.cameraError || error}
                </div>
              )}

              <Button
                onClick={handleEnableMediaAndJoin}
                disabled={joiningRequest || proctor?.isRequestingMedia}
                className="w-full h-11 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm gap-2"
              >
                <Monitor className="h-4 w-4" />
                {joiningRequest
                  ? "Starting Classroom Proctoring & Requesting Entry..."
                  : myParticipant
                    ? "Re-Enable Camera & Screen Share to Resume Classroom"
                    : "Enable Camera, Share Entire Screen & Request Classroom Entry"}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Waiting for Admin Approval */}
        {myParticipant?.status === "pending" && mediaReady && (
          <Card className="bg-amber-950/40 border border-amber-600/50 text-white rounded-2xl">
            <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserCheck className="h-8 w-8 text-amber-400 animate-pulse shrink-0" />
                <div>
                  <h2 className="text-base font-black text-amber-200">
                    Entry Request Sent — Waiting for Administrator Approval
                  </h2>
                  <p className="text-xs text-amber-100/80 mt-0.5">
                    Stay on this screen. Once the administrator accepts you into <strong>{classroom?.classroomCode}</strong>, your seat &amp; exam rounds will unlock automatically.
                  </p>
                </div>
              </div>
              <Badge className="bg-amber-500/20 text-amber-200 border-amber-500/40 text-xs px-3 py-1">
                Pending Admission
              </Badge>
            </CardContent>
          </Card>
        )}

        {myParticipant?.status === "rejected" && (
          <Card className="bg-rose-950/50 border border-rose-600/60 text-white rounded-2xl">
            <CardContent className="p-6 space-y-3">
              <h2 className="text-base font-black text-rose-200">Entry Request Declined</h2>
              <p className="text-xs text-rose-100/80">
                The administrator declined your classroom entry request. You can request entry again if instructed.
              </p>
              <Button onClick={handleEnableMediaAndJoin} className="bg-indigo-600 hover:bg-indigo-500 text-xs font-bold">
                Request Entry Again
              </Button>
            </CardContent>
          </Card>
        )}

        {myParticipant?.status === "terminated" && (
          <Card className="bg-rose-950 border border-rose-600 text-white rounded-2xl">
            <CardContent className="p-6 text-center space-y-3">
              <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
              <h2 className="text-lg font-black">Terminated from Classroom</h2>
              <p className="text-xs text-rose-200 max-w-md mx-auto">
                Your session was terminated by the proctor/administrator due to malpractice or copying. You are barred from rejoining or writing any further exams in this classroom.
              </p>
              <Button onClick={handleLeaveClassroom} className="bg-rose-600 hover:bg-rose-500">
                Return to Student Dashboard
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Step 3: Admitted View — Seat + Webcam Preview + Round-by-Round Cards */}
        {myParticipant?.status === "admitted" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Seat & Live Feed Preview */}
            <Card className="lg:col-span-4 bg-slate-900 border border-slate-800 text-white rounded-2xl">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-slate-400">Your Live Status</span>
                  <Badge className="bg-emerald-600 text-white text-[10px]">Admitted to Hall</Badge>
                </div>

                <div className="aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center relative">
                  {proctor?.cameraStream ? (
                    <video
                      ref={camVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  ) : (
                    <span className="text-xs text-slate-500">Camera Inactive</span>
                  )}
                  <span
                    className={`absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-bold ${
                      proctor?.isCameraReady ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    {proctor?.isCameraReady ? "Proctor Webcam Active" : "Webcam Required"}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1.5">
                      <Grid3X3 className="h-3.5 w-3.5 text-indigo-400" /> Classroom Seat
                    </span>
                    <span className="font-mono font-black text-indigo-300">
                      {myParticipant.seatLabel
                        ? `${classroom?.roomName} • ${myParticipant.seatLabel}`
                        : "Awaiting Seat Order"}
                    </span>
                  </div>
                  {mySeatAlloc?.assignedSet && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-purple-400" /> Active Paper Set
                      </span>
                      <Badge className="bg-purple-600 text-white font-black">{mySeatAlloc.assignedSet}</Badge>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Right: Round-by-Round Launch Cards */}
            <Card className="lg:col-span-8 bg-slate-900 border border-slate-800 text-white rounded-2xl">
              <CardContent className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                    <Clock className="h-4 w-4 text-indigo-400" />
                    Scheduled Examination Rounds ({classroom?.rounds.length || 0})
                  </h2>
                  {!liveRound && (
                    <span className="text-[11px] text-amber-300 font-semibold">
                      Waiting for admin or scheduled start time...
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  {(classroom?.rounds || []).map((r) => {
                    const isLive = r.status === "live";
                    const isClosed = r.status === "closed";
                    const examDbStatus =
                      classroom?.submittedByExam?.[r.examCode.toUpperCase()]?.[studentEmail];
                    const alreadySubmittedExam = examDbStatus === "submitted";
                    const alreadyTerminatedExam = examDbStatus === "terminated";
                    const alreadyDoneThisRound =
                      alreadySubmittedExam || (myParticipant.lastRoundSubmitted || 0) >= r.roundIndex;

                    return (
                      <div
                        key={r.roundIndex}
                        className={`p-4 rounded-xl border transition-all ${
                          isLive
                            ? "bg-emerald-950/40 border-2 border-emerald-500 shadow-lg"
                            : isClosed
                              ? "bg-slate-950/70 border-slate-800 opacity-70"
                              : "bg-slate-950 border-slate-800"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className={isLive ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-200"}>
                                Round {r.roundIndex}
                              </Badge>
                              <Badge variant="outline" className="uppercase text-[10px] border-indigo-500/40 text-indigo-300">
                                {r.examType}
                              </Badge>
                              <span className="text-sm font-black text-white">{r.examTitle}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                              <span>Code: <strong className="font-mono text-slate-200">{r.examCode}</strong></span>
                              <span>•</span>
                              <span>{formatWindow(r.scheduledStartTime, r.scheduledEndTime)}</span>
                              {isLive && r.examType === "notepad" && mySeatAlloc?.assignedSet && (
                                <>
                                  <span>•</span>
                                  <span className="text-purple-300 font-bold">
                                    Allocated Set: {mySeatAlloc.assignedSet}
                                  </span>
                                </>
                              )}
                              {isLive && r.examType === "cbt" && (
                                <>
                                  <span>•</span>
                                  <span className="text-indigo-300 font-bold">
                                    Shuffled Questions &amp; Options
                                  </span>
                                </>
                              )}
                              {isLive && r.examType === "coding" && (
                                <>
                                  <span>•</span>
                                  <span className="text-emerald-300 font-bold">
                                    Assigned {mySeatAlloc?.assignedQuestionCount || mySeatAlloc?.questionCount || "Random"} Coding Problems
                                  </span>
                                </>
                              )}
                              {isLive && r.examType === "interview" && (
                                <>
                                  <span>•</span>
                                  <span className="text-amber-300 font-bold">
                                    Individual AI Voice Session
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div>
                            {alreadyDoneThisRound ? (
                              <Badge className="bg-emerald-900/60 text-emerald-200 border border-emerald-500/40 gap-1.5 px-3.5 py-2 text-xs font-bold">
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                Submitted
                              </Badge>
                            ) : alreadyTerminatedExam ? (
                              <Badge className="bg-rose-900/60 text-rose-200 border border-rose-500/40 gap-1.5 px-3.5 py-2 text-xs font-bold">
                                <AlertTriangle className="h-4 w-4 text-rose-400" />
                                Terminated
                              </Badge>
                            ) : isLive ? (
                              <Button
                                disabled={!mediaReady}
                                onClick={() => handleStartRound(r.roundIndex, r.examType, r.examCode, r.examId)}
                                className={
                                  mediaReady
                                    ? "bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs h-10 px-5 gap-2 shadow-md"
                                    : "bg-slate-800 text-amber-300 border border-amber-500/40 font-bold text-xs h-10 px-4 gap-2 cursor-not-allowed opacity-90"
                                }
                              >
                                <Play className="h-4 w-4 fill-current" />
                                {mediaReady ? "Click to Start Exam" : "Enable Camera & Screen First"}
                              </Button>
                            ) : isClosed ? (
                              <Badge className="bg-slate-800 text-slate-300 gap-1 px-3 py-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-slate-400" />
                                Round Closed
                              </Badge>
                            ) : (
                              <Badge className="bg-slate-800 text-slate-300 border border-slate-700 px-3 py-1.5">
                                {r.autoLaunch && r.scheduledStartTime
                                  ? `Starts in ${formatCountdown(r.scheduledStartTime, nowMs)}`
                                  : "Locked Until Launched"}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {(classroom?.rounds || []).length === 0 && (
                    <div className="p-6 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                      You are inside the classroom! Your administrator will launch the rounds shortly.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentClassroomPage;
