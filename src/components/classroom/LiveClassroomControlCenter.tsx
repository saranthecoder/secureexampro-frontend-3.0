import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Grid3X3,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  ShieldAlert,
  Shuffle,
  Square,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  X,
} from "lucide-react";
import {
  classroomApi,
  ClassroomCatalogExamItem,
  ClassroomParticipant,
  ClassroomRound,
  ClassroomSessionData,
} from "@/services/classroomApi";
import { useAdminProctorMonitor } from "@/hooks/useAdminProctorMonitor";
import { LiveProctorGridPanel } from "@/components/proctor/LiveProctorGridPanel";
import { LiveProctorViewerModal } from "@/components/proctor/LiveProctorViewerModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Swal from "sweetalert2";

interface DraftRound {
  examCode: string;
  examType: "cbt" | "notepad" | "coding" | "interview";
  scheduledStartTime: string;
  scheduledEndTime: string;
  autoLaunch: boolean;
  customSetCount: number;
  customSetLabelsInput: string;
  customQuestionsPerStudent: number;
}

function toLocalDateTimeInput(dateObj?: Date | string | null): string {
  if (!dateObj) return "";
  const d = new Date(dateObj);
  if (Number.isNaN(d.getTime())) return "";
  const tzOffsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 19);
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "Manual Launch";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Manual Launch";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string {
  if (!targetIso) return "";
  const diffSec = Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000);
  if (!Number.isFinite(diffSec) || diffSec <= 0) return "00:00";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatAllocationBadge(
  seatAlloc?: {
    allocationMode?: string;
    assignedSet?: string;
    questionCount?: number;
    assignedQuestionCount?: number;
  },
  examType?: string
): string {
  if (examType === "interview" || seatAlloc?.allocationMode === "individual") {
    return "Individual";
  }
  if (examType === "notepad" || seatAlloc?.allocationMode === "sets") {
    return seatAlloc?.assignedSet || "";
  }
  if (examType === "cbt" || seatAlloc?.allocationMode === "shuffle_qa") {
    return seatAlloc?.questionCount ? `Shuffled Q&A (${seatAlloc.questionCount})` : "Shuffled Q&A";
  }
  if (examType === "coding" || seatAlloc?.allocationMode === "random_draw") {
    const drawn = seatAlloc?.assignedQuestionCount || seatAlloc?.questionCount || 0;
    return drawn > 0 ? `Draw ${drawn} Probs` : "Random Draw";
  }
  return seatAlloc?.assignedSet || "";
}

// Lightweight in-memory cache so tab switches render instantly while revalidating
let cachedClassroomCatalog: ClassroomCatalogExamItem[] = [];
let cachedClassroomsList: ClassroomSessionData[] = [];

