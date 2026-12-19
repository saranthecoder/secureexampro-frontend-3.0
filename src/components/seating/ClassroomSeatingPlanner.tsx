import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Download,
  Grid3X3,
  Layers,
  RefreshCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import BASE_URL from "@/config/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Swal from "sweetalert2";

interface CatalogExam {
  examCode: string;
  title: string;
  examType: "cbt" | "notepad" | "coding";
  questionCount: number;
  questionsPerCandidate?: number;
  sets: string[];
  plans?: Array<{
    _id: string;
    roomName: string;
    rows: number;
    columns: number;
    occupiedCount: number;
    conflictCount: number;
    status?: "draft" | "saved";
    savedAt?: string;
    customSetCount?: number;
  }>;
}

interface CatalogStudent {
  name: string;
  email: string;
  registerId: string;
  batch?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

interface SeatEntry {
  row: number;
  col: number;
  seatLabel: string;
  blocked: boolean;
  studentEmail: string;
  studentName: string;
  registerId: string;
  assignedSet: string;
  assignedQuestionIds: string[];
  questionOrder: number[];
  seatSeed?: string;
}

interface SeatingPlanDoc {
  _id?: string;
  examCode: string;
  examTitle: string;
  examType: "cbt" | "notepad" | "coding";
  roomName: string;
  rows: number;
  columns: number;
  neighborMode: "8-way" | "4-way";
  seatingOrderMode: "fisher_yates" | "register_id" | "snake";
  headCount?: number;
  customSetCount?: number;
  customSetLabels?: string[];
  customQuestionsPerStudent?: number;
  shuffleSeed?: string;
  status?: "draft" | "saved";
  savedAt?: string;
  setMappings?: Array<{
    setName: string;
    sourceSetName?: string;
    questionOrder?: number[];
    assignedQuestionIds?: string[];
  }>;
  blockedSeats: Array<{ row: number; col: number }>;
  seats: SeatEntry[];
  totalDesks: number;
  occupiedCount: number;
  conflictCount: number;
  conflicts: Array<{ row: number; col: number; neighborRow: number; neighborCol: number; reason: string }>;
}

const SET_BADGE_PALETTE = [
  "bg-blue-100 text-blue-800 border-blue-300",
  "bg-purple-100 text-purple-800 border-purple-300",
  "bg-emerald-100 text-emerald-800 border-emerald-300",
  "bg-amber-100 text-amber-800 border-amber-300",
  "bg-rose-100 text-rose-800 border-rose-300",
  "bg-cyan-100 text-cyan-800 border-cyan-300",
  "bg-indigo-100 text-indigo-800 border-indigo-300",
  "bg-teal-100 text-teal-800 border-teal-300",
];

function defaultSetLabelsForCount(count: number): string[] {
  const safe = Math.max(1, Math.min(12, count));
  return Array.from({ length: safe }, (_, i) =>
    i < 26 ? `Set ${String.fromCharCode(65 + i)}` : `Set ${i + 1}`
  );
}

function setBadgeClass(setName: string, orderedLabels: string[], idxFallback = 0): string {
  const foundIdx = orderedLabels.findIndex((s) => s.toLowerCase() === String(setName || "").toLowerCase());
  const paletteIdx = foundIdx >= 0 ? foundIdx : idxFallback;
  return SET_BADGE_PALETTE[paletteIdx % SET_BADGE_PALETTE.length];
}

function formatJoinedAt(iso?: string | null): string {
  if (!iso) return "Joined N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Joined N/A";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function clientAuditConflicts(
  seats: SeatEntry[],
  rows: number,
  columns: number,
  neighborMode: "8-way" | "4-way",
  examType: "cbt" | "notepad" | "coding"
) {
  const byCoord = new Map<string, SeatEntry>();
  seats.forEach((s) => byCoord.set(`${s.row}:${s.col}`, s));
  const offsets =
    neighborMode === "4-way"
      ? [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]
      : [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ];
  const seen = new Set<string>();
  const conflicts: Array<{ row: number; col: number; neighborRow: number; neighborCol: number; reason: string }> = [];

  for (const seat of seats) {
    if (seat.blocked || !seat.studentEmail) continue;
    for (const [dr, dc] of offsets) {
      const nr = seat.row + dr;
      const nc = seat.col + dc;
      if (nr < 1 || nr > rows || nc < 1 || nc > columns) continue;
      const nb = byCoord.get(`${nr}:${nc}`);
      if (!nb || nb.blocked || !nb.studentEmail) continue;
      const key = [seat.seatLabel, nb.seatLabel].sort().join("<->");
      if (seen.has(key)) continue;

      let reason = "";
      if (seat.assignedSet && nb.assignedSet && seat.assignedSet === nb.assignedSet) {
        reason = `Adjacent seats (${seat.seatLabel} & ${nb.seatLabel}) share ${seat.assignedSet}.`;
      } else if (examType !== "notepad") {
        const myFirst = seat.questionOrder?.[0] ?? null;
        const nbFirst = nb.questionOrder?.[0] ?? null;
        if (myFirst !== null && nbFirst !== null && myFirst === nbFirst && (seat.questionOrder?.length || 0) > 1) {
          reason = `Adjacent seats (${seat.seatLabel} & ${nb.seatLabel}) start with Q${myFirst + 1}.`;
        }
      }
      if (reason) {
        seen.add(key);
        conflicts.push({ row: seat.row, col: seat.col, neighborRow: nb.row, neighborCol: nb.col, reason });
      }
    }
  }
  return conflicts;
}

export const ClassroomSeatingPlanner: React.FC<{ initialExamCode?: string }> = ({ initialExamCode = "" }) => {
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [exams, setExams] = useState<CatalogExam[]>([]);
  const [students, setStudents] = useState<CatalogStudent[]>([]);
  const [typeFilter, setTypeFilter] = useState<"all" | "cbt" | "notepad" | "coding">("all");
  const [selectedExamCode, setSelectedExamCode] = useState(initialExamCode);

  const [roomName, setRoomName] = useState("Hall A");
  const [headCount, setHeadCount] = useState(30);
  const [rows, setRows] = useState(5);
  const [columns, setColumns] = useState(6);
  const [customSetCount, setCustomSetCount] = useState(4);
  const [customSetLabelsInput, setCustomSetLabelsInput] = useState("Set A, Set B, Set C, Set D");
  const [customQuestionsPerStudent, setCustomQuestionsPerStudent] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState("");
  const [neighborMode, setNeighborMode] = useState<"8-way" | "4-way">("8-way");
  const [seatingOrderMode, setSeatingOrderMode] = useState<"fisher_yates" | "register_id" | "snake">("fisher_yates");

  const [studentSearch, setStudentSearch] = useState("");
  const [studentSort, setStudentSort] = useState<"latest" | "register" | "name">("latest");
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);

  const [plans, setPlans] = useState<SeatingPlanDoc[]>([]);
  const [activePlan, setActivePlan] = useState<SeatingPlanDoc | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editTool, setEditTool] = useState<"swap" | "block">("swap");
  const [swapFirst, setSwapFirst] = useState<{ row: number; col: number; label: string } | null>(null);

