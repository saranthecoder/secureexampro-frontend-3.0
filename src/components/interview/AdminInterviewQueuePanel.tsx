import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  DoorOpen,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  UserMinus,
  Users,
  XCircle,
} from "lucide-react";
import Swal from "sweetalert2";
import {
  interviewQueueApi,
  InterviewQueueData,
  InterviewQueueEntry,
} from "@/services/interviewQueueApi";
import { ensureAdminCodingSession, getCodingToken, isCodingTokenValid } from "@/services/codingApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function toLocalDateTimeInput(iso?: string | Date | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function fmtDateShort(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const STATUS_BADGE: Record<string, string> = {
  scheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  waiting: "bg-indigo-50 text-indigo-700 border-indigo-200",
  in_interview: "bg-emerald-100 text-emerald-800 border-emerald-300",
  completed: "bg-slate-100 text-slate-600 border-slate-200",
  no_show: "bg-rose-50 text-rose-700 border-rose-200",
  left: "bg-slate-100 text-slate-400 border-slate-200",
};

export const AdminInterviewQueuePanel: React.FC = () => {
  const [queues, setQueues] = useState<InterviewQueueData[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [creatingMode, setCreatingMode] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  // Create form
  const [newTitle, setNewTitle] = useState("HR Panel Interview Queue");
  const [newCode, setNewCode] = useState("");
  const [newRooms, setNewRooms] = useState(3);
  const [newPrefix, setNewPrefix] = useState("Panel");
  const [newDuration, setNewDuration] = useState(15);
  const [newBuffer, setNewBuffer] = useState(0);
  const [newStart, setNewStart] = useState(() => toLocalDateTimeInput(new Date()));

  // Edit config state
  const [editRooms, setEditRooms] = useState(3);
  const [editPrefix, setEditPrefix] = useState("Panel");
  const [editDuration, setEditDuration] = useState(15);
  const [editBuffer, setEditBuffer] = useState(0);
  const [editStart, setEditStart] = useState("");
  const [editStatus, setEditStatus] = useState<"open" | "paused" | "closed">("open");
  const [configDirty, setConfigDirty] = useState(false);

  const activeQueue = useMemo(
    () => queues.find((q) => q.queueCode === selectedCode) || queues[0] || null,
    [queues, selectedCode]
  );

  const loadQueues = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      if (!isCodingTokenValid(getCodingToken())) {
        await ensureAdminCodingSession(true);
      }
      const res = await interviewQueueApi.listQueues();
      const list = res.queues || [];
      setQueues(list);
      setSelectedCode((prev) => {
        if (prev && list.some((q) => q.queueCode === prev)) return prev;
        return list[0]?.queueCode || "";
      });
      if (list.length === 0) setCreatingMode(true);
    } catch (err) {
      console.error("Failed to load interview queues:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueues();
    const timer = setInterval(() => void loadQueues(true), 5000);
    return () => clearInterval(timer);
  }, [loadQueues]);

  useEffect(() => {
    if (!activeQueue || configDirty) return;
    setEditRooms(activeQueue.numberOfRooms || 3);
    setEditPrefix(activeQueue.roomPrefix || "Panel");
    setEditDuration(activeQueue.slotDurationMinutes || 15);
    setEditBuffer(activeQueue.bufferMinutes || 0);
    setEditStart(toLocalDateTimeInput(activeQueue.startTime));
    setEditStatus(activeQueue.status || "open");
  }, [activeQueue, configDirty]);

  useEffect(() => {
    setConfigDirty(false);
  }, [selectedCode]);

  const handleCreateQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      const res = await interviewQueueApi.createQueue({
        queueCode: newCode.trim().toUpperCase() || undefined,
        title: newTitle.trim() || "HR Panel Interview Queue",
        startTime: newStart ? new Date(newStart).toISOString() : new Date().toISOString(),
        slotDurationMinutes: Math.max(1, Number(newDuration) || 15),
        bufferMinutes: Math.max(0, Number(newBuffer) || 0),
        numberOfRooms: Math.max(1, Number(newRooms) || 3),
        roomPrefix: newPrefix.trim() || "Panel",
      });
      setQueues((prev) => [res.queue, ...prev]);
      setSelectedCode(res.queue.queueCode);
      setCreatingMode(false);
      setNewCode("");
      Swal.fire({
        title: "HR Queue Created",
        html: `Share Queue Code <strong style="color:#4f46e5;font-size:18px">${res.queue.queueCode}</strong> with students.`,
        icon: "success",
      });
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to create queue.", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!activeQueue) return;
    setSavingConfig(true);
    try {
      const res = await interviewQueueApi.updateQueueConfig(activeQueue.queueCode, {
        numberOfRooms: Math.max(1, Number(editRooms) || 1),
        roomPrefix: editPrefix.trim() || "Panel",
        slotDurationMinutes: Math.max(1, Number(editDuration) || 15),
        bufferMinutes: Math.max(0, Number(editBuffer) || 0),
        startTime: editStart ? new Date(editStart).toISOString() : undefined,
        status: editStatus,
      });
      setQueues((prev) =>
        prev.map((q) => (q.queueCode === res.queue.queueCode ? res.queue : q))
      );
      setConfigDirty(false);
      Swal.fire({
        title: "Schedule Updated",
        text: "All waiting students' panel numbers and time slots have been recalculated.",
        icon: "success",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: any) {
      Swal.fire("Update Failed", err?.response?.data?.message || "Unable to update queue.", "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleEntryAction = async (
    entry: InterviewQueueEntry,
    action: "call" | "complete" | "no_show" | "waiting" | "remove"
  ) => {
    if (!activeQueue) return;
    if (action === "remove") {
      const c = await Swal.fire({
        title: "Remove Student?",
        text: `Remove ${entry.studentName || entry.studentEmail} from ${activeQueue.queueCode}? Remaining students' slots will shift up automatically.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#e11d48",
        confirmButtonText: "Remove",
      });
      if (!c.isConfirmed) return;
    }
    setBusyEmail(entry.studentEmail);
    try {
      const res = await interviewQueueApi.updateEntryStatus(
        activeQueue.queueCode,
        entry.studentEmail,
        { action }
      );
      setQueues((prev) =>
        prev.map((q) => (q.queueCode === res.queue.queueCode ? res.queue : q))
      );
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Failed to update student.", "error");
    } finally {
      setBusyEmail(null);
    }
  };

  const handleDeleteQueue = async () => {
    if (!activeQueue) return;
    const c = await Swal.fire({
      title: `Delete Queue ${activeQueue.queueCode}?`,
      text: "This permanently removes the queue and all student slot assignments.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "Delete Queue",
    });
    if (!c.isConfirmed) return;
    try {
      await interviewQueueApi.deleteQueue(activeQueue.queueCode);
      const remaining = queues.filter((q) => q.queueCode !== activeQueue.queueCode);
      setQueues(remaining);
      setSelectedCode(remaining[0]?.queueCode || "");
      if (remaining.length === 0) setCreatingMode(true);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Delete failed.", "error");
    }
  };

  const copyCode = (txt: string) => {
    navigator.clipboard?.writeText(txt);
    Swal.fire({ title: "Copied", text: `${txt} copied`, icon: "success", timer: 1100, showConfirmButton: false });
  };

  const roomBoard = useMemo(() => {
    if (!activeQueue) return [];
    const prefix = activeQueue.roomPrefix || "Panel";
    const rooms = [];
    for (let r = 1; r <= (activeQueue.numberOfRooms || 1); r++) {
      const current = (activeQueue.entries || []).find(
        (e) => e.panelNumber === r && e.status === "in_interview"
      );
      const upcoming = (activeQueue.entries || [])
        .filter((e) => e.panelNumber === r && (e.status === "scheduled" || e.status === "waiting"))
        .sort((a, b) => a.tokenNumber - b.tokenNumber);
      rooms.push({
        panelNumber: r,
        label: `${prefix} ${r}`,
        current,
        upcoming,
      });
    }
    return rooms;
  }, [activeQueue]);

  const sortedEntries = useMemo(() => {
    if (!activeQueue) return [];
    return [...(activeQueue.entries || [])]
      .filter((e) => e.status !== "left")
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
  }, [activeQueue]);

  if (loading && queues.length === 0) {
    return (
      <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" /> Loading HR Interview Queues...
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left">
      {/* Header Bar */}
      <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center">
            <DoorOpen className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold">HR Interview Queue &amp; Panel Scheduler</h2>
            <p className="text-[11px] text-slate-300">
              Students join the queue from their portal and automatically receive their assigned Panel # and Time Slot.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {queues.length > 0 && (
            <select
              value={activeQueue?.queueCode || ""}
              onChange={(e) => {
                setCreatingMode(false);
                setSelectedCode(e.target.value);
              }}
              className="h-8 px-2.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-white"
            >
              {queues.map((q) => (
                <option key={q.queueCode} value={q.queueCode}>
                  {q.queueCode} — {q.title} ({q.stats.waitingCount} waiting)
                </option>
              ))}
            </select>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadQueues()}
            className="h-8 bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs font-bold gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => setCreatingMode((v) => !v)}
            className="h-8 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> {creatingMode ? "Close Form" : "New HR Queue"}
          </Button>
        </div>
      </div>

      {/* Create Queue Form */}
      {creatingMode && (
        <Card className="border border-indigo-200 bg-indigo-50/40 rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-black text-slate-900">Create HR Interview Queue</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateQueue} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-2">
                <Label className="text-xs font-bold">Queue Title</Label>
                <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required className="bg-white h-9 text-xs" />
              </div>
              <div>
                <Label className="text-xs font-bold">Custom Code (Optional)</Label>
                <Input value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="Auto HRQ-XXXX" className="bg-white h-9 text-xs font-mono" />
              </div>
              <div>
                <Label className="text-xs font-bold">Number of Rooms / Panels</Label>
                <Input type="number" min={1} max={100} value={newRooms} onChange={(e) => setNewRooms(Math.max(1, Number(e.target.value) || 1))} className="bg-white h-9 text-xs font-bold" />
              </div>
              <div>
                <Label className="text-xs font-bold">Room Prefix</Label>
                <Input value={newPrefix} onChange={(e) => setNewPrefix(e.target.value)} placeholder="Panel" className="bg-white h-9 text-xs" />
              </div>
              <div>
                <Label className="text-xs font-bold">Slot Duration (Min)</Label>
                <Input type="number" min={1} max={240} value={newDuration} onChange={(e) => setNewDuration(Math.max(1, Number(e.target.value) || 15))} className="bg-white h-9 text-xs font-bold" />
              </div>
              <div className="md:col-span-2">
                <Label className="text-xs font-bold">Queue Start Date &amp; Time</Label>
                <Input type="datetime-local" value={newStart} onChange={(e) => setNewStart(e.target.value)} required className="bg-white h-9 text-xs" />
              </div>
              <div>
                <Label className="text-xs font-bold">Gap / Buffer (Min)</Label>
                <Input type="number" min={0} max={120} value={newBuffer} onChange={(e) => setNewBuffer(Math.max(0, Number(e.target.value) || 0))} className="bg-white h-9 text-xs" />
              </div>
              <div className="md:col-span-3 flex gap-2">
                <Button type="submit" disabled={savingConfig} className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-9 px-5">
                  {savingConfig ? "Creating..." : "Create & Open Queue"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Active Queue Management */}
      {activeQueue && (
        <>
          {/* Queue Settings Strip */}
          <Card className="border border-slate-200 rounded-2xl bg-white shadow-sm">
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-indigo-600 text-white font-mono text-xs px-2.5 py-0.5">
                    {activeQueue.queueCode}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyCode(activeQueue.queueCode)}
                    className="h-7 px-2 text-[10px] font-bold gap-1"
                  >
                    <Copy className="h-3 w-3" /> Copy Code
                  </Button>
                  <span className="text-sm font-black text-slate-900">{activeQueue.title}</span>
                  <Badge variant="outline" className="text-[10px] font-bold uppercase">
                    {activeQueue.status}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Waiting: {activeQueue.stats.waitingCount}
                  </Badge>
                  <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200">
                    In Panel: {activeQueue.stats.inInterviewCount}
                  </Badge>
                  <Badge className="bg-slate-100 text-slate-600 border border-slate-200">
                    Done: {activeQueue.stats.completedCount}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleDeleteQueue}
                    className="h-7 px-2 text-[10px] font-bold text-rose-600 border-rose-200 hover:bg-rose-50 gap-1 ml-1"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-7 gap-2.5 items-end">
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Rooms / Panels</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={editRooms}
                    onChange={(e) => {
                      setEditRooms(Math.max(1, Number(e.target.value) || 1));
                      setConfigDirty(true);
                    }}
                    className="h-8 text-xs font-bold"
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Prefix</Label>
                  <Input
                    value={editPrefix}
                    onChange={(e) => {
                      setEditPrefix(e.target.value);
                      setConfigDirty(true);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Room Time (Min)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={240}
                    value={editDuration}
                    onChange={(e) => {
                      setEditDuration(Math.max(1, Number(e.target.value) || 15));
                      setConfigDirty(true);
                    }}
                    className="h-8 text-xs font-bold"
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Gap (Min)</Label>
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={editBuffer}
                    onChange={(e) => {
                      setEditBuffer(Math.max(0, Number(e.target.value) || 0));
                      setConfigDirty(true);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="col-span-2 md:col-span-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Start Time</Label>
                  <Input
                    type="datetime-local"
                    value={editStart}
                    onChange={(e) => {
                      setEditStart(e.target.value);
                      setConfigDirty(true);
                    }}
                    className="h-8 text-[11px]"
                  />
                </div>
                <div>
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Status</Label>
                  <select
                    value={editStatus}
                    onChange={(e) => {
                      setEditStatus(e.target.value as any);
                      setConfigDirty(true);
                    }}
                    className="w-full h-8 px-2 rounded-md border border-slate-200 bg-white text-xs font-bold"
                  >
                    <option value="open">Open</option>
                    <option value="paused">Paused</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <Button
                  size="sm"
                  disabled={savingConfig}
                  onClick={handleSaveConfig}
                  className={`h-8 text-xs font-bold gap-1 ${
                    configDirty ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-indigo-600 hover:bg-indigo-700 text-white"
                  }`}
                >
                  {savingConfig ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  Save &amp; Assign
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Live Room / Panel Board */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {roomBoard.map((room) => (
              <Card key={room.panelNumber} className="border border-slate-200 rounded-2xl bg-white shadow-xs overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <DoorOpen className="h-3.5 w-3.5 text-indigo-600" /> {room.label}
                  </span>
                  <Badge variant="outline" className="text-[10px] font-bold">
                    {room.current ? "In Interview" : `${room.upcoming.length} queued`}
                  </Badge>
                </div>
                <CardContent className="p-3 space-y-2 text-xs">
                  {room.current ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-emerald-900 truncate">
                          #{room.current.tokenNumber} {room.current.studentName}
                        </span>
                        <Badge className="bg-emerald-600 text-white text-[9px]">LIVE</Badge>
                      </div>
                      <div className="text-[10px] font-mono text-emerald-800">
                        {fmtTime(room.current.slotStartTime)} – {fmtTime(room.current.slotEndTime)}
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <Button
                          size="sm"
                          disabled={busyEmail === room.current.studentEmail}
                          onClick={() => handleEntryAction(room.current!, "complete")}
                          className="h-6 px-2 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyEmail === room.current.studentEmail}
                          onClick={() => handleEntryAction(room.current!, "no_show")}
                          className="h-6 px-2 text-[10px] font-bold text-rose-600 border-rose-200"
                        >
                          No-Show
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 italic py-1">Panel currently free</div>
                  )}

                  {room.upcoming.slice(0, 3).map((u) => (
                    <div key={u.studentEmail} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">
                          #{u.tokenNumber} {u.studentName}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {fmtTime(u.slotStartTime)} – {fmtTime(u.slotEndTime)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyEmail === u.studentEmail}
                        onClick={() => handleEntryAction(u, "call")}
                        className="h-6 px-2 text-[10px] font-bold text-indigo-700 border-indigo-200 bg-indigo-50 hover:bg-indigo-100 gap-1 shrink-0"
                      >
                        <Megaphone className="h-3 w-3" /> Call
                      </Button>
                    </div>
                  ))}
                  {room.upcoming.length > 3 && (
                    <div className="text-[10px] text-slate-400 text-center">
                      +{room.upcoming.length - 3} more assigned to {room.label}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Full Queue Table */}
          <Card className="border border-slate-200 rounded-2xl bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-slate-100 flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-indigo-600" /> All Candidates in Queue ({sortedEntries.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {sortedEntries.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No students have joined <strong>{activeQueue.queueCode}</strong> yet. Share the queue code with students to begin!
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                        <th className="px-4 py-2.5">Token</th>
                        <th className="px-4 py-2.5">Candidate</th>
                        <th className="px-4 py-2.5">Reg ID</th>
                        <th className="px-4 py-2.5">Assigned Panel</th>
                        <th className="px-4 py-2.5">Time Slot</th>
                        <th className="px-4 py-2.5 text-center">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sortedEntries.map((entry) => (
                        <tr key={entry.studentEmail} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono font-black text-indigo-700">
                            #{entry.tokenNumber}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-bold text-slate-900">{entry.studentName}</div>
                            <div className="text-[10px] font-mono text-slate-400">{entry.studentEmail}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-600">
                            {entry.registerId || "—"}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-900">
                            {entry.assignedRoom || "—"}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                            {entry.slotStartTime ? (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-slate-400" />
                                {fmtDateShort(entry.slotStartTime)}, {fmtTime(entry.slotStartTime)} – {fmtTime(entry.slotEndTime)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <Badge variant="outline" className={`text-[10px] uppercase font-bold ${STATUS_BADGE[entry.status] || ""}`}>
                              {entry.status.replace("_", " ")}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {(entry.status === "scheduled" || entry.status === "waiting") && (
                                <Button
                                  size="sm"
                                  disabled={busyEmail === entry.studentEmail}
                                  onClick={() => handleEntryAction(entry, "call")}
                                  className="h-7 px-2 text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
                                >
                                  <Megaphone className="h-3 w-3" /> Call In
                                </Button>
                              )}
                              {entry.status === "in_interview" && (
                                <Button
                                  size="sm"
                                  disabled={busyEmail === entry.studentEmail}
                                  onClick={() => handleEntryAction(entry, "complete")}
                                  className="h-7 px-2 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                                >
                                  <CheckCircle2 className="h-3 w-3" /> Complete
                                </Button>
                              )}
                              {(entry.status === "scheduled" || entry.status === "in_interview") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyEmail === entry.studentEmail}
                                  onClick={() => handleEntryAction(entry, "no_show")}
                                  className="h-7 px-2 text-[10px] font-bold text-amber-700 border-amber-200 hover:bg-amber-50 gap-1"
                                >
                                  <XCircle className="h-3 w-3" /> No-Show
                                </Button>
                              )}
                              {(entry.status === "completed" || entry.status === "no_show") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyEmail === entry.studentEmail}
                                  onClick={() => handleEntryAction(entry, "waiting")}
                                  className="h-7 px-2 text-[10px] font-bold text-indigo-700 border-indigo-200 gap-1"
                                >
                                  <RotateCcw className="h-3 w-3" /> Re-Queue
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyEmail === entry.studentEmail}
                                onClick={() => handleEntryAction(entry, "remove")}
                                title="Remove from queue"
                                className="h-7 w-7 p-0 text-rose-500 hover:bg-rose-50"
                              >
                                <UserMinus className="h-3 w-3" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
