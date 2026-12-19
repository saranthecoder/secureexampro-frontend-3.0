import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Swal from "sweetalert2";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useClassroomProctor } from "@/contexts/ClassroomProctorContext";
import { classroomApi } from "@/services/classroomApi";
import { useExamSecurity } from "@/hooks/useExamSecurity";
import { requestEntireScreenStream } from "@/hooks/useEntireScreenShare";
import { useStudentProctorBroadcaster } from "@/hooks/useStudentProctorBroadcaster";
import { useExtensionAndAppGuard } from "@/hooks/useExtensionAndAppGuard";
import { ProctorReturnBlockerModal } from "@/components/security/ProctorReturnBlockerModal";
import { ExtensionAndAppBlockerModal } from "@/components/security/ExtensionAndAppBlockerModal";
import { useExamTimer } from "@/hooks/useExamTimer";
import { Button } from "@/components/ui/button";
import Loader from "@/components/Loader";
import { ExamPageSkeleton } from "@/components/ui/SkeletonPresets";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize,
  Send,
  Shield,
  CheckCircle2,
  Video,
  RefreshCw,
  Check,
  AlertCircle,
  HelpCircle,
  Play,
  WifiOff,
  FileText,
  Calculator,
  X,
  Zap
} from "lucide-react";
import Editor from "@monaco-editor/react";
import BASE_URL from "@/config/api";
import SecurePaperViewer from "@/components/SecurePaperViewer";