  const parsedCustomLabels = useMemo(
    () =>
      customSetLabelsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [customSetLabelsInput]
  );

  const handleSetCountChange = (nextCount: number) => {
    const safe = Math.max(1, Math.min(12, Number(nextCount) || 1));
    setCustomSetCount(safe);
    setCustomSetLabelsInput(defaultSetLabelsForCount(safe).join(", "));
  };

  const handleAutoFitGrid = () => {
    const target = Math.max(1, headCount || selectedEmails.length || 30);
    const cols = Math.max(2, Math.ceil(Math.sqrt(target)));
    const r = Math.max(1, Math.ceil(target / cols));
    setRows(r);
    setColumns(cols);
  };

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch(`${BASE_URL}/exam/seating/catalog`);
      const data = await res.json();
      if (res.ok && data?.success) {
        const fetchedStudents: CatalogStudent[] = data.students || [];
        setExams(data.exams || []);
        setStudents(fetchedStudents);
        setSelectedEmails((prev) => {
          if (prev.length > 0) return prev;
          const initialHead = Math.min(30, fetchedStudents.length);
          setHeadCount(initialHead || 30);
          return fetchedStudents.slice(0, initialHead).map((s) => s.email);
        });
        if (!selectedExamCode && data.exams?.length > 0) {
          setSelectedExamCode(initialExamCode || data.exams[0].examCode);
        }
      }
    } catch (err) {
      console.error("Failed to load seating catalog:", err);
    } finally {
      setLoadingCatalog(false);
    }
  }, [initialExamCode, selectedExamCode]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadExamPlans = useCallback(async (code: string) => {
    if (!code) {
      setPlans([]);
      setActivePlan(null);
      setHasUnsavedChanges(false);
      return;
    }
    try {
      const res = await fetch(`${BASE_URL}/exam/seating/${encodeURIComponent(code)}`);
      const data = await res.json();
      if (res.ok && data?.success) {
        const list: SeatingPlanDoc[] = data.plans || [];
        setPlans(list);
        const first = list[0] || null;
        setActivePlan(first);
        setHasUnsavedChanges(false);
        if (first) {
          setRoomName(first.roomName);
          setRows(first.rows);
          setColumns(first.columns);
          setNeighborMode(first.neighborMode || "8-way");
          setSeatingOrderMode(first.seatingOrderMode || "fisher_yates");
          if (first.headCount && first.headCount > 0) setHeadCount(first.headCount);
          if (first.customSetCount && first.customSetCount > 0) setCustomSetCount(first.customSetCount);
          if (first.customSetLabels && first.customSetLabels.length > 0) {
            setCustomSetLabelsInput(first.customSetLabels.join(", "));
          }
          setCustomQuestionsPerStudent(Number(first.customQuestionsPerStudent || 0));
          setShuffleSeed(first.shuffleSeed || "");
        }
      }
    } catch (err) {
      console.error("Failed to load exam seating plans:", err);
    }
  }, []);

  useEffect(() => {
    if (selectedExamCode) {
      setSwapFirst(null);
      void loadExamPlans(selectedExamCode);
    }
  }, [selectedExamCode, loadExamPlans]);

  const filteredExams = useMemo(() => {
    if (typeFilter === "all") return exams;
    return exams.filter((e) => e.examType === typeFilter);
  }, [exams, typeFilter]);

  const selectedExam = useMemo(
    () => exams.find((e) => e.examCode === selectedExamCode) || null,
    [exams, selectedExamCode]
  );

  // Always sync sets dynamically from the selected exam paper
  useEffect(() => {
    if (!selectedExam) return;
    if (selectedExam.examType === "notepad") {
      const paperSets = Array.isArray(selectedExam.sets) ? selectedExam.sets.filter(Boolean) : [];
      if (paperSets.length > 0) {
        setCustomSetCount(paperSets.length);
        setCustomSetLabelsInput(paperSets.join(", "));
      }
    } else {
      setCustomSetCount(0);
      setCustomSetLabelsInput("");
    }
  }, [selectedExam]);

  const sortedStudents = useMemo(() => {
    const copy = [...students];
    if (studentSort === "latest") {
      copy.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    } else if (studentSort === "register") {
      copy.sort((a, b) => (a.registerId || a.email).localeCompare(b.registerId || b.email));
    } else {
      copy.sort((a, b) => a.name.localeCompare(b.name));
    }
    return copy;
  }, [students, studentSort]);

  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return sortedStudents;
    return sortedStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.registerId.toLowerCase().includes(q) ||
        (s.batch || "").toLowerCase().includes(q)
    );
  }, [sortedStudents, studentSearch]);

  const selectedEmailSet = useMemo(() => new Set(selectedEmails), [selectedEmails]);

  const toggleStudentSelection = (email: string) => {
    setSelectedEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const handleSelectLatestN = (countVal?: number) => {
    const count = Math.max(1, Math.min(students.length || 1, Number(countVal ?? headCount) || 1));
    const latestFirst = [...students].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    const picked = latestFirst.slice(0, count).map((s) => s.email);
    setSelectedEmails(picked);
    setHeadCount(picked.length);
  };

  const handleGeneratePreview = async () => {
    if (!selectedExamCode) {
      Swal.fire("Select Exam", "Please choose an exam first.", "info");
      return;
    }
    const chosenStudents = sortedStudents.filter((s) => selectedEmailSet.has(s.email));
    if (chosenStudents.length === 0) {
      Swal.fire("No Students Selected", "Select at least 1 student (or click Pick Latest N).", "warning");
      return;
    }

    setPreviewing(true);
    setSwapFirst(null);
    try {
      const blocked =
        activePlan && activePlan.roomName === roomName.trim() ? activePlan.blockedSeats || [] : [];
      const res = await fetch(`${BASE_URL}/exam/seating/${encodeURIComponent(selectedExamCode)}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomName: roomName.trim() || "Hall A",
          rows,
          columns,
          neighborMode,
          seatingOrderMode,
          headCount,
          customSetCount,
          customSetLabels: parsedCustomLabels,
          customQuestionsPerStudent,
          shuffleSeed: shuffleSeed.trim() || undefined,
          blockedSeats: blocked,
          students: chosenStudents,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || data?.error || "Preview generation failed");
      }
      setActivePlan(data.plan);
      setHasUnsavedChanges(true);
    } catch (err: any) {
      Swal.fire("Preview Failed", err?.message || "Unable to build classroom preview.", "error");
    } finally {
      setPreviewing(false);
    }
  };

  const handleSaveOrder = async () => {
    if (!selectedExamCode) {
      Swal.fire("Select Exam", "Please choose an exam first.", "info");
      return;
    }
    setSaving(true);
    setSwapFirst(null);
    try {
      const chosenStudents = sortedStudents.filter((s) => selectedEmailSet.has(s.email));
      const payloadBody = activePlan && activePlan.examCode === selectedExamCode && activePlan.seats?.length > 0
        ? {
            ...activePlan,
            roomName: roomName.trim() || activePlan.roomName || "Hall A",
            rows: activePlan.rows,
            columns: activePlan.columns,
            neighborMode,
            seatingOrderMode,
            headCount,
            customSetCount,
            customSetLabels: parsedCustomLabels,
            customQuestionsPerStudent,
            shuffleSeed: shuffleSeed.trim(),
          }
        : {
            roomName: roomName.trim() || "Hall A",
            rows,
            columns,
            neighborMode,
            seatingOrderMode,
            headCount,
            customSetCount,
            customSetLabels: parsedCustomLabels,
            customQuestionsPerStudent,
            shuffleSeed: shuffleSeed.trim() || undefined,
            students: chosenStudents,
          };

      const res = await fetch(`${BASE_URL}/exam/seating/${encodeURIComponent(selectedExamCode)}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || data?.error || "Failed to save seating order");
      }
      setActivePlan(data.plan);
      setHasUnsavedChanges(false);
      await loadExamPlans(selectedExamCode);
      void loadCatalog();
      Swal.fire({
        title: "Classroom Order Saved",
        text: data.message,
        icon: data.plan?.conflictCount === 0 ? "success" : "warning",
      });
    } catch (err: any) {
      Swal.fire("Save Failed", err?.message || "Unable to save seating order.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSeatClick = async (seat: SeatEntry) => {
    if (!activePlan) return;

    const applyLocalSeatMutation = (mutatedSeats: SeatEntry[]) => {
      const conflicts = clientAuditConflicts(
        mutatedSeats,
        activePlan.rows,
        activePlan.columns,
        neighborMode,
        activePlan.examType
      );
      setActivePlan({
        ...activePlan,
        seats: mutatedSeats,
        blockedSeats: mutatedSeats.filter((s) => s.blocked).map((s) => ({ row: s.row, col: s.col })),
        totalDesks: mutatedSeats.filter((s) => !s.blocked).length,
        occupiedCount: mutatedSeats.filter((s) => !s.blocked && Boolean(s.studentEmail)).length,
        conflictCount: conflicts.length,
        conflicts,
      });
      setHasUnsavedChanges(true);
    };

    if (editTool === "block") {
      const nextSeats = activePlan.seats.map((s) => {
        if (s.row !== seat.row || s.col !== seat.col) return s;
        const nextBlocked = !s.blocked;
        return nextBlocked
          ? {
              ...s,
              blocked: true,
              studentEmail: "",
              studentName: "",
              registerId: "",
              assignedSet: "",
              assignedQuestionIds: [],
              questionOrder: [],
            }
          : { ...s, blocked: false };
      });
      applyLocalSeatMutation(nextSeats);
      return;
    }

    if (seat.blocked) return;

    if (!swapFirst) {
      setSwapFirst({ row: seat.row, col: seat.col, label: seat.seatLabel });
      return;
    }

    if (swapFirst.row === seat.row && swapFirst.col === seat.col) {
      setSwapFirst(null);
      return;
    }

    const nextSeats = activePlan.seats.map((s) => ({ ...s }));
    const a = nextSeats.find((s) => s.row === swapFirst.row && s.col === swapFirst.col);
    const b = nextSeats.find((s) => s.row === seat.row && s.col === seat.col);
    setSwapFirst(null);
    if (!a || !b || a.blocked || b.blocked) return;

    const studentFields: Array<"studentEmail" | "studentName" | "registerId"> = [
      "studentEmail",
      "studentName",
      "registerId",
    ];
    for (const f of studentFields) {
      const tmp = a[f];
      a[f] = b[f];
      b[f] = tmp;
    }
    if (a.studentEmail && !a.assignedSet && b.assignedSet) {
      a.assignedSet = b.assignedSet;
      a.questionOrder = [...(b.questionOrder || [])];
      a.assignedQuestionIds = [...(b.assignedQuestionIds || [])];
    } else if (b.studentEmail && !b.assignedSet && a.assignedSet) {
      b.assignedSet = a.assignedSet;
      b.questionOrder = [...(a.questionOrder || [])];
      b.assignedQuestionIds = [...(a.assignedQuestionIds || [])];
    }

    applyLocalSeatMutation(nextSeats);
  };

  const handleDeleteRoom = async (planId?: string) => {
    if (!selectedExamCode || !planId) return;
    await fetch(`${BASE_URL}/exam/seating/${encodeURIComponent(selectedExamCode)}/${planId}`, {
      method: "DELETE",
    });
    await loadExamPlans(selectedExamCode);
    void loadCatalog();
  };

  const handleExportCsv = () => {
    if (!activePlan) return;
    const header = [
      "Room",
      "Seat",
      "Row",
      "Column",
      "Status",
      "Register ID",
      "Student Name",
      "Email",
      "Assigned Set",
      "Question Order (Fisher-Yates)",
    ];
    const csvRows = [header.join(",")];
    for (const s of activePlan.seats) {
      const qSeq =
        s.questionOrder && s.questionOrder.length > 0
          ? s.questionOrder.map((idx) => `Q${idx + 1}`).join(" -> ")
          : "";
      const rowVals = [
        activePlan.roomName,
        s.seatLabel,
        s.row,
        s.col,
        s.blocked ? "Blocked" : s.studentEmail ? "Occupied" : "Empty",
        s.registerId || "",
        s.studentName || "",
        s.studentEmail || "",
        s.assignedSet || "",
        qSeq,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      csvRows.push(rowVals.join(","));
    }
    const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activePlan.examCode}_${activePlan.roomName.replace(/\s+/g, "_")}_seating.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const conflictCoordSet = useMemo(() => {
    const set = new Set<string>();
    if (!activePlan?.conflicts) return set;
    for (const c of activePlan.conflicts) {
      set.add(`${c.row}:${c.col}`);
      set.add(`${c.neighborRow}:${c.neighborCol}`);
    }
    return set;
  }, [activePlan]);

  const effectivePreviewHeadCount =
    headCount > 0 ? Math.min(headCount, selectedEmails.length) : selectedEmails.length;

  return (
    <div className="space-y-4 text-left">
      {/* Banner */}
      <div className="bg-slate-900 text-white px-5 py-3.5 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
            <Grid3X3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-tight">
              Classroom Seating Builder &amp; Automatic Set Allocator (All 3 Rounds)
            </h2>
            <p className="text-[11px] text-slate-400">
              Select latest joined students, form a classroom with custom head count, custom sets &amp; custom rules, save the order, and automatically allocate sets when students enter CBT, NotePad Code, or Coding LeetCode.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={loadCatalog}
          disabled={loadingCatalog}
          className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold h-8 gap-1.5 border border-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingCatalog ? "animate-spin" : ""}`} />
          Refresh Catalog
        </Button>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Classroom Builder & Custom Configuration */}
        <Card className="xl:col-span-7 border border-slate-200 bg-white rounded-2xl shadow-sm">
          <CardContent className="p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Exam Round / Category</Label>
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    const next = e.target.value as any;
                    setTypeFilter(next);
                    const pool = next === "all" ? exams : exams.filter((x) => x.examType === next);
                    if (pool.length > 0) setSelectedExamCode(pool[0].examCode);
                  }}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                >
                  <option value="all">All Rounds ({exams.length})</option>
                  <option value="notepad">NotePad Code Drives</option>
                  <option value="cbt">CBT Assessments</option>
                  <option value="coding">Coding LeetCode Exams</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <Label className="text-[11px] font-bold uppercase text-slate-500">Target Examination</Label>
                <select
                  value={selectedExamCode}
                  onChange={(e) => setSelectedExamCode(e.target.value)}
                  className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
                >
                  <option value="">-- Choose Exam --</option>
                  {filteredExams.map((ex) => (
                    <option key={ex.examCode} value={ex.examCode}>
                      [{ex.examType.toUpperCase()}] {ex.title} ({ex.examCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedExam && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-[10px] uppercase">
                    {selectedExam.examType}
                  </Badge>
                  <span className="font-semibold text-slate-700">
                    {selectedExam.examType === "notepad"
                      ? `${selectedExam.sets.length || 1} Base Paper Set(s) (${selectedExam.sets.join(", ") || "Default"})`
                      : `${selectedExam.questionCount} Pool Question(s)`}
                  </span>
                  <span className="text-slate-400">•</span>
                  <span className="text-emerald-700 font-bold">
                    Auto-Allocates {customSetCount} Set(s) on Entry
                  </span>
                </div>
                {activePlan?.status === "saved" && !hasUnsavedChanges && (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-extrabold gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    Order Saved &amp; Active
                  </Badge>
                )}
              </div>
            )}

            {/* Room Sizing & Custom Head Count */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div className="col-span-2 sm:col-span-2">
                <Label className="text-[11px] font-bold uppercase text-slate-500">Room / Hall Name</Label>
                <Input
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="mt-1 h-9 text-xs font-semibold"
                  placeholder="Hall A"
                />
              </div>
              <div className="col-span-2 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-bold uppercase text-slate-500">Custom Head Count</Label>
                  <button
                    type="button"
                    onClick={handleAutoFitGrid}
                    className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-0.5"
                    title="Auto-calculate balanced Rows x Columns for this head count"
                  >
                    <Sparkles className="h-2.5 w-2.5" /> Auto-Fit Grid
                  </button>
                </div>
                <Input
                  type="number"
                  min={1}
                  max={1600}
                  value={headCount}
                  onChange={(e) => setHeadCount(Math.max(1, Math.min(1600, Number(e.target.value) || 1)))}
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Rows</Label>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={rows}
                  onChange={(e) => setRows(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Columns</Label>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={columns}
                  onChange={(e) => setColumns(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
            </div>

            {/* Dynamic Sets (NotePad Only) & Question Rules */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
              <div className="col-span-2 sm:col-span-3">
                {selectedExam?.examType === "notepad" ? (
                  <div className="h-9 px-3 rounded-lg border border-purple-200 bg-purple-50 text-purple-900 flex items-center gap-2 text-xs overflow-hidden">
                    <Layers className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                    <span className="font-bold shrink-0">
                      {customSetCount} Set{customSetCount === 1 ? "" : "s"} (From Paper):
                    </span>
                    <span className="font-mono text-[11px] truncate">
                      {parsedCustomLabels.join(", ") || "Default"}
                    </span>
                  </div>
                ) : selectedExam?.examType === "cbt" ? (
                  <div className="h-9 px-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 flex items-center gap-2 text-xs">
                    <Shuffle className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                    <span className="font-bold">No Sets • Shuffled Questions &amp; Options</span>
                  </div>
                ) : selectedExam?.examType === "coding" ? (
                  <div className="h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 flex items-center gap-2 text-xs">
                    <Shuffle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span className="font-bold">No Sets • Random Problem Draw</span>
                  </div>
                ) : (
                  <div className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 flex items-center gap-2 text-xs font-medium">
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    <span>Select a NotePad paper to auto-load sets</span>
                  </div>
                )}
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Qs / Student</Label>
                <Input
                  type="number"
                  min={0}
                  max={200}
                  value={customQuestionsPerStudent}
                  onChange={(e) => setCustomQuestionsPerStudent(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0 = All"
                  title="Custom questions drawn per seat (0 = use exam default/all)"
                  className="mt-1 h-9 text-xs font-bold"
                />
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Seating Order</Label>
                <select
                  value={seatingOrderMode}
                  onChange={(e) => setSeatingOrderMode(e.target.value as any)}
                  className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="fisher_yates">Fisher–Yates Shuffle</option>
                  <option value="register_id">Register ID Order</option>
                  <option value="snake">Snake / Serpentine</option>
                </select>
              </div>
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Check Mode</Label>
                <select
                  value={neighborMode}
                  onChange={(e) => setNeighborMode(e.target.value as any)}
                  className="mt-1 w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
                >
                  <option value="8-way">8-Way Surrounding</option>
                  <option value="4-way">4-Way Cardinal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <Label className="text-[11px] font-bold uppercase text-slate-500">Custom Shuffle Seed (Optional)</Label>
                <Input
                  value={shuffleSeed}
                  onChange={(e) => setShuffleSeed(e.target.value)}
                  className="mt-1 h-9 text-xs font-mono"
                  placeholder="Auto random or custom seed..."
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={previewing || !selectedExamCode}
                  onClick={handleGeneratePreview}
                  className="border-indigo-300 text-indigo-700 hover:bg-indigo-50 font-bold text-xs h-9 px-3.5 gap-1.5"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  {previewing ? "Generating Preview..." : "Generate Classroom Preview"}
                </Button>
                <Button
                  type="button"
                  disabled={saving || !selectedExamCode}
                  onClick={handleSaveOrder}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-sm"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving Order..." : "Save Order & Activate"}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-slate-500">
              <div>
                Room Capacity: <strong className="text-slate-900">{rows * columns}</strong> desks • Seating Target:{" "}
                <strong className="text-indigo-700">{effectivePreviewHeadCount}</strong> student(s) ({selectedEmails.length} checked)
                {selectedExam?.examType === "notepad" && (
                  <>
                    {" • "}
                    Sets (Dynamic):{" "}
                    <strong className="text-purple-700">
                      {parsedCustomLabels.slice(0, customSetCount).join(", ") || `${customSetCount} Sets`}
                    </strong>
                    {customSetCount < 4 && neighborMode === "8-way" && (
                      <span className="text-amber-600 font-semibold ml-1.5">
                        (Tip: 4+ sets in the paper guarantees 0 8-way conflicts)
                      </span>
                    )}
                  </>
                )}
              </div>
              {effectivePreviewHeadCount > rows * columns && (
                <span className="text-amber-700 font-bold">
                  {effectivePreviewHeadCount - rows * columns} extra students won&apos;t fit — click Auto-Fit Grid
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right: Latest Joined Student Roster Selector */}
        <Card className="xl:col-span-5 border border-slate-200 bg-white rounded-2xl shadow-sm flex flex-col">
          <CardContent className="p-4 flex flex-col gap-2.5 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase text-slate-700 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-indigo-600" />
                Students ({selectedEmails.length}/{students.length})
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectLatestN(headCount)}
                  className="h-7 px-2 text-[10px] font-bold border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 gap-1"
                >
                  <UserCheck className="h-3 w-3" />
                  Pick Latest {headCount}
                </Button>
                <button
                  type="button"
                  onClick={() => setSelectedEmails(students.map((s) => s.email))}
                  className="text-[10px] font-bold text-indigo-600 hover:underline px-1"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEmails([])}
                  className="text-[10px] font-bold text-slate-500 hover:underline px-1"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Filter name, Reg ID, email, batch..."
                className="col-span-2 h-8 text-xs"
              />
              <select
                value={studentSort}
                onChange={(e) => setStudentSort(e.target.value as any)}
                className="h-8 px-2 rounded-md border border-slate-200 bg-white text-[11px] font-bold text-slate-700"
              >
                <option value="latest">Latest Joined</option>
                <option value="register">Reg ID</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>

            <div className="max-h-[235px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/40">
              {visibleStudents.map((st, idx) => {
                const checked = selectedEmailSet.has(st.email);
                return (
                  <label
                    key={st.email}
                    className={`flex items-start gap-2.5 px-2.5 py-2 text-[11px] cursor-pointer transition-colors ${
                      checked ? "bg-indigo-50/50 hover:bg-indigo-50" : "hover:bg-white"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleStudentSelection(st.email)}
                      className="mt-0.5 rounded border-slate-300 accent-indigo-600"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 truncate">{st.name}</span>
                        {studentSort === "latest" && idx < 5 && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700">
                            Latest
                          </span>
                        )}
                        {st.batch && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-200 text-slate-700">
                            {st.batch}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {st.registerId ? <span className="font-mono font-semibold text-slate-700">{st.registerId} • </span> : null}
                        {st.email}
                      </div>
                    </div>
                    <div className="text-[9px] text-slate-400 font-medium shrink-0 flex items-center gap-1 mt-0.5">
                      <CalendarClock className="h-2.5 w-2.5" />
                      {formatJoinedAt(st.createdAt)}
                    </div>
                  </label>
                );
              })}
              {visibleStudents.length === 0 && (
                <div className="p-4 text-center text-[11px] text-slate-400">No students match filter.</div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Classroom Preview & Saved Seat Matrix */}
      {activePlan && (
        <Card className="border border-slate-200 bg-white rounded-2xl shadow-sm">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {plans.map((p) => (
                  <div key={p._id || p.roomName} className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant={activePlan._id === p._id ? "default" : "outline"}
                      onClick={() => {
                        setActivePlan(p);
                        setRoomName(p.roomName);
                        setHasUnsavedChanges(false);
                      }}
                      className={`h-8 text-xs font-bold ${
                        activePlan._id === p._id ? "bg-slate-900 text-white" : ""
                      }`}
                    >
                      <Layers className="h-3 w-3 mr-1" /> {p.roomName} ({p.occupiedCount}/{p.totalDesks})
                    </Button>
                    {p._id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(p._id)}
                        title="Delete room seating plan"
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {hasUnsavedChanges ? (
                  <Badge className="bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold gap-1">
                    Unsaved Preview — Click &quot;Save Order &amp; Activate&quot;
                  </Badge>
                ) : activePlan.status === "saved" ? (
                  <Badge className="bg-indigo-100 text-indigo-800 border border-indigo-300 text-[11px] font-bold gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Saved • Auto-Allocates on Student Entry
                  </Badge>
                ) : null}

                {activePlan.conflictCount === 0 ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />0 Surrounding Conflicts Verified ({activePlan.neighborMode})
                  </Badge>
                ) : (
                  <Badge className="bg-rose-100 text-rose-800 border border-rose-300 text-[11px] font-bold gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {activePlan.conflictCount} Conflict(s) Detected
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditTool("swap");
                      setSwapFirst(null);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 ${
                      editTool === "swap" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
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
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 ${
                      editTool === "block" ? "bg-white text-rose-700 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    <Ban className="h-3 w-3" /> Block / Disable Seat
                  </button>
                </div>

                {hasUnsavedChanges && (
                  <Button
                    size="sm"
                    onClick={handleSaveOrder}
                    disabled={saving}
                    className="h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? "Saving..." : "Save Order"}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportCsv}
                  className="h-8 text-xs font-bold gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" /> Export Seating CSV
                </Button>
              </div>
            </div>

            {swapFirst && (
              <div className="px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 font-semibold">
                Selected desk <strong>{swapFirst.label}</strong> — click another desk to swap students (or click {swapFirst.label} again to cancel).
              </div>
            )}

            {/* Front of Classroom Banner */}
            <div className="w-full py-1.5 rounded-lg bg-slate-800 text-slate-200 text-center text-[10px] font-extrabold uppercase tracking-[0.25em]">
              Front of Classroom • Proctor Desk &amp; Board ({activePlan.roomName} • {activePlan.occupiedCount}/{activePlan.totalDesks} Seated)
            </div>

            <div className="overflow-x-auto pb-2">
              <div
                className="grid gap-2.5 min-w-max"
                style={{ gridTemplateColumns: `repeat(${activePlan.columns}, minmax(150px, 1fr))` }}
              >
                {activePlan.seats.map((seat) => {
                  const isSwapSelected =
                    swapFirst && swapFirst.row === seat.row && swapFirst.col === seat.col;
                  const hasConflict = conflictCoordSet.has(`${seat.row}:${seat.col}`);
                  const qPreview =
                    seat.questionOrder && seat.questionOrder.length > 0
                      ? seat.questionOrder
                          .slice(0, 4)
                          .map((i) => `Q${i + 1}`)
                          .join("→") + (seat.questionOrder.length > 4 ? "…" : "")
                      : "";

                  return (
                    <button
                      key={`${seat.row}-${seat.col}`}
                      type="button"
                      onClick={() => handleSeatClick(seat)}
                      className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between min-h-[96px] ${
                        seat.blocked
                          ? "bg-slate-100 border-dashed border-slate-300 opacity-60 hover:opacity-90"
                          : isSwapSelected
                            ? "bg-indigo-50 border-2 border-indigo-600 ring-2 ring-indigo-300"
                            : hasConflict
                              ? "bg-rose-50 border-2 border-rose-500 shadow-xs"
                              : seat.studentEmail
                                ? "bg-white border-slate-200 hover:border-indigo-400 shadow-xs"
                                : "bg-slate-50/70 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono font-black text-slate-500">
                          {seat.seatLabel} (R{seat.row}·C{seat.col})
                        </span>
                        {seat.blocked ? (
                          <Badge className="bg-slate-200 text-slate-600 text-[9px] px-1.5">Blocked</Badge>
                        ) : seat.assignedSet ? (
                          <Badge
                            className={`text-[9px] font-black border px-1.5 ${setBadgeClass(
                              seat.assignedSet,
                              activePlan.customSetLabels || parsedCustomLabels,
                              seat.row + seat.col
                            )}`}
                          >
                            {seat.assignedSet}
                          </Badge>
                        ) : qPreview ? (
                          <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-mono px-1.5">
                            {qPreview}
                          </Badge>
                        ) : null}
                      </div>

                      {seat.blocked ? (
                        <div className="text-[10px] text-slate-400 font-medium py-2 text-center">
                          Disabled / Empty Desk
                        </div>
                      ) : seat.studentEmail ? (
                        <div className="space-y-0.5 pt-1">
                          <div className="text-xs font-bold text-slate-900 truncate">{seat.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {seat.registerId || seat.studentEmail}
                          </div>
                          {qPreview && seat.assignedSet && (
                            <div className="text-[9px] font-mono text-slate-400 truncate">Seq: {qPreview}</div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 italic py-2 text-center">Open Seat</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ClassroomSeatingPlanner;
