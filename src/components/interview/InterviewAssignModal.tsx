import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Users, Calendar, Loader2, Search } from "lucide-react";
import { interviewApi } from "@/services/interviewApi";
import { InterviewAssignableStudent, InterviewTemplateItem } from "@/types/interview";
import Swal from "sweetalert2";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: InterviewTemplateItem | null;
  onSaved: () => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const InterviewAssignModal: React.FC<Props> = ({ open, onOpenChange, template, onSaved }) => {
  const [saving, setSaving] = useState(false);
  const [students, setStudents] = useState<InterviewAssignableStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");

  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [selectedRegIds, setSelectedRegIds] = useState<string[]>([]);
  const [manualEmailInput, setManualEmailInput] = useState("");
  const [batchesInput, setBatchesInput] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [deadline, setDeadline] = useState("");
  const [allowedAttempts, setAllowedAttempts] = useState(1);
  const [isEnabled, setIsEnabled] = useState(true);
  const [allowCodeJoin, setAllowCodeJoin] = useState(true);

  useEffect(() => {
    if (!open || !template) return;
    setSelectedEmails(template.assignedCandidates || []);
    setSelectedRegIds(template.assignedRegisterIds || []);
    setManualEmailInput("");
    setBatchesInput((template.assignedBatches || []).join(", "));
    setAvailableFrom(toDatetimeLocalValue(template.availableFrom));
    setDeadline(toDatetimeLocalValue(template.deadline));
    setAllowedAttempts(template.allowedAttempts || 1);
    setIsEnabled(template.isEnabled !== false);
    setAllowCodeJoin(template.allowCodeJoin !== false);

    setLoadingStudents(true);
    interviewApi
      .listAssignableStudents()
      .then((res) => setStudents(res.students || []))
      .catch(() => {})
      .finally(() => setLoadingStudents(false));
  }, [open, template]);

  if (!template) return null;

  const toggleStudent = (s: InterviewAssignableStudent) => {
    const email = (s.email || "").toLowerCase().trim();
    const reg = (s.registerId || s.rollNumber || "").toUpperCase().trim();
    if (email) {
      setSelectedEmails((prev) =>
        prev.includes(email) ? prev.filter((x) => x !== email) : [...prev, email]
      );
    }
    if (reg) {
      setSelectedRegIds((prev) =>
        prev.includes(reg) ? prev.filter((x) => x !== reg) : [...prev, reg]
      );
    }
  };

  const filteredStudents = students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.name || "").toLowerCase().includes(q) ||
      (s.email || "").toLowerCase().includes(q) ||
      (s.registerId || s.rollNumber || "").toLowerCase().includes(q)
    );
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const extraEmails = manualEmailInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes("@"));
    const mergedEmails = Array.from(new Set([...selectedEmails, ...extraEmails]));
    const batches = batchesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await interviewApi.assignTemplate(template._id, {
        assignedCandidates: mergedEmails,
        assignedRegisterIds: selectedRegIds,
        assignedBatches: batches,
        availableFrom: availableFrom ? new Date(availableFrom).toISOString() : null,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        allowedAttempts: Number(allowedAttempts),
        isEnabled,
        allowCodeJoin,
      });
      onOpenChange(false);
      onSaved();
    } catch (err: any) {
      Swal.fire("Assignment Failed", err?.response?.data?.message || "Could not update assignment.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Users className="h-5 w-5 text-indigo-600" />
            Assign Interview &amp; Configure Availability
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            {template.title} ({template.interviewCode})
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4 pt-2 text-left">
          {/* Student directory picker */}
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold text-slate-700">
                Assign Individual Students ({selectedEmails.length} selected)
              </Label>
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                placeholder="Search students by name, email, or register ID..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="pl-8 h-8 text-xs bg-white"
              />
            </div>

            <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
              {loadingStudents ? (
                <div className="p-4 text-center text-xs text-slate-400">Loading students...</div>
              ) : filteredStudents.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">No matching students found.</div>
              ) : (
                filteredStudents.map((s) => {
                  const email = (s.email || "").toLowerCase();
                  const checked = selectedEmails.includes(email);
                  return (
                    <label
                      key={s._id}
                      className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={checked} onChange={() => toggleStudent(s)} />
                        <div>
                          <div className="font-bold text-slate-800">{s.name || email}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {email} {s.registerId || s.rollNumber ? `• ${s.registerId || s.rollNumber}` : ""}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-[11px] font-bold text-slate-600">Additional Candidate Emails (comma-separated)</Label>
              <Input
                placeholder="student1@college.edu, student2@college.edu"
                value={manualEmailInput}
                onChange={(e) => setManualEmailInput(e.target.value)}
                className="h-8 text-xs bg-white"
              />
            </div>
          </div>

          {/* Batches & Availability */}
          <div className="p-3.5 rounded-xl border border-slate-200 space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold text-slate-700">Assigned Batches (comma-separated)</Label>
              <Input
                placeholder="e.g. CSE-2026, ECE-A, Placement-Batch-1"
                value={batchesInput}
                onChange={(e) => setBatchesInput(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Available From
                </Label>
                <Input
                  type="datetime-local"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Deadline
                </Label>
                <Input
                  type="datetime-local"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold text-slate-700">Allowed Attempts</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={allowedAttempts}
                  onChange={(e) => setAllowedAttempts(Number(e.target.value))}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <input type="checkbox" checked={isEnabled} onChange={(e) => setIsEnabled(e.target.checked)} />
                Interview Enabled (Active for Candidates)
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowCodeJoin}
                  onChange={(e) => setAllowCodeJoin(e.target.checked)}
                />
                Allow Students to Join via Code ({template.interviewCode})
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="text-xs font-bold">
              Cancel
            </Button>
            <Button type="submit" disabled={saving} className="bg-indigo-600 hover:bg-indigo-700 text-xs font-bold px-5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Save Assignment &amp; Schedule
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