const ExamPage = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const classroomCode = (searchParams.get("classroom") || "").trim().toUpperCase();
  const classroomRound = Number(searchParams.get("round") || 0);
  const classroomProctor = useClassroomProctor();
  const isClassroomManaged = Boolean(
    classroomCode && classroomProctor && classroomProctor.activeClassroomCode === classroomCode
  );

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
      : "Back to Dashboard";

  const [exam, setExam] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [sections, setSections] = useState<any[]>([]);
  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showNextSectionConfirm, setShowNextSectionConfirm] = useState(false);
  const [answers, setAnswers] = useState<any[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitLoaderMessage, setSubmitLoaderMessage] = useState("");
  const submitLock = useRef(false);

  // Stagger delay for exam submission (0–5s max in all cases)
  const getSubmitStaggerDelay = (emailStr: string) => {
    let hash = 0;
    for (let i = 0; i < emailStr.length; i++) {
      hash = emailStr.charCodeAt(i) + ((hash << 5) - hash);
    }
    return Math.min(5, Math.abs(hash) % 6);
  };
  const [showConfirm, setShowConfirm] = useState(false);
  const [started, setStarted] = useState(false);

  // Lobby/countdown states
  const [timeLeftToStart, setTimeLeftToStart] = useState<number | null>(null);
  const [lobbyActive, setLobbyActive] = useState(false);
  const [showReadyPopup, setShowReadyPopup] = useState(false);
  const [staggerTime, setStaggerTime] = useState<number | null>(null);
  const [isStaggerActive, setIsStaggerActive] = useState(false);
  const initialStaggerWaitTime = useRef<number | null>(null);
  const wasInLobbyRef = useRef<boolean>(false);

  // Webcam & AI Proctoring states & refs
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [proctorStatus, setProctorStatus] = useState<'monitoring' | 'warning' | 'default'>('default');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baselineFrame = useRef<Uint8ClampedArray | null>(null);
  const lastWarningTime = useRef<number | null>(null);
  const clockOffset = useRef<number>(0);

  // Live Screen Proctoring states
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [screenShared, setScreenShared] = useState(false);
  const [screenStatus, setScreenStatus] = useState<'idle' | 'scanning' | 'success' | 'failed'>('idle');
  const [isRequestingScreenShare, setIsRequestingScreenShare] = useState(false);

  // Online / Offline states
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineSyncPending, setOfflineSyncPending] = useState(false);
  const [isTerminatedByAdmin, setIsTerminatedByAdmin] = useState(false);
  const [securityTerminationReason, setSecurityTerminationReason] = useState("");

  // Coding Hybrid Assessment States (Panel Question Paper Sharing Only)
  const [assignedSet, setAssignedSet] = useState("");
  const [codingPhase, setCodingPhase] = useState("lobby");

  // Online Coding IDE States
  const [codingLang, setCodingLang] = useState("python");
  const [languageCodeMap, setLanguageCodeMap] = useState<Record<string, string>>({});
  const [paperCodeAnswers, setPaperCodeAnswers] = useState<Record<number, string>>({});
  const [paperSaveStamp, setPaperSaveStamp] = useState<string>("");
  const [activeTestTab, setActiveTestTab] = useState(0);
  const [codeRunning, setCodeRunning] = useState(false);
  const [codeOutput, setCodeOutput] = useState<{ passed: boolean; output: string; error?: string } | null>(null);
  const [leftPanelWidth, setLeftPanelWidth] = useState(45); // percentage
  const [terminalHeight, setTerminalHeight] = useState(38); // percentage for bottom terminal
  const isDragging = useRef(false);
  const isVerticalDragging = useRef(false);

  // Load per-language codes & selected language from localStorage on exam load
  useEffect(() => {
    const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
    if (exam?.examCode && parsedUser?.email) {
      try {
        const savedMap = localStorage.getItem(`code_map_${exam.examCode}_${parsedUser.email}`);
        if (savedMap) {
          setLanguageCodeMap(JSON.parse(savedMap));
        }
        const savedLang = localStorage.getItem(`lang_${exam.examCode}_${parsedUser.email}`);
        if (savedLang) {
          setCodingLang(savedLang);
        }
        const savedPaper = localStorage.getItem(`paper_notepad_${exam.examCode}_${parsedUser.email}`);
        if (savedPaper) {
          setPaperCodeAnswers(JSON.parse(savedPaper));
        }
      } catch (e) {}
    }
  }, [exam?.examCode]);

  // Terminal / Console states
  const [terminalMode, setTerminalMode] = useState<"terminal" | "testcases">("terminal");
  const [terminalLogs, setTerminalLogs] = useState<{ type: "stdout" | "stderr" | "info" | "success" | "error"; text: string; ts: number }[]>([]);
  const [customInput, setCustomInput] = useState("");
  const [testCaseResults, setTestCaseResults] = useState<any[] | null>(null);
  const [testCaseSummary, setTestCaseSummary] = useState<{ total: number; passed: number } | null>(null);

  const terminalEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (terminalMode === "terminal") {
      terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [terminalLogs, terminalMode]);

  // =======================
  // 🔐 SECURITY HOOK (Max 3 fullscreen exits / tab switches + 5s return window)
  // =======================
  const fullscreenRequired = true;
  const screenShareRequired = true;
  const {
    tabSwitchCount,
    fullScreenExitCount,
    totalStrikes,
    maxStrikes,
    showWarning,
    warningTitle,
    warningMessage,
    countdownSeconds,
    needsFullscreenReturn,
    dismissWarning,
    triggerWarning,
    enterFullscreen,
    exitFullscreen,
    isFullscreen,
  } = useExamSecurity({
    enabled: started && !submitted && !isTerminatedByAdmin && !securityTerminationReason,
    paused: isRequestingScreenShare || (screenShareRequired && !screenStream),
    requireFullscreen: fullscreenRequired,
    maxWarnings: Math.min(3, Math.max(1, Number(exam?.maxTabSwitches || 3))),
    onDisqualify: (count, reason) => {
      const resolvedReason =
        reason || `Terminated: Exited fullscreen or switched tabs (${count}/3).`;
      setSecurityTerminationReason(resolvedReason);
      Swal.fire({
        title: "Exam Terminated",
        text: `${resolvedReason} Your exam has been terminated directly.`,
        icon: "error",
        confirmButtonColor: "#dc2626",
      });
      submitExam(count, faceWarningCount, true, resolvedReason);
    }
  });

  // Callback ref to bind webcam stream immediately upon element mount/remount
  const setVideoRef = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    if (node && stream) {
      node.srcObject = stream;
    }
  }, [stream]);

  //===================
  //Shuffler
  //===================
  const shuffleArray = (array: any[]) => {
    const arr = [...array]; // avoid mutating original
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // 🔥 FETCH EXAM FROM BACKEND
  const fatalErrorShownRef = useRef(false);
  const fetchExam = useCallback(async () => {
    if (fatalErrorShownRef.current) return;
    try {
      const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
      const effectiveEmail =
        parsedUser.email ||
        (localStorage.getItem("coreAdmin") === "true" ? "coreadmin@secureexam.com" : "");
      const emailParam = effectiveEmail ? `?email=${encodeURIComponent(effectiveEmail)}` : "";
      const res = await fetch(`${BASE_URL}/exam/${code}${emailParam}`);
      const data = await res.json();

      if (data.serverTime) {
        const serverMs = new Date(data.serverTime).getTime();
        clockOffset.current = serverMs - Date.now();
      }

      if (!res.ok) {
        if (fatalErrorShownRef.current) return;
        fatalErrorShownRef.current = true;
        const msg = String(data.message || "Exam unavailable");

        // Break auto-launch ping-pong loop when returning to classroom after 403/termination.
        // Do NOT re-terminate the student from the entire classroom on a stale initial load 403;
        // active in-exam violations escalate termination from the exam guard itself.
        if (classroomCode && classroomRound > 0) {
          try {
            sessionStorage.setItem(`sep_cls_blocked_${classroomCode}_${classroomRound}`, "1");
          } catch {}
        }

        await Swal.fire({
          title: "Unavailable",
          text: msg,
          icon: "error",
          confirmButtonColor: "#3b82f6",
          allowOutsideClick: false,
        });
        navigate(backHomePath, { replace: true });
        return;
      }


      // Check if not started yet (Lobby flow)
      if (data.notStartedYet) {
        wasInLobbyRef.current = true;
        setExam(data);
        setLobbyActive(true);
        const startMs = new Date(data.startTime).getTime();
        const calculateTimeLeft = () => {
          const currentServerMs = Date.now() + clockOffset.current;
          const diff = startMs - currentServerMs;
          if (diff <= 0) {
            // Clock drift: server thinks it is not started yet.
            // Wait 2 seconds before retrying to prevent rapid fetching.
            return 2;
          }
          return Math.floor(diff / 1000);
        };
        setTimeLeftToStart(calculateTimeLeft());
        return;
      }

      // Check if inside Waiting Queue (staggered lobby waiting pattern)
      if (data.inWaitingLobby) {
        const remaining = Math.max(1, Number(data.waitTimeRemaining || 1));
        wasInLobbyRef.current = true;
        setExam(data);
        setLobbyActive(false);
        setStaggerTime(remaining);
        if (!initialStaggerWaitTime.current || remaining > initialStaggerWaitTime.current) {
          initialStaggerWaitTime.current = remaining;
        }
        setIsStaggerActive(true);
        return;
      }

      // Show ready popup if countdown ended or just left queue
      if (wasInLobbyRef.current || initialStaggerWaitTime.current !== null) {
        setShowReadyPopup(true);
        wasInLobbyRef.current = false;
        initialStaggerWaitTime.current = null;
      }

      setIsStaggerActive(false);
      setStaggerTime(null);
      setLobbyActive(false);
      setTimeLeftToStart(0);

      // 🔀 Group & Shuffle Questions by Section (Direct Start flow)
      const predefinedOrder = [
        "Quantitative Aptitude",
        "Logical Reasoning",
        "Verbal Ability",
        "Programming Logic / Pseudocode",
        "Data Structures",
      ];

      const grouped: { [key: string]: any[] } = {};
      data.questions.forEach((q: any) => {
        const sec = q.section || "General";
        if (!grouped[sec]) {
          grouped[sec] = [];
        }
        grouped[sec].push(q);
      });

      const sectionNames = Object.keys(grouped).sort((a, b) => {
        const idxA = predefinedOrder.findIndex((p) =>
          a.toLowerCase().includes(p.toLowerCase()),
        );
        const idxB = predefinedOrder.findIndex((p) =>
          b.toLowerCase().includes(p.toLowerCase()),
        );
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      });

      const hasServerSeatOrder =
        Array.isArray(data.seatInfo?.questionOrder) && data.seatInfo.questionOrder.length > 0;
      if (data.seatInfo?.assignedSet) {
        setAssignedSet((prev) => prev || data.seatInfo.assignedSet);
      }

      const finalSections = sectionNames.map((name) => {
        const baseList = hasServerSeatOrder ? [...grouped[name]] : shuffleArray(grouped[name]);
        const shuffledSectionQuestions = baseList.map(
          (q: any) => {
            const optionsArray = q.options ? Object.entries(q.options)
              .filter(([_, val]: any) => val !== undefined && val !== null && val.toString().trim() !== "")
              .map(([key, value]) => ({
                key,
                value,
              })) : [];
            const shuffledOptions = optionsArray.length > 0 ? shuffleArray(optionsArray) : [];
            return { ...q, shuffledOptions };
          },
        );
        return {
          name,
          questions: shuffledSectionQuestions,
        };
      });

      setSections(finalSections);

      const allQuestions = finalSections.flatMap((s) => s.questions);
      setExam({
        ...data,
        questions: allQuestions,
      });

      const cacheKey = `answers_${data.examCode}_${parsedUser.email}`;
      const cached = localStorage.getItem(cacheKey);

      if (cached) {
        try {
          setAnswers(JSON.parse(cached));
        } catch {
          const initialAnswers = allQuestions.map((q: any) => ({
            questionId: q._id,
            selectedOption: null,
          }));
          setAnswers(initialAnswers);
        }
      } else {
        const initialAnswers = allQuestions.map((q: any) => ({
          questionId: q._id,
          selectedOption: null,
        }));
        setAnswers(initialAnswers);
      }
    } catch (err) {
      Swal.fire({
        title: "Server Error",
        text: "Server error occurred while loading this exam drive.",
        icon: "error",
        confirmButtonColor: "#3b82f6"
      });
      navigate(backHomePath);
    } finally {
      setLoading(false);
    }
  }, [code, navigate, classroomCode, classroomRound, backHomePath]);

  useEffect(() => {
    if (code) {
      fetchExam();
    }
  }, [code, fetchExam]);

  // Entire Screen sharing request handler (reuses active Classroom stream when inside a classroom session)
  const handleShareScreen = async () => {
    setScreenStatus('scanning');
    setIsRequestingScreenShare(true);
    if (classroomCode && classroomProctor) {
      const ok = await classroomProctor.requestClassroomScreenShare();
      setIsRequestingScreenShare(false);
      if (ok && classroomProctor.screenStream) {
        setScreenStream(classroomProctor.screenStream);
        setScreenShared(true);
        setScreenStatus('success');
        return;
      }
      setScreenShared(false);
      setScreenStatus('failed');
      return;
    }
    const { stream: displayStream, error } = await requestEntireScreenStream(() => {
      setScreenStream(null);
      setScreenShared(false);
      setScreenStatus('failed');
    });
    setIsRequestingScreenShare(false);

    if (error || !displayStream) {
      setScreenShared(false);
      setScreenStatus('failed');
      Swal.fire({
        title: "Entire Screen Share Required",
        text: error || "You must share your entire screen (not a tab or window) to proceed.",
        icon: "warning",
        confirmButtonColor: "#3b82f6"
      });
      return;
    }

    setScreenStream(displayStream);
    setScreenShared(true);
    setScreenStatus('success');
  };

  // Face recognition lobby states
  const [faceRecognized, setFaceRecognized] = useState(false);
  const [faceVerificationStatus, setFaceVerificationStatus] = useState<'idle' | 'scanning' | 'success' | 'failed'>('idle');
  const [showFaceErrorPopup, setShowFaceErrorPopup] = useState(false);
  const [scanTrigger, setScanTrigger] = useState(0);

  // AI Face warning states
  const [faceWarningCount, setFaceWarningCount] = useState(0);
  const [showFaceWarningModal, setShowFaceWarningModal] = useState(false);
  const [faceWarningMessage, setFaceWarningMessage] = useState("");

  // Proctor monitoring warning states
  const [noiseWarningCount, setNoiseWarningCount] = useState(0);
  const [showNoiseWarningModal, setShowNoiseWarningModal] = useState(false);
  const [noiseWarningMessage, setNoiseWarningMessage] = useState("");
  const [internetIssueCount, setInternetIssueCount] = useState(0);
  const [screenShareViolationCount, setScreenShareViolationCount] = useState(0);
  const isSubmittingOrCompleted = useRef(false);


  // Listen to network status change events
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      if (started && !submitted && exam?.aiProctorActive && exam?.trackInternetIssues) {
        setInternetIssueCount((prev) => prev + 1);
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [started, submitted, exam]);

  // Countdown timer loop
  useEffect(() => {
    if (!lobbyActive || timeLeftToStart === null || !exam?.startTime) return;

    if (timeLeftToStart <= 0) {
      setLobbyActive(false);
      fetchExam(); // Fetch the full questions automatically once lobby ends!
      return;
    }

    const timerId = setTimeout(() => {
      const startMs = new Date(exam.startTime).getTime();
      const currentServerMs = Date.now() + clockOffset.current;
      const diff = startMs - currentServerMs;
      setTimeLeftToStart(diff > 0 ? Math.floor(diff / 1000) : 0);
    }, 1000);

    return () => clearTimeout(timerId);
  }, [lobbyActive, timeLeftToStart, exam?.startTime, fetchExam]);

  // Stagger countdown timer loop
  useEffect(() => {
    if (!isStaggerActive || staggerTime === null) return;

    if (staggerTime <= 0) {
      setIsStaggerActive(false);
      fetchExam(); // Fetch the full questions automatically once stagger queue ends!
      return;
    }

    const timerId = setTimeout(() => {
      setStaggerTime(prev => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearTimeout(timerId);
  }, [isStaggerActive, staggerTime, fetchExam]);

  const formatTimeLeft = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Start media streams when lobby is active
  useEffect(() => {
    if (started || submitted || !exam) return;

    const needsCam = !!(exam.cameraMonitor || (exam.aiProctorActive && exam.cameraMonitor));
    const needsMic = !!(exam.aiProctorActive && exam.micMonitor);

    if (needsCam || needsMic) {
      navigator.mediaDevices.getUserMedia({
        video: needsCam ? { width: 320, height: 240 } : false,
        audio: needsMic || needsCam
      })
        .then((s) => {
          setStream(s);
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch((err) => {
          console.error("Camera/Mic access denied:", err);
          Swal.fire({
            title: "Hardware Access Required",
            text: `This exam requires ${needsCam ? "Camera" : ""} ${needsCam && needsMic ? "and" : ""} ${needsMic ? "Microphone" : ""} permissions. Please grant access in your browser settings.`,
            icon: "warning",
            confirmButtonColor: "#3b82f6"
          });
        });
    }
  }, [exam, started, submitted]);

  // Bind camera stream to video element when available
  useEffect(() => {
    if (videoRef.current && stream) {
      if (videoRef.current.srcObject !== stream) {
        videoRef.current.srcObject = stream;
      }
    }
  }, [stream, started]);

  // Hydrate shared camera & screen stream continuously from ClassroomProctorContext
  useEffect(() => {
    if (!isClassroomManaged || !classroomProctor) return;
    if (classroomProctor.screenStream && !screenStream) {
      setScreenStream(classroomProctor.screenStream);
      setScreenShared(true);
      setScreenStatus('success');
    } else if (!classroomProctor.screenStream && screenStream) {
      setScreenStream(null);
      setScreenShared(false);
      setScreenStatus('failed');
    }
    if (classroomProctor.cameraStream && !stream) {
      setStream(classroomProctor.cameraStream);
    }
  }, [isClassroomManaged, classroomProctor, classroomProctor?.screenStream, classroomProctor?.cameraStream, screenStream, stream]);

  // Stop camera stream when submitted (skip if managed by ClassroomProctorContext)
  useEffect(() => {
    if (!isClassroomManaged && submitted && stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  }, [isClassroomManaged, submitted, stream]);

  // Stop screen capture stream when submitted or component unmounts (skip if managed by ClassroomProctorContext)
  useEffect(() => {
    return () => {
      if (!isClassroomManaged && screenStream) {
        screenStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [isClassroomManaged, screenStream]);

  useEffect(() => {
    if (!isClassroomManaged && (submitted || isTerminatedByAdmin || Boolean(securityTerminationReason)) && screenStream) {
      screenStream.getTracks().forEach(track => track.stop());
      setScreenStream(null);
      setScreenShared(false);
    }
  }, [isClassroomManaged, submitted, isTerminatedByAdmin, securityTerminationReason, screenStream]);

  // ==========================================
  // 🔊 Web Audio API Microphone Noise Analyser
  // ==========================================
  useEffect(() => {
    const runMicAnalysis = !!(exam?.aiProctorActive && exam?.micMonitor && started && !submitted && stream);
    if (!runMicAnalysis) return;

    let audioContext: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let animationFrameId: number;
    let noiseSpikeDuration = 0; // tracks continuous sound in ms

    try {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const checkAudioLevel = () => {
        if (!analyser) return;
        analyser.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const average = sum / bufferLength;
        const normalizedVal = average / 255;

        // Decibel spikes detection (continuous noise threshold: > 0.15 for 2s)
        if (normalizedVal > 0.15) {
          noiseSpikeDuration += 100;
          if (noiseSpikeDuration >= 2000) {
            noiseSpikeDuration = 0; // reset
            setNoiseWarningCount((prev) => {
              const next = prev + 1;
              setNoiseWarningMessage(`Ambient noise detected! (Warning ${next})`);
              return next;
            });
          }
        } else {
          noiseSpikeDuration = Math.max(0, noiseSpikeDuration - 100);
        }

        setTimeout(() => {
          animationFrameId = requestAnimationFrame(checkAudioLevel);
        }, 100);
      };

      checkAudioLevel();
    } catch (err) {
      console.error("Failed to start Audio Analyser:", err);
    }

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (source) source.disconnect();
      if (audioContext && audioContext.state !== "closed") audioContext.close();
    };
  }, [exam?.aiProctorActive, exam?.micMonitor, started, submitted, stream]);

  // ==========================================
  // 💻 Screen Share Disconnection Warnings
  // ==========================================
  const cameraRequired = !!(exam?.cameraMonitor || (exam?.aiProctorActive && exam?.cameraMonitor));
  const prevScreenStream = useRef<any>(null);

  useEffect(() => {
    if (!started || submitted || isSubmittingOrCompleted.current || !screenShareRequired) return;
    if (prevScreenStream.current && !screenStream) {
      setScreenShareViolationCount((prev) => prev + 1);
    }
    prevScreenStream.current = screenStream;
  }, [screenStream, started, submitted, screenShareRequired]);

  // Fullscreen & tab-switch strikes (max 3, 5s return window) are enforced inside useExamSecurity.

  // Lobby face verification effect
  useEffect(() => {
    if (!started && !submitted && exam?.cameraMonitor && stream) {
      setFaceVerificationStatus('scanning');
      setFaceRecognized(false);

      let framesChecked = 0;
      let validFrames = 0;

      const interval = setInterval(() => {
        if (!videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        try {
          ctx.drawImage(video, 0, 0, 32, 32);
          const imgData = ctx.getImageData(0, 0, 32, 32);
          const pixels = imgData.data;

          let totalGray = 0;
          const grays: number[] = [];

          for (let i = 0; i < pixels.length; i += 4) {
            const gray = (pixels[i] + pixels[i+1] + pixels[i+2]) / 3;
            totalGray += gray;
            grays.push(gray);
          }

          const avgGray = totalGray / grays.length;

          let sqDiffSum = 0;
          for (const g of grays) {
            sqDiffSum += (g - avgGray) * (g - avgGray);
          }
          const variance = sqDiffSum / grays.length;

          if (avgGray > 20 && avgGray < 240 && variance > 10) {
            validFrames++;
            baselineFrame.current = new Uint8ClampedArray(pixels);
          }

          framesChecked++;
          if (framesChecked >= 10) {
            clearInterval(interval);
            if (validFrames >= 7) {
              setFaceVerificationStatus('success');
              setFaceRecognized(true);
            } else {
              setFaceVerificationStatus('failed');
              setFaceRecognized(false);
              setShowFaceErrorPopup(true);
            }
          }
        } catch (e) {
          console.error("Lobby verification error:", e);
        }
      }, 250);

      return () => clearInterval(interval);
    } else if (!started && !submitted && !exam?.cameraMonitor) {
      setFaceRecognized(true);
      setFaceVerificationStatus('success');
    }
  }, [started, submitted, exam?.cameraMonitor, stream, scanTrigger]);






  // Automatically write current answers to localStorage on change
  useEffect(() => {
    const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
    if (exam?.examCode && parsedUser?.email && answers.length > 0) {
      const cacheKey = `answers_${exam.examCode}_${parsedUser.email}`;
      localStorage.setItem(cacheKey, JSON.stringify(answers));
    }
  }, [answers, exam?.examCode]);

  // Background Sync function for offline submission
  const syncPendingSubmission = useCallback(async () => {
    const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
    if (!exam?.examCode || !parsedUser.email || offlineSyncPending || submitting || submitLock.current) return;

    const pendingKey = `pending_submission_${exam.examCode}_${parsedUser.email}`;
    const pendingData = localStorage.getItem(pendingKey);
    if (!pendingData) return;

    try {
      setOfflineSyncPending(true);
      const payload = JSON.parse(pendingData);
      
      const res = await fetch(`${BASE_URL}/exam/submit/${exam.examCode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        localStorage.removeItem(pendingKey);
        localStorage.removeItem(`answers_${exam.examCode}_${parsedUser.email}`);
        setSubmitted(true);
        setShowConfirm(false);
        document.exitFullscreen?.().catch(() => {});
      } else {
        const errData = await res.json();
        if (errData.message === "Already submitted") {
          localStorage.removeItem(pendingKey);
          localStorage.removeItem(`answers_${exam.examCode}_${parsedUser.email}`);
          setSubmitted(true);
          setShowConfirm(false);
          document.exitFullscreen?.().catch(() => {});
        }
      }
    } catch (err) {
      console.error("Background sync failed:", err);
    } finally {
      setOfflineSyncPending(false);
    }
  }, [exam?.examCode, offlineSyncPending]);

  // Sync background submission if connection is restored
  useEffect(() => {
    if (isOnline) {
      syncPendingSubmission();
    }
  }, [isOnline, syncPendingSubmission]);

  // Periodic check for pending submission when online
  useEffect(() => {
    if (!submitted) {
      const interval = setInterval(() => {
        if (navigator.onLine) {
          syncPendingSubmission();
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [submitted, syncPendingSubmission]);

  // =======================
  // 🔥 SAFE SUBMIT FUNCTION (NO CIRCULAR DEPENDENCY)
  // =======================

  const submitExam = async (
    finalTabSwitchCount: number,
    finalFaceWarningCount: number = 0,
    terminatedViolation: boolean = false,
    terminationReasonArg: string = ""
  ) => {
    if (submitting || submitLock.current || offlineSyncPending) return; // prevent double submit
    isSubmittingOrCompleted.current = true;
    submitLock.current = true;

    const resolvedTerminated = Boolean(
      isTerminatedByAdmin || terminatedViolation || securityTerminationReason || terminationReasonArg
    );
    const resolvedTerminationReason = resolvedTerminated
      ? terminationReasonArg ||
        securityTerminationReason ||
        (isTerminatedByAdmin
          ? "Your exam session has been terminated by the administrator."
          : "Terminated due to exiting fullscreen or switching tabs.")
      : "";
    if (resolvedTerminated && !isTerminatedByAdmin && resolvedTerminationReason) {
      setSecurityTerminationReason(resolvedTerminationReason);
    }

    const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
    const builtPaperSubmissions = isPaperCodeAssessment
      ? codingProblems.map((prob: any, idx: number) => ({
          questionIndex: idx,
          questionId: String(prob._id || `prob_${idx + 1}`),
          questionTitle: prob.title || `Question ${idx + 1}`,
          language: prob.language || "java",
          code: paperCodeAnswers[idx] ?? "",
        }))
      : [];
    const payload = {
      studentName: parsedUser.name || (parsedUser.email ? parsedUser.email.split("@")[0] : "Student"),
      studentEmail: parsedUser.email || "",
      studentRollNumber: parsedUser.rollNumber || "",
      answers: isPaperCodeAssessment ? [] : answers || [],
      assignedSet: isPaperCodeAssessment
        ? assignedSet || currentSetObj?.setName || "Set A"
        : exam?.seatInfo?.assignedSet || "",
      codeSubmissions: builtPaperSubmissions,
      terminated: resolvedTerminated,
      terminationReason: resolvedTerminationReason,
      tabSwitch: finalTabSwitchCount > 0 || fullScreenExitCount > 0,
      tabSwitchCount: finalTabSwitchCount,
      faceWarningCount: finalFaceWarningCount,
      noiseWarningCount: noiseWarningCount,
      internetIssueCount: internetIssueCount,
      fullScreenExitCount: fullScreenExitCount,
      screenShareViolationCount: screenShareViolationCount,
      faceTurnTerminated: false,
      terminatedByAdmin: isTerminatedByAdmin,
    };

    const pendingKey = `pending_submission_${exam.examCode}_${parsedUser.email}`;
    localStorage.setItem(pendingKey, JSON.stringify(payload));

    try {
      setSubmitting(true);

      // Stagger queue to prevent 500 simultaneous exam submissions (skip on termination)
      const staggerDelay = resolvedTerminated ? 0 : getSubmitStaggerDelay(parsedUser.email || "");
      if (staggerDelay > 0) {
        for (let s = staggerDelay; s > 0; s--) {
          setSubmitLoaderMessage(`Processing submission (${s}s remaining)...`);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
      setSubmitLoaderMessage("");

      const res = await fetch(`${BASE_URL}/exam/submit/${exam.examCode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (navigator.onLine) {
          Swal.fire({
            title: "Submission Failed",
            text: data.message || "Submission failed",
            icon: "error",
            confirmButtonColor: "#3b82f6"
          });
          setSubmitting(false);
          submitLock.current = false;
          return;
        }
      }

      // Success: Clear locally stored progress and pending submissions
      localStorage.removeItem(pendingKey);
      localStorage.removeItem(`answers_${exam.examCode}_${parsedUser.email}`);
      localStorage.removeItem(`paper_notepad_${exam.examCode}_${parsedUser.email}`);

      // Notify live classroom session so round completion updates in real time
      if (classroomCode && parsedUser?.email) {
        classroomApi
          .updateParticipantStatus(classroomCode, {
            studentEmail: parsedUser.email,
            roundStatus: resolvedTerminated ? "terminated" : "submitted",
            roundIndex: classroomRound || 0,
          })
          .catch(() => {});
      }

      setSubmitted(true);
      setShowConfirm(false);
      document.exitFullscreen?.().catch(() => {});
    } catch (error) {
      console.error("Network submission error:", error);
      if (!navigator.onLine) {
        Swal.fire({
          title: "Offline Save",
          text: "You are currently offline. Your exam progress has been safely saved locally. Keep this tab open—we will automatically synchronize your answers once your internet connection is restored.",
          icon: "info",
          confirmButtonColor: "#3b82f6"
        });
        setSubmitted(true);
        setShowConfirm(false);
        document.exitFullscreen?.().catch(() => {});
      } else {
        Swal.fire({
          title: "Server Error",
          text: "Submission failed due to a server error. We saved a local copy of your response; please retry.",
          icon: "error",
          confirmButtonColor: "#3b82f6"
        });
        submitLock.current = false;
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Security Hook variables are defined at the top of the component body to avoid temporal dead zone (TDZ) reference errors.

  // AI Face turning warning handler (No auto-disqualify, logged for analysis)
  const handleFaceWarning = useCallback(() => {
    setFaceWarningCount((prev) => {
      const nextCount = prev + 1;
      setFaceWarningMessage(`Head turn detected! (Warning ${nextCount})`);
      return nextCount;
    });
  }, []);

  const handleAdminTermination = useCallback(() => {
    if (isTerminatedByAdmin) return;
    setIsTerminatedByAdmin(true);
    submitExam(tabSwitchCount, faceWarningCount, true);
  }, [tabSwitchCount, faceWarningCount, isTerminatedByAdmin]);

  // AI Webcam face asymmetry analyzer
  const captureFrameAndAnalyze = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      ctx.drawImage(video, 0, 0, 32, 32);
      const imgData = ctx.getImageData(0, 0, 32, 32);
      const pixels = imgData.data;

      // Initialize the centered baseline on the first frame of the exam if not already captured in lobby
      if (!baselineFrame.current) {
        baselineFrame.current = new Uint8ClampedArray(pixels);
        return;
      }

      const baseline = baselineFrame.current;

      // Calculate global average intensity for current and baseline to correct for exposure/lighting shifts
      let totalCurrentGray = 0;
      let totalBaselineGray = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const currentGrayVal = (pixels[i] + pixels[i+1] + pixels[i+2]) / 3;
        const baselineGrayVal = (baseline[i] + baseline[i+1] + baseline[i+2]) / 3;
        totalCurrentGray += currentGrayVal;
        totalBaselineGray += baselineGrayVal;
      }
      const avgCurrent = totalCurrentGray / 1024;
      const avgBaseline = totalBaselineGray / 1024;
      
      // Clamp brightness correction to prevent normalising away massive shifts like camera covering
      const brightnessCorrection = Math.max(-20, Math.min(20, avgBaseline - avgCurrent));

      let totalDiff = 0;
      let baseLeftIntensity = 0;
      let baseRightIntensity = 0;
      let currLeftIntensity = 0;
      let currRightIntensity = 0;

      for (let y = 0; y < 32; y++) {
        for (let x = 0; x < 32; x++) {
          const idx = (y * 32 + x) * 4;
          const currentGrayRaw = (pixels[idx] + pixels[idx+1] + pixels[idx+2]) / 3;
          // Apply brightness correction, clamping to [0, 255]
          const currentGray = Math.max(0, Math.min(255, currentGrayRaw + brightnessCorrection));
          const baseGray = (baseline[idx] + baseline[idx+1] + baseline[idx+2]) / 3;

          const diff = Math.abs(currentGray - baseGray);
          totalDiff += diff;

          // Compute left vs right intensities to detect asymmetry shifts
          if (x < 14) {
            baseLeftIntensity += baseGray;
            currLeftIntensity += currentGray;
          } else if (x > 17) {
            baseRightIntensity += baseGray;
            currRightIntensity += currentGray;
          }
        }
      }

      const normalizedAvgDiff = totalDiff / 1024;
      const baseRatio = Math.abs(baseLeftIntensity - baseRightIntensity) / (baseLeftIntensity + baseRightIntensity + 1);
      const currRatio = Math.abs(currLeftIntensity - currRightIntensity) / (currLeftIntensity + currRightIntensity + 1);
      const asymmetryShift = Math.abs(currRatio - baseRatio);

      // Heuristics:
      // normalizedAvgDiff > 25: Face covered, moved away from baseline, or massive change
      // asymmetryShift > 0.05: Looking/turning sideways compared to baseline pose
      const isCheating = normalizedAvgDiff > 25 || asymmetryShift > 0.05;

      if (isCheating) {
        setProctorStatus('warning');
        const now = Date.now();
        if (!lastWarningTime.current || now - lastWarningTime.current > 7000) {
          lastWarningTime.current = now;
          handleFaceWarning();
        }
      } else {
        setProctorStatus('monitoring');
        // Very slowly adapt baseline to lighting changes (only when looking straight/center)
        for (let i = 0; i < pixels.length; i++) {
          baseline[i] = baseline[i] * 0.99 + pixels[i] * 0.01;
        }
      }
    } catch (e) {
      console.error("Frame analysis error:", e);
    }
  }, [handleFaceWarning]);

  // Periodic face analysis loop during active proctored exam
  useEffect(() => {
    if (!started || submitted || !cameraRequired || !stream) return;
    const interval = setInterval(() => {
      captureFrameAndAnalyze();
    }, 500);
    return () => clearInterval(interval);
  }, [started, submitted, cameraRequired, stream, captureFrameAndAnalyze]);

  // Run active candidate heartbeat loop
  // - For set-based exams (online_coding, paper_code, coding_hybrid): runs from lobby (to poll set assignment) and during exam
  // - For standard: runs after start or if waiting for set allocation
  useEffect(() => {
    if (submitted || isTerminatedByAdmin) return;
    const isSetBased =
      exam?.assessmentType === "coding_hybrid" ||
      exam?.assessmentType === "paper_code" ||
      exam?.assessmentType === "online_coding" ||
      (exam?.questionSets && exam?.questionSets.length > 0);

    if (!started && !isSetBased) return;

    const sendHeartbeat = async () => {
      try {
        const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
        if (!parsedUser.email || !exam?.examCode) return;

        const paperDraftPayload = isPaperCodeAssessment
          ? {
              assignedSet: assignedSet || currentSetObj?.setName || "Set A",
              codeSubmissions: codingProblems.map((prob: any, idx: number) => ({
                questionIndex: idx,
                questionId: String(prob._id || `prob_${idx + 1}`),
                questionTitle: prob.title || `Question ${idx + 1}`,
                language: prob.language || "java",
                code: paperCodeAnswers[idx] ?? "",
              })),
            }
          : undefined;

        const res = await fetch(`${BASE_URL}/exam/heartbeat/${exam.examCode}/${encodeURIComponent(parsedUser.email)}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: parsedUser.name,
            rollNumber: parsedUser.rollNumber || "",
            faceWarningCount,
            noiseWarningCount,
            tabSwitchCount,
            fullScreenExitCount,
            internetIssueCount,
            screenShareViolationCount,
            ...(paperDraftPayload ? { paperDrafts: paperDraftPayload } : {}),
          }),
        });
        const data = await res.json();
        if (data) {
          if (data.terminated) handleAdminTermination();
          if (data.assignedSet !== undefined && data.assignedSet !== "") setAssignedSet(data.assignedSet);
          if (data.codingPhase !== undefined) {
            setCodingPhase(data.codingPhase);
            if (data.codingPhase === "completed" && !submitted) {
              isSubmittingOrCompleted.current = true;
              setSubmitted(true);
              document.exitFullscreen?.().catch(() => {});
              Swal.fire({
                title: "Question Paper Closed",
                text: "The administrator has closed this question paper session or the exam period has ended.",
                icon: "info",
                confirmButtonColor: "#3b82f6"
              });
            }
          }
        }
      } catch (err) {
        console.error("Failed to send active status heartbeat:", err);
      }
    };

    sendHeartbeat();
    const intervalId = setInterval(sendHeartbeat, 10000);

    return () => clearInterval(intervalId);
  }, [
    submitted,
    isTerminatedByAdmin,
    started,
    exam?.examCode,
    exam?.assessmentType,
    handleAdminTermination,
    faceWarningCount,
    noiseWarningCount,
    tabSwitchCount,
    fullScreenExitCount,
    internetIssueCount,
    screenShareViolationCount,
    assignedSet,
    paperCodeAnswers,
  ]);

  const [currentCodingProblemIndex, setCurrentCodingProblemIndex] = useState(0);

  const currentSetObj = useMemo(() => {
    if (exam?.questionSets && exam.questionSets.length > 0) {
      return exam.questionSets.find((qs: any) => qs.setName === assignedSet) || exam.questionSets[0];
    }
    return null;
  }, [exam?.questionSets, assignedSet]);

  const codingProblems = useMemo(() => {
    if (!currentSetObj) return [];
    if (currentSetObj.problems && Array.isArray(currentSetObj.problems) && currentSetObj.problems.length > 0) {
      return currentSetObj.problems;
    }
    return [
      {
        title: "Problem 1",
        problemStatement: currentSetObj.problemStatement || "Write code and logic for your assigned set problem.",
        sampleInputOutput: currentSetObj.sampleInputOutput || "",
        instructions: currentSetObj.instructions || ""
      }
    ];
  }, [currentSetObj]);

  const activeCodingProblem = codingProblems[currentCodingProblemIndex] || codingProblems[0];

  const hasOnlyDummyCodingQuestion =
    Array.isArray(exam?.questions) &&
    exam.questions.length === 1 &&
    /coding question set/i.test(exam.questions[0]?.question || "");

  const isPaperCodeAssessment =
    exam?.assessmentType === "coding_hybrid" ||
    exam?.assessmentType === "paper_code" ||
    (exam?.assessmentType !== "online_coding" &&
      Array.isArray(exam?.questionSets) &&
      exam.questionSets.length > 0 &&
      (!Array.isArray(exam?.questions) ||
        exam.questions.length === 0 ||
        hasOnlyDummyCodingQuestion));

  const isLegacyDriveOnlyPaper =
    isPaperCodeAssessment &&
    Boolean(currentSetObj?.driveUrl) &&
    !(Array.isArray(currentSetObj?.problems) && currentSetObj.problems.length > 0 && currentSetObj.problems[0]?.problemStatement);

  const isNotepadCodingMode = isPaperCodeAssessment && !isLegacyDriveOnlyPaper;

  const proctorCandidateMeta = useMemo(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("user") || "{}");
      return {
        email: String(parsed?.email || "").trim().toLowerCase(),
        name: String(parsed?.name || "").trim(),
      };
    } catch {
      return { email: "", name: "" };
    }
  }, []);

  const envGuard = useExtensionAndAppGuard({
    enabled: !submitted && !isTerminatedByAdmin && !securityTerminationReason,
    blockOnExtension: true,
    blockOnSidePanel: true,
    blockOnAutomation: true,
  });

  useStudentProctorBroadcaster({
    enabled:
      !isClassroomManaged &&
      started &&
      !submitted &&
      !isTerminatedByAdmin &&
      !securityTerminationReason &&
      Boolean(screenStream),
    examType: isPaperCodeAssessment ? "notepad" : "cbt",
    examCode: exam?.examCode || code || "",
    studentEmail: proctorCandidateMeta.email,
    studentName: proctorCandidateMeta.name,
    screenStream,
    cameraStream: stream,
    acquireFallbackCamera: true,
    environmentAlerts: envGuard.threats,
  });

  const updatePaperNotepadAnswer = useCallback(
    (problemIdx: number, nextCode: string) => {
      setPaperCodeAnswers((prev) => {
        const updated = { ...prev, [problemIdx]: nextCode };
        try {
          const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
          if (exam?.examCode && parsedUser?.email) {
            localStorage.setItem(
              `paper_notepad_${exam.examCode}_${parsedUser.email}`,
              JSON.stringify(updated)
            );
          }
        } catch {}
        return updated;
      });
      setPaperSaveStamp(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    },
    [exam?.examCode]
  );

  const syncPaperDraftNow = useCallback(
    async (nextMap?: Record<number, string>) => {
      try {
        const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
        if (!parsedUser?.email || !exam?.examCode) return;
        const sourceMap = nextMap || paperCodeAnswers;
        await fetch(`${BASE_URL}/exam/heartbeat/${exam.examCode}/${encodeURIComponent(parsedUser.email)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: parsedUser.name,
            rollNumber: parsedUser.rollNumber || "",
            faceWarningCount,
            noiseWarningCount,
            tabSwitchCount,
            fullScreenExitCount,
            internetIssueCount,
            screenShareViolationCount,
            paperDrafts: {
              assignedSet: assignedSet || currentSetObj?.setName || "Set A",
              codeSubmissions: codingProblems.map((prob: any, idx: number) => ({
                questionIndex: idx,
                questionId: String(prob._id || `prob_${idx + 1}`),
                questionTitle: prob.title || `Question ${idx + 1}`,
                language: prob.language || "java",
                code: sourceMap[idx] ?? "",
              })),
            },
          }),
        });
      } catch {}
    },
    [
      assignedSet,
      codingProblems,
      currentSetObj?.setName,
      exam?.examCode,
      faceWarningCount,
      fullScreenExitCount,
      internetIssueCount,
      noiseWarningCount,
      paperCodeAnswers,
      screenShareViolationCount,
      tabSwitchCount,
    ]
  );

  const duration = useMemo(() => {
    if (!isPaperCodeAssessment) return exam?.duration ?? 0;
    if (exam?.duration && Number(exam.duration) > 0) return Number(exam.duration);
    if (exam?.endTime) {
      const diffMs = new Date(exam.endTime).getTime() - (Date.now() + clockOffset.current);
      if (diffMs > 0) return Math.max(1, Math.ceil(diffMs / 60000));
    }
    return 0;
  }, [isPaperCodeAssessment, exam?.duration, exam?.endTime]);

  // =======================
  // 🕒 TIMER HOOK
  // =======================

  const timer = useExamTimer(duration, () => submitExam(tabSwitchCount, faceWarningCount, false));

  // Enforce exact server-synced endTime closure for Paper Code exams (skip for Admin QA testers)
  useEffect(() => {
    if (isQaAdmin || !isPaperCodeAssessment || !started || submitted || !exam?.endTime) return;
    const endMs = new Date(exam.endTime).getTime();
    if (Number.isNaN(endMs)) return;

    const interval = setInterval(() => {
      const nowServerMs = Date.now() + clockOffset.current;
      if (nowServerMs >= endMs) {
        clearInterval(interval);
        submitExam(tabSwitchCount, faceWarningCount, false);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [isPaperCodeAssessment, started, submitted, exam?.endTime, tabSwitchCount, faceWarningCount]);

  // =======================
  // 🖱 NORMAL SUBMIT BUTTON
  // =======================

  const handleSubmit = () => {
    submitExam(tabSwitchCount, faceWarningCount, false);
  };

  const handleStart = async () => {
    if (timeLeftToStart !== null && timeLeftToStart > 0) {
      Swal.fire({
        title: "Lobby Active",
        text: "Please wait for the lobby timer to finish.",
        icon: "info",
        confirmButtonColor: "#3b82f6"
      });
      return;
    }

    if (exam?.cameraMonitor && !stream) {
      Swal.fire({
        title: "Camera Permission Required",
        text: "Camera stream is required for this assessment. Please grant camera permission in your browser settings and reload the page.",
        icon: "warning",
        confirmButtonColor: "#3b82f6"
      });
      return;
    }

    if (exam?.cameraMonitor && !faceRecognized) {
      setShowFaceErrorPopup(true);
      return;
    }

    // 🎤 Microphone permission enforcement
    if (exam?.aiProctorActive && exam?.micMonitor && !stream) {
      Swal.fire({
        title: "Microphone Permission Required",
        text: "Microphone access is required for this assessment. Please grant microphone permission in your browser settings and reload the page.",
        icon: "warning",
        confirmButtonColor: "#3b82f6"
      });
      return;
    }

    // 🖥️ Mandatory Entire Screen share enforcement for CBT & NotePad Code
    if (screenShareRequired && !screenShared) {
      Swal.fire({
        title: "Entire Screen Share Required",
        text: "You must share your entire screen before moving to the next step.",
        icon: "warning",
        confirmButtonColor: "#3b82f6"
      });
      return;
    }

    const isSetBasedExam =
      exam?.assessmentType === "coding_hybrid" ||
      exam?.assessmentType === "paper_code" ||
      exam?.assessmentType === "online_coding";

    if (sections.length > 0 || (isSetBasedExam && exam && !exam.notStartedYet && !exam.inWaitingLobby)) {
      setStarted(true);
      enterFullscreen();
      timer.start();
      return;
    }

    // Request fullscreen synchronously within the Start click gesture before awaiting API calls
    enterFullscreen();
    setLoading(true);
    try {
      const parsedStartUser = JSON.parse(localStorage.getItem("user") || "{}");
      const startEmailParam = parsedStartUser.email ? `?email=${encodeURIComponent(parsedStartUser.email)}` : "";
      const res = await fetch(`${BASE_URL}/exam/${code}${startEmailParam}`);
      const data = await res.json();

      if (data.inWaitingLobby) {
        const remaining = Math.max(1, Number(data.waitTimeRemaining || 1));
        wasInLobbyRef.current = true;
        setExam(data);
        setStaggerTime(remaining);
        initialStaggerWaitTime.current = remaining;
        setIsStaggerActive(true);
        return;
      }

      if (!res.ok || data.notStartedYet) {
        Swal.fire({
          title: "Exam Inactive",
          text: data.message || "Failed to start. Exam may not be active yet.",
          icon: "warning",
          confirmButtonColor: "#3b82f6"
        });
        return;
      }


      // 🔀 Group & Shuffle Questions by Section
      const predefinedOrder = [
        "Quantitative Aptitude",
        "Logical Reasoning",
        "Verbal Ability",
        "Programming Logic / Pseudocode",
        "Data Structures",
      ];

      const grouped: { [key: string]: any[] } = {};
      data.questions.forEach((q: any) => {
        const sec = q.section || "General";
        if (!grouped[sec]) {
          grouped[sec] = [];
        }
        grouped[sec].push(q);
      });

      const sectionNames = Object.keys(grouped).sort((a, b) => {
        const idxA = predefinedOrder.findIndex((p) =>
          a.toLowerCase().includes(p.toLowerCase()),
        );
        const idxB = predefinedOrder.findIndex((p) =>
          b.toLowerCase().includes(p.toLowerCase()),
        );
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b);
      });

      const hasServerSeatOrder =
        Array.isArray(data.seatInfo?.questionOrder) && data.seatInfo.questionOrder.length > 0;
      if (data.seatInfo?.assignedSet) {
        setAssignedSet((prev) => prev || data.seatInfo.assignedSet);
      }

      const finalSections = sectionNames.map((name) => {
        const baseList = hasServerSeatOrder ? [...grouped[name]] : shuffleArray(grouped[name]);
        const shuffledSectionQuestions = baseList.map(
          (q: any) => {
            const optionsArray = q.options ? Object.entries(q.options)
              .filter(([_, val]: any) => val !== undefined && val !== null && val.toString().trim() !== "")
              .map(([key, value]) => ({
                key,
                value,
              })) : [];
            const shuffledOptions = optionsArray.length > 0 ? shuffleArray(optionsArray) : [];
            return { ...q, shuffledOptions };
          },
        );
        return {
          name,
          questions: shuffledSectionQuestions,
        };
      });

      setSections(finalSections);

      const allQuestions = finalSections.flatMap((s) => s.questions);
      setExam({
        ...data,
        questions: allQuestions,
      });

      const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
      const cacheKey = `answers_${data.examCode}_${parsedUser.email}`;
      const cached = localStorage.getItem(cacheKey);

      if (cached) {
        try {
          setAnswers(JSON.parse(cached));
        } catch {
          const initialAnswers = allQuestions.map((q: any) => ({
            questionId: q._id,
            selectedOption: null,
            timeSpent: 0,
          }));
          setAnswers(initialAnswers);
        }
      } else {
        const initialAnswers = allQuestions.map((q: any) => ({
          questionId: q._id,
          selectedOption: null,
          timeSpent: 0,
        }));
        setAnswers(initialAnswers);
      }
      setStarted(true);
      enterFullscreen();
      timer.start();
    } catch (err) {
      Swal.fire({
        title: "Start Error",
        text: "Error starting exam drive.",
        icon: "error",
        confirmButtonColor: "#3b82f6"
      });
    } finally {
      setLoading(false);
    }
  };

  const selectOption = (questionId: string, option: string | null) => {
    setAnswers((prev) =>
      prev.map((a) => {
        if (a.questionId !== questionId) return a;
        if (option === null) return { ...a, selectedOption: null };

        // Find the question from exam to verify isMultipleCorrect
        const question = exam?.questions?.find((q: any) => q._id === questionId);
        const isMulti = question?.isMultipleCorrect || false;

        if (!isMulti) {
          return { ...a, selectedOption: option };
        }

        // Toggle selected option for checkbox style multiple correct answers
        const currentSelected = a.selectedOption
          ? a.selectedOption.split(",").map((s: string) => s.trim()).filter(Boolean)
          : [];

        let newSelected;
        if (currentSelected.includes(option)) {
          newSelected = currentSelected.filter((s: string) => s !== option);
        } else {
          newSelected = [...currentSelected, option];
        }

        newSelected.sort();
        return {
          ...a,
          selectedOption: newSelected.length > 0 ? newSelected.join(",") : null
        };
      })
    );
  };

  const updateAnswer = (questionId: string, value: string | null) => {
    setAnswers((prev) =>
      prev.map((a) => {
        if (a.questionId !== questionId) return a;
        return { ...a, selectedOption: value === "" ? null : value };
      })
    );
  };
  const currentSection = sections[currentSectionIndex];
  const currentSectionQuestions = currentSection?.questions || [];
  const currentQuestion = currentSectionQuestions[currentQuestionIndex];

  useEffect(() => {
    if (!started || submitted || !currentQuestion) return;

    const interval = setInterval(() => {
      setAnswers((prev) =>
        prev.map((a) => {
          if (a.questionId !== currentQuestion._id) return a;
          return { ...a, timeSpent: (a.timeSpent || 0) + 1 };
        })
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [started, submitted, currentQuestion?._id]);

  const totalQuestions = useMemo(() => {
    return sections.reduce((sum, sec) => sum + sec.questions.length, 0);
  }, [sections]);

  const totalMarks = useMemo(() => {
    if (!exam || !exam.questions) return 0;
    return exam.questions.reduce((sum: number, q: any) => sum + (q.marks || 1), 0);
  }, [exam]);

  const questionTypesCount = useMemo(() => {
    if (!exam || !exam.questions) return { MCQ: 0, MSQ: 0, FIB: 0, NUM: 0, DES: 0 };
    const counts = { MCQ: 0, MSQ: 0, FIB: 0, NUM: 0, DES: 0 };
    exam.questions.forEach((q: any) => {
      const type = q.questionType || (q.isMultipleCorrect ? "MSQ" : "MCQ");
      if (type in counts) {
        counts[type as keyof typeof counts]++;
      } else {
        counts.MCQ++;
      }
    });
    return counts;
  }, [exam]);

  const answeredCount = answers.filter((a) => a.selectedOption).length;

  const parsedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return { name: "Candidate", email: "candidate@secureexam.com" };
    }
  }, []);

  const isQuestionAnswered = (qId: string) => {
    const ans = answers.find((a) => a.questionId === qId);
    return ans && ans.selectedOption !== null;
  };

  if (loading) {
    return <ExamPageSkeleton />;
  }

  if (isTerminatedByAdmin || securityTerminationReason) {
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center text-white p-6 font-sans">
        <div className="absolute inset-0 bg-gradient-to-b from-blue-955/20 via-transparent to-slate-955/40 pointer-events-none" />
        
        <div className="max-w-md w-full bg-slate-900 border border-red-500/40 rounded-3xl p-8 text-center space-y-6 shadow-2xl relative z-10">
          <div className="mx-auto w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500 animate-pulse">
            <AlertTriangle className="h-8 w-8" />
          </div>

          <div className="space-y-2 text-center">
            <h2 className="text-2xl font-black tracking-tight text-white font-mono">Exam Terminated</h2>
            <p className="text-slate-300 text-xs leading-relaxed">
              {securityTerminationReason ||
                "Your exam session has been terminated by the administrator. Any responses submitted up to this point have been saved."}
            </p>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 text-sm shadow-md transition-all rounded-xl"
            onClick={() => navigate(backHomePath)}
          >
            {isQaAdmin ? "Return to Admin Panel" : "Return to Dashboard"}
          </Button>
        </div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="mx-auto mb-4 h-12 w-12 text-warning" />
          <h2 className="mb-2 text-2xl font-bold">Exam Not Found</h2>
          <Button onClick={() => navigate(backHomePath)}>Go Back</Button>
        </div>
      </div>
    );
  }

  // =======================
  // RESULT SCREEN
  // =======================
  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-full max-w-md text-center">
          <div className="mb-6 inline-flex rounded-full bg-success/10 p-4 text-success">
            <Shield className="h-10 w-10" />
          </div>
          <h1 className="mb-2 text-3xl font-bold">
            {isPaperCodeAssessment ? "NotePad Code Submitted" : "Exam Submitted"}
          </h1>
          <p className="mb-6 text-muted-foreground">{exam.title}</p>

          <div className="mb-8 rounded-xl border bg-card p-6 shadow-card">
            {isPaperCodeAssessment ? (
              <>
                <p className="text-sm text-muted-foreground">Assigned Question Set</p>
                <p className="mt-1 text-2xl font-bold text-purple-600">
                  {assignedSet || "Panel Shared"}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Your notepad code responses have been submitted safely. Your administrator will run compiler &amp; test case evaluation and release results.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Answered</p>
                <p className="mt-1 text-3xl font-bold">
                  {answeredCount}/{totalQuestions}
                </p>
              </>
            )}

            <div className="mt-4 text-sm">
              Tab Switches:{" "}
              <span className={tabSwitchCount > 0 ? "text-warning" : ""}>
                {tabSwitchCount}
              </span>
            </div>
          </div>

          <Button onClick={() => navigate(backHomePath)}>
            {backHomeLabel}
          </Button>
        </div>
      </div>
    );
  }

  if (envGuard.isBlocked && !submitted && !isTerminatedByAdmin && !securityTerminationReason) {
    return (
      <ExtensionAndAppBlockerModal
        open={true}
        threats={envGuard.threats}
        onRescan={envGuard.rescanEnvironment}
      />
    );
  }

  // =======================
  // PRE START SCREEN
  // =======================
  if (!started) {
    if (exam && exam.inWaitingLobby) {
      const waitTime = Math.max(0, staggerTime !== null ? staggerTime : (exam.waitTimeRemaining || 0));
      const totalWaitTime = Math.max(1, initialStaggerWaitTime.current || exam.waitTimeRemaining || waitTime || 1);
      const progressPercent = Math.min(100, Math.max(0, ((totalWaitTime - waitTime) / totalWaitTime) * 100));

      // SVG countdown ring
      const circleRadius = 80;
      const circleCircumference = 2 * Math.PI * circleRadius;
      const progressOffset = circleCircumference * (1 - waitTime / totalWaitTime);

      return (
        <div className="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center text-white p-6 font-sans">
          <div className="absolute inset-0 bg-gradient-to-b from-blue-900/10 via-transparent to-slate-955 pointer-events-none" />
          
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl relative z-10">
            {/* Large Circular Countdown Timer */}
            <div className="relative mx-auto flex items-center justify-center" style={{ width: 200, height: 200 }}>
              {/* Glow */}
              <div className="absolute h-40 w-40 rounded-full bg-blue-500/10 blur-3xl"></div>
              
              {/* SVG Ring */}
              <svg className="h-full w-full -rotate-90" viewBox="0 0 200 200">
                <circle
                  cx="100" cy="100" r={circleRadius}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="8"
                />
                <circle
                  cx="100" cy="100" r={circleRadius}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circleCircumference}
                  strokeDashoffset={progressOffset}
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>

              {/* Timer Number */}
              <div className="absolute flex flex-col items-center justify-center">
                <span className="text-5xl font-black text-white font-mono tabular-nums">
                  {waitTime}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-1">
                  seconds
                </span>
              </div>
            </div>

            <div className="space-y-2 text-center">
              <h2 className="text-xl font-black tracking-tight text-white font-mono uppercase">Waiting Room</h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                To manage server load, candidates are admitted in secure batches. You will be automatically admitted when your timer reaches zero.
              </p>
            </div>

            <div className="bg-slate-950/60 rounded-2xl p-4 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
                <span>Queue Status</span>
                <span className="text-emerald-400 animate-pulse font-mono font-bold">Active</span>
              </div>
              
              <div className="w-full bg-slate-850 h-2.5 rounded-full overflow-hidden border border-slate-800">
                <div 
                  className="bg-blue-500 h-full transition-all duration-1000 ease-linear"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="text-[10px] text-slate-500 font-medium">
              Please do not close or refresh this page. Your queue position is secured.
            </div>
          </div>
        </div>
      );
    }

    const isWaiting = timeLeftToStart === null || timeLeftToStart > 0;
    const hasNegativeMarking = !!(exam?.hasNegativeMarking || exam.questions?.some((q: any) => (q.negativeMarks || 0) > 0));
    const maxNegativeMark = exam?.maxNegativeMark || exam.questions?.reduce((max: number, q: any) => Math.max(max, q.negativeMarks || 0), 0) || 0;

    // Define the dynamic CTA button config
    const buttonConfig = (() => {
      if (isWaiting) {
        return {
          text: "Lobby Timer Active...",
          disabled: true,
          className: "bg-slate-200 text-slate-400 cursor-not-allowed hover:bg-slate-200",
          onClick: () => {}
        };
      }
      
      // 1. Camera stream missing
      if (cameraRequired && (!stream || stream.getVideoTracks().length === 0)) {
        return {
          text: "Awaiting Camera Access...",
          disabled: true,
          className: "bg-slate-100 text-slate-450 border border-slate-200 cursor-not-allowed hover:bg-slate-100",
          onClick: () => {}
        };
      }
      
      // 2. Identity not recognized
      if (cameraRequired && !faceRecognized) {
        return {
          text: "Awaiting Identity Recognition Check",
          disabled: true,
          className: "bg-slate-100 text-slate-450 border border-slate-200 cursor-not-allowed hover:bg-slate-100",
          onClick: () => {}
        };
      }

      // 3. Microphone stream missing
      if (exam?.aiProctorActive && exam?.micMonitor && (!stream || stream.getAudioTracks().length === 0)) {
        return {
          text: "Awaiting Microphone Access...",
          disabled: true,
          className: "bg-slate-100 text-slate-450 border border-slate-200 cursor-not-allowed hover:bg-slate-100",
          onClick: () => {}
        };
      }

      // 4. Mandatory Entire Screen share gate before moving to exam
      if (screenShareRequired && !screenShared) {
        return {
          text: "Share Entire Screen to Proceed",
          disabled: false,
          className: "bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-lg animate-pulse",
          onClick: handleShareScreen
        };
      }

      // 5. Question Set Assignment check for Set-based assessments (Online Coding, Paper Code, Coding Hybrid)
      const isSetBasedAssessment = exam?.assessmentType === "coding_hybrid" || exam?.assessmentType === "paper_code" || exam?.assessmentType === "online_coding";

      if (isSetBasedAssessment && !assignedSet) {
        return {
          text: "Waiting for Examiner to Assign Question Paper Set...",
          disabled: true,
          className: "bg-amber-100 text-amber-900 border border-amber-300 font-extrabold cursor-not-allowed animate-pulse",
          onClick: () => {}
        };
      }

      // 6. Ready to start
      return {
        text: isPaperCodeAssessment
          ? `Open Assigned Question Paper (${assignedSet})`
          : isSetBasedAssessment
          ? `Open Question Paper & Begin Coding Test (${assignedSet})`
          : "Enter Examination Fullscreen",
        disabled: false,
        className: "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-lg hover:shadow-blue-500/25 font-bold",
        onClick: handleStart
      };
    })();

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 md:p-8 font-sans text-slate-800">
        {!isOnline && (
          <div className="w-full max-w-5xl mb-4 bg-amber-600 text-white text-xs font-bold py-2.5 px-4 rounded-xl text-center flex items-center justify-center gap-2 shadow-md animate-pulse">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Internet Disconnected. Caching is active. Please check your network connection.</span>
          </div>
        )}
        {/* READY POPUP */}
        {showReadyPopup && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl w-[380px] text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center text-blue-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-lg text-slate-900">Assessment Lobby Opened</h3>
                <p className="text-xs text-slate-500">
                  The lobby countdown has ended. You can now perform identity verification and begin the test.
                </p>
              </div>
              <Button
                className="bg-blue-600 hover:bg-blue-700 text-white w-full font-semibold"
                onClick={() => setShowReadyPopup(false)}
              >
                Okay, Understood
              </Button>
            </div>
          </div>
        )}

        {/* FACE ERROR POPUP */}
        {showFaceErrorPopup && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl w-[420px] text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-600 animate-pulse">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="font-bold text-lg text-slate-900">Identity Scan Rejected</h3>
                <p className="text-xs text-slate-500 leading-relaxed text-left max-w-sm mx-auto p-3 bg-slate-50 rounded-xl border border-slate-200/50">
                  We could not verify your candidate profile. Please perform these quick checks:
                  <span className="block mt-1 text-[11px] space-y-1 text-slate-500 font-medium">
                    • Ensure your face is centered inside the camera scanner frame.
                    <br />
                    • Ensure your room has sufficient lighting (no bright backlight).
                    <br />
                    • Do not cover your webcam or wear accessories (sunglasses, hat).
                  </span>
                </p>
              </div>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1 text-xs"
                  onClick={() => navigate(backHomePath)}
                >
                  {isQaAdmin ? "Back to Admin" : "Exit Portal"}
                </Button>
                <Button
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                  onClick={() => {
                    setScanTrigger(prev => prev + 1);
                    setFaceVerificationStatus('scanning');
                    setFaceRecognized(false);
                    setShowFaceErrorPopup(false);
                  }}
                >
                  <RefreshCw className="mr-1 h-3.5 w-3.5" /> Retry Scan
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="w-full max-w-5xl bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-2xl grid lg:grid-cols-12 items-stretch">
          
          {/* Left Column: Security & Guidelines */}
          <div className="lg:col-span-5 bg-slate-950 text-white p-6 md:p-8 flex flex-col justify-between space-y-6 relative">
            <div className="absolute inset-0 bg-gradient-to-b from-blue-950/20 via-transparent to-slate-950/40 pointer-events-none" />
            
            <div className="relative z-10 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 border border-blue-500/20 px-3.5 py-1 text-xs text-blue-400 font-semibold uppercase tracking-wider">
                <Shield className="h-3.5 w-3.5" />
                Assessment Security
              </div>
              <h2 className="text-xl font-bold tracking-tight">Lockdown Mode</h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                This environment enforces academic integrity. Exiting fullscreen or navigating away will flag security violations.
              </p>
            </div>

            {/* Live Proctoring Preview */}
            <div className="relative z-10 w-full aspect-video rounded-xl bg-slate-900 border border-slate-800 overflow-hidden shadow-2xl flex flex-col items-center justify-center max-w-sm mx-auto">
              {cameraRequired && stream ? (
                <>
                  <video
                    ref={setVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {/* Status Overlay Badges */}
                  <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-1.5 z-20">
                    <span className="bg-slate-900/80 backdrop-blur-sm border border-slate-700/50 px-2 py-0.5 rounded text-[9px] font-bold text-emerald-400 flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                      Cam Live
                    </span>
                    {exam?.aiProctorActive && exam?.micMonitor && stream.getAudioTracks().length > 0 && (
                      <span className="bg-slate-900/80 backdrop-blur-sm border border-slate-700/50 px-2 py-0.5 rounded text-[9px] font-bold text-emerald-400 flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Mic Active
                      </span>
                    )}
                    {screenShareRequired && screenShared && (
                      <span className="bg-slate-900/80 backdrop-blur-sm border border-slate-700/50 px-2 py-0.5 rounded text-[9px] font-bold text-emerald-400 flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Screen Shared
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-6 space-y-3 text-center w-full h-full">
                  <Shield className="h-12 w-12 text-blue-500 animate-pulse" />
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold text-slate-350 uppercase tracking-widest">Active Channels Monitor</div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1.5">
                      {exam?.aiProctorActive && exam?.micMonitor && (
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${stream && stream.getAudioTracks().length > 0 ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/30" : "bg-red-950/40 text-red-400 border-red-800/30"}`}>
                          Mic: {stream && stream.getAudioTracks().length > 0 ? "Active" : "Awaiting"}
                        </span>
                      )}
                      {screenShareRequired && (
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${screenShared ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/30" : "bg-amber-955/40 text-amber-400 border-amber-800/30"}`}>
                          Screen: {screenShared ? "Shared" : "Awaiting"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Checklist items */}
            <div className="relative z-10 space-y-2 pt-2 border-t border-slate-900 w-full">
              <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                <span className="text-slate-400 flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-400" />
                  Fullscreen Lockout
                </span>
                <span className="text-slate-200 font-semibold">Active</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                <span className="text-slate-400 flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-400" />
                  Security Lockouts
                </span>
                <span className="text-slate-200 font-semibold">Enabled</span>
              </div>
              <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                <span className="text-slate-400 flex items-center gap-2">
                  <Check className={`h-4 w-4 ${isOnline ? "text-emerald-400" : "text-red-500"}`} />
                  Network Connection
                </span>
                <span className={`font-semibold ${isOnline ? "text-emerald-400" : "text-red-500"}`}>{isOnline ? "Online" : "Offline"}</span>
              </div>

              {/* Dynamic Permissions Checklist */}
              {exam.seatInfo?.seatLabel && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                  <span className="text-slate-450 flex items-center gap-2">
                    <Check className="h-4 w-4 text-indigo-400" />
                    Allocated Classroom Seat &amp; Set
                  </span>
                  <span className="font-mono font-bold text-indigo-300">
                    {exam.seatInfo.roomName} • {exam.seatInfo.seatLabel}
                    {exam.seatInfo.assignedSet ? ` • ${exam.seatInfo.assignedSet}` : ""}
                  </span>
                </div>
              )}
              {cameraRequired && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                  <span className="text-slate-450 flex items-center gap-2">
                    <Check className={`h-4 w-4 ${stream && stream.getVideoTracks().length > 0 ? "text-emerald-400" : "text-red-500"}`} />
                    Webcam Permission
                  </span>
                  <span className={`font-semibold ${stream && stream.getVideoTracks().length > 0 ? "text-emerald-400" : "text-red-500"}`}>
                    {stream && stream.getVideoTracks().length > 0 ? "Granted" : "Required"}
                  </span>
                </div>
              )}
              {cameraRequired && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                  <span className="text-slate-450 flex items-center gap-2">
                    <Check className={`h-4 w-4 ${faceRecognized ? "text-emerald-400" : "text-amber-500"}`} />
                    Identity Verification
                  </span>
                  <span className={`font-semibold ${faceRecognized ? "text-emerald-400" : "text-amber-500"}`}>
                    {faceRecognized ? "Verified" : faceVerificationStatus === 'scanning' ? "Scanning..." : "Pending"}
                  </span>
                </div>
              )}
              {exam.aiProctorActive && exam.micMonitor && (
                <div className="flex items-center justify-between text-xs py-1 border-b border-slate-900/50">
                  <span className="text-slate-455 flex items-center gap-2">
                    <Check className={`h-4 w-4 ${stream && stream.getAudioTracks().length > 0 ? "text-emerald-400" : "text-red-500"}`} />
                    Microphone Input
                  </span>
                  <span className={`font-semibold ${stream && stream.getAudioTracks().length > 0 ? "text-emerald-400" : "text-red-500"}`}>
                    {stream && stream.getAudioTracks().length > 0 ? "Active" : "Required"}
                  </span>
                </div>
              )}
              {screenShareRequired && (
                <div className="flex items-center justify-between text-xs py-1">
                  <span className="text-slate-455 flex items-center gap-2">
                    <Check className={`h-4 w-4 ${screenShared ? "text-emerald-400" : "text-amber-500"}`} />
                    Screen Share Access
                  </span>
                  <span className={`font-semibold ${screenShared ? "text-emerald-400" : "text-amber-500"}`}>
                    {screenShared ? "Shared Entirely" : "Required"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Guidelines & Flow & CTA */}
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between space-y-6 bg-white">
            
            {/* Header Details */}
            <div className="space-y-1.5 text-left">
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">{exam.title}</h1>
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="secondary" className="bg-slate-100 text-slate-600 border border-slate-200/60 font-mono text-[10px] uppercase font-bold py-0.5 px-2.5">
                  Code: {exam.examCode}
                </Badge>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 animate-pulse text-blue-600" />{" "}
                  {isPaperCodeAssessment
                    ? duration > 0
                      ? `${duration} Minutes`
                      : "Timer & Admin Controlled"
                    : `${exam.duration} Minutes`}
                </span>
                {exam.startTime && (
                  <span className="text-xs text-slate-400 font-medium">
                    • Start: {new Date(exam.startTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                )}
                {exam.endTime && (
                  <span className="text-xs text-slate-400 font-medium">
                    • End: {new Date(exam.endTime).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                )}
              </div>
            </div>

            {/* Active Timers Status Strip */}
            {isWaiting ? (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-5 rounded-xl text-left space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-700">
                  <Clock className="h-4 w-4 text-amber-600 animate-pulse flex-shrink-0" />
                  Exam Lobby — Waiting for Start Window
                </div>
                <div className="flex items-center justify-center gap-3 py-2">
                  {(() => {
                    const t = timeLeftToStart || 0;
                    const hrs = Math.floor(t / 3600);
                    const mins = Math.floor((t % 3600) / 60);
                    const secs = t % 60;
                    return (
                      <>
                        {hrs > 0 && (
                          <div className="flex flex-col items-center">
                            <span className="text-3xl font-black font-mono text-amber-900 tabular-nums bg-white border border-amber-200 rounded-lg px-3 py-1.5 shadow-sm">{hrs.toString().padStart(2, "0")}</span>
                            <span className="text-[9px] text-amber-600 font-bold mt-1 uppercase">Hours</span>
                          </div>
                        )}
                        {hrs > 0 && <span className="text-2xl font-black text-amber-400 -mt-4">:</span>}
                        <div className="flex flex-col items-center">
                          <span className="text-3xl font-black font-mono text-amber-900 tabular-nums bg-white border border-amber-200 rounded-lg px-3 py-1.5 shadow-sm">{mins.toString().padStart(2, "0")}</span>
                          <span className="text-[9px] text-amber-600 font-bold mt-1 uppercase">Minutes</span>
                        </div>
                        <span className="text-2xl font-black text-amber-400 -mt-4 animate-pulse">:</span>
                        <div className="flex flex-col items-center">
                          <span className="text-3xl font-black font-mono text-amber-900 tabular-nums bg-white border border-amber-200 rounded-lg px-3 py-1.5 shadow-sm">{secs.toString().padStart(2, "0")}</span>
                          <span className="text-[9px] text-amber-600 font-bold mt-1 uppercase">Seconds</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
                <p className="text-[11px] text-amber-600 text-center font-medium">
                  The exam will begin automatically when the timer reaches zero. Please stay on this page.
                </p>
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 p-3.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-left">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
                <span>Assessment drive is live. Verify identity to unlock the start button.</span>
              </div>
            )}

            {/* Instructions Cards */}
            <div className="space-y-4 text-left">
              <h3 className="font-bold text-slate-900 text-sm">Rules &amp; Pacing Guidelines</h3>
              <div className="grid gap-3 text-xs">

                {isPaperCodeAssessment ? (
                  <>
                    <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-xl space-y-1">
                      <div className="font-bold text-purple-900 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-purple-600" />
                        Set-Allocated Coding Notepad Mode ({exam.questionSets?.length || 1} Sets)
                      </div>
                      <p className="text-purple-800 leading-relaxed text-[11px]">
                        Your assigned question set ({assignedSet ? <strong>{assignedSet}</strong> : "awaiting examiner lobby allocation"}) will open with questions on the left half and a code notepad on the right half. No live compiler runs during the exam — click <strong>Save &amp; Next</strong> to advance through questions (you can also use <strong>Previous Question</strong> to revisit and edit earlier answers before submitting).
                      </p>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-blue-600" />
                        Auto-Save, Submission &amp; Post-Exam Compiler Evaluation
                      </div>
                      <p className="text-slate-500 leading-relaxed text-[11px]">
                        Each question answer is saved when moving between questions and auto-submitted if the timer ends or the admin closes the drive. Your administrator evaluates all submitted code through the backend compiler later.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Dynamic Structure Card */}
                    <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 text-blue-600" />
                        Question Paper Structure
                      </div>
                      <p className="text-slate-500 leading-relaxed text-[11px]">
                        This test contains <strong>{exam.questions?.length || 0} questions</strong> across <strong>{sections.length} sections</strong>, with a total weight of <strong>{totalMarks} marks</strong>:
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {questionTypesCount.MCQ > 0 && <span className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold text-slate-650">{questionTypesCount.MCQ} Single Option (MCQ)</span>}
                        {questionTypesCount.MSQ > 0 && <span className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold text-slate-650">{questionTypesCount.MSQ} Multi-Correct (MSQ)</span>}
                        {questionTypesCount.FIB > 0 && <span className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold text-slate-650">{questionTypesCount.FIB} Blanks (FIB)</span>}
                        {questionTypesCount.NUM > 0 && <span className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold text-slate-650">{questionTypesCount.NUM} Numerical</span>}
                        {questionTypesCount.DES > 0 && <span className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[10px] font-bold text-slate-650">{questionTypesCount.DES} Descriptive</span>}
                      </div>
                    </div>
                  </>
                )}

                <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1.5">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-blue-600" />
                    Active Proctoring Enforcements
                  </div>
                  <ul className="list-disc list-inside text-slate-500 leading-relaxed text-[11px] space-y-0.5 pl-0.5">
                    {cameraRequired && <li>Camera connection is mandated (verification scanning & head-tracking).</li>}
                    {screenShareRequired && <li>Display presentation sharing is mandated throughout.</li>}
                    {exam.micMonitor && <li>Microphone capture is mandated (ambient noise analysis).</li>}
                    {exam.trackTabSwitches !== false && <li>Tab switching logs warnings (exceeding flags auto-submits).</li>}
                    {exam.trackFullScreenExit !== false && <li>Do not exit fullscreen. Exits trigger lockout blocks.</li>}
                  </ul>
                </div>

                {!isPaperCodeAssessment && hasNegativeMarking && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-1">
                    <div className="font-bold text-red-800 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-red-650" />
                      Negative Marking Active
                    </div>
                    <p className="text-red-700 leading-relaxed text-[11px]">
                      This assessment contains negative marking (up to -{maxNegativeMark} per question). Choosing incorrect options will deduct marks, while leaving them unanswered awards 0 marks. Select carefully.
                    </p>
                  </div>
                )}

                {!isPaperCodeAssessment && (
                  <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-xl space-y-1">
                    <div className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-blue-600" />
                      Forward-Only Sequential Navigation
                    </div>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      You can only progress forward. Backward navigation to previous questions is disabled. Once a section is submitted, it is locked.
                    </p>
                  </div>
                )}

              </div>

              {/* Section Sequence Flowchart */}
              {!isPaperCodeAssessment && sections && sections.length > 0 && (
                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest block text-left">Drive Section Roadmap</span>
                  <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 p-2.5 border border-slate-200/60 rounded-xl text-[10px] font-bold text-slate-500 justify-start">
                    {sections.map((sec: any, idx: number) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />}
                        <span className="bg-blue-600 text-white px-2.5 py-0.5 rounded-lg shadow-sm">
                          {sec.name} ({sec.questions.length}Q)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Start CTA Button */}
            <Button
              size="lg"
              className={`w-full font-bold h-12 text-sm shadow-md transition-all rounded-xl ${buttonConfig.className}`}
              onClick={buttonConfig.onClick}
              disabled={buttonConfig.disabled}
            >
              <Maximize className="mr-2 h-4 w-4" />
              {buttonConfig.text}
            </Button>

          </div>

        </div>
        {/* HIDDEN PROCTOR CANVAS FOR LOBBY SCANNING */}
        <canvas ref={canvasRef} width={32} height={32} className="hidden" />
      </div>
    );
  }

 

  // =======================
  // NETWORK CONNECTION DISCONNECTED BLOCKER
  // =======================
  if (started && !submitted && exam?.aiProctorActive && exam?.trackInternetIssues && !isOnline) {
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center text-white p-6 font-sans">
        <div className="absolute inset-0 bg-gradient-to-b from-blue-955/20 via-transparent to-slate-955/40 pointer-events-none" />
        
        <div className="max-w-md w-full bg-slate-900 border border-slate-805 rounded-3xl p-8 text-center space-y-6 shadow-2xl relative z-10">
          <div className="mx-auto w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-550 animate-pulse">
            <WifiOff className="h-8 w-8" />
          </div>

          <div className="space-y-2 text-center">
            <h2 className="text-2xl font-black tracking-tight text-white">Internet Disconnected</h2>
            <p className="text-slate-400 text-xs leading-relaxed">
              Your network connection was lost. The examination environment has been paused. Please restore internet connectivity to resume your test.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // =======================
  // SCREEN SHARING DISCONNECTED BLOCKER
  // =======================
  if (started && !submitted && screenShareRequired && !screenStream) {
    return (
      <div className="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center text-white p-6 font-sans">
        <div className="absolute inset-0 bg-gradient-to-b from-blue-955/20 via-transparent to-slate-955/40 pointer-events-none" />
        
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-6 shadow-2xl relative z-10">
          <div className="mx-auto w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-505 flex-shrink-0 animate-pulse">
            <AlertTriangle className="h-8 w-8" />
          </div>

          <div className="space-y-2 text-center">
            <h2 className="text-2xl font-black tracking-tight text-white">Screen Sharing Stopped</h2>
            <p className="text-slate-400 text-xs leading-relaxed">
              To ensure assessment integrity, you must share your entire screen. The exam is paused until screen sharing is re-enabled.
            </p>
          </div>

          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold h-12 text-sm shadow-md transition-all rounded-xl flex items-center justify-center gap-2"
            onClick={handleShareScreen}
          >
            <Maximize className="h-4 w-4" /> Share Entire Screen
          </Button>
        </div>
      </div>
    );
  }

  // =======================
  // FULLSCREEN & 5-SECOND RETURN GRACE BLOCKER
  // =======================
  if (started && !submitted && ((fullscreenRequired && !isFullscreen) || showWarning)) {
    return (
      <ProctorReturnBlockerModal
        open={true}
        title={showWarning ? warningTitle : "Fullscreen Mode Required"}
        reason={
          showWarning
            ? warningMessage
            : "To ensure assessment integrity, you must remain in Fullscreen Mode throughout CBT & NotePad Code assessments."
        }
        strikesUsed={totalStrikes}
        maxStrikes={maxStrikes}
        countdownSeconds={countdownSeconds}
        requireFullscreen={fullscreenRequired && !isFullscreen}
        actionLabel={
          countdownSeconds !== null
            ? undefined
            : needsFullscreenReturn || (fullscreenRequired && !isFullscreen)
              ? "Re-enter Fullscreen Mode"
              : "Return to Exam"
        }
        onAction={showWarning ? dismissWarning : enterFullscreen}
      />
    );
  }

  // =======================
  // ACTIVE EXAM
  // =======================
  return (
    <div className={exam?.assessmentType === "online_coding" ? "h-screen max-h-screen overflow-hidden flex flex-col bg-[#1e1e1e] relative font-roboto select-none" : "min-h-screen bg-[#f3f4f6] relative font-roboto select-none"}>
      {/* OFFLINE STATUS BANNER */}
      {!isOnline && (
        <div className="sticky top-0 z-[100] bg-amber-600 text-white text-xs font-bold py-2.5 px-4 text-center flex items-center justify-center gap-2 shadow-md animate-pulse">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Internet Disconnected. All progress is cached locally. Synced automatically once connection is restored. Do not close this browser tab.</span>
        </div>
      )}
      {/* STRUCTURED WATERMARK */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
        <div className="text-center opacity-[0.03] rotate-[-25deg]">
          <h1 className="text-[110px] font-extrabold tracking-widest text-gray-800 leading-none">
            SECURE EXAM PRO
          </h1>
          <p className="text-2xl font-semibold tracking-[0.4em] text-gray-800 mt-4">
            UNDER SR ECOSYSTEM
          </p>
          <p className="text-lg tracking-wide text-gray-800 mt-2">
            Developed by Saran Velmurugan
          </p>
        </div>
      </div>

      {/* LOADER */}
      {submitting && (
        <div className="fixed inset-0 z-[9999] bg-white/80 backdrop-blur flex items-center justify-center">
          <Loader message={submitLoaderMessage} />
        </div>
      )}

      {/* NON-FULLSCREEN SECURITY WARNING MODAL FALLBACK */}





      {/* CONFIRM SUBMIT */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-white p-6 rounded-md shadow-lg w-[400px] text-center font-roboto">
            <h3 className="mb-3 font-bold text-lg text-gray-800">Submit Examination?</h3>
            <p className="mb-4 text-sm text-gray-600">
              {isNotepadCodingMode
                ? `Saved Notepad Answers: ${
                    codingProblems.filter((_p: any, idx: number) => String(paperCodeAnswers[idx] || "").trim().length > 0).length
                  }/${codingProblems.length} (${assignedSet || currentSetObj?.setName || "Assigned Set"})`
                : `Answered: ${answeredCount}/${totalQuestions}`}
            </p>
            <div className="flex gap-3 justify-center">
              <Button variant="outline" onClick={() => setShowConfirm(false)}>
                Cancel
              </Button>
              <Button
                className="bg-red-600 hover:bg-red-700 text-white font-semibold"
                onClick={handleSubmit}
              >
                Final Submit
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM NEXT SECTION */}
      {showNextSectionConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-white p-6 rounded-md shadow-lg w-[400px] text-center font-roboto">
            <h3 className="mb-3 font-bold text-lg text-gray-800">Proceed to Next Section?</h3>
            <p className="mb-4 text-sm text-gray-600">
              You are about to move to the next section: <span className="font-semibold">{sections[currentSectionIndex + 1]?.name}</span>.
              <br /><br />
              <strong className="text-red-500 font-bold">Warning:</strong> You will NOT be able to return to the current section (<span className="font-semibold">{currentSection?.name}</span>) once you proceed.
            </p>
            <div className="flex gap-3 justify-center">
              <Button variant="outline" onClick={() => setShowNextSectionConfirm(false)}>
                Cancel
              </Button>
              <Button
                className="bg-green-600 hover:bg-green-700 text-white font-semibold"
                onClick={() => {
                  setCurrentSectionIndex((prev) => prev + 1);
                  setCurrentQuestionIndex(0);
                  setShowNextSectionConfirm(false);
                }}
              >
                Yes, Proceed
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER */}
      <header className={`sticky top-0 z-40 border-b shadow-md font-roboto ${exam?.assessmentType === "online_coding" ? "bg-[#1a1a2e] text-white" : "bg-[#0b3d91] text-white"}`}>
        <div className={`px-6 py-2.5 flex justify-between items-center ${exam?.assessmentType === "online_coding" ? "" : "max-w-7xl mx-auto py-3.5"}`}>
          {/* LEFT */}
          <div className="flex items-center gap-3">
            {exam?.assessmentType === "online_coding" && (
              <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center mr-1">
                <span className="text-white text-sm font-black">{"</>"}</span>
              </div>
            )}
            <div>
              <h1 className={`font-bold tracking-wide uppercase ${exam?.assessmentType === "online_coding" ? "text-base" : "text-lg"}`}>
                {exam?.assessmentType === "online_coding"
                  ? "SecureExam Pro — Online Coding"
                  : isPaperCodeAssessment
                    ? "SecureExam Pro — NotePad Code Panel"
                    : "SecureExam Pro - Placement Assessment"}
              </h1>
              <p className="text-[10px] opacity-75 uppercase tracking-wider font-semibold">
                {exam?.assessmentType === "online_coding"
                  ? "Competitive Coding Assessment Platform | SR Ecosystem"
                  : isPaperCodeAssessment
                    ? "Secure Set-Wise NotePad Code View | Timer & Admin Controlled"
                    : "Powering National Qualifier Drives | Under SR Ecosystem"}
              </p>
            </div>
          </div>

          {/* TIMER — Hidden for Paper Code unless a duration or endTime countdown is configured */}
          {(!isPaperCodeAssessment || duration > 0) && (
            <div
              className={`px-4 py-1.5 rounded text-sm font-semibold flex items-center gap-2 ${
                timer.isLow
                  ? "bg-red-500 text-white animate-pulse shadow"
                  : exam?.assessmentType === "online_coding"
                    ? "bg-white/5 text-white border border-white/10"
                    : "bg-white/10 text-white border border-white/20"
              }`}
            >
              <Clock className="h-4 w-4" />
              Time Left: <span className="font-mono">{timer.formatted}</span>
            </div>
          )}

          {/* SUBMIT — For Standard AND Notepad Coding Paper Code */}
          {exam?.assessmentType !== "online_coding" && (!isPaperCodeAssessment || isNotepadCodingMode) && (
            <Button
              onClick={() => setShowConfirm(true)}
              className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs py-1.5 h-auto uppercase tracking-wider"
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              {isNotepadCodingMode ? "Submit Code Answers" : "Submit Test"}
            </Button>
          )}
        </div>
      </header>

      {/* CONDITIONAL: Online Coding IDE vs Standard MCQ Layout */}
      {exam?.assessmentType === "online_coding" ? (() => {
        const activeSetObj = exam?.questionSets?.find((qs: any) => qs.setName === assignedSet) || exam?.questionSets?.[0];

        const rawProblemsList = activeSetObj?.problems && Array.isArray(activeSetObj.problems) && activeSetObj.problems.length > 0
          ? activeSetObj.problems
          : [
              {
                title: activeSetObj?.title || exam?.questions?.[0]?.question || "Coding Assessment Problem",
                problemStatement: activeSetObj?.problemStatement || exam?.questions?.[0]?.question || "",
                sampleInputOutput: activeSetObj?.sampleInputOutput || "",
                instructions: activeSetObj?.instructions || "",
                marks: activeSetObj?.marks || 50,
                testCases: activeSetObj?.testCases || exam?.questions?.[0]?.testCases || []
              }
            ];

        const currentProbIdx = currentCodingProblemIndex < rawProblemsList.length ? currentCodingProblemIndex : 0;
        const activeProblemObj = rawProblemsList[currentProbIdx] || rawProblemsList[0];

        const problemTitle = activeProblemObj?.title || activeSetObj?.title || "Coding Assessment Problem";
        const problemDesc = activeProblemObj?.problemStatement || activeSetObj?.problemStatement || "";
        const testCases = activeProblemObj?.testCases && Array.isArray(activeProblemObj.testCases) && activeProblemObj.testCases.length > 0
          ? activeProblemObj.testCases
          : (activeSetObj?.testCases || []);
        const constraints = activeProblemObj?.constraints || activeSetObj?.constraints || "";
        const examples = activeProblemObj?.examples || activeSetObj?.examples || [];
        const currentQ = exam?.questions?.[0];
        const targetQId = `${activeSetObj?._id || "online_coding"}_prob_${currentProbIdx + 1}`;
        const savedAnswerObj = answers.find((a: any) => a.questionId === targetQId || a.questionId === "online_coding_q1" || (currentQ?._id && a.questionId === currentQ._id));

        const langMap: Record<string, string> = {
          python: "python",
          java: "java",
          cpp: "cpp",
          c: "c",
          javascript: "javascript",
        };

        const starterTemplates = activeSetObj?.starterTemplates || {};
        const defaultCode: Record<string, string> = {
          python: starterTemplates?.python || `# Write your solution here\ndef solution():\n    print("Hello World")\n\nsolution()`,
          java: starterTemplates?.java || `// Write your solution here\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        System.out.println("Hello World");\n    }\n}`,
          cpp: starterTemplates?.cpp || `// Write your solution here\n#include <iostream>\n#include <vector>\n#include <string>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    cout << "Hello World" << endl;\n    return 0;\n}`,
          c: starterTemplates?.c || `// Write your solution here\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main() {\n    printf("Hello World\\n");\n    return 0;\n}`,
          javascript: starterTemplates?.javascript || `// Write your solution here\nfunction solution() {\n    console.log("Hello World");\n}\n\nsolution();`,
        };

        const getCodeForLang = (lang: string) => {
          if (languageCodeMap[lang] !== undefined && languageCodeMap[lang] !== null) {
            return languageCodeMap[lang];
          }
          return defaultCode[lang] || "";
        };

        const activeCode = getCodeForLang(codingLang);

        const handleCodeChange = (newCode: string, lang = codingLang) => {
          setLanguageCodeMap((prev) => {
            const updatedMap = { ...prev, [lang]: newCode };
            const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
            if (exam?.examCode && parsedUser?.email) {
              try {
                localStorage.setItem(`code_map_${exam.examCode}_${parsedUser.email}`, JSON.stringify(updatedMap));
              } catch (e) {}
            }
            return updatedMap;
          });

          setAnswers((prev) => {
            const existingIndex = prev.findIndex((a: any) => a.questionId === targetQId || a.questionId === "online_coding_q1" || (currentQ?._id && a.questionId === currentQ._id));
            if (existingIndex >= 0) {
              const updated = [...prev];
              updated[existingIndex] = { ...updated[existingIndex], answer: newCode, selectedOption: newCode, language: lang };
              return updated;
            } else {
              return [...prev, { questionId: targetQId, answer: newCode, selectedOption: newCode, language: lang, sectionIndex: 0, questionIndex: 0 }];
            }
          });
        };

        // Run Code (terminal output mode) — calls real backend compiler
        const handleRunCode = async () => {
          setCodeRunning(true);
          setTerminalMode("terminal");
          setTerminalLogs(prev => [...prev, { type: "info", text: `▶ Running ${codingLang.toUpperCase()} code...`, ts: Date.now() }]);
          try {
            const resp = await fetch(`${BASE_URL}/exam/execute-code`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ language: codingLang, code: activeCode, input: customInput, runOnly: true }),
            });

            if (!resp.ok) {
              const text = await resp.text();
              let errMsg = `Server error (Status ${resp.status})`;
              try {
                const errJson = JSON.parse(text);
                if (errJson.error) errMsg = errJson.error;
              } catch (e) {}
              setTerminalLogs(prev => [...prev, { type: "error", text: `Execution error: ${errMsg}`, ts: Date.now() }]);
              setCodeRunning(false);
              return;
            }

            const data = await resp.json();
            if (data.error && !data.success) {
              setTerminalLogs(prev => [...prev, { type: "error", errorType: data.errorType, text: data.error, ts: Date.now() }]);
            } else {
              if (data.error) {
                setTerminalLogs(prev => [...prev, { type: "stderr", errorType: data.errorType, text: data.error, ts: Date.now() }]);
              }
              if (data.output) {
                setTerminalLogs(prev => [...prev, { type: "stdout", text: data.output, ts: Date.now() }]);
              }
              if (!data.output && !data.error) {
                setTerminalLogs(prev => [...prev, { type: "info", text: "(No output)", ts: Date.now() }]);
              }
              if (data.exitSuccess) {
                setTerminalLogs(prev => [...prev, { type: "success", text: "✓ Process exited with code 0", ts: Date.now() }]);
              } else if (!data.error) {
                setTerminalLogs(prev => [...prev, { type: "error", text: "✗ Process exited with non-zero code", ts: Date.now() }]);
              }
            }
          } catch (err: any) {
            setTerminalLogs(prev => [...prev, { type: "error", text: `Network error: ${err.message}`, ts: Date.now() }]);
          }
          setCodeRunning(false);
        };

        // Run against test cases
        const handleRunTests = async () => {
          setCodeRunning(true);
          setTerminalMode("testcases");
          setTestCaseResults(null);
          setTestCaseSummary(null);
          setTerminalLogs(prev => [...prev, { type: "info", text: `▶ Running against ${testCases.filter((tc: any) => !tc.isHidden).length} test case(s)...`, ts: Date.now() }]);
          try {
            const resp = await fetch(`${BASE_URL}/exam/execute-code`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ language: codingLang, code: activeCode, testCases, runHidden: false }),
            });

            if (!resp.ok) {
              const text = await resp.text();
              let errMsg = `Server error (Status ${resp.status})`;
              try {
                const errJson = JSON.parse(text);
                if (errJson.error) errMsg = errJson.error;
              } catch (e) {}
              setTerminalLogs(prev => [...prev, { type: "error", text: `Execution error: ${errMsg}`, ts: Date.now() }]);
              setCodeRunning(false);
              return;
            }

            const data = await resp.json();
            if (data.error && !data.success) {
              setTerminalLogs(prev => [...prev, { type: "error", errorType: data.errorType, text: data.error, ts: Date.now() }]);
            } else {
              setTestCaseResults(data.results || []);
              setTestCaseSummary({ total: data.totalTestCases || 0, passed: data.totalPassed || 0 });
              const passMsg = data.totalPassed === data.totalTestCases
                ? `✓ All ${data.totalTestCases} test case(s) passed!`
                : `✗ ${data.totalPassed}/${data.totalTestCases} test case(s) passed`;
              setTerminalLogs(prev => [...prev, { type: data.totalPassed === data.totalTestCases ? "success" : "error", text: passMsg, ts: Date.now() }]);
            }
          } catch (err: any) {
            setTerminalLogs(prev => [...prev, { type: "error", text: `Network error: ${err.message}`, ts: Date.now() }]);
          }
          setCodeRunning(false);
        };

        const handleMouseMove = (e: React.MouseEvent) => {
          const container = e.currentTarget as HTMLElement;
          const rect = container.getBoundingClientRect();
          if (isDragging.current) {
            const newWidth = ((e.clientX - rect.left) / rect.width) * 100;
            if (newWidth >= 20 && newWidth <= 75) {
              setLeftPanelWidth(newWidth);
            }
          }
          if (isVerticalDragging.current) {
            const newHeight = ((rect.bottom - e.clientY) / rect.height) * 100;
            if (newHeight >= 15 && newHeight <= 75) {
              setTerminalHeight(newHeight);
            }
          }
        };

        const visibleTestCases = testCases.filter((tc: any) => !tc.isHidden);

        return (
          <div
            className="flex flex-1 font-roboto overflow-hidden min-h-0"
            style={{ height: "calc(100vh - 52px)" }}
            onMouseMove={handleMouseMove}
            onMouseUp={() => { isDragging.current = false; isVerticalDragging.current = false; }}
            onMouseLeave={() => { isDragging.current = false; isVerticalDragging.current = false; }}
          >
            {/* LEFT: Problem Description Panel */}
            <div
              style={{ width: `${leftPanelWidth}%` }}
              className="flex flex-col border-r border-slate-700 bg-[#1e1e1e] overflow-hidden"
            >
              {/* Problem Header & Multi-Problem Selector */}
              <div className="flex flex-wrap items-center justify-between bg-[#2d2d2d] border-b border-slate-700 px-3 py-1.5 gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
                  {rawProblemsList.map((pObj: any, pIdx: number) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => setCurrentCodingProblemIndex(pIdx)}
                      className={`px-3 py-1 text-xs font-extrabold rounded-lg transition-all ${
                        pIdx === currentProbIdx
                          ? "bg-emerald-600 text-white shadow-sm border border-emerald-500"
                          : "bg-[#1e1e1e] text-slate-400 hover:text-white hover:bg-[#363636] border border-slate-700"
                      }`}
                    >
                      {pObj.title ? (pObj.title.length > 22 ? pObj.title.substring(0, 20) + "..." : pObj.title) : `Problem ${pIdx + 1}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Problem Content */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm text-slate-200 custom-scrollbar">
                {/* Title */}
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                      {assignedSet ? `Set: ${assignedSet}` : "Problem"}
                    </span>
                    <span className="bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                      Problem {currentProbIdx + 1} of {rawProblemsList.length}
                    </span>
                    <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded text-[10px] font-bold">
                      {activeSetObj?.difficulty || "Medium"}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-white leading-tight">{problemTitle}</h2>
                </div>

                {/* Problem Statement */}
                <div className="leading-relaxed whitespace-pre-line text-slate-300 text-[13px]">
                  {problemDesc}
                </div>

                {/* Examples */}
                {(examples.length > 0 ? examples : visibleTestCases).map((ex: any, i: number) => (
                  <div key={i} className="bg-[#2d2d2d] rounded-lg border border-slate-700 overflow-hidden">
                    <div className="px-3 py-1.5 bg-[#363636] border-b border-slate-700 text-xs font-bold text-slate-300">
                      Example {i + 1}
                    </div>
                    <div className="p-3 space-y-2 font-mono text-xs">
                      <div>
                        <span className="text-slate-500 font-bold">Input: </span>
                        <span className="text-slate-200">{ex.input}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 font-bold">Output: </span>
                        <span className="text-slate-200">{ex.expectedOutput || ex.output}</span>
                      </div>
                      {ex.explanation && (
                        <div>
                          <span className="text-slate-500 font-bold">Explanation: </span>
                          <span className="text-slate-300">{ex.explanation}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {/* Constraints */}
                {constraints && (
                  <div>
                    <h4 className="text-sm font-bold text-white mb-2">Constraints:</h4>
                    <div className="text-xs text-slate-400 font-mono whitespace-pre-line bg-[#2d2d2d] rounded-lg p-3 border border-slate-700">
                      {constraints}
                    </div>
                  </div>
                )}

                {/* Marks Info */}
                <div className="flex items-center gap-3 pt-2 border-t border-slate-700">
                  <span className="text-[11px] bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2.5 py-1 rounded font-bold">
                    Total Marks: {activeSetObj?.marks || currentQ?.marks || 100}
                  </span>
                  <span className="text-[11px] bg-purple-500/20 text-purple-400 border border-purple-500/30 px-2.5 py-1 rounded font-bold">
                    Test Cases: {testCases.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Resizable Divider */}
            <div
              className="w-1.5 bg-slate-700 hover:bg-emerald-500 cursor-col-resize transition-colors flex-shrink-0 relative group"
              onMouseDown={() => { isDragging.current = true; }}
            >
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-8 rounded-full bg-slate-500 group-hover:bg-emerald-400 transition-colors" />
            </div>

            {/* RIGHT: Code Editor + Terminal */}
            <div
              style={{ width: `${100 - leftPanelWidth}%` }}
              className="flex flex-col bg-[#1e1e1e] overflow-hidden"
              onCopy={(e) => e.preventDefault()}
              onPaste={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
            >
              {/* Editor Header Bar */}
              <div className="flex items-center justify-between bg-[#2d2d2d] border-b border-slate-700 px-3 py-1.5">
                <div className="flex items-center gap-2">
                  {/* Language Selector */}
                  <select
                    value={codingLang}
                    onChange={(e) => {
                      const newLang = e.target.value;
                      setCodingLang(newLang);
                      const parsedUser = JSON.parse(localStorage.getItem("user") || "{}");
                      if (exam?.examCode && parsedUser?.email) {
                        try {
                          localStorage.setItem(`lang_${exam.examCode}_${parsedUser.email}`, newLang);
                        } catch (err) {}
                      }
                      if (languageCodeMap[newLang] === undefined) {
                        handleCodeChange(defaultCode[newLang] || "", newLang);
                      }
                    }}
                    className="bg-[#3c3c3c] text-white text-xs font-semibold border border-slate-600 rounded px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="python">Python 3</option>
                    <option value="java">Java</option>
                    <option value="cpp">C++</option>
                    <option value="c">C</option>
                    <option value="javascript">JavaScript</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400 font-mono bg-[#3c3c3c] px-2 py-0.5 rounded border border-slate-600">
                    AUTO-SAVED
                  </span>
                </div>
              </div>

              {/* Monaco Code Editor */}
              <div className="flex-1 min-h-0">
                <Editor
                  height="100%"
                  language={langMap[codingLang] || "python"}
                  theme="vs-dark"
                  value={activeCode}
                  onChange={(value) => {
                    handleCodeChange(value || "");
                  }}
                  onMount={(editor) => {
                    // Disable copy, paste, cut
                    editor.addCommand(
                      // eslint-disable-next-line no-bitwise
                      (window as any).monaco?.KeyMod?.CtrlCmd | (window as any).monaco?.KeyCode?.KeyC,
                      () => {} // Block Ctrl+C / Cmd+C
                    );
                    editor.addCommand(
                      // eslint-disable-next-line no-bitwise
                      (window as any).monaco?.KeyMod?.CtrlCmd | (window as any).monaco?.KeyCode?.KeyV,
                      () => {} // Block Ctrl+V / Cmd+V
                    );
                    editor.addCommand(
                      // eslint-disable-next-line no-bitwise
                      (window as any).monaco?.KeyMod?.CtrlCmd | (window as any).monaco?.KeyCode?.KeyX,
                      () => {} // Block Ctrl+X / Cmd+X
                    );
                    // Disable right-click context menu
                    editor.onContextMenu((e: any) => {
                      e.event?.preventDefault?.();
                      e.event?.stopPropagation?.();
                    });
                  }}
                  options={{
                    fontSize: 14,
                    fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 4,
                    wordWrap: "on",
                    lineNumbers: "on",
                    renderLineHighlight: "all",
                    bracketPairColorization: { enabled: true },
                    padding: { top: 12 },
                    suggestOnTriggerCharacters: true,
                    quickSuggestions: true,
                    smoothScrolling: true,
                    cursorBlinking: "smooth",
                    cursorSmoothCaretAnimation: "on",
                    contextmenu: false,
                    copyWithSyntaxHighlighting: false,
                  }}
                />
              </div>

              {/* Resizable Horizontal Divider between Editor and Terminal */}
              <div
                className="h-1.5 bg-[#2d2d2d] hover:bg-emerald-500 cursor-row-resize transition-colors flex-shrink-0 relative group border-t border-b border-slate-700 select-none"
                onMouseDown={() => { isVerticalDragging.current = true; }}
                title="Drag to resize terminal height"
              >
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-1 w-8 rounded-full bg-slate-500 group-hover:bg-emerald-300 transition-colors" />
              </div>

              {/* Bottom: Terminal / Console Panel */}
              <div className="bg-[#0d1117] flex flex-col flex-shrink-0 min-h-0" style={{ height: `${terminalHeight}%` }}>
                {/* Terminal Header */}
                <div className="flex items-center justify-between bg-[#161b22] border-b border-slate-700 px-3 py-1">
                  <div className="flex items-center gap-0">
                    <button
                      className={`px-3 py-1.5 text-xs font-bold border-b-2 transition-colors ${
                        terminalMode === "terminal" ? "text-white border-emerald-500" : "text-slate-400 border-transparent hover:text-white"
                      }`}
                      onClick={() => setTerminalMode("terminal")}
                    >
                      Terminal
                    </button>
                    <button
                      className={`px-3 py-1.5 text-xs font-bold border-b-2 transition-colors ${
                        terminalMode === "testcases" ? "text-white border-emerald-500" : "text-slate-400 border-transparent hover:text-white"
                      }`}
                      onClick={() => setTerminalMode("testcases")}
                    >
                      Test Cases {testCaseSummary ? `(${testCaseSummary.passed}/${testCaseSummary.total})` : ""}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={handleRunCode}
                      disabled={codeRunning}
                      className="bg-transparent hover:bg-[#21262d] text-emerald-400 border border-slate-600 text-[11px] font-bold px-2.5 py-0.5 h-6 rounded"
                    >
                      {codeRunning ? (
                        <><RefreshCw className="h-3 w-3 mr-1 animate-spin" /> Running...</>
                      ) : (
                        <><Play className="h-3 w-3 mr-1" /> Run</>
                      )}
                    </Button>
                    <Button
                      onClick={handleRunTests}
                      disabled={codeRunning}
                      className="bg-transparent hover:bg-[#21262d] text-amber-400 border border-slate-600 text-[11px] font-bold px-2.5 py-0.5 h-6 rounded"
                    >
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Test
                    </Button>
                    <Button
                      onClick={() => setShowConfirm(true)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-0.5 h-6 rounded"
                    >
                      <Send className="h-3 w-3 mr-1" /> Submit
                    </Button>
                    <button
                      onClick={() => { setTerminalLogs([]); setTestCaseResults(null); setTestCaseSummary(null); }}
                      className="text-slate-500 hover:text-white text-[10px] px-1.5 py-0.5 rounded hover:bg-[#21262d] transition-colors"
                      title="Clear terminal"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {/* Terminal Content */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  {terminalMode === "terminal" ? (
                    <div className="flex flex-col h-full">
                      {/* Custom Input */}
                      <div className="border-b border-slate-800 px-3 py-1.5 flex items-center gap-2 bg-[#0d1117]">
                        <span className="text-[10px] text-slate-500 font-bold uppercase shrink-0">stdin:</span>
                        <input
                          value={customInput}
                          onChange={(e) => setCustomInput(e.target.value)}
                          placeholder="Custom input (optional)"
                          className="flex-1 bg-transparent text-xs font-mono text-slate-300 outline-none placeholder-slate-600 border-none"
                        />
                      </div>
                      {/* Terminal Output */}
                      <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-xs space-y-0.5 custom-scrollbar">
                        {terminalLogs.length === 0 ? (
                          <div className="text-slate-600 text-xs py-4 text-center">
                            Click <span className="text-emerald-500 font-bold">Run</span> to execute your code or <span className="text-amber-500 font-bold">Test</span> to check against test cases
                          </div>
                        ) : (
                          terminalLogs.map((log: any, i: number) => (
                            <div key={i} className="mb-1">
                              {log.errorType && (
                                <div className="text-red-400 font-bold text-[11px] my-1 flex items-center gap-1">
                                  <span className="bg-red-950/80 text-red-400 border border-red-700/60 px-1.5 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">
                                    🔴 {log.errorType}
                                  </span>
                                </div>
                              )}
                              <pre
                                className={`whitespace-pre-wrap leading-relaxed ${
                                  log.type === "stdout" ? "text-slate-200" :
                                  log.type === "stderr" ? "text-red-400" :
                                  log.type === "error" ? "text-red-400 font-semibold" :
                                  log.type === "success" ? "text-emerald-400 font-bold" :
                                  "text-blue-400"
                                }`}
                              >
                                {log.text}
                              </pre>
                            </div>
                          ))
                        )}
                        <div ref={terminalEndRef} />
                      </div>
                    </div>
                  ) : (
                    /* Test Cases Results View */
                    <div className="px-3 py-2 space-y-2">
                      {!testCaseResults ? (
                        <div className="text-slate-600 text-xs py-4 text-center">
                          Click <span className="text-amber-500 font-bold">Test</span> to run your code against test cases
                        </div>
                      ) : (
                        <>
                          {/* Summary */}
                          {testCaseSummary && (
                            <div className={`flex items-center gap-2 text-sm font-bold px-1 py-1 ${
                              testCaseSummary.passed === testCaseSummary.total ? "text-emerald-400" : "text-red-400"
                            }`}>
                              {testCaseSummary.passed === testCaseSummary.total ? (
                                <><CheckCircle2 className="h-4 w-4" /> All Test Cases Passed</>
                              ) : (
                                <><AlertCircle className="h-4 w-4" /> {testCaseSummary.passed}/{testCaseSummary.total} Passed</>
                              )}
                            </div>
                          )}

                          {/* Individual Results */}
                          {testCaseResults.map((tc: any, i: number) => (
                            <div key={i} className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                              tc.passed
                                ? "bg-emerald-950/30 border-emerald-800"
                                : "bg-red-950/30 border-red-800"
                            }`}>
                              <div className="flex items-center justify-between">
                                <span className={`font-bold ${tc.passed ? "text-emerald-400" : "text-red-400"}`}>
                                  {tc.passed ? "✓" : "✗"} Test Case #{tc.testCaseIndex} {tc.isHidden ? "(Hidden)" : ""}
                                </span>
                              </div>
                              {!tc.isHidden && (
                                <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
                                  <div className="bg-black/30 rounded p-2">
                                    <span className="text-slate-500 font-bold">Input: </span>
                                    <span className="text-slate-300">{tc.input}</span>
                                  </div>
                                  <div className="bg-black/30 rounded p-2">
                                    <span className="text-slate-500 font-bold">Expected: </span>
                                    <span className="text-slate-300">{tc.expectedOutput}</span>
                                  </div>
                                  <div className="bg-black/30 rounded p-2">
                                    <span className="text-slate-500 font-bold">Got: </span>
                                    <span className={tc.passed ? "text-emerald-300" : "text-red-300"}>{tc.actualOutput}</span>
                                  </div>
                                  {tc.error && (
                                    <div className="bg-red-950/50 rounded p-2 text-red-300">
                                      <span className="text-red-500 font-bold">Error: </span>{tc.error}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}

                          {testCases.filter((tc: any) => tc.isHidden).length > 0 && (
                            <div className="flex items-center gap-1.5 text-[10px] text-amber-400 font-semibold mt-1">
                              <Shield className="h-3 w-3" />
                              +{testCases.filter((tc: any) => tc.isHidden).length} hidden test case(s) evaluated upon final submission
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })() : isNotepadCodingMode ? (() => {
        const safeIdx = currentCodingProblemIndex < codingProblems.length ? currentCodingProblemIndex : 0;
        const activeProb = codingProblems[safeIdx] || codingProblems[0] || {};
        const openCases = Array.isArray(activeProb.testCases)
          ? activeProb.testCases.filter((tc: any) => !tc?.isHidden)
          : [];
        const hiddenCount =
          typeof activeProb.hiddenTestCasesCount === "number"
            ? activeProb.hiddenTestCasesCount
            : Array.isArray(activeProb.testCases)
              ? activeProb.testCases.filter((tc: any) => tc?.isHidden).length
              : 0;
        const currentTypedCode = paperCodeAnswers[safeIdx] ?? "";
        const answeredProblemsCount = codingProblems.filter(
          (_p: any, idx: number) => String(paperCodeAnswers[idx] || "").trim().length > 0
        ).length;
        const lineCount = currentTypedCode ? currentTypedCode.split("\n").length : 1;

        return (
          <div
            className="max-w-[1440px] mx-auto px-4 py-4 font-sans flex flex-col gap-3 min-h-[calc(100vh-80px)] select-none"
            onCopy={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPaste={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onCut={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {/* Compact Status Header */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-purple-600 text-white text-xs font-black px-2.5 py-0.5 uppercase">
                  {assignedSet || currentSetObj?.setName || "Set A"}
                </Badge>
                {exam?.seatInfo?.seatLabel && (
                  <Badge className="bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-mono font-bold px-2.5 py-0.5">
                    {exam.seatInfo.roomName} • Seat {exam.seatInfo.seatLabel}
                  </Badge>
                )}
                <span className="text-xs font-extrabold text-slate-800">
                  Question {safeIdx + 1} of {codingProblems.length}
                </span>
                <span className="text-[11px] bg-indigo-50 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded font-bold uppercase">
                  {(activeProb.language || "java").toUpperCase()} • Notepad Only
                </span>
                <span className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold">
                  {activeProb.marks || 50} Marks
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {codingProblems.map((_p: any, pIdx: number) => {
                  const hasCode = String(paperCodeAnswers[pIdx] || "").trim().length > 0;
                  const isCurr = pIdx === safeIdx;
                  return (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => {
                        void syncPaperDraftNow();
                        setCurrentCodingProblemIndex(pIdx);
                      }}
                      className={`h-7 min-w-[28px] px-2 rounded-md text-xs font-bold border transition ${
                        isCurr
                          ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                          : hasCode
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                      }`}
                      title={`Jump to Question ${pIdx + 1}`}
                    >
                      Q{pIdx + 1}
                    </button>
                  );
                })}
                {exam.cameraMonitor && (
                  <div className="hidden xl:flex items-center gap-1.5 ml-2 pl-2 border-l border-slate-200">
                    <span className={`w-2 h-2 rounded-full ${proctorStatus === "warning" ? "bg-red-500 animate-ping" : "bg-emerald-500"}`} />
                    <video
                      ref={setVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-12 h-8 rounded border border-slate-300 bg-black object-cover scale-x-[-1]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 50/50 SPLIT SCREEN WORKSPACE */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-[540px]">
              {/* LEFT HALF: QUESTION PANEL */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-xs flex flex-col overflow-hidden text-left">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-700">
                      Problem Statement ({assignedSet || currentSetObj?.setName || "Set A"})
                    </div>
                    <h2 className="text-sm font-black text-slate-900 truncate mt-0.5">
                      Q{safeIdx + 1}. {activeProb.title || `Problem ${safeIdx + 1}`}
                    </h2>
                  </div>
                  <Badge variant="outline" className="text-[11px] font-bold border-purple-200 text-purple-800 shrink-0">
                    {activeProb.marks || 50} Marks
                  </Badge>
                </div>

                <div className="p-5 flex-1 overflow-y-auto space-y-4">
                  <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {activeProb.problemStatement || "Read the problem instructions and write your Java code in the notepad."}
                  </div>

                  {activeProb.sampleInputOutput && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Sample Input / Output
                      </div>
                      <pre className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 font-mono text-xs whitespace-pre-wrap leading-relaxed">
                        {activeProb.sampleInputOutput}
                      </pre>
                    </div>
                  )}

                  {openCases.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Sample Test Cases ({openCases.length}{hiddenCount > 0 ? ` + ${hiddenCount} Hidden Evaluation Case(s)` : ""})
                      </div>
                      {openCases.map((tc: any, tcIdx: number) => (
                        <div key={tcIdx} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5 font-mono">
                          <div className="text-[10px] font-bold text-slate-500 font-sans uppercase">
                            Sample Case #{tcIdx + 1}
                          </div>
                          <div>
                            <span className="text-slate-500 font-bold">Input: </span>
                            <span className="text-slate-900 whitespace-pre-wrap">{tc.input}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 font-bold">Expected Output: </span>
                            <span className="text-emerald-700 font-bold whitespace-pre-wrap">{tc.expectedOutput}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeProb.instructions && (
                    <div className="p-3 rounded-lg bg-purple-50/60 border border-purple-200 text-xs text-purple-950 space-y-1">
                      <div className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                        Instructions
                      </div>
                      <div className="whitespace-pre-wrap leading-relaxed">{activeProb.instructions}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT HALF: PLAIN CODE NOTEPAD (LIGHT THEME ONLY + CLIPBOARD & KEY LOCK) */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex flex-col overflow-hidden text-slate-900">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-emerald-700 uppercase tracking-wider">
                      Code Notepad ({(activeProb.language || "java").toUpperCase()})
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200 font-medium">
                      Light Mode • Copy/Paste Restricted
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                    <span>Lines: {lineCount} • Chars: {currentTypedCode.length}</span>
                    {paperSaveStamp && (
                      <span className="text-emerald-700 font-bold">Saved {paperSaveStamp}</span>
                    )}
                  </div>
                </div>

                <textarea
                  value={currentTypedCode}
                  onChange={(e) => updatePaperNotepadAnswer(safeIdx, e.target.value)}
                  onCopy={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onCut={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onBeforeInput={(e: any) => {
                    const inputType = e?.nativeEvent?.inputType || "";
                    if (inputType === "insertFromPaste" || inputType === "insertFromDrop") {
                      e.preventDefault();
                    }
                  }}
                  onKeyDown={(e) => {
                    const key = e.key || "";
                    const code = e.code || "";
                    const lowerKey = key.toLowerCase();
                    const isFKey = /^F([1-9]|1\d|2[0-4])$/i.test(key) || /^F([1-9]|1\d|2[0-4])$/i.test(code);
                    const isEsc = key === "Escape" || key === "Esc" || code === "Escape";
                    const isClip = (e.ctrlKey || e.metaKey) && ["c", "v", "x"].includes(lowerKey);
                    if (isFKey || isEsc || isClip) {
                      e.preventDefault();
                      e.stopPropagation();
                      return;
                    }
                    if (e.key === "Tab") {
                      e.preventDefault();
                      const target = e.currentTarget;
                      const start = target.selectionStart;
                      const end = target.selectionEnd;
                      const updated =
                        currentTypedCode.substring(0, start) +
                        "    " +
                        currentTypedCode.substring(end);
                      updatePaperNotepadAnswer(safeIdx, updated);
                      requestAnimationFrame(() => {
                        target.selectionStart = target.selectionEnd = start + 4;
                      });
                    }
                  }}
                  spellCheck={false}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  placeholder={`// Type your ${(activeProb.language || "java").toUpperCase()} code solution for Question ${safeIdx + 1} here...\n// Example:\nimport java.util.*;\n\npublic class Solution {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your solution\n    }\n}`}
                  className="flex-1 w-full min-h-[380px] p-4 bg-white text-slate-900 font-mono text-sm leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500/20 placeholder:text-slate-400"
                />

                {/* Bottom Question Navigation & Submission Footer */}
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={safeIdx === 0}
                    onClick={() => {
                      void syncPaperDraftNow();
                      setCurrentCodingProblemIndex((prev) => Math.max(0, prev - 1));
                    }}
                    className="h-9 px-3.5 text-xs font-bold border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous Question
                  </Button>

                  <span className="text-[11px] font-semibold text-slate-600">
                    Saved Answers: <strong className="text-emerald-700">{answeredProblemsCount}</strong> / {codingProblems.length}
                  </span>

                  <div className="flex items-center gap-2">
                    {safeIdx < codingProblems.length - 1 ? (
                      <Button
                        type="button"
                        onClick={() => {
                          void syncPaperDraftNow();
                          setCurrentCodingProblemIndex((prev) => Math.min(codingProblems.length - 1, prev + 1));
                        }}
                        className="h-9 px-4 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white gap-1"
                      >
                        Save &amp; Next <ChevronRight className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => {
                          void syncPaperDraftNow();
                          setShowConfirm(true);
                        }}
                        className="h-9 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5"
                      >
                        <Send className="h-3.5 w-3.5" /> Save &amp; Submit Exam
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })() : (
      <>
      {/* MNC PLACEMENT DRIVE WORKSPACE */}
      <div className="max-w-7xl mx-auto flex gap-6 px-6 py-6 font-roboto relative">
        {/* LEFT COLUMN: QUESTION PANEL */}
        <div className="flex-1 flex flex-col gap-4">
          {/* SECTION HEADER BAR (Standard Exams Only) */}
          {!isPaperCodeAssessment && (
            <div className="bg-white border border-gray-200 rounded-md shadow-sm p-3 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Sections:</span>
                {sections.map((sec, idx) => {
                  const isActive = idx === currentSectionIndex;
                  const isCompleted = idx < currentSectionIndex;

                  return (
                    <div
                      key={idx}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition-all ${
                        isActive
                          ? "bg-[#0b3d91] text-white border-[#0b3d91] shadow-sm"
                          : isCompleted
                            ? "bg-green-50 text-green-700 border-green-200 cursor-not-allowed"
                            : "bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed"
                      }`}
                    >
                      {isCompleted && <span className="text-xs">✓</span>}
                      {sec.name}
                    </div>
                  );
                })}
              </div>
              {(exam?.seatInfo?.seatLabel || exam?.seatInfo?.assignedSet) && (
                <div className="flex items-center gap-1.5">
                  {exam.seatInfo.assignedSet && (
                    <Badge className="bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-black">
                      {exam.seatInfo.assignedSet}
                    </Badge>
                  )}
                  {exam.seatInfo.seatLabel && (
                    <Badge className="bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-mono font-bold">
                      {exam.seatInfo.roomName} • Seat {exam.seatInfo.seatLabel}
                    </Badge>
                  )}
                </div>
              )}
            </div>
          )}

          {/* QUESTION BOX */}
          <div className="bg-white border border-gray-200 rounded-md shadow-sm p-6 flex-1 flex flex-col min-h-[400px]">
            {isPaperCodeAssessment ? (
              <div className="flex-1 flex flex-col space-y-5 text-left">
                {/* SHARED QUESTION PAPER STATUS BANNER */}
                <div className="bg-blue-50 border border-blue-200 text-blue-900 p-4 rounded-xl shadow-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 shrink-0">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-blue-950">Shared Question Paper Active (Secure Panel Mode)</div>
                      <div className="text-xs text-blue-700 font-medium">
                        View your assigned question paper inside the secure panel. This paper closes automatically when the timer expires or when closed by the admin.
                      </div>
                    </div>
                  </div>
                  <span className="bg-blue-200 text-blue-800 px-3 py-1 rounded-lg text-xs font-bold uppercase shrink-0">
                    Panel Active
                  </span>
                </div>

                {/* QUESTION SET HEADER & DETAILS */}
                <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 space-y-4 shadow-md text-left">
                  <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
                    <div className="flex items-center gap-2">
                      <span className="bg-purple-600 text-white px-3 py-1 rounded-lg text-xs font-black uppercase tracking-wider">
                        {assignedSet || currentSetObj?.setName || "Set A"}
                      </span>
                      <span className="text-xs font-bold text-slate-400">Written Test Question Paper</span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span className="bg-slate-800 text-purple-300 border border-purple-500/30 px-2.5 py-1 rounded-md">
                        NotePad Code Only (No Execution)
                      </span>
                    </div>
                  </div>

                  {/* SECURE NON-CLICKABLE QUESTION PAPER PDF VIEWER (ZOOM + SCROLL + INTERNAL LOADER) */}
                  {currentSetObj?.driveUrl ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-purple-400 flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5 text-purple-400" />
                          Official Set Question Paper Document ({assignedSet || currentSetObj?.setName || "Set A"})
                        </span>
                        <span className="text-[10px] bg-purple-900/60 text-purple-200 border border-purple-700/60 px-2.5 py-0.5 rounded font-mono font-bold">
                          Secure Document View Active
                        </span>
                      </div>
                      <SecurePaperViewer
                        examCode={exam.examCode}
                        setName={assignedSet || currentSetObj?.setName || "Set A"}
                        driveUrl={currentSetObj.driveUrl}
                      />
                    </div>
                  ) : currentSetObj?.problems?.length > 0 || currentSetObj?.problemStatement ? (
                    <div className="space-y-4 pt-1">
                      {(currentSetObj.problems && currentSetObj.problems.length > 0
                        ? currentSetObj.problems
                        : [
                            {
                              title: currentSetObj.title || "Question Paper",
                              problemStatement: currentSetObj.problemStatement,
                              sampleInputOutput: currentSetObj.sampleInputOutput,
                              instructions: currentSetObj.instructions,
                            },
                          ]
                      ).map((prob: any, pIdx: number) => (
                        <div key={pIdx} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                          <div className="text-xs font-black text-purple-300 uppercase tracking-wider">
                            Question {pIdx + 1}: {prob.title || `Problem ${pIdx + 1}`}
                          </div>
                          {prob.problemStatement && (
                            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-200 leading-relaxed">
                              {prob.problemStatement}
                            </pre>
                          )}
                          {prob.sampleInputOutput && (
                            <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 text-xs font-mono text-emerald-300 whitespace-pre-wrap">
                              {prob.sampleInputOutput}
                            </div>
                          )}
                          {prob.instructions && (
                            <div className="text-xs text-slate-400 whitespace-pre-wrap border-t border-slate-800 pt-2">
                              {prob.instructions}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-slate-400 font-mono text-xs border border-slate-800 rounded-xl bg-slate-950">
                      📄 Question Paper URL not attached for {assignedSet || "this set"}. Please notify examiner.
                    </div>
                  )}
                </div>
              </div>
            ) : currentQuestion ? (
              <div className="flex-1 flex flex-col">
                {/* QUESTION TITLE */}
                <div className="flex justify-between items-center border-b pb-4 mb-4">
                  <div className="flex flex-col items-start gap-1">
                    <span className="text-sm font-bold text-[#0b3d91] uppercase tracking-wider">
                      Question {currentQuestionIndex + 1}
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-0.5">
                      <span className="text-[10px] bg-blue-50 text-[#0b3d91] border border-blue-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                        Section: {currentQuestion.section || "General"}
                      </span>
                      {(() => {
                        const qType = currentQuestion.questionType || (currentQuestion.isMultipleCorrect ? "MSQ" : "MCQ");
                        if (qType === "MSQ") {
                          return (
                            <span className="text-[10px] bg-amber-50 text-amber-700 border border-amber-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase animate-pulse">
                              MSQ (Select all that apply)
                            </span>
                          );
                        }
                        if (qType === "FIB") {
                          return (
                            <span className="text-[10px] bg-purple-50 text-purple-700 border border-purple-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                              Fill in the blanks
                            </span>
                          );
                        }
                        if (qType === "NUM") {
                          return (
                            <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                              Numerical
                            </span>
                          );
                        }
                        if (qType === "DES") {
                          return (
                            <span className="text-[10px] bg-teal-50 text-teal-700 border border-teal-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                              Descriptive
                            </span>
                          );
                        }
                        return (
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                            MCQ (Single Choice)
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {currentQuestion.negativeMarks > 0 && (
                      <span className="text-[10px] bg-red-55 text-red-700 border border-red-100 px-1.5 py-0.5 rounded font-mono font-bold uppercase">
                        Incorrect: -{currentQuestion.negativeMarks}
                      </span>
                    )}
                    <span className="text-xs text-gray-500 font-semibold bg-gray-100 px-2 py-1 rounded">
                      Marks: {currentQuestion.marks || 1}
                    </span>
                  </div>
                </div>

                <div className="text-gray-800 font-medium mb-4 text-base leading-relaxed">
                  {currentQuestion.question}
                </div>

                {/* OPTIONAL CODE SNIPPET (Programming Logic / Pseudocode) */}
                {currentQuestion.codeSnippet && (
                  <div className="mb-6 rounded-md border border-gray-200 bg-gray-900 p-4 font-mono text-sm text-green-400 shadow-inner max-h-[320px] overflow-y-auto whitespace-pre leading-relaxed tracking-wide">
                    {currentQuestion.codeSnippet}
                  </div>
                )}

                {/* OPTIONAL IMAGE (Logical / Reasoning Image questions) */}
                {currentQuestion.imageUrl && (
                  <div className="mb-6 border rounded-lg p-2 bg-gray-50 flex justify-center shadow-sm max-w-md mx-auto overflow-hidden">
                    <img
                      src={currentQuestion.imageUrl}
                      alt="Logical Reasoning diagram"
                      className="max-h-[250px] object-contain"
                    />
                  </div>
                )}

                {/* DYNAMIC ANSWERING INTERFACE */}
                {(() => {
                  const qType = currentQuestion.questionType || (currentQuestion.isMultipleCorrect ? "MSQ" : "MCQ");
                  const currentAns = answers.find((a) => a.questionId === currentQuestion._id)?.selectedOption || "";

                  if (qType === "MCQ" || qType === "MSQ") {
                    return (
                      <div className="space-y-3 flex-1">
                        {currentQuestion.shuffledOptions?.map((opt: any, index: number) => {
                          const isSelected = currentAns ? currentAns.split(",").includes(opt.key) : false;

                          return (
                            <div
                              key={index}
                              onClick={() => selectOption(currentQuestion._id, opt.key)}
                              className={`flex items-center gap-3 px-4 py-3 border rounded-md cursor-pointer transition-all ${
                                isSelected
                                  ? "border-[#0b3d91] bg-blue-50/50 shadow-sm"
                                  : "border-gray-200 hover:bg-gray-50"
                              }`}
                            >
                              <div
                                className={`w-5 h-5 border flex items-center justify-center shrink-0 ${
                                  qType === "MSQ" ? "rounded" : "rounded-full"
                                } ${
                                  isSelected
                                    ? "border-[#0b3d91] bg-[#0b3d91] text-white"
                                    : "border-gray-300 bg-white"
                                }`}
                              >
                                {isSelected && (
                                  qType === "MSQ" ? (
                                    <Check className="h-3 w-3 text-white stroke-[3px]" />
                                  ) : (
                                    <span className="w-2 h-2 rounded-full bg-white" />
                                  )
                                )}
                              </div>
                              <span className="text-sm text-gray-700 font-medium">
                                <strong className="mr-1">{String.fromCharCode(65 + index)}.</strong> {opt.value}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  if (qType === "FIB") {
                    return (
                      <div className="space-y-2 mt-2 flex-1">
                        <Label className="text-xs font-bold text-slate-500">Your Answer:</Label>
                        <Input
                          type="text"
                          placeholder="Type your answer here..."
                          value={currentAns}
                          onChange={(e) => updateAnswer(currentQuestion._id, e.target.value)}
                          className="w-full max-w-lg border border-gray-300 rounded-lg p-3 focus-visible:ring-blue-500 bg-white text-sm"
                        />
                      </div>
                    );
                  }

                  if (qType === "NUM") {
                    return (
                      <div className="space-y-2 mt-2 flex-1">
                        <Label className="text-xs font-bold text-slate-500">Your Numerical Answer:</Label>
                        <Input
                          type="text"
                          placeholder="Type numerical value (e.g., 42, -3.14)..."
                          value={currentAns}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "" || /^-?\d*\.?\d*$/.test(val)) {
                              updateAnswer(currentQuestion._id, val);
                            }
                          }}
                          className="w-full max-w-xs border border-gray-350 rounded-lg p-3 focus-visible:ring-blue-500 font-mono text-base bg-white"
                        />
                      </div>
                    );
                  }

                  if (qType === "DES") {
                    return (
                      <div className="space-y-2 mt-2 flex-1 flex flex-col min-h-[200px]">
                        <Label className="text-xs font-bold text-slate-500">Your Descriptive Answer:</Label>
                        <textarea
                          placeholder="Type your descriptive answer in detail here..."
                          value={currentAns}
                          onChange={(e) => updateAnswer(currentQuestion._id, e.target.value)}
                          className="w-full flex-1 min-h-[140px] border border-gray-300 rounded-lg p-3 focus:ring-2 focus:ring-[#0b3d91] font-sans text-sm focus:outline-none resize-y bg-white"
                        />
                        <div className="text-[10px] text-gray-400 text-right mt-1 font-semibold">
                          {currentAns.length} characters
                        </div>
                      </div>
                    );
                  }

                  if (qType === "CODING" || exam?.assessmentType === "online_coding") {
                    const activeSetObj = exam?.questionSets?.find((qs: any) => qs.setName === assignedSet) || currentQuestion;
                    const testCases = activeSetObj?.testCases || currentQuestion?.testCases || [];
                    const problemTitle = activeSetObj?.title || currentQuestion?.question || "Online Coding Problem";
                    const problemDesc = activeSetObj?.problemStatement || currentQuestion?.question || "";

                    return (
                      <div className="space-y-4 flex-1 flex flex-col min-h-[400px]">
                        <div className="bg-slate-900 text-white p-4 rounded-xl space-y-2 border border-slate-800 shadow-md">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 rounded">
                              {assignedSet ? `Assigned Paper: ${assignedSet}` : "Online Coding Problem"}
                            </span>
                            <span className="text-xs font-bold text-slate-300">Total Marks: {activeSetObj?.marks || currentQuestion?.marks || 100}</span>
                          </div>
                          <h3 className="text-sm font-bold text-white">{problemTitle}</h3>
                          <p className="text-xs text-slate-300 font-mono whitespace-pre-line leading-relaxed">{problemDesc}</p>
                        </div>

                        {/* Interactive Code Editor & Test Runner */}
                        <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3 shadow-sm">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-slate-700">Write Code (Java, Python, C++, C, JavaScript):</Label>
                            <span className="text-[10px] bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded border border-slate-200">
                              AUTO-SAVED
                            </span>
                          </div>

                          <textarea
                            value={currentAns}
                            onChange={(e) => updateAnswer(currentQuestion._id, e.target.value)}
                            placeholder="// Write your code solution here..."
                            rows={12}
                            className="w-full p-3 font-mono text-xs bg-slate-950 text-emerald-400 border border-slate-800 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 leading-relaxed shadow-inner"
                          />

                          {/* Test Cases Summary */}
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
                            <div className="flex items-center justify-between font-bold text-slate-700">
                              <span>Configured Test Cases ({testCases.length})</span>
                              <span className="text-[10px] text-slate-500">Open cases visible • Hidden cases evaluated upon final submission</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {testCases.map((tc: any, i: number) => (
                                <div key={i} className={`p-2.5 rounded-lg border text-[11px] font-mono ${
                                  tc.isHidden ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-emerald-50 border-emerald-200 text-emerald-900"
                                }`}>
                                  <div className="font-bold mb-0.5">
                                    {tc.isHidden ? `🔒 Hidden Evaluation Case #${i + 1}` : `🌐 Open Sample Case #${i + 1}`}
                                  </div>
                                  {!tc.isHidden && (
                                    <div className="space-y-0.5 text-[10px]">
                                      <div><span className="font-bold text-slate-500">Input:</span> {tc.input}</div>
                                      <div><span className="font-bold text-slate-500">Output:</span> {tc.expectedOutput}</div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return null;
                })()}
              </div>
            ) : (
              <div className="text-center text-muted-foreground py-8">
                No questions in this section.
              </div>
            )}
          </div>

          {/* BOTTOM BUTTON BAR */}
          <div className="bg-white border border-gray-200 rounded-md shadow-sm p-4 flex justify-between items-center">
            {isPaperCodeAssessment ? (
              <>
                <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-blue-600" />
                  <span>Shared Question Paper Active (Secure Panel Mode).</span>
                </div>
                <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-3.5 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Paper Active (Closes automatically on timer end or by Administrator)</span>
                </div>
              </>
            ) : (
              <>
                {/* Left aligned: Clear Response */}
                <Button
                  variant="outline"
                  onClick={() => selectOption(currentQuestion?._id, null)}
                  disabled={!answers.find((a) => a.questionId === currentQuestion?._id)?.selectedOption}
                  className="text-gray-600 hover:text-gray-900 border-gray-300 hover:bg-gray-50 text-xs font-semibold uppercase tracking-wider py-2 h-auto"
                >
                  Clear Response
                </Button>

                {/* Right aligned: Save & Next or Submit Section */}
                <div>
                  {currentQuestionIndex === currentSectionQuestions.length - 1 ? (
                    currentSectionIndex === sections.length - 1 ? (
                      <Button
                        onClick={() => setShowConfirm(true)}
                        className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-wider py-2 h-auto"
                      >
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                        Submit Exam
                      </Button>
                    ) : (
                      <Button
                        onClick={() => setShowNextSectionConfirm(true)}
                        className="bg-green-600 hover:bg-green-700 text-white font-bold text-xs uppercase tracking-wider py-2 h-auto"
                      >
                        Save & Next Section
                        <ChevronRight className="ml-1.5 h-3.5 w-3.5" />
                      </Button>
                    )
                  ) : (
                    <Button
                      onClick={() => setCurrentQuestionIndex((i) => i + 1)}
                      className="bg-[#0b3d91] hover:bg-[#082d6e] text-white font-bold text-xs uppercase tracking-wider py-2 h-auto"
                    >
                      Save & Next
                      <ChevronRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: SIDEBAR */}
        <div className="w-80 shrink-0 flex flex-col gap-4">
          {/* PROFILE CARD */}
          <div className="bg-white border border-gray-200 rounded-md shadow-sm p-4 flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-[#0b3d91] font-bold text-lg border border-blue-200">
              {parsedUser.name ? parsedUser.name.charAt(0).toUpperCase() : "C"}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-800 truncate">
                {parsedUser.name || "Candidate"}
              </div>
              <div className="text-xs text-gray-500 truncate">
                {parsedUser.email || "candidate@secureexam.com"}
              </div>
            </div>
          </div>

          {/* PROCTOR CAMERA FEED CARD */}
          {cameraRequired && (
            <div className="bg-white border border-gray-200 rounded-md shadow-sm p-4 flex flex-col gap-3">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex justify-between items-center">
                <span>AI Proctor Feed</span>
                <span className={`flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wider border ${
                  proctorStatus === 'warning'
                    ? "bg-red-50 text-red-700 border-red-200 animate-pulse"
                    : "bg-green-50 text-green-700 border-green-200"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${proctorStatus === 'warning' ? "bg-red-500" : "bg-green-500"}`} />
                  {proctorStatus === 'warning' ? "Head Shift Detected" : "Active & Center"}
                </span>
              </h3>

              <div className="bg-black rounded border border-gray-300 overflow-hidden relative aspect-video shadow-sm">
                <video
                  ref={setVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              </div>
            </div>
          )}

          {/* PALETTE CONTAINER OR PAPER CODE INFO CARD */}
          {isPaperCodeAssessment ? (
            <div className="bg-white border border-gray-200 rounded-md shadow-sm p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Assigned Question Paper
                </h3>
                <span className="bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded text-[11px] font-black">
                  {assignedSet || currentSetObj?.setName || "Set A"}
                </span>
              </div>
              <div className="space-y-2 text-xs text-slate-600">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Exam Title</div>
                  <div className="font-bold text-slate-800 mt-0.5">{exam?.title || "NotePad Code Exam"}</div>
                </div>
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-[11px] text-blue-900 font-medium">
                  This is a view-only secure question paper session. Write answers on your exam sheet; the paper closes automatically when the timer expires or when closed by your administrator.
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-md shadow-sm p-4 flex flex-col gap-4">
              <div>
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Question Palette
                </h3>
                <p className="text-[11px] text-gray-400 mb-3">
                  Viewing <span className="font-semibold text-gray-600">{currentSection?.name}</span> section.
                </p>
                <div className="grid grid-cols-5 gap-2.5 max-h-[220px] overflow-y-auto pr-1">
                  {currentSectionQuestions.map((q, i) => {
                    const isAnswered = isQuestionAnswered(q._id);
                    const isCurrent = i === currentQuestionIndex;

                    return (
                      <div
                        key={i}
                        className={`h-9 w-9 text-xs font-bold rounded flex items-center justify-center border transition-all ${
                          isCurrent
                            ? "bg-blue-100 text-[#0b3d91] border-[#0b3d91] ring-2 ring-[#0b3d91]/20"
                            : isAnswered
                              ? "bg-green-500 text-white border-green-500 shadow-sm"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                        }`}
                      >
                        {i + 1}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* LEGEND */}
              <div className="border-t pt-3">
                <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">
                  Legend
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2 text-gray-600 font-medium">
                    <div className="w-3.5 h-3.5 rounded bg-green-500 border border-green-500" />
                    <span>Answered</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600 font-medium">
                    <div className="w-3.5 h-3.5 rounded bg-gray-100 border border-gray-200" />
                    <span>Not Answered</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600 font-medium">
                    <div className="w-3.5 h-3.5 rounded bg-blue-100 border border-[#0b3d91]" />
                    <span>Active</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* FOOTER STATUS BAR (Standard Exams Only) */}
      {!isPaperCodeAssessment && (
        <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-300 px-6 py-2 text-sm flex justify-between">
          <div>
            Answered: <span className="font-semibold">{answeredCount}</span>
          </div>
          <div>
            Total Questions:{" "}
            <span className="font-semibold">{totalQuestions}</span>
          </div>
        </footer>
      )}
      </>
      )}

      {/* HIDDEN PROCTOR CANVAS */}
      <canvas ref={canvasRef} width={32} height={32} className="hidden" />
    </div>
  );
};

export default ExamPage;
