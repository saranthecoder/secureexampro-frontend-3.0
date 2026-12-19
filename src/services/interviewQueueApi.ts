import axiosInstance from "@/config/axiosClient";
import { getCodingToken } from "@/services/codingApi";

export type InterviewQueueEntryStatus =
  | "waiting"
  | "scheduled"
  | "in_interview"
  | "completed"
  | "no_show"
  | "left";

export interface InterviewQueueEntry {
  studentEmail: string;
  studentName: string;
  registerId: string;
  batch: string;
  tokenNumber: number;
  status: InterviewQueueEntryStatus;
  panelNumber: number;
  assignedRoom: string;
  slotStartTime: string | null;
  slotEndTime: string | null;
  joinedAt: string;
  calledAt?: string | null;
  completedAt?: string | null;
  notes?: string;
}

export interface InterviewQueueData {
  _id?: string;
  queueCode: string;
  title: string;
  description?: string;
  status: "open" | "paused" | "closed";
  startTime: string;
  slotDurationMinutes: number;
  bufferMinutes: number;
  numberOfRooms: number;
  roomPrefix: string;
  nextTokenNumber: number;
  entries: InterviewQueueEntry[];
  stats: {
    totalJoined: number;
    waitingCount: number;
    inInterviewCount: number;
    completedCount: number;
    noShowCount: number;
    activeCount: number;
  };
  myEntry?: InterviewQueueEntry | null;
  myPosition?: number;
  createdAt?: string;
}

function authHeaders() {
  const token = getCodingToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const interviewQueueApi = {
  // Admin
  async listQueues(): Promise<{ queues: InterviewQueueData[]; serverTime: string }> {
    const res = await axiosInstance.get("/interview/admin/queues", { headers: authHeaders() });
    return res.data;
  },

  async createQueue(payload: {
    queueCode?: string;
    title: string;
    description?: string;
    startTime: string;
    slotDurationMinutes: number;
    bufferMinutes: number;
    numberOfRooms: number;
    roomPrefix?: string;
  }): Promise<{ queue: InterviewQueueData; message: string; serverTime: string }> {
    const res = await axiosInstance.post("/interview/admin/queues", payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async updateQueueConfig(
    code: string,
    payload: Partial<{
      title: string;
      description: string;
      status: "open" | "paused" | "closed";
      startTime: string;
      slotDurationMinutes: number;
      bufferMinutes: number;
      numberOfRooms: number;
      roomPrefix: string;
    }>
  ): Promise<{ queue: InterviewQueueData; message: string; serverTime: string }> {
    const res = await axiosInstance.patch(
      `/interview/admin/queues/${encodeURIComponent(code)}`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async recalculateQueue(code: string): Promise<{ queue: InterviewQueueData; serverTime: string }> {
    const res = await axiosInstance.post(
      `/interview/admin/queues/${encodeURIComponent(code)}/recalculate`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async updateEntryStatus(
    code: string,
    email: string,
    payload: {
      action: "call" | "complete" | "no_show" | "waiting" | "remove";
      panelNumber?: number;
      notes?: string;
    }
  ): Promise<{ queue: InterviewQueueData; serverTime: string }> {
    const res = await axiosInstance.post(
      `/interview/admin/queues/${encodeURIComponent(code)}/entries/${encodeURIComponent(email)}/status`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async deleteQueue(code: string): Promise<{ success: boolean }> {
    const res = await axiosInstance.delete(`/interview/admin/queues/${encodeURIComponent(code)}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  // Student
  async listActiveQueues(email: string): Promise<{ queues: InterviewQueueData[]; serverTime: string }> {
    const res = await axiosInstance.get(
      `/interview/queue/active?email=${encodeURIComponent(email)}`,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async joinQueue(
    code: string,
    payload: { studentEmail: string; studentName: string; registerId?: string; batch?: string }
  ): Promise<{ queue: InterviewQueueData; message: string; serverTime: string }> {
    const res = await axiosInstance.post(
      `/interview/queue/${encodeURIComponent(code)}/join`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async leaveQueue(
    code: string,
    studentEmail: string
  ): Promise<{ queue: InterviewQueueData; serverTime: string }> {
    const res = await axiosInstance.post(
      `/interview/queue/${encodeURIComponent(code)}/leave`,
      { studentEmail },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async getMySlot(
    code: string,
    email: string
  ): Promise<{ queue: InterviewQueueData; serverTime: string }> {
    const res = await axiosInstance.get(
      `/interview/queue/${encodeURIComponent(code)}/my-slot?email=${encodeURIComponent(email)}`,
      { headers: authHeaders() }
    );
    return res.data;
  },
};
