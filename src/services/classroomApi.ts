import BASE_URL from "@/config/api";

export interface ClassroomParticipant {
  studentEmail: string;
  studentName: string;
  registerId: string;
  batch?: string;
  status: "pending" | "admitted" | "rejected" | "terminated";
  requestedAt?: string;
  admittedAt?: string;
  seatRow: number;
  seatCol: number;
  seatLabel: string;
  currentRoundStatus: "waiting" | "in_exam" | "submitted" | "terminated";
  lastRoundSubmitted?: number;
  violationCount?: number;
  lastViolationReason?: string;
  screenShareActive?: boolean;
  cameraActive?: boolean;
}

export interface ClassroomRound {
  roundIndex: number;
  examCode: string;
  examId: string;
  examTitle: string;
  examType: "cbt" | "notepad" | "coding" | "interview";
  allocationMode?: "sets" | "shuffle_qa" | "random_draw" | "individual";
  scheduledStartTime?: string | null;
  scheduledEndTime?: string | null;
  autoLaunch: boolean;
  customSetCount: number;
  customSetLabels: string[];
  customQuestionsPerStudent: number;
  status: "scheduled" | "live" | "closed";
  launchedAt?: string | null;
  closedAt?: string | null;
  conflictCount?: number;
  allocatedCount?: number;
}

export interface ClassroomSessionData {
  _id: string;
  classroomCode: string;
  title: string;
  roomName: string;
  status: "lobby" | "seating_assigned" | "in_progress" | "completed";
  seatingConfig: {
    rows: number;
    columns: number;
    neighborMode: "8-way" | "4-way";
    seatingOrderMode: "fisher_yates" | "register_id" | "snake";
    blockedSeats: Array<{ row: number; col: number }>;
    seatingAssigned: boolean;
    seatingAssignedAt?: string | null;
  };
  participants: ClassroomParticipant[];
  rounds: ClassroomRound[];
  roundsLocked?: boolean;
  roundsLockedAt?: string | null;
  activeRoundIndex: number;
  activeSeatMap?: Record<
    string,
    {
      allocationMode?: "sets" | "shuffle_qa" | "random_draw" | "individual";
      assignedSet: string;
      seatLabel: string;
      questionCount: number;
      assignedQuestionCount?: number;
      questionOrder: number[];
    }
  >;
  submittedByExam?: Record<string, Record<string, "submitted" | "terminated">>;
  submittedSummaryByExam?: Record<
    string,
    Record<
      string,
      {
        studentEmail: string;
        studentName: string;
        score: number;
        totalMarks: number;
        submittedAt: string | null;
        terminated: boolean;
      }
    >
  >;
  createdAt?: string;
}

export interface ClassroomCatalogExamItem {
  examCode: string;
  examId: string;
  title: string;
  examType: "cbt" | "notepad" | "coding" | "interview";
  allocationMode?: "sets" | "shuffle_qa" | "random_draw" | "individual";
  durationMinutes: number;
  setCount?: number;
  setLabels?: string[];
  questionCount?: number;
  shuffleOptions?: boolean;
  poolSize?: number;
  drawCount?: number;
}

async function reqJson(url: string, options?: RequestInit) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) {
    throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export const classroomApi = {
  getCatalog: () => reqJson(`${BASE_URL}/classroom/catalog`),
  getExamMap: () => reqJson(`${BASE_URL}/classroom/exam-map`),
  listClassrooms: () => reqJson(`${BASE_URL}/classroom`),
  createClassroom: (payload: any) =>
    reqJson(`${BASE_URL}/classroom/create`, { method: "POST", body: JSON.stringify(payload) }),
  getClassroomState: (code: string) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}`),
  updateRounds: (code: string, payload: any) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/rounds`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  setRoundsLock: (code: string, locked: boolean) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/rounds/lock`, {
      method: "PATCH",
      body: JSON.stringify({ locked }),
    }),
  joinClassroom: (
    code: string,
    payload: { studentEmail: string; studentName?: string; registerId?: string; batch?: string }
  ) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/join`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  admitParticipants: (
    code: string,
    payload: {
      action: "admit" | "reject" | "terminate" | "admit_all" | "reject_all" | "remove" | "reinstate";
      emails?: string[];
    }
  ) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/admit`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  assignSeating: (code: string, payload: any) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/seating`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  swapOrBlockDesk: (code: string, payload: any) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/seating/swap`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  launchRound: (code: string, roundIndex: number) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/rounds/${roundIndex}/launch`, {
      method: "POST",
    }),
  closeRound: (code: string, roundIndex: number) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/rounds/${roundIndex}/close`, {
      method: "POST",
    }),
  endDrive: (code: string) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/end-drive`, {
      method: "POST",
    }),
  updateParticipantStatus: (
    code: string,
    payload: {
      studentEmail: string;
      roundStatus?: "waiting" | "in_exam" | "submitted" | "terminated";
      roundIndex?: number;
      incrementViolation?: boolean;
      violationReason?: string;
      screenShareActive?: boolean;
      cameraActive?: boolean;
    }
  ) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}/participant-status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateClassroom: (
    code: string,
    payload: {
      title?: string;
      roomName?: string;
      rows?: number;
      columns?: number;
      neighborMode?: "8-way" | "4-way";
      seatingOrderMode?: "fisher_yates" | "register_id" | "snake";
    }
  ) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteClassroom: (code: string) =>
    reqJson(`${BASE_URL}/classroom/${encodeURIComponent(code)}`, { method: "DELETE" }),
};
