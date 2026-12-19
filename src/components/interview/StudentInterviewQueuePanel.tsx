import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  DoorOpen,
  Loader2,
  LogOut,
  Megaphone,
  RefreshCw,
  Ticket,
  Users,
} from "lucide-react";
import Swal from "sweetalert2";
import { useAuth } from "@/contexts/AuthContext";
import { interviewQueueApi, InterviewQueueData } from "@/services/interviewQueueApi";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatCountdown(targetIso: string | null | undefined, nowMs: number): string {
  if (!targetIso) return "";
  const diffSec = Math.ceil((new Date(targetIso).getTime() - nowMs) / 1000);
  if (!Number.isFinite(diffSec)) return "";
  if (diffSec <= 0) return "Now / Due";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const StudentInterviewQueuePanel: React.FC = () => {
  const { user } = useAuth();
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
  const batch = String((user as any)?.batch || storedUser?.batch || "").trim();

  const [queues, setQueues] = useState<InterviewQueueData[]>([]);
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState("");
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const serverOffsetRef = useRef(0);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now() + serverOffsetRef.current), 1000);
    return () => clearInterval(tick);
  }, []);

  const loadQueues = useCallback(async (silent = false) => {
    if (!studentEmail) return;
    if (!silent) setLoading(true);
    try {
      const res = await interviewQueueApi.listActiveQueues(studentEmail);
      if (res.serverTime) {
        const srv = new Date(res.serverTime).getTime();
        if (Number.isFinite(srv)) serverOffsetRef.current = srv - Date.now();
      }
      setQueues(res.queues || []);
    } catch (err) {
      console.error("Failed to fetch interview queues:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [studentEmail]);

  useEffect(() => {
    void loadQueues();
    const timer = setInterval(() => void loadQueues(true), 4000);
    return () => clearInterval(timer);
  }, [loadQueues]);

  const handleJoin = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setBusyCode(clean);
    try {
      const res = await interviewQueueApi.joinQueue(clean, {
        studentEmail,
        studentName,
        registerId,
        batch,
      });
      setCodeInput("");
      await loadQueues(true);
      const my = res.queue.myEntry;
      Swal.fire({
        title: "Joined HR Queue!",
        html: my?.assignedRoom
          ? `Token <strong>#${my.tokenNumber}</strong><br/>Assigned Panel: <strong style="color:#4f46e5">${my.assignedRoom}</strong><br/>Time Slot: <strong>${fmtTime(my.slotStartTime)} – ${fmtTime(my.slotEndTime)}</strong>`
          : "You are in the queue. Watch your panel & time slot below.",
        icon: "success",
      });
    } catch (err: any) {
      Swal.fire("Cannot Join Queue", err?.response?.data?.message || "Invalid queue code or queue closed.", "error");
    } finally {
      setBusyCode(null);
    }
  };

  const handleLeave = async (code: string) => {
    const confirm = await Swal.fire({
      title: "Leave Interview Queue?",
      text: "Your assigned panel and time slot will be released to other waiting candidates.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e11d48",
      confirmButtonText: "Leave Queue",
    });
    if (!confirm.isConfirmed) return;
    setBusyCode(code);
    try {
      await interviewQueueApi.leaveQueue(code, studentEmail);
      await loadQueues(true);
    } catch (err: any) {
      Swal.fire("Error", err?.response?.data?.message || "Unable to leave queue.", "error");
    } finally {
      setBusyCode(null);
    }
  };

  const myJoinedQueues = queues.filter(
    (q) => q.myEntry && q.myEntry.status !== "left"
  );
  const openQueues = queues.filter(
    (q) => (!q.myEntry || q.myEntry.status === "left") && q.status === "open"
  );

  return (
    <div className="space-y-4 text-left">
      {/* Enter by Code Header */}
      <Card className="border border-indigo-200 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-2xl shadow-sm">
        <CardContent className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-black flex items-center gap-2">
              <DoorOpen className="h-5 w-5" /> HR Panel Interview Queue
            </h2>
            <p className="text-xs text-indigo-100">
              Enter the queue to get your exact <strong>Panel Number</strong> and <strong>Interview Time Slot</strong> automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <Input
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter Queue Code (HRQ-XXXX)"
              className="bg-white text-slate-900 font-mono text-xs h-9 md:w-56"
            />
            <Button
              disabled={Boolean(busyCode) || !codeInput.trim()}
              onClick={() => void handleJoin(codeInput)}
              className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold h-9 px-4 shrink-0"
            >
              {busyCode && busyCode === codeInput.trim().toUpperCase() ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                "Enter Queue"
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* My Active Tickets */}
      {myJoinedQueues.map((q) => {
        const entry = q.myEntry!;
        const isLive = entry.status === "in_interview";
        const isDone = entry.status === "completed";
        const isScheduled = entry.status === "scheduled" || entry.status === "waiting";
        return (
          <Card
            key={q.queueCode}
            className={`rounded-2xl border-2 shadow-sm ${
              isLive
                ? "border-emerald-500 bg-emerald-50/70"
                : isDone
                  ? "border-slate-200 bg-slate-50"
                  : "border-indigo-400 bg-white"
            }`}
          >
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className="bg-indigo-600 text-white font-mono text-xs">
                    {q.queueCode}
                  </Badge>
                  <span className="text-sm font-black text-slate-900">{q.title}</span>
                  {isLive && (
                    <Badge className="bg-emerald-600 text-white text-[10px] gap-1 animate-pulse">
                      <Megaphone className="h-3 w-3" /> YOUR TURN — GO TO {entry.assignedRoom}
                    </Badge>
                  )}
                  {isDone && (
                    <Badge className="bg-slate-700 text-white text-[10px] gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Interview Completed
                    </Badge>
                  )}
                  {entry.status === "no_show" && (
                    <Badge className="bg-rose-600 text-white text-[10px]">Marked No-Show</Badge>
                  )}
                </div>

                {isScheduled && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyCode === q.queueCode}
                    onClick={() => void handleLeave(q.queueCode)}
                    className="h-7 px-2.5 text-[11px] font-bold text-rose-600 border-rose-200 hover:bg-rose-50 gap-1"
                  >
                    <LogOut className="h-3 w-3" /> Leave Queue
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                    <Ticket className="h-3 w-3 text-indigo-500" /> Token Number
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 mt-0.5">
                    #{entry.tokenNumber}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-[10px] uppercase font-bold text-indigo-600 flex items-center gap-1">
                    <DoorOpen className="h-3 w-3" /> Assigned Panel
                  </div>
                  <div className="text-xl font-black text-indigo-900 mt-0.5">
                    {entry.assignedRoom || "Pending"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200">
                  <div className="text-[10px] uppercase font-bold text-purple-600 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Interview Time
                  </div>
                  <div className="text-sm font-black font-mono text-purple-900 mt-1">
                    {entry.slotStartTime ? `${fmtTime(entry.slotStartTime)} – ${fmtTime(entry.slotEndTime)}` : "TBD"}
                  </div>
                  {entry.slotStartTime && (
                    <div className="text-[10px] text-purple-700 font-semibold">{fmtDate(entry.slotStartTime)}</div>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[10px] uppercase font-bold text-emerald-700 flex items-center gap-1">
                    <Users className="h-3 w-3" /> {isScheduled ? "Starts In" : "Queue Position"}
                  </div>
                  <div className="text-lg font-black font-mono text-emerald-900 mt-0.5">
                    {isLive
                      ? "Proceed Now"
                      : isDone
                        ? "Finished"
                        : entry.slotStartTime
                          ? formatCountdown(entry.slotStartTime, nowMs)
                          : `#${q.myPosition || 1}`}
                  </div>
                  {isScheduled && q.myPosition ? (
                    <div className="text-[10px] text-emerald-700 font-semibold">
                      Position #{q.myPosition} in line
                    </div>
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {/* Available Open Queues */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-600">
            Open HR Interview Queues ({openQueues.length})
          </h3>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void loadQueues()}
            className="h-7 px-2 text-xs font-bold text-slate-600 gap-1"
          >
            <RefreshCw className="h-3 w-3" /> Refresh
          </Button>
        </div>

        {loading && queues.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">Loading queues...</div>
        ) : openQueues.length === 0 && myJoinedQueues.length === 0 ? (
          <Card className="border border-dashed border-slate-300 bg-slate-50 rounded-2xl">
            <CardContent className="p-6 text-center text-xs text-slate-500">
              No HR Interview Queues are open right now. When your administrator opens one, enter the code above or click <strong>Enter Queue</strong> here.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {openQueues.map((q) => (
              <Card key={q.queueCode} className="border border-slate-200 bg-white rounded-2xl shadow-xs">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge className="bg-indigo-100 text-indigo-800 font-mono text-[10px]">
                        {q.queueCode}
                      </Badge>
                      <span className="text-sm font-black text-slate-900 truncate">{q.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{q.numberOfRooms} {q.roomPrefix}(s)</span>
                      <span>•</span>
                      <span>{q.slotDurationMinutes} min / slot</span>
                      <span>•</span>
                      <span>{q.stats.waitingCount} waiting</span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={busyCode === q.queueCode}
                    onClick={() => void handleJoin(q.queueCode)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold h-8 px-4 shrink-0"
                  >
                    {busyCode === q.queueCode ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Enter Queue"
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