export const LiveClassroomControlCenter: React.FC = () => {
  const [catalogExams, setCatalogExams] = useState<ClassroomCatalogExamItem[]>(() => cachedClassroomCatalog);
  const [classrooms, setClassrooms] = useState<ClassroomSessionData[]>(() => cachedClassroomsList);
  const [selectedCode, setSelectedCode] = useState<string>(() => cachedClassroomsList[0]?.classroomCode || "");
  const [activeClassroom, setActiveClassroom] = useState<ClassroomSessionData | null>(() => cachedClassroomsList[0] || null);
  const [loading, setLoading] = useState(() => cachedClassroomsList.length === 0);
  const [loadingCatalog, setLoadingCatalog] = useState(() => cachedClassroomCatalog.length === 0);
  const [creatingMode, setCreatingMode] = useState(false);
  const [editingMode, setEditingMode] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editRoomName, setEditRoomName] = useState("");
  const [editRows, setEditRows] = useState(5);
  const [editCols, setEditCols] = useState(6);
  const [editNeighborMode, setEditNeighborMode] = useState<"8-way" | "4-way">("8-way");
  const [editOrderMode, setEditOrderMode] = useState<"fisher_yates" | "register_id" | "snake">("fisher_yates");
  const selectedCodeRef = useRef(selectedCode);
  selectedCodeRef.current = selectedCode;

  // Create Classroom Form State
  const [newTitle, setNewTitle] = useState("Live Placement Drive Classroom");
  const [newRoomName, setNewRoomName] = useState("Hall A");
  const [newCustomCode, setNewCustomCode] = useState("");
  const [newRows, setNewRows] = useState(5);
  const [newCols, setNewCols] = useState(6);
  const [newNeighborMode, setNewNeighborMode] = useState<"8-way" | "4-way">("8-way");
  const [newOrderMode, setNewOrderMode] = useState<"fisher_yates" | "register_id" | "snake">("fisher_yates");
  const [draftRounds, setDraftRounds] = useState<DraftRound[]>([]);

  // Seat Editor State inside live classroom
  const [editTool, setEditTool] = useState<"swap" | "block">("swap");
  const [swapFirst, setSwapFirst] = useState<{ row: number; col: number; label: string } | null>(null);
  const [activeOp, setActiveOp] = useState<string | null>(null);
  const [activeOpLabel, setActiveOpLabel] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSwitchingClassroom, setIsSwitchingClassroom] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const actionBusy = Boolean(activeOp);

  const beginOp = (op: string, label: string) => {
    setActiveOp(op);
    setActiveOpLabel(label);
  };
  const endOp = () => {
    setActiveOp(null);
    setActiveOpLabel(null);
  };

  // Add Round Quick Bar & Reorder/Lock State
  const [addRoundType, setAddRoundType] = useState<"cbt" | "notepad" | "coding" | "interview">("cbt");
  const [addRoundExamCode, setAddRoundExamCode] = useState("");
  const [addRoundStart, setAddRoundStart] = useState("");
  const [addRoundEnd, setAddRoundEnd] = useState("");
  const [addRoundAuto, setAddRoundAuto] = useState(true);
  const [editableRounds, setEditableRounds] = useState<ClassroomRound[]>([]);
  const [roundsDirty, setRoundsDirty] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const serverOffsetMsRef = useRef<number>(0);
  const refreshSeqRef = useRef(0);
  const activeClassroomRef = useRef<ClassroomSessionData | null>(null);
  activeClassroomRef.current = activeClassroom;

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now() + serverOffsetMsRef.current), 1000);
    return () => clearInterval(tick);
  }, []);

  const handleUpdateRoundField = (
    idx: number,
    patch: Partial<Pick<ClassroomRound, "scheduledStartTime" | "scheduledEndTime" | "autoLaunch" | "customSetCount">>
  ) => {
    if (!activeClassroom || activeClassroom.roundsLocked) return;
    setEditableRounds((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
    setRoundsDirty(true);
  };

  useEffect(() => {
    if (!activeClassroom) {
      setEditableRounds([]);
      setRoundsDirty(false);
      return;
    }
    if (!roundsDirty) {
      setEditableRounds(activeClassroom.rounds || []);
    }
  }, [activeClassroom, roundsDirty]);

  useEffect(() => {
    setRoundsDirty(false);
    setEditingMode(false);
  }, [selectedCode]);

  // Live Screen + Webcam Monitor scoped strictly to the Classroom Code
  const proctorMonitor = useAdminProctorMonitor(
    activeClassroom?.classroomCode || "",
    Boolean(activeClassroom?.classroomCode)
  );

  const loadAll = useCallback((showRefreshSpinner = false) => {
    setLoading((prev) => prev && cachedClassroomsList.length === 0);
    setLoadingCatalog((prev) => prev && cachedClassroomCatalog.length === 0);
    if (showRefreshSpinner) setIsRefreshing(true);

    // 1. Load classrooms first & render immediately without waiting for exam catalog
    const p1 = classroomApi
      .listClassrooms()
      .then((listRes) => {
        const roomsList: ClassroomSessionData[] = listRes.classrooms || [];
        cachedClassroomsList = roomsList;
        setClassrooms(roomsList);
        if (roomsList.length > 0) {
          const current = selectedCodeRef.current;
          const matched = current && roomsList.find((r) => r.classroomCode === current);
          const targetRoom = matched || roomsList[0];
          setSelectedCode(targetRoom.classroomCode);
          setActiveClassroom((prev) =>
            prev && prev.classroomCode === targetRoom.classroomCode ? prev : targetRoom
          );
        } else {
          setCreatingMode(true);
        }
      })
      .catch((err) => {
        console.error("Failed to load classrooms:", err);
      })
      .finally(() => {
        setLoading(false);
      });

    // 2. Load exam catalog independently in parallel for dropdowns
    const p2 = classroomApi
      .getCatalog()
      .then((catRes) => {
        const examsList: ClassroomCatalogExamItem[] = catRes.exams || [];
        cachedClassroomCatalog = examsList;
        setCatalogExams(examsList);
        if (examsList.length > 0) {
          setAddRoundType((prevType) => {
            if (examsList.some((e) => e.examType === prevType)) return prevType;
            return examsList[0].examType;
          });
        }
      })
      .catch((err) => {
        console.error("Failed to load classroom exam catalog:", err);
      })
      .finally(() => {
        setLoadingCatalog(false);
      });

    if (showRefreshSpinner) {
      Promise.allSettled([p1, p2]).finally(() => setIsRefreshing(false));
    }
  }, []);

  const refreshActiveClassroom = useCallback(async (codeToFetch?: string, isSwitch = false) => {
    const code = codeToFetch || selectedCodeRef.current;
    if (!code) return;
    const seq = ++refreshSeqRef.current;
    if (isSwitch) setIsSwitchingClassroom(true);
    try {
      const res = await classroomApi.getClassroomState(code);
      if (seq !== refreshSeqRef.current || selectedCodeRef.current !== code) return;
      if ((res as any)?.serverTime) {
        const srv = new Date((res as any).serverTime).getTime();
        if (Number.isFinite(srv)) serverOffsetMsRef.current = srv - Date.now();
      }
      if (res?.classroom) {
        setActiveClassroom(res.classroom);
        setClassrooms((prev) => {
          const updated = prev.map((c) =>
            c.classroomCode === res.classroom.classroomCode ? res.classroom : c
          );
          cachedClassroomsList = updated;
          return updated;
        });
      }
    } catch (err) {
      if (seq === refreshSeqRef.current) {
        console.error("Failed to refresh classroom:", err);
      }
    } finally {
      if (isSwitch && seq === refreshSeqRef.current) setIsSwitchingClassroom(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedCode) {
      setActiveClassroom(null);
      return;
    }
    const cachedMatch = cachedClassroomsList.find((c) => c.classroomCode === selectedCode);
    if (cachedMatch) {
      setActiveClassroom(cachedMatch);
    }
    void refreshActiveClassroom(selectedCode, true);
    const interval = setInterval(() => {
      void refreshActiveClassroom(selectedCode, false);
    }, 3500);
    return () => clearInterval(interval);
  }, [selectedCode, refreshActiveClassroom]);

  const roundTypeCounts = useMemo(() => {
    const counts: Record<"cbt" | "notepad" | "coding" | "interview", number> = {
      cbt: 0,
      notepad: 0,
      coding: 0,
      interview: 0,
    };
    for (const ex of catalogExams) {
      if (ex.examType in counts) counts[ex.examType] += 1;
    }
    return counts;
  }, [catalogExams]);

  const filteredCatalogExams = useMemo(
    () => catalogExams.filter((ex) => ex.examType === addRoundType),
    [catalogExams, addRoundType]
  );

  const selectedCatalogExam = useMemo(
    () =>
      filteredCatalogExams.find((ex) => ex.examCode === addRoundExamCode) ||
      filteredCatalogExams[0] ||
      null,
    [filteredCatalogExams, addRoundExamCode]
  );

  useEffect(() => {
    if (filteredCatalogExams.length === 0) {
      setAddRoundExamCode("");
      return;
    }
    if (!filteredCatalogExams.some((ex) => ex.examCode === addRoundExamCode)) {
      setAddRoundExamCode(filteredCatalogExams[0].examCode);
    }
  }, [filteredCatalogExams, addRoundExamCode]);

  const addDraftRound = () => {
    const chosen = selectedCatalogExam;
    if (!chosen) return;
    const isNotepad = chosen.examType === "notepad";
    const dynamicLabels = isNotepad && Array.isArray(chosen.setLabels) ? chosen.setLabels : [];
    const baseStart = new Date(Date.now() + draftRounds.length * 60 * 60 * 1000);
    const baseEnd = new Date(baseStart.getTime() + (chosen.durationMinutes || 60) * 60 * 1000);
    setDraftRounds((prev) => [
      ...prev,
      {
        examCode: chosen.examCode,
        examType: chosen.examType,
        scheduledStartTime: addRoundStart || toLocalDateTimeInput(baseStart),
        scheduledEndTime: addRoundEnd || toLocalDateTimeInput(baseEnd),
        autoLaunch: addRoundAuto,
        customSetCount: isNotepad ? dynamicLabels.length : 1,
        customSetLabelsInput: dynamicLabels.join(", "),
        customQuestionsPerStudent: 0,
      },
    ]);
  };

  const handleCreateClassroom = async () => {
    if (!newTitle.trim()) {
      Swal.fire("Enter Classroom Title", "Please enter a name for the classroom.", "info");
      return;
    }
    beginOp("creating", "Creating classroom & generating access code...");
    try {
      const res = await classroomApi.createClassroom({
        classroomCode: newCustomCode.trim().toUpperCase(),
        title: newTitle.trim(),
        roomName: newRoomName.trim() || "Hall A",
        rows: newRows,
        columns: newCols,
        neighborMode: newNeighborMode,
        seatingOrderMode: newOrderMode,
        rounds: draftRounds.map((r) => ({
          examCode: r.examCode,
          examType: r.examType,
          scheduledStartTime: r.scheduledStartTime ? new Date(r.scheduledStartTime).toISOString() : null,
          scheduledEndTime: r.scheduledEndTime ? new Date(r.scheduledEndTime).toISOString() : null,
          autoLaunch: r.autoLaunch,
          customSetCount: r.customSetCount,
          customSetLabels: r.customSetLabelsInput.split(",").map((s) => s.trim()).filter(Boolean),
          customQuestionsPerStudent: r.customQuestionsPerStudent,
        })),
      });
      setCreatingMode(false);
      setNewCustomCode("");
      setDraftRounds([]);
      setClassrooms((prev) => [res.classroom, ...prev]);
      setSelectedCode(res.classroom.classroomCode);
      setActiveClassroom(res.classroom);
      Swal.fire({
        title: "Classroom Created",
        html: `Share Classroom Code <strong style="font-size:18px;color:#4f46e5">${res.classroom.classroomCode}</strong> with students so they can request entry.`,
        icon: "success",
      });
    } catch (err: any) {
      Swal.fire("Creation Failed", err?.message || "Unable to create classroom.", "error");
    } finally {
      endOp();
    }
  };

  const handleAdmitAction = async (
    action: "admit" | "reject" | "terminate" | "admit_all" | "reject_all" | "remove" | "reinstate",
    emails: string[] = []
  ) => {
    if (!activeClassroom) return;
    const opKey =
      action === "admit_all" || action === "reject_all"
        ? action
        : `${action}:${emails[0] || ""}`;
    const opLabel =
      action === "admit_all"
        ? `Approving ${pendingList.length} pending student(s)...`
        : action === "reject_all"
          ? `Rejecting ${pendingList.length} pending request(s)...`
          : action === "admit"
            ? "Approving student into classroom..."
            : action === "reject"
              ? "Declining entry request..."
              : action === "remove"
                ? "Removing student from classroom..."
                : action === "reinstate"
                  ? "Allowing student to re-enter classroom..."
                  : "Updating participant status...";
    beginOp(opKey, opLabel);
    try {
      const res = await classroomApi.admitParticipants(activeClassroom.classroomCode, { action, emails });
      setActiveClassroom(res.classroom);
    } catch (err: any) {
      Swal.fire("Update Failed", err?.message || "Failed to update admission status.", "error");
    } finally {
      endOp();
    }
  };

  const handleRemoveStudent = async (student: ClassroomParticipant) => {
    if (!activeClassroom) return;
    const confirm = await Swal.fire({
      title: "Remove Student?",
      text: `Remove ${student.studentName || student.studentEmail} from classroom ${activeClassroom.classroomCode}? Their seat assignment will be cleared.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "Remove Student",
    });
    if (!confirm.isConfirmed) return;
    await handleAdmitAction("remove", [student.studentEmail]);
  };

  const handleTerminateStudent = async (student: ClassroomParticipant) => {
    if (!activeClassroom) return;
    const confirm = await Swal.fire({
      title: "Terminate Student for Copying?",
      html: `
        <div style="text-align:left;font-size:13px;color:#334155;line-height:1.5">
          <p style="margin-bottom:6px;">
            Terminate <strong>${student.studentName || student.studentEmail}</strong> from classroom <strong>${activeClassroom.classroomCode}</strong>?
          </p>
          <p style="color:#be123c;font-weight:600;">
            They will be removed from their desk and permanently blocked from rejoining or writing any further rounds in this classroom.
          </p>
        </div>
      `,
      icon: "error",
      showCancelButton: true,
      confirmButtonColor: "#be123c",
      confirmButtonText: "Terminate Student",
    });
    if (!confirm.isConfirmed) return;
    await handleAdmitAction("terminate", [student.studentEmail]);
  };

  const handleReinstateStudent = async (student: ClassroomParticipant) => {
    if (!activeClassroom) return;
    const confirm = await Swal.fire({
      title: "Allow Student to Re-Enter?",
      text: `Re-admit ${student.studentName || student.studentEmail} into classroom ${activeClassroom.classroomCode}? Their classroom strikes will be reset to 0 and they will be assigned an open desk.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#059669",
      confirmButtonText: "Allow Re-Enter",
    });
    if (!confirm.isConfirmed) return;
    // Clear any local browser auto-launch block flags for this classroom
    try {
      const prefix = `sep_cls_blocked_${activeClassroom.classroomCode}_`;
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(prefix)) sessionStorage.removeItem(k);
      }
    } catch {}
    await handleAdmitAction("reinstate", [student.studentEmail]);
  };

  const handleAssignSeating = async (reshuffle = true) => {
    if (!activeClassroom) return;
    beginOp("assignSeating", activeClassroom.seatingConfig.seatingAssigned ? "Reshuffling classroom seating order..." : "Assigning classroom seating order...");
    try {
      const res = await classroomApi.assignSeating(activeClassroom.classroomCode, { reshuffle });
      setActiveClassroom(res.classroom);
      Swal.fire("Seating Order Assigned", res.message, "success");
    } catch (err: any) {
      Swal.fire("Seating Failed", err?.message || "Unable to assign classroom seating.", "error");
    } finally {
      endOp();
    }
  };

  const handleAddRoundToLiveClassroom = async () => {
    if (!activeClassroom || !addRoundExamCode) return;
    const chosen = catalogExams.find((e) => e.examCode === addRoundExamCode);
    if (!chosen) return;

    const isNotepad = chosen.examType === "notepad";
    const dynamicLabels = isNotepad && Array.isArray(chosen.setLabels) ? chosen.setLabels : [];
    const existingPayload = activeClassroom.rounds.map((r) => ({ ...r }));
    existingPayload.push({
      roundIndex: existingPayload.length + 1,
      examCode: chosen.examCode,
      examId: chosen.examId,
      examTitle: chosen.title,
      examType: chosen.examType,
      scheduledStartTime: addRoundStart ? new Date(addRoundStart).toISOString() : null,
      scheduledEndTime: addRoundEnd ? new Date(addRoundEnd).toISOString() : null,
      autoLaunch: addRoundAuto,
      customSetCount: isNotepad ? dynamicLabels.length : 1,
      customSetLabels: dynamicLabels,
      customQuestionsPerStudent: 0,
      status: "scheduled",
    });

    beginOp("addRound", `Adding ${chosen.title} to timetable...`);
    try {
      const res = await classroomApi.updateRounds(activeClassroom.classroomCode, { rounds: existingPayload });
      setActiveClassroom(res.classroom);
      setAddRoundStart("");
      setAddRoundEnd("");
    } catch (err: any) {
      Swal.fire("Add Round Failed", err?.message || "Unable to add round.", "error");
    } finally {
      endOp();
    }
  };

  const handleLaunchRound = async (roundIndex: number) => {
    if (!activeClassroom) return;
    beginOp(`launch:${roundIndex}`, `Allocating sets & launching Round ${roundIndex} live...`);
    try {
      const res = await classroomApi.launchRound(activeClassroom.classroomCode, roundIndex);
      setActiveClassroom(res.classroom);
      Swal.fire("Round Launched Live", res.message, "success");
    } catch (err: any) {
      Swal.fire("Launch Failed", err?.message || "Unable to launch round.", "error");
    } finally {
      endOp();
    }
  };

  const handleCloseRound = async (roundIndex: number) => {
    if (!activeClassroom) return;
    beginOp(`close:${roundIndex}`, `Closing Round ${roundIndex}...`);
    try {
      const res = await classroomApi.closeRound(activeClassroom.classroomCode, roundIndex);
      setActiveClassroom(res.classroom);
    } catch (err: any) {
      Swal.fire("Close Failed", err?.message || "Unable to close round.", "error");
    } finally {
      endOp();
    }
  };

  const handleDeleteRound = async (roundIndex: number, examTitle: string, isLive: boolean) => {
    if (!activeClassroom || activeClassroom.roundsLocked) return;
    const confirm = await Swal.fire({
      title: `Delete Round ${roundIndex}?`,
      text: isLive
        ? `"${examTitle}" is currently LIVE. Deleting it will remove it from this classroom immediately.`
        : `Remove "${examTitle}" from ${activeClassroom.classroomCode}? Remaining rounds will be renumbered automatically.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "Delete Round",
    });
    if (!confirm.isConfirmed) return;

    const baseList = roundsDirty ? editableRounds : activeClassroom.rounds;
    const remainingRounds = baseList
      .filter((r) => r.roundIndex !== roundIndex)
      .map((r) => ({ ...r }));

    beginOp(`delete:${roundIndex}`, `Deleting Round ${roundIndex}...`);
    try {
      const res = await classroomApi.updateRounds(activeClassroom.classroomCode, { rounds: remainingRounds });
      setActiveClassroom(res.classroom);
      setEditableRounds(res.classroom.rounds || []);
      setRoundsDirty(false);
    } catch (err: any) {
      Swal.fire("Delete Failed", err?.message || "Unable to delete round.", "error");
    } finally {
      endOp();
    }
  };

  const handleMoveRound = (idx: number, direction: -1 | 1) => {
    if (!activeClassroom || activeClassroom.roundsLocked) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= editableRounds.length) return;
    const next = [...editableRounds];
    const tmp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = tmp;
    setEditableRounds(next);
    setRoundsDirty(true);
  };

  const handleSaveRounds = async (lockRounds: boolean) => {
    if (!activeClassroom) return;
    beginOp(
      lockRounds ? "saveLock" : "saveOrder",
      lockRounds ? "Saving & locking round sequence..." : "Saving round order..."
    );
    try {
      const res = await classroomApi.updateRounds(activeClassroom.classroomCode, {
        rounds: editableRounds,
        lockRounds,
      });
      setActiveClassroom(res.classroom);
      setEditableRounds(res.classroom.rounds || []);
      setRoundsDirty(false);
      Swal.fire({
        title: lockRounds ? "Rounds Saved & Locked" : "Round Order Saved",
        text: lockRounds
          ? "The round sequence is now locked. Unlock anytime to make changes."
          : "Updated round order has been saved.",
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Save Failed", err?.message || "Unable to save round order.", "error");
    } finally {
      endOp();
    }
  };

  const handleToggleRoundsLock = async (locked: boolean) => {
    if (!activeClassroom) return;
    beginOp(locked ? "saveLock" : "unlockRounds", locked ? "Locking rounds..." : "Unlocking rounds for editing...");
    try {
      const res = await classroomApi.setRoundsLock(activeClassroom.classroomCode, locked);
      setActiveClassroom(res.classroom);
      setEditableRounds(res.classroom.rounds || []);
      setRoundsDirty(false);
    } catch (err: any) {
      Swal.fire("Lock Update Failed", err?.message || "Unable to update lock state.", "error");
    } finally {
      endOp();
    }
  };

  const handleDeskClick = async (row: number, col: number, label: string, blocked: boolean) => {
    if (!activeClassroom || actionBusy) return;
    const findOccupant = (r: number, c: number) =>
      (activeClassroom.participants || []).find(
        (p) => p.status === "admitted" && p.seatRow === r && p.seatCol === c
      );

    if (editTool === "block") {
      const occ = findOccupant(row, col);
      const confirm = await Swal.fire({
        title: blocked ? `Unblock Seat ${label}?` : `Block Seat ${label}?`,
        text: blocked
          ? `Make desk ${label} available for student seating again?`
          : occ
            ? `${occ.studentName || occ.studentEmail} is currently seated at ${label}. Blocking this seat will clear their desk assignment.`
            : `Mark desk ${label} as blocked so no student will be assigned to it?`,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: blocked ? "#4f46e5" : "#e11d48",
        confirmButtonText: blocked ? "Unblock Seat" : "Block Seat",
      });
      if (!confirm.isConfirmed) return;

      beginOp(`desk:${row}:${col}`, blocked ? `Unblocking seat ${label}...` : `Blocking seat ${label}...`);
      try {
        const res = await classroomApi.swapOrBlockDesk(activeClassroom.classroomCode, {
          action: "toggle_block",
          seatA: { row, col },
        });
        setActiveClassroom(res.classroom);
      } catch (err) {
        console.error(err);
      } finally {
        endOp();
      }
      return;
    }

    if (blocked) return;
    if (!swapFirst) {
      setSwapFirst({ row, col, label });
      return;
    }
    if (swapFirst.row === row && swapFirst.col === col) {
      setSwapFirst(null);
      return;
    }

    const occA = findOccupant(swapFirst.row, swapFirst.col);
    const occB = findOccupant(row, col);
    const nameA = occA ? occA.studentName || occA.studentEmail : "Empty Desk";
    const nameB = occB ? occB.studentName || occB.studentEmail : "Empty Desk";

    const confirmSwap = await Swal.fire({
      title: `Swap ${swapFirst.label} ↔ ${label}?`,
      html: `
        <div style="font-size:13px;color:#334155;line-height:1.6;">
          <div><strong>${swapFirst.label}:</strong> ${nameA}</div>
          <div><strong>${label}:</strong> ${nameB}</div>
        </div>
      `,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#4f46e5",
      confirmButtonText: "Swap Desks",
    });
    if (!confirmSwap.isConfirmed) {
      setSwapFirst(null);
      return;
    }

    beginOp(`desk:${row}:${col}`, `Swapping ${swapFirst.label} ↔ ${label}...`);
    try {
      const res = await classroomApi.swapOrBlockDesk(activeClassroom.classroomCode, {
        action: "swap",
        seatA: { row: swapFirst.row, col: swapFirst.col },
        seatB: { row, col },
      });
      setSwapFirst(null);
      setActiveClassroom(res.classroom);
    } catch (err) {
      setSwapFirst(null);
      console.error(err);
    } finally {
      endOp();
    }
  };

  const copyCode = (txt: string, key = "code") => {
    navigator.clipboard?.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    Swal.fire({ title: "Copied", text: `${txt} copied to clipboard`, icon: "success", timer: 1200, showConfirmButton: false });
  };

  const openEditClassroom = () => {
    if (!activeClassroom) return;
    setEditTitle(activeClassroom.title || "");
    setEditRoomName(activeClassroom.roomName || "Hall A");
    setEditRows(activeClassroom.seatingConfig?.rows || 5);
    setEditCols(activeClassroom.seatingConfig?.columns || 6);
    setEditNeighborMode(activeClassroom.seatingConfig?.neighborMode || "8-way");
    setEditOrderMode(activeClassroom.seatingConfig?.seatingOrderMode || "fisher_yates");
    setCreatingMode(false);
    setEditingMode(true);
  };

  const handleSaveEditClassroom = async () => {
    if (!activeClassroom) return;
    if (!editTitle.trim()) {
      Swal.fire("Enter Classroom Title", "Please enter a name for the classroom.", "info");
      return;
    }
    const targetCode = activeClassroom.classroomCode;
    beginOp("editClassroom", `Saving changes to classroom ${targetCode}...`);
    try {
      const res = await classroomApi.updateClassroom(targetCode, {
        title: editTitle.trim(),
        roomName: editRoomName.trim() || "Hall A",
        rows: Math.max(1, Math.min(40, Number(editRows) || 1)),
        columns: Math.max(1, Math.min(40, Number(editCols) || 1)),
        neighborMode: editNeighborMode,
        seatingOrderMode: editOrderMode,
      });
      if (res?.classroom) {
        setActiveClassroom(res.classroom);
        setClassrooms((prev) => {
          const updated = prev.map((c) =>
            c.classroomCode === res.classroom.classroomCode ? res.classroom : c
          );
          cachedClassroomsList = updated;
          return updated;
        });
      }
      setEditingMode(false);
      Swal.fire({
        title: "Classroom Updated",
        text: `${targetCode} details have been saved.`,
        icon: "success",
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Update Failed", err?.message || "Unable to update classroom details.", "error");
    } finally {
      endOp();
    }
  };

  const handleEndClassroomDrive = async () => {
    if (!activeClassroom) return;
    const confirm = await Swal.fire({
      title: `End Classroom Drive ${activeClassroom.classroomCode}?`,
      text: "This will close all live rounds, mark the drive completed, and stop all connected student camera/screen streams.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "End Drive",
    });
    if (!confirm.isConfirmed) return;
    beginOp("endDrive", `Ending classroom drive ${activeClassroom.classroomCode}...`);
    try {
      const res = await classroomApi.endDrive(activeClassroom.classroomCode);
      if (res?.classroom) {
        setActiveClassroom(res.classroom);
        setClassrooms((prev) => {
          const updated = prev.map((c) =>
            c.classroomCode === res.classroom.classroomCode ? res.classroom : c
          );
          cachedClassroomsList = updated;
          return updated;
        });
      }
      Swal.fire({
        title: "Drive Completed",
        text: res?.message || "All live rounds closed.",
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("End Drive Failed", err?.message || "Unable to end classroom drive.", "error");
    } finally {
      endOp();
    }
  };

  const handleDeleteClassroom = async () => {
    if (!activeClassroom) return;
    const targetCode = activeClassroom.classroomCode.trim().toUpperCase();
    const targetTitle = activeClassroom.title;

    const result = await Swal.fire({
      title: "Delete Classroom?",
      html: `
        <div style="text-align:left;font-size:13px;color:#334155;line-height:1.5">
          <p style="margin-bottom:8px;">
            This will permanently delete <strong>${targetTitle}</strong> (<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;font-weight:700;color:#e11d48">${targetCode}</code>), its seating grid, entry queue, and scheduled rounds.
          </p>
          <p style="margin-bottom:6px;font-weight:600;color:#0f172a;">
            Type <span style="font-family:monospace;color:#e11d48">${targetCode}</span> to confirm deletion:
          </p>
        </div>
      `,
      input: "text",
      inputPlaceholder: targetCode,
      inputAttributes: {
        autocapitalize: "characters",
        autocomplete: "off",
        spellcheck: "false",
      },
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete Classroom",
      confirmButtonColor: "#e11d48",
      cancelButtonText: "Cancel",
      didOpen: () => {
        const input = Swal.getInput();
        const confirmBtn = Swal.getConfirmButton();
        if (confirmBtn) confirmBtn.disabled = true;
        if (input && confirmBtn) {
          input.addEventListener("input", () => {
            confirmBtn.disabled = input.value.trim().toUpperCase() !== targetCode;
          });
        }
      },
      preConfirm: (val) => {
        if ((val || "").trim().toUpperCase() !== targetCode) {
          Swal.showValidationMessage(`Please type ${targetCode} exactly to confirm.`);
          return false;
        }
        return true;
      },
    });

    if (!result.isConfirmed) return;

    beginOp("deleteClassroom", `Deleting classroom ${targetCode}...`);
    try {
      await classroomApi.deleteClassroom(targetCode);
      const remaining = classrooms.filter((c) => c.classroomCode !== targetCode);
      cachedClassroomsList = remaining;
      setClassrooms(remaining);
      setRoundsDirty(false);
      setSwapFirst(null);
      if (remaining.length > 0) {
        setSelectedCode(remaining[0].classroomCode);
        setActiveClassroom(remaining[0]);
      } else {
        setSelectedCode("");
        setActiveClassroom(null);
        setCreatingMode(true);
      }
      Swal.fire({
        title: "Classroom Deleted",
        text: `${targetCode} has been permanently removed.`,
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Delete Failed", err?.message || "Unable to delete classroom.", "error");
    } finally {
      endOp();
    }
  };

  const pendingList = useMemo(
    () => (activeClassroom?.participants || []).filter((p) => p.status === "pending"),
    [activeClassroom]
  );
  const admittedList = useMemo(
    () => (activeClassroom?.participants || []).filter((p) => p.status === "admitted"),
    [activeClassroom]
  );
  const terminatedList = useMemo(
    () => (activeClassroom?.participants || []).filter((p) => p.status === "terminated"),
    [activeClassroom]
  );

  const deskGrid = useMemo(() => {
    if (!activeClassroom) return [];
    const rows = activeClassroom.seatingConfig?.rows || 5;
    const cols = activeClassroom.seatingConfig?.columns || 6;
    const blockedSet = new Set(
      (activeClassroom.seatingConfig?.blockedSeats || []).map((b) => `${b.row}:${b.col}`)
    );
    const byCoord = new Map<string, ClassroomParticipant>();
    for (const p of admittedList) {
      if (p.seatRow > 0 && p.seatCol > 0) {
        byCoord.set(`${p.seatRow}:${p.seatCol}`, p);
      }
    }
    const cells: Array<{
      row: number;
      col: number;
      label: string;
      blocked: boolean;
      occupant?: ClassroomParticipant;
      assignedSet?: string;
    }> = [];
    const liveRoundType = (activeClassroom.rounds || []).find(
      (r) => r.status === "live" || r.roundIndex === activeClassroom.activeRoundIndex
    )?.examType;
    for (let r = 1; r <= rows; r++) {
      const rowAlpha = r <= 26 ? String.fromCharCode(64 + r) : `R${r}`;
      for (let c = 1; c <= cols; c++) {
        const label = `${rowAlpha}${c}`;
        const occ = byCoord.get(`${r}:${c}`);
        const seatAlloc = occ ? activeClassroom.activeSeatMap?.[occ.studentEmail] : undefined;
        cells.push({
          row: r,
          col: c,
          label,
          blocked: blockedSet.has(`${r}:${c}`),
          occupant: occ,
          assignedSet: occ ? formatAllocationBadge(seatAlloc, liveRoundType) : "",
        });
      }
    }
    return cells;
  }, [activeClassroom, admittedList]);

  const handleTerminateRef = useRef(handleTerminateStudent);
  handleTerminateRef.current = handleTerminateStudent;
  const handleRemoveRef = useRef(handleRemoveStudent);
  handleRemoveRef.current = handleRemoveStudent;

  const getTileMeta = useCallback((email: string) => {
    const room = activeClassroomRef.current;
    if (!room) return undefined;
    const key = email.toLowerCase();
    const p = (room.participants || []).find(
      (x) => x.studentEmail.toLowerCase() === key
    );
    if (!p) return undefined;
    const seatAlloc = room.activeSeatMap?.[key];
    const liveRoundType = (room.rounds || []).find(
      (r) => r.status === "live" || r.roundIndex === room.activeRoundIndex
    )?.examType;
    return {
      seatLabel: p.seatLabel,
      assignedSet: formatAllocationBadge(seatAlloc, liveRoundType),
      roundStatus: p.currentRoundStatus,
      violationCount: p.violationCount || 0,
      lastViolationReason: p.lastViolationReason || "",
    };
  }, []);

  const handleGridTerminate = useCallback((email: string, name?: string) => {
    const room = activeClassroomRef.current;
    const p = (room?.participants || []).find(
      (x) => x.studentEmail.toLowerCase() === email.toLowerCase()
    );
    void handleTerminateRef.current(
      p || {
        studentEmail: email.toLowerCase(),
        studentName: name || email,
        registerId: "",
        status: "admitted",
        seatRow: 0,
        seatCol: 0,
        seatLabel: "",
        currentRoundStatus: "in_exam",
      }
    );
  }, []);

  const handleGridRemove = useCallback((email: string, name?: string) => {
    const room = activeClassroomRef.current;
    const p = (room?.participants || []).find(
      (x) => x.studentEmail.toLowerCase() === email.toLowerCase()
    );
    void handleRemoveRef.current(
      p || {
        studentEmail: email.toLowerCase(),
        studentName: name || email,
        registerId: "",
        status: "admitted",
        seatRow: 0,
        seatCol: 0,
        seatLabel: "",
        currentRoundStatus: "in_exam",
      }
    );
  }, []);

  return (
    <div className="space-y-4 text-left">
      {/* Top Classroom Switcher & Code Banner */}
      <div className="bg-slate-900 text-white px-5 py-4 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-tight">
              Live Classroom Control Center • Code Entry, Admit Gate, Seating &amp; Multi-Round Proctoring
            </h2>
            <p className="text-[11px] text-slate-400">
              Generate a Classroom Code, accept students entering the hall, lock seating order, allocate rounds sequentially or on schedule, and watch live screen + webcam feeds in one place.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {classrooms.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                value={selectedCode}
                disabled={isSwitchingClassroom}
                onChange={(e) => {
                  setCreatingMode(false);
                  setSelectedCode(e.target.value);
                }}
                className="h-8 px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-white disabled:opacity-60"
              >
                {classrooms.map((c) => (
                  <option key={c.classroomCode} value={c.classroomCode}>
                    {c.classroomCode} — {c.title} ({c.participants.filter((p) => p.status === "admitted").length} admitted)
                  </option>
                ))}
              </select>
              {isSwitchingClassroom && (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-300 shrink-0" />
              )}
            </div>
          )}
          <Button
            size="sm"
            onClick={() => setCreatingMode((v) => !v)}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold h-8 gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingMode ? "Close Builder" : "New Classroom"}
          </Button>
          <Button
            size="sm"
            onClick={() => loadAll(true)}
            disabled={loading || isRefreshing}
            className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold h-8 gap-1.5 border border-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing && <span className="text-[11px]">Syncing...</span>}
          </Button>
        </div>
      </div>

      {/* Create New Classroom Form */}
      {creatingMode && (
        <Card className="border-2 border-indigo-200 bg-white rounded-2xl shadow-sm">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">Create Live Virtual Classroom</h3>
              <button
                type="button"
                onClick={() => setCreatingMode(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
              <div className="sm:col-span-2">
                <Label className="text-[11px] font-bold uppercase text-slate-500">Classroom Title</Label>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} className="mt-1 h-9 text-xs font-semibold" />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Room / Hall</Label>
                <Input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} className="mt-1 h-9 text-xs font-semibold" />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Custom Code (Opt.)</Label>
                <Input
                  value={newCustomCode}
                  onChange={(e) => setNewCustomCode(e.target.value.toUpperCase())}
                  placeholder="Auto CLS-XXXX"
                  className="mt-1 h-9 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Rows</Label>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={newRows}
                  onChange={(e) => setNewRows(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Columns</Label>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={newCols}
                  onChange={(e) => setNewCols(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Seating Algorithm</Label>
                <select
                  value={newOrderMode}
                  onChange={(e) => setNewOrderMode(e.target.value as any)}
                  className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 text-xs font-semibold"
                >
                  <option value="fisher_yates">Fisher–Yates Shuffle O(n)</option>
                  <option value="register_id">Register ID Order</option>
                  <option value="snake">Snake / Serpentine</option>
                </select>
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Neighbor Check</Label>
                <select
                  value={newNeighborMode}
                  onChange={(e) => setNewNeighborMode(e.target.value as any)}
                  className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 text-xs font-semibold"
                >
                  <option value="8-way">8-Way Surrounding</option>
                  <option value="4-way">4-Way Cardinal</option>
                </select>
              </div>
            </div>

            {/* Schedule Rounds Section */}
            <div className="border-t border-slate-100 pt-3 space-y-2.5">
              <div className="text-xs font-extrabold uppercase text-slate-700">
                Select Exams &amp; Timings for Classroom Rounds
              </div>
              <div className="space-y-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-3">
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Round Type</Label>
                    <select
                      value={addRoundType}
                      onChange={(e) =>
                        setAddRoundType(e.target.value as "cbt" | "notepad" | "coding" | "interview")
                      }
                      className="mt-1 w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-bold"
                    >
                      <option value="cbt">CBT Assessment ({roundTypeCounts.cbt})</option>
                      <option value="notepad">NotePad Code ({roundTypeCounts.notepad})</option>
                      <option value="coding">Coding LeetCode ({roundTypeCounts.coding})</option>
                      <option value="interview">AI Voice Interview ({roundTypeCounts.interview})</option>
                    </select>
                  </div>
                  <div className="sm:col-span-6">
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Question Paper</Label>
                    <select
                      value={addRoundExamCode}
                      onChange={(e) => setAddRoundExamCode(e.target.value)}
                      disabled={filteredCatalogExams.length === 0}
                      className="mt-1 w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-bold disabled:opacity-60"
                    >
                      {filteredCatalogExams.length === 0 && (
                        <option value="">No papers in this round type</option>
                      )}
                      {filteredCatalogExams.map((ex) => (
                        <option key={`${ex.examType}-${ex.examCode}`} value={ex.examCode}>
                          {ex.title} ({ex.examCode})
                          {ex.examType === "notepad" && (ex.setCount || 0) > 0
                            ? ` — ${ex.setCount} Sets`
                            : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <Button
                      type="button"
                      size="sm"
                      disabled={!addRoundExamCode}
                      onClick={addDraftRound}
                      className="w-full h-9 px-3 bg-slate-900 text-white text-xs font-bold gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Round
                    </Button>
                  </div>
                </div>
                {selectedCatalogExam && (
                  addRoundType === "notepad" ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-purple-50 border border-purple-200 text-purple-900 px-2.5 py-1.5 rounded-lg">
                      <Layers className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                      <span className="font-bold">
                        Auto-detected {selectedCatalogExam.setCount || 0} Set{(selectedCatalogExam.setCount || 0) === 1 ? "" : "s"} from paper:
                      </span>
                      <span className="font-mono text-[10px]">
                        {(selectedCatalogExam.setLabels || []).join(", ") || "Default"}
                      </span>
                    </div>
                  ) : addRoundType === "cbt" ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-900 px-2.5 py-1.5 rounded-lg">
                      <Shuffle className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                      <span className="font-bold">No Sets • Shuffled Questions &amp; Answer Options</span>
                      <span className="text-[10px] text-indigo-700">
                        ({selectedCatalogExam.questionCount || 0} questions shuffled per student)
                      </span>
                    </div>
                  ) : addRoundType === "coding" ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1.5 rounded-lg">
                      <Shuffle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span className="font-bold">No Sets • Random Problem Draw</span>
                      <span className="text-[10px] text-emerald-700">
                        (Allocates {selectedCatalogExam.drawCount || 0} of {selectedCatalogExam.poolSize || 0} problems per student from exam pattern)
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1.5 rounded-lg">
                      <Radio className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                      <span className="font-bold">Individual AI Voice Interview</span>
                      <span className="text-[10px] text-amber-700">
                        (No sets • {selectedCatalogExam.questionCount || 5} questions • Classroom camera &amp; screen stay live)
                      </span>
                    </div>
                  )
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">Start Date &amp; Time</Label>
                    <Input
                      type="datetime-local"
                      step={1}
                      value={addRoundStart}
                      onChange={(e) => setAddRoundStart(e.target.value)}
                      className="mt-1 h-9 text-xs font-medium bg-white w-full"
                    />
                  </div>
                  <div>
                    <Label className="text-[10px] font-bold uppercase text-slate-500">End Date &amp; Time</Label>
                    <Input
                      type="datetime-local"
                      step={1}
                      value={addRoundEnd}
                      onChange={(e) => setAddRoundEnd(e.target.value)}
                      className="mt-1 h-9 text-xs font-medium bg-white w-full"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="text-slate-400 uppercase mr-1">Quick Set:</span>
                  {[
                    { label: "Start +1m (30m)", offsetMin: 1, durMin: 30 },
                    { label: "Start +5m (60m)", offsetMin: 5, durMin: 60 },
                    { label: "Start +10m (45m)", offsetMin: 10, durMin: 45 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        const s = new Date(Date.now() + p.offsetMin * 60000);
                        const e = new Date(s.getTime() + p.durMin * 60000);
                        setAddRoundStart(toLocalDateTimeInput(s));
                        setAddRoundEnd(toLocalDateTimeInput(e));
                      }}
                      className="px-2 py-0.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors"
                    >
                      {p.label}
                    </button>
                  ))}
                  {(addRoundStart || addRoundEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddRoundStart("");
                        setAddRoundEnd("");
                      }}
                      className="px-2 py-0.5 rounded-md text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {draftRounds.length > 0 && (
                <div className="space-y-1.5">
                  {draftRounds.map((dr, idx) => (
                    <div
                      key={`${dr.examCode}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Badge className="bg-indigo-100 text-indigo-800 font-black">Round {idx + 1}</Badge>
                        <Badge variant="outline" className="uppercase text-[10px]">{dr.examType}</Badge>
                        <span className="font-bold text-slate-900">{dr.examCode}</span>
                        {dr.examType === "notepad" && (
                          <span className="text-purple-700 font-semibold">• {dr.customSetCount} Sets</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <label className="flex items-center gap-1 font-semibold text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={dr.autoLaunch}
                            onChange={(e) =>
                              setDraftRounds((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, autoLaunch: e.target.checked } : x))
                              )
                            }
                          />
                          Auto-Launch on Schedule
                        </label>
                        <button
                          type="button"
                          onClick={() => setDraftRounds((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreatingMode(false)} className="h-9 text-xs font-bold">
                Cancel
              </Button>
              <Button
                type="button"
                disabled={actionBusy}
                onClick={handleCreateClassroom}
                className="h-9 px-5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5"
              >
                {activeOp === "creating" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {activeOp === "creating" ? "Creating Classroom..." : "Generate Classroom Code"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Skeleton Structure While Loading First Classroom Data */}
      {loading && !activeClassroom && !creatingMode && (
        <div className="space-y-4 animate-pulse">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="h-10 w-28 rounded-xl bg-indigo-200/80" />
              <div className="space-y-2">
                <div className="h-4 w-56 rounded bg-slate-200" />
                <div className="h-3 w-40 rounded bg-slate-100" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-24 rounded-lg bg-slate-200" />
              <div className="h-8 w-28 rounded-lg bg-slate-200" />
              <div className="h-8 w-36 rounded-lg bg-indigo-200/80" />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
              <div className="h-4 w-48 rounded bg-slate-200" />
              <div className="h-16 w-full rounded-xl bg-slate-100" />
              <div className="h-3 w-40 rounded bg-slate-200" />
              <div className="h-20 w-full rounded-xl bg-slate-100" />
            </div>
            <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="h-4 w-56 rounded bg-slate-200" />
                <div className="h-7 w-32 rounded-lg bg-slate-200" />
              </div>
              <div className="h-16 w-full rounded-xl bg-slate-100" />
              <div className="h-14 w-full rounded-xl bg-slate-100" />
              <div className="h-14 w-full rounded-xl bg-slate-100" />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <div className="h-4 w-48 rounded bg-slate-200" />
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-100" />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Classroom Control Room */}
      {activeClassroom && (
        <>
          {/* Classroom Code Header Card */}
          <Card className="border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-slate-50 rounded-2xl shadow-sm">
            <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-mono font-black text-base tracking-widest shadow-xs">
                  {activeClassroom.classroomCode}
                </div>
                <div>
                  <div className="text-sm font-black text-slate-900">
                    {activeClassroom.title} • {activeClassroom.roomName}
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span>Pending Approval: <strong className="text-amber-700">{pendingList.length}</strong></span>
                    <span>•</span>
                    <span>Admitted: <strong className="text-emerald-700">{admittedList.length}</strong></span>
                    <span>•</span>
                    <span>Grid: <strong>{activeClassroom.seatingConfig.rows}×{activeClassroom.seatingConfig.columns}</strong></span>
                    {activeClassroom.activeRoundIndex > 0 && (
                      <>
                        <span>•</span>
                        <Badge className="bg-emerald-600 text-white text-[10px] animate-pulse">
                          Round {activeClassroom.activeRoundIndex} Live
                        </Badge>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyCode(activeClassroom.classroomCode, "code")}
                  className="h-8 text-xs font-bold gap-1.5"
                >
                  {copiedKey === "code" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === "code" ? "Copied!" : "Copy Code"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyCode(`${window.location.origin}/classroom/${activeClassroom.classroomCode}`, "url")}
                  className="h-8 text-xs font-bold gap-1.5"
                >
                  {copiedKey === "url" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Layers className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === "url" ? "URL Copied!" : "Copy Join URL"}
                </Button>
                <Button
                  size="sm"
                  disabled={actionBusy || admittedList.length === 0}
                  onClick={() => handleAssignSeating(true)}
                  className="h-8 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                >
                  {activeOp === "assignSeating" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Shuffle className="h-3.5 w-3.5" />
                  )}
                  {activeOp === "assignSeating"
                    ? "Assigning Seating..."
                    : activeClassroom.seatingConfig.seatingAssigned
                      ? "Reshuffle Classroom Seating"
                      : "Assign Seating Order"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionBusy}
                  onClick={openEditClassroom}
                  title={`Edit classroom ${activeClassroom.classroomCode}`}
                  className="h-8 text-xs font-bold gap-1.5"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
                {activeClassroom.status !== "completed" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionBusy}
                    onClick={handleEndClassroomDrive}
                    title={`End classroom drive ${activeClassroom.classroomCode}`}
                    className="h-8 text-xs font-bold gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50"
                  >
                    {activeOp === "endDrive" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Square className="h-3.5 w-3.5" />
                    )}
                    {activeOp === "endDrive" ? "Ending..." : "End Drive"}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionBusy}
                  onClick={handleDeleteClassroom}
                  title={`Delete classroom ${activeClassroom.classroomCode}`}
                  className="h-8 text-xs font-bold gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  {activeOp === "deleteClassroom" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  {activeOp === "deleteClassroom" ? "Deleting..." : "Delete"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Inline Edit Classroom Details Card */}
          {editingMode && (
            <Card className="border-2 border-indigo-200 bg-white rounded-2xl shadow-sm">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900">
                      Edit Classroom Details
                    </h3>
                    <Badge className="bg-indigo-100 text-indigo-800 font-mono text-[10px]">
                      {activeClassroom.classroomCode}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingMode(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <div className="sm:col-span-2">
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Classroom Title</Label>
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="mt-1 h-9 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Room / Hall</Label>
                    <Input
                      value={editRoomName}
                      onChange={(e) => setEditRoomName(e.target.value)}
                      className="mt-1 h-9 text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Rows</Label>
                    <Input
                      type="number"
                      min={1}
                      max={40}
                      value={editRows}
                      onChange={(e) => setEditRows(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                      className="mt-1 h-9 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Columns</Label>
                    <Input
                      type="number"
                      min={1}
                      max={40}
                      value={editCols}
                      onChange={(e) => setEditCols(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                      className="mt-1 h-9 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Neighbor Check</Label>
                    <select
                      value={editNeighborMode}
                      onChange={(e) => setEditNeighborMode(e.target.value as "8-way" | "4-way")}
                      className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                    >
                      <option value="8-way">8-Way Surrounding</option>
                      <option value="4-way">4-Way Cardinal</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <Label className="text-[11px] font-bold uppercase text-slate-500">Seating Algorithm</Label>
                    <select
                      value={editOrderMode}
                      onChange={(e) => setEditOrderMode(e.target.value as "fisher_yates" | "register_id" | "snake")}
                      className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                    >
                      <option value="fisher_yates">Fisher–Yates Shuffle O(n)</option>
                      <option value="register_id">Register ID Order</option>
                      <option value="snake">Snake / Serpentine</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={actionBusy}
                      onClick={() => setEditingMode(false)}
                      className="h-9 text-xs font-bold"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleSaveEditClassroom}
                      className="h-9 px-5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5"
                    >
                      {activeOp === "editClassroom" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      {activeOp === "editClassroom" ? "Saving Changes..." : "Save Changes"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Admission Gate + Round-by-Round Control */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Pending Admission Queue + Admitted Roster */}
            <Card className="xl:col-span-5 border border-slate-200 bg-white rounded-2xl shadow-sm">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-amber-600" />
                    Entry Gate Requests ({pendingList.length} Pending)
                  </span>
                  {pendingList.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        disabled={actionBusy}
                        onClick={() => handleAdmitAction("admit_all")}
                        className="h-7 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold gap-1"
                      >
                        {activeOp === "admit_all" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <UserCheck className="h-3 w-3" />
                        )}
                        {activeOp === "admit_all" ? "Approving..." : `Approve All (${pendingList.length})`}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={() => handleAdmitAction("reject_all")}
                        className="h-7 px-2 text-rose-600 border-rose-200 hover:bg-rose-50 text-[11px] font-bold gap-1"
                      >
                        {activeOp === "reject_all" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <UserX className="h-3 w-3" />
                        )}
                        {activeOp === "reject_all" ? "Rejecting..." : "Reject All"}
                      </Button>
                    </div>
                  )}
                </div>

                {pendingList.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center text-xs text-slate-400">
                    No pending entry requests. Students entering code <strong>{activeClassroom.classroomCode}</strong> will appear here for approval.
                  </div>
                ) : (
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-amber-200 rounded-xl bg-amber-50/30">
                    {pendingList.map((p) => (
                      <div key={p.studentEmail} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{p.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {p.registerId ? `${p.registerId} • ` : ""}{p.studentEmail}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            size="sm"
                            disabled={actionBusy}
                            onClick={() => handleAdmitAction("admit", [p.studentEmail])}
                            className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold gap-1"
                          >
                            {activeOp === `admit:${p.studentEmail}` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            {activeOp === `admit:${p.studentEmail}` ? "Admitting..." : "Accept"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionBusy}
                            onClick={() => handleAdmitAction("reject", [p.studentEmail])}
                            className="h-7 px-2 text-rose-600 border-rose-200 hover:bg-rose-50 text-[10px] font-bold"
                          >
                            {activeOp === `reject:${p.studentEmail}` ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <UserX className="h-3 w-3" />
                            )}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-1 border-t border-slate-100">
                  <div className="text-[11px] font-extrabold uppercase text-slate-600 mb-2">
                    Admitted Students in Hall ({admittedList.length})
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {admittedList.map((p) => {
                      const seatAlloc = activeClassroom.activeSeatMap?.[p.studentEmail];
                      const activeRoundObj =
                        (activeClassroom.rounds || []).find((rr) => rr.status === "live") ||
                        (activeClassroom.rounds || [])[activeClassroom.rounds.length - 1];
                      const realRoundStatus = activeRoundObj
                        ? activeClassroom.submittedByExam?.[activeRoundObj.examCode.toUpperCase()]?.[
                            p.studentEmail.toLowerCase()
                          ]
                        : undefined;
                      const displayStatus =
                        realRoundStatus === "terminated"
                          ? "TERMINATED"
                          : realRoundStatus === "submitted"
                            ? "SUBMITTED"
                            : p.currentRoundStatus;
                      const statusCls =
                        realRoundStatus === "terminated"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : realRoundStatus === "submitted"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : p.currentRoundStatus === "in_exam"
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                              : "";
                      return (
                        <div key={p.studentEmail} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900">{p.studentName}</span>
                            <span className="text-[10px] font-mono text-slate-500 ml-1.5">
                              {p.registerId || p.studentEmail}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {p.seatLabel && (
                              <Badge className="bg-indigo-100 text-indigo-800 text-[9px] font-mono">
                                {p.seatLabel}
                              </Badge>
                            )}
                            {seatAlloc?.assignedSet && (
                              <Badge className="bg-purple-100 text-purple-800 text-[9px]">
                                {seatAlloc.assignedSet}
                              </Badge>
                            )}
                            <Badge variant="outline" className={`text-[9px] uppercase ${statusCls}`}>
                              {displayStatus}
                            </Badge>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionBusy}
                              onClick={() => handleTerminateStudent(p)}
                              title={`Terminate ${p.studentName || p.studentEmail} for copying / malpractice`}
                              className="h-6 w-6 p-0 text-amber-600 hover:text-rose-700 hover:bg-rose-50 ml-0.5"
                            >
                              {activeOp === `terminate:${p.studentEmail}` ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Ban className="h-3 w-3" />
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionBusy}
                              onClick={() => handleRemoveStudent(p)}
                              title={`Remove ${p.studentName || p.studentEmail} from classroom`}
                              className="h-6 w-6 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                            >
                              {activeOp === `remove:${p.studentEmail}` ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <UserMinus className="h-3 w-3" />
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    {admittedList.length === 0 && (
                      <div className="p-3 text-center text-[11px] text-slate-400">No students admitted yet.</div>
                    )}
                  </div>
                </div>

                {terminatedList.length > 0 && (
                  <div className="pt-2 border-t border-rose-100">
                    <div className="text-[11px] font-extrabold uppercase text-rose-700 mb-2 flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Terminated / Barred from Classroom ({terminatedList.length})
                    </div>
                    <div className="max-h-32 overflow-y-auto divide-y divide-rose-100 border border-rose-200 rounded-xl bg-rose-50/40">
                      {terminatedList.map((p) => (
                        <div key={p.studentEmail} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
                          <div className="min-w-0">
                            <span className="font-bold text-rose-900">{p.studentName}</span>
                            <span className="text-[10px] font-mono text-rose-600/80 ml-1.5">
                              {p.registerId || p.studentEmail}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge className="bg-rose-600 text-white text-[9px] uppercase">
                              Terminated
                            </Badge>
                            <Button
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => handleReinstateStudent(p)}
                              className="h-6 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold gap-1"
                            >
                              {activeOp === `reinstate:${p.studentEmail}` ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <UserCheck className="h-3 w-3" />
                              )}
                              {activeOp === `reinstate:${p.studentEmail}` ? "Admitting..." : "Re-Enter"}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Round-by-Round Orchestration */}
            <Card className="xl:col-span-7 border border-slate-200 bg-white rounded-2xl shadow-sm">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-indigo-600" />
                      Round-by-Round Exam Control ({editableRounds.length} Rounds)
                    </span>
                    {activeClassroom.roundsLocked && (
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold gap-1">
                        <Lock className="h-2.5 w-2.5" /> Locked
                      </Badge>
                    )}
                    {roundsDirty && !activeClassroom.roundsLocked && (
                      <Badge className="bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        Unsaved Order
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeClassroom.roundsLocked ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={() => handleToggleRoundsLock(false)}
                        className="h-7 px-2.5 text-[11px] font-bold gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                      >
                        {activeOp === "unlockRounds" ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Unlock className="h-3 w-3" />
                        )}
                        {activeOp === "unlockRounds" ? "Unlocking..." : "Unlock Rounds"}
                      </Button>
                    ) : editableRounds.length > 0 ? (
                      <>
                        {roundsDirty && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={actionBusy}
                            onClick={() => handleSaveRounds(false)}
                            className="h-7 px-2.5 text-[11px] font-bold gap-1 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                          >
                            {activeOp === "saveOrder" ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Save className="h-3 w-3" />
                            )}
                            {activeOp === "saveOrder" ? "Saving..." : "Save Order"}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          disabled={actionBusy}
                          onClick={() => handleSaveRounds(true)}
                          className="h-7 px-2.5 text-[11px] font-bold gap-1 bg-slate-900 hover:bg-slate-800 text-white"
                        >
                          {activeOp === "saveLock" ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Lock className="h-3 w-3" />
                          )}
                          {activeOp === "saveLock" ? "Saving & Locking..." : "Save & Lock Rounds"}
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Add Round Inline */}
                {!activeClassroom.roundsLocked && (
                  <div className="space-y-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <Label className="text-[10px] font-bold uppercase text-slate-500">Round Type</Label>
                        <select
                          value={addRoundType}
                          onChange={(e) =>
                            setAddRoundType(e.target.value as "cbt" | "notepad" | "coding" | "interview")
                          }
                          disabled={loadingCatalog && catalogExams.length === 0}
                          className="mt-1 w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-bold disabled:opacity-60"
                        >
                          <option value="cbt">CBT Assessment ({roundTypeCounts.cbt})</option>
                          <option value="notepad">NotePad Code ({roundTypeCounts.notepad})</option>
                          <option value="coding">Coding LeetCode ({roundTypeCounts.coding})</option>
                          <option value="interview">AI Voice Interview ({roundTypeCounts.interview})</option>
                        </select>
                      </div>
                      <div className="sm:col-span-6">
                        <Label className="text-[10px] font-bold uppercase text-slate-500">Question Paper</Label>
                        <select
                          value={addRoundExamCode}
                          onChange={(e) => setAddRoundExamCode(e.target.value)}
                          disabled={(loadingCatalog && catalogExams.length === 0) || filteredCatalogExams.length === 0}
                          className="mt-1 w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs font-bold disabled:opacity-60"
                        >
                          {loadingCatalog && catalogExams.length === 0 && (
                            <option value="">Loading papers...</option>
                          )}
                          {!loadingCatalog && filteredCatalogExams.length === 0 && (
                            <option value="">No papers available</option>
                          )}
                          {filteredCatalogExams.map((ex) => (
                            <option key={`${ex.examType}-${ex.examCode}`} value={ex.examCode}>
                              {ex.title} ({ex.examCode})
                              {ex.examType === "notepad" && (ex.setCount || 0) > 0
                                ? ` — ${ex.setCount} Sets`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <Button
                          size="sm"
                          disabled={actionBusy || !addRoundExamCode}
                          onClick={handleAddRoundToLiveClassroom}
                          className="w-full h-9 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1"
                        >
                          {activeOp === "addRound" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          {activeOp === "addRound" ? "Adding..." : "Add"}
                        </Button>
                      </div>
                    </div>

                    {selectedCatalogExam && (
                      addRoundType === "notepad" ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-purple-50 border border-purple-200 text-purple-900 px-2.5 py-1.5 rounded-lg">
                          <Layers className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                          <span className="font-bold">
                            Auto-detected {selectedCatalogExam.setCount || 0} Set{(selectedCatalogExam.setCount || 0) === 1 ? "" : "s"} from paper:
                          </span>
                          <span className="font-mono text-[10px]">
                            {(selectedCatalogExam.setLabels || []).join(", ") || "Default"}
                          </span>
                        </div>
                      ) : addRoundType === "cbt" ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-indigo-50 border border-indigo-200 text-indigo-900 px-2.5 py-1.5 rounded-lg">
                          <Shuffle className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                          <span className="font-bold">No Sets • Shuffled Questions &amp; Answer Options</span>
                          <span className="text-[10px] text-indigo-700">
                            ({selectedCatalogExam.questionCount || 0} questions shuffled per student)
                          </span>
                        </div>
                      ) : addRoundType === "coding" ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1.5 rounded-lg">
                          <Shuffle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="font-bold">No Sets • Random Problem Draw</span>
                          <span className="text-[10px] text-emerald-700">
                            (Allocates {selectedCatalogExam.drawCount || 0} of {selectedCatalogExam.poolSize || 0} problems per student from exam pattern)
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1.5 rounded-lg">
                          <Radio className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span className="font-bold">Individual AI Voice Interview</span>
                          <span className="text-[10px] text-amber-700">
                            (No sets • {selectedCatalogExam.questionCount || 5} questions • Classroom camera &amp; screen stay live)
                          </span>
                        </div>
                      )
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label className="text-[10px] font-bold uppercase text-slate-500">Start Date &amp; Time</Label>
                        <Input
                          type="datetime-local"
                          step={1}
                          value={addRoundStart}
                          onChange={(e) => setAddRoundStart(e.target.value)}
                          className="mt-1 h-9 text-xs font-medium bg-white w-full"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold uppercase text-slate-500">End Date &amp; Time</Label>
                        <Input
                          type="datetime-local"
                          step={1}
                          value={addRoundEnd}
                          onChange={(e) => setAddRoundEnd(e.target.value)}
                          className="mt-1 h-9 text-xs font-medium bg-white w-full"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={addRoundAuto}
                          onChange={(e) => setAddRoundAuto(e.target.checked)}
                        />
                        Auto-start &amp; allocate exam exactly at Start Time (auto-close at End Time)
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                        <span className="text-slate-400 uppercase">Quick Set:</span>
                        {[
                          { label: "+1m / 30m", offsetMin: 1, durMin: 30 },
                          { label: "+5m / 60m", offsetMin: 5, durMin: 60 },
                          { label: "+10m / 45m", offsetMin: 10, durMin: 45 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              const s = new Date(Date.now() + p.offsetMin * 60000);
                              const e = new Date(s.getTime() + p.durMin * 60000);
                              setAddRoundStart(toLocalDateTimeInput(s));
                              setAddRoundEnd(toLocalDateTimeInput(e));
                            }}
                            className="px-2 py-0.5 rounded-md border border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors"
                          >
                            {p.label}
                          </button>
                        ))}
                        {(addRoundStart || addRoundEnd) && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddRoundStart("");
                              setAddRoundEnd("");
                            }}
                            className="px-2 py-0.5 rounded-md text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Rounds Timeline */}
                <div className="space-y-2">
                  {editableRounds.map((r, idx) => {
                    const isLive = r.status === "live";
                    const isClosed = r.status === "closed";
                    const isLocked = Boolean(activeClassroom.roundsLocked);
                    return (
                      <div
                        key={`${r.examCode}-${r.roundIndex}-${idx}`}
                        className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${isLive
                          ? "bg-emerald-50/60 border-emerald-300"
                          : isClosed
                            ? "bg-slate-50 border-slate-200 opacity-75"
                            : "bg-white border-slate-200"
                          }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge className={isLive ? "bg-emerald-600 text-white" : "bg-slate-800 text-white"}>
                              Round {idx + 1}
                            </Badge>
                            <Badge variant="outline" className="uppercase text-[10px] font-bold">
                              {r.examType}
                            </Badge>
                            <span className="text-xs font-black text-slate-900">
                              {r.examTitle} ({r.examCode})
                            </span>
                            {r.autoLaunch && !isLive && !isClosed && r.scheduledStartTime && (() => {
                              const startMs = new Date(r.scheduledStartTime).getTime();
                              const endMs = r.scheduledEndTime ? new Date(r.scheduledEndTime).getTime() : Infinity;
                              if (endMs <= nowMs) {
                                return (
                                  <Badge className="bg-amber-100 text-amber-800 text-[9px]">
                                    Window Expired
                                  </Badge>
                                );
                              }
                              if (startMs <= nowMs) {
                                return (
                                  <Badge className="bg-amber-100 text-amber-800 text-[9px]">
                                    {admittedList.length === 0
                                      ? "Waiting for Admitted Students"
                                      : "Queued • Starts when active round closes"}
                                  </Badge>
                                );
                              }
                              return (
                                <Badge className="bg-indigo-100 text-indigo-800 text-[9px]">
                                  Auto-Start • {formatCountdown(r.scheduledStartTime, nowMs)}
                                </Badge>
                              );
                            })()}
                            {isLive && r.scheduledEndTime && (
                              <Badge className="bg-amber-100 text-amber-800 text-[9px]">
                                Closes in {formatCountdown(r.scheduledEndTime, nowMs)}
                              </Badge>
                            )}
                            {(() => {
                              const summaryMap = activeClassroom.submittedSummaryByExam?.[r.examCode.toUpperCase()];
                              const submittedCount = summaryMap ? Object.keys(summaryMap).length : 0;
                              if (submittedCount === 0) return null;
                              return (
                                <Badge className="bg-emerald-100 text-emerald-800 text-[9px]">
                                  Submitted: {submittedCount}/{admittedList.length || submittedCount}
                                </Badge>
                              );
                            })()}
                          </div>
                          {!isLocked && !isLive ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 w-full">
                              <div className="space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">Start Date &amp; Time</span>
                                <Input
                                  type="datetime-local"
                                  step={1}
                                  value={toLocalDateTimeInput(r.scheduledStartTime)}
                                  onChange={(e) =>
                                    handleUpdateRoundField(idx, {
                                      scheduledStartTime: e.target.value ? new Date(e.target.value).toISOString() : null,
                                    })
                                  }
                                  className="h-8 w-full min-w-[215px] text-xs px-2 bg-white"
                                />
                              </div>
                              <div className="space-y-0.5">
                                <span className="text-[10px] font-bold uppercase text-slate-500">End Date &amp; Time</span>
                                <Input
                                  type="datetime-local"
                                  step={1}
                                  value={toLocalDateTimeInput(r.scheduledEndTime)}
                                  onChange={(e) =>
                                    handleUpdateRoundField(idx, {
                                      scheduledEndTime: e.target.value ? new Date(e.target.value).toISOString() : null,
                                    })
                                  }
                                  className="h-8 w-full min-w-[215px] text-xs px-2 bg-white"
                                />
                              </div>
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer sm:col-span-2">
                                <input
                                  type="checkbox"
                                  checked={r.autoLaunch !== false}
                                  onChange={(e) => handleUpdateRoundField(idx, { autoLaunch: e.target.checked })}
                                />
                                Auto-Start at scheduled time
                              </label>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                              <span>Window: {formatShortTime(r.scheduledStartTime)} → {formatShortTime(r.scheduledEndTime)}</span>
                              {r.examType === "notepad" ? (
                                <>
                                  <span>•</span>
                                  <span>
                                    {r.customSetCount} Set{r.customSetCount === 1 ? "" : "s"}
                                    {Array.isArray(r.customSetLabels) && r.customSetLabels.length > 0
                                      ? ` (${r.customSetLabels.join(", ")})`
                                      : ""}
                                  </span>
                                </>
                              ) : r.examType === "cbt" ? (
                                <>
                                  <span>•</span>
                                  <span className="text-indigo-700 font-semibold">Shuffled Q&amp;A</span>
                                </>
                              ) : r.examType === "coding" ? (
                                <>
                                  <span>•</span>
                                  <span className="text-emerald-700 font-semibold">Random Problem Draw</span>
                                </>
                              ) : (
                                <>
                                  <span>•</span>
                                  <span className="text-amber-700 font-semibold">Individual Session</span>
                                </>
                              )}
                              {r.launchedAt && (
                                <>
                                  <span>•</span>
                                  <span className="text-emerald-700 font-bold">
                                    Allocated {r.allocatedCount || 0} ({r.conflictCount || 0} conflicts)
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!isLocked && (
                            <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50">
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={actionBusy || idx === 0}
                                onClick={() => handleMoveRound(idx, -1)}
                                title="Move Round Up"
                                className="h-8 w-7 p-0 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={actionBusy || idx === editableRounds.length - 1}
                                onClick={() => handleMoveRound(idx, 1)}
                                title="Move Round Down"
                                className="h-8 w-7 p-0 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                          {isLive ? (
                            <Button
                              size="sm"
                              disabled={actionBusy || roundsDirty}
                              onClick={() => handleCloseRound(r.roundIndex)}
                              className="h-8 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold gap-1"
                            >
                              {activeOp === `close:${r.roundIndex}` ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Square className="h-3 w-3" />
                              )}
                              {activeOp === `close:${r.roundIndex}` ? "Closing..." : "Close Round"}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              disabled={actionBusy || roundsDirty || admittedList.length === 0}
                              onClick={() => handleLaunchRound(r.roundIndex)}
                              title={roundsDirty ? "Save round order before launching" : undefined}
                              className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1"
                            >
                              {activeOp === `launch:${r.roundIndex}` ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Play className="h-3 w-3" />
                              )}
                              {activeOp === `launch:${r.roundIndex}`
                                ? "Launching..."
                                : isClosed
                                  ? "Re-Launch Round"
                                  : "Allocate & Launch Round"}
                            </Button>
                          )}
                          {!isLocked && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={actionBusy}
                              onClick={() => handleDeleteRound(r.roundIndex, r.examTitle, isLive)}
                              title={`Delete Round ${idx + 1}`}
                              className="h-8 w-8 p-0 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                            >
                              {activeOp === `delete:${r.roundIndex}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {editableRounds.length === 0 && (
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                      Add one or more rounds above to conduct CBT, NotePad Code, or Coding exams inside this classroom.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Classroom Seating Grid */}
          <Card className="border border-slate-200 bg-white rounded-2xl shadow-sm">
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Grid3X3 className="h-4 w-4 text-indigo-600" />
                  <span className="text-xs font-black uppercase text-slate-800">
                    Classroom Seating Order ({activeClassroom.seatingConfig.rows}×{activeClassroom.seatingConfig.columns})
                  </span>
                  {activeClassroom.seatingConfig.seatingAssigned ? (
                    <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px]">
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Seating Active
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                      Accept Students &amp; Click &quot;Assign Seating Order&quot;
                    </Badge>
                  )}
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditTool("swap");
                      setSwapFirst(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 ${editTool === "swap" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
                      }`}
                  >
                    <ArrowLeftRight className="h-3 w-3" /> Swap Desks
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditTool("block");
                      setSwapFirst(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 ${editTool === "block" ? "bg-white text-rose-700 shadow-xs" : "text-slate-600"
                      }`}
                  >
                    <Ban className="h-3 w-3" /> Block Seat
                  </button>
                </div>
              </div>

              <div className="relative overflow-x-auto pb-1">
                {activeOp === "assignSeating" && (
                  <div className="absolute inset-0 z-10 bg-white/75 backdrop-blur-[1px] rounded-xl flex items-center justify-center gap-2 text-xs font-bold text-indigo-700">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating classroom seating order...
                  </div>
                )}
                <div
                  className="grid gap-2 min-w-max"
                  style={{
                    gridTemplateColumns: `repeat(${activeClassroom.seatingConfig.columns || 6}, minmax(145px, 1fr))`,
                  }}
                >
                  {deskGrid.map((cell) => {
                    const isSwapSel = swapFirst && swapFirst.row === cell.row && swapFirst.col === cell.col;
                    const isDeskBusy = activeOp === `desk:${cell.row}:${cell.col}`;
                    return (
                      <button
                        key={cell.label}
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleDeskClick(cell.row, cell.col, cell.label, cell.blocked)}
                        className={`relative p-2 rounded-xl border text-left transition-all min-h-[78px] flex flex-col justify-between disabled:opacity-75 ${cell.blocked
                          ? "bg-slate-100 border-dashed border-slate-300 opacity-60"
                          : isSwapSel
                            ? "bg-indigo-50 border-2 border-indigo-600 ring-2 ring-indigo-300"
                            : cell.occupant
                              ? "bg-white border-slate-200 hover:border-indigo-400"
                              : "bg-slate-50/70 border-slate-200"
                          }`}
                      >
                        {isDeskBusy && (
                          <div className="absolute inset-0 z-10 bg-white/80 rounded-xl flex items-center justify-center">
                            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-mono font-black text-slate-500">{cell.label}</span>
                          {cell.blocked ? (
                            <Badge className="bg-slate-200 text-slate-600 text-[9px]">Blocked</Badge>
                          ) : cell.assignedSet ? (
                            <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-[9px] font-black">
                              {cell.assignedSet}
                            </Badge>
                          ) : null}
                        </div>
                        {cell.occupant ? (
                          <div>
                            <div className="text-[11px] font-bold text-slate-900 truncate">
                              {cell.occupant.studentName}
                            </div>
                            <div className="text-[9px] font-mono text-slate-500 truncate">
                              {cell.occupant.registerId || cell.occupant.studentEmail}
                            </div>
                          </div>
                        ) : !cell.blocked ? (
                          <div className="text-[10px] text-slate-400 italic text-center py-1">Empty Desk</div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Unified Classroom Live Screen & Camera Monitor (All Rounds in One Place) */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-700 px-1">
              <Radio className="h-4 w-4 text-emerald-600" />
              Classroom Live Monitor — Continuous Screen &amp; Webcam Feeds ({activeClassroom.classroomCode})
            </div>
            <LiveProctorGridPanel
              snapshots={proctorMonitor.snapshotsList || []}
              wsConnected={proctorMonitor.wsConnected}
              onInspectLive={proctorMonitor.openLiveFeed}
              title={`Classroom ${activeClassroom.classroomCode} Live Screen & Camera Wall`}
              getMeta={getTileMeta}
              onTerminate={handleGridTerminate}
              onRemove={handleGridRemove}
            />
          </div>

          <LiveProctorViewerModal
            target={proctorMonitor.liveTarget}
            status={proctorMonitor.liveStatus}
            error={proctorMonitor.liveError}
            screenStream={proctorMonitor.liveScreenStream}
            cameraStream={proctorMonitor.liveCameraStream}
            fallbackSnapshot={
              proctorMonitor.liveTarget
                ? proctorMonitor.getSnapshot(
                  proctorMonitor.liveTarget.examCode,
                  proctorMonitor.liveTarget.studentEmail
                )
                : null
            }
            onClose={proctorMonitor.closeLiveFeed}
            onRetry={proctorMonitor.retryLiveFeed}
          />
        </>
      )}
      {/* Floating Waiting Loader Pill for Active Operations */}
      {(activeOpLabel || isSwitchingClassroom) && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-slate-900/95 text-white border border-slate-700 shadow-xl backdrop-blur-sm"
        >
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400 shrink-0" />
          <span className="text-xs font-bold tracking-tight">
            {activeOpLabel || "Loading classroom data..."}
          </span>
        </div>
      )}
    </div>
  );
};

export default LiveClassroomControlCenter;

