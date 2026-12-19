import axiosInstance from "@/config/axiosClient";
import { codingApi, ensureAdminCodingSession, ensureStudentCodingToken, getCodingToken } from "./codingApi";
import {
  InterviewAssignableStudent,
  InterviewAdminDetailedReportPayload,
  InterviewAnalyticsOverviewPayload,
  InterviewCandidateComparisonPayload,
  InterviewCategoryItem,
  InterviewEligibilityPayload,
  InterviewQuestionItem,
  InterviewQuestionPreviewPayload,
  InterviewReportPayload,
  InterviewSequenceItem,
  InterviewSessionStatePayload,
  InterviewTemplateItem,
  InterviewTranscribeResponsePayload,
} from "@/types/interview";

const INTERVIEW_TAB_SESSION_KEY = "sepInterviewTabSessionId";

export function getInterviewTabSessionId(): string {
  let id = sessionStorage.getItem(INTERVIEW_TAB_SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `ivtab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(INTERVIEW_TAB_SESSION_KEY, id);
  }
  return id;
}

function authHeaders(withSession = false) {
  const token = getCodingToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(withSession ? { "x-exam-session-id": getInterviewTabSessionId() } : {}),
  };
}

export const interviewApi = {
  async ensureAdminSession(forceRefresh = false): Promise<boolean> {
    return ensureAdminCodingSession(forceRefresh);
  },

  // ==================== CATEGORIES ====================
  async listCategories(): Promise<{ categories: InterviewCategoryItem[] }> {
    const res = await axiosInstance.get("/interview/admin/categories", { headers: authHeaders() });
    return res.data;
  },

  async createCategory(payload: { name: string; description?: string }): Promise<{ category: InterviewCategoryItem }> {
    const res = await axiosInstance.post("/interview/admin/categories", payload, { headers: authHeaders() });
    return res.data;
  },

  async deleteCategory(categoryId: string) {
    const res = await axiosInstance.delete(`/interview/admin/categories/${categoryId}`, { headers: authHeaders() });
    return res.data;
  },

  // ==================== QUESTIONS & RUBRICS ====================
  async listQuestions(params?: {
    category?: string;
    difficulty?: string;
    includeArchived?: boolean;
    search?: string;
  }): Promise<{ questions: InterviewQuestionItem[] }> {
    const res = await axiosInstance.get("/interview/admin/questions", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async createQuestion(payload: Partial<InterviewQuestionItem>): Promise<{ question: InterviewQuestionItem }> {
    const res = await axiosInstance.post("/interview/admin/questions", payload, { headers: authHeaders() });
    return res.data;
  },

  async updateQuestion(
    questionId: string,
    payload: Partial<InterviewQuestionItem>
  ): Promise<{ question: InterviewQuestionItem }> {
    const res = await axiosInstance.put(`/interview/admin/questions/${questionId}`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async getQuestionPreview(questionId: string): Promise<{ preview: InterviewQuestionPreviewPayload }> {
    const res = await axiosInstance.get(`/interview/admin/questions/${questionId}/preview`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async setQuestionArchived(questionId: string, isArchived: boolean) {
    const res = await axiosInstance.patch(
      `/interview/admin/questions/${questionId}/archive`,
      { isArchived },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async deleteQuestion(questionId: string) {
    const res = await axiosInstance.delete(`/interview/admin/questions/${questionId}`, { headers: authHeaders() });
    return res.data;
  },

  // ==================== INTERVIEW TEMPLATES ====================
  async listTemplates(params?: {
    category?: string;
    difficulty?: string;
    status?: string;
    search?: string;
  }): Promise<{ templates: InterviewTemplateItem[] }> {
    const res = await axiosInstance.get("/interview/admin/templates", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async getTemplateDetails(
    templateId: string
  ): Promise<{ template: InterviewTemplateItem; hydratedSequence: InterviewSequenceItem[] }> {
    const res = await axiosInstance.get(`/interview/admin/templates/${templateId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async createTemplate(payload: Partial<InterviewTemplateItem>): Promise<{ template: InterviewTemplateItem }> {
    const res = await axiosInstance.post("/interview/admin/templates", payload, { headers: authHeaders() });
    return res.data;
  },

  async updateTemplate(
    templateId: string,
    payload: Partial<InterviewTemplateItem>
  ): Promise<{ template: InterviewTemplateItem }> {
    const res = await axiosInstance.put(`/interview/admin/templates/${templateId}`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async assignTemplate(
    templateId: string,
    payload: {
      assignedCandidates?: string[];
      assignedRegisterIds?: string[];
      assignedBatches?: string[];
      availableFrom?: string | null;
      deadline?: string | null;
      allowedAttempts?: number;
      isEnabled?: boolean;
      allowCodeJoin?: boolean;
    }
  ): Promise<{ template: InterviewTemplateItem }> {
    const res = await axiosInstance.post(`/interview/admin/templates/${templateId}/assign`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async toggleTemplateEnabled(templateId: string, isEnabled: boolean): Promise<{ template: InterviewTemplateItem }> {
    const res = await axiosInstance.patch(
      `/interview/admin/templates/${templateId}/toggle`,
      { isEnabled },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async deleteTemplate(templateId: string) {
    const res = await axiosInstance.delete(`/interview/admin/templates/${templateId}`, { headers: authHeaders() });
    return res.data;
  },

  async listAssignableStudents(search = ""): Promise<{ students: InterviewAssignableStudent[] }> {
    const res = await axiosInstance.get("/interview/admin/students", {
      params: { search },
      headers: authHeaders(),
    });
    return res.data;
  },

  // ==================== CANDIDATE CONVERSATION ENGINE ====================
  async joinByCode(interviewCode: string): Promise<InterviewEligibilityPayload> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.post(
      "/interview/candidate/interviews/join-by-code",
      { interviewCode: interviewCode.trim().toUpperCase() },
      { headers: authHeaders(true) }
    );
    return res.data;
  },

  async listCandidateInterviews() {
    await ensureStudentCodingToken();
    const res = await axiosInstance.get("/interview/candidate/interviews", {
      headers: authHeaders(),
    });
    return res.data;
  },

  async getEligibility(templateId: string): Promise<InterviewEligibilityPayload> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.get(`/interview/candidate/interviews/${templateId}/eligibility`, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async startOrResumeSession(templateId: string, forceTakeover = false): Promise<InterviewSessionStatePayload> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.post(
      `/interview/candidate/interviews/${templateId}/start`,
      { forceTakeover },
      { headers: authHeaders(true) }
    );
    return res.data;
  },

  async getSessionState(sessionId: string): Promise<InterviewSessionStatePayload> {
    const res = await axiosInstance.get(`/interview/candidate/sessions/${sessionId}/state`, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async turnControl(
    sessionId: string,
    payload: {
      action:
        | "begin_questions"
        | "prompt_delivered"
        | "start_speaking"
        | "cancel_speaking"
        | "nudge_silence"
        | "pause"
        | "interrupt"
        | "resume";
      reason?: string;
    }
  ): Promise<InterviewSessionStatePayload> {
    const res = await axiosInstance.post(`/interview/candidate/sessions/${sessionId}/turn`, payload, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async submitResponse(
    sessionId: string,
    payload: {
      transcript: string;
      audioDurationSeconds?: number;
      audioStorageKey?: string;
      audioMimeType?: string;
      sttConfidence?: number | null;
      noiseDetected?: boolean;
      sttSource?: "text" | "browser_stt" | "whisper" | "deepgram" | "manual_retry";
      idempotencyKey: string;
      allowSkipIfEmpty?: boolean;
    }
  ): Promise<InterviewSessionStatePayload> {
    const res = await axiosInstance.post(`/interview/candidate/sessions/${sessionId}/responses`, payload, {
      headers: {
        ...authHeaders(true),
        "x-idempotency-key": payload.idempotencyKey,
      },
    });
    return res.data;
  },

  async transcribeAudio(
    sessionId: string,
    audioBlob: Blob,
    options: { clientTranscript?: string; mimeType?: string } = {}
  ): Promise<InterviewTranscribeResponsePayload> {
    const form = new FormData();
    const ext = audioBlob.type.includes("wav")
      ? "wav"
      : audioBlob.type.includes("mp4")
        ? "m4a"
        : "webm";
    form.append("audio", audioBlob, `response.${ext}`);
    if (options.clientTranscript) {
      form.append("clientTranscript", options.clientTranscript);
    }
    if (options.mimeType || audioBlob.type) {
      form.append("mimeType", options.mimeType || audioBlob.type);
    }

    const res = await axiosInstance.post(
      `/interview/candidate/sessions/${sessionId}/transcribe`,
      form,
      {
        headers: {
          ...authHeaders(true),
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return res.data;
  },

  async heartbeat(sessionId: string) {
    const res = await axiosInstance.get(`/interview/candidate/sessions/${sessionId}/heartbeat`, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async finishSession(
    sessionId: string,
    reason = "completed",
    meta?: {
      terminationReason?: string;
      terminatedBy?: string;
      tabSwitchCount?: number;
      fullScreenExitCount?: number;
    }
  ): Promise<InterviewSessionStatePayload> {
    const res = await axiosInstance.post(
      `/interview/candidate/sessions/${sessionId}/finish`,
      { reason, ...(meta || {}) },
      { headers: authHeaders(true) }
    );
    return res.data;
  },

  async getSessionReport(sessionId: string): Promise<{ report: InterviewReportPayload }> {
    const res = await axiosInstance.get(`/interview/candidate/sessions/${sessionId}/report`, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async listCandidateReports(): Promise<{ reports: InterviewReportPayload[] }> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.get("/interview/candidate/reports", {
      headers: authHeaders(),
    });
    return res.data;
  },

  async downloadCandidateReportPdf(sessionId: string): Promise<void> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.get(`/interview/candidate/sessions/${sessionId}/report/pdf`, {
      headers: authHeaders(true),
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Interview_Report_${sessionId.slice(-6)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // ==================== ADMIN ANALYTICS, COMPARISON & EXPORTS ====================

  async getAdminAnalyticsOverview(params?: {
    templateId?: string;
    category?: string;
    status?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<InterviewAnalyticsOverviewPayload> {
    const res = await axiosInstance.get("/interview/admin/analytics/overview", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async compareCandidates(params?: {
    templateId?: string;
    category?: string;
    sessionIds?: string;
  }): Promise<InterviewCandidateComparisonPayload> {
    const res = await axiosInstance.get("/interview/admin/analytics/compare", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async getDetailedAdminReport(sessionId: string): Promise<InterviewAdminDetailedReportPayload> {
    const res = await axiosInstance.get(`/interview/admin/reports/${sessionId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async toggleReportRelease(sessionId: string, isReleasedToCandidate: boolean) {
    const res = await axiosInstance.patch(
      `/interview/admin/reports/${sessionId}/release`,
      { isReleasedToCandidate },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async toggleTemplateResultRelease(
    templateId: string,
    isResultReleased?: boolean
  ): Promise<{
    success: boolean;
    templateId: string;
    interviewCode: string;
    title: string;
    isResultReleased: boolean;
    resultReleasedAt?: string | null;
  }> {
    const res = await axiosInstance.post(
      `/interview/admin/templates/${templateId}/release-results`,
      typeof isResultReleased === "boolean" ? { isResultReleased } : {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async sendCandidateReportEmail(sessionId: string): Promise<{
    success: boolean;
    sessionId: string;
    recipient: string;
    isEmailed: boolean;
    emailedAt: string;
    interviewCode: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
  }> {
    const res = await axiosInstance.post(
      `/interview/admin/reports/${sessionId}/send-email`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async overrideEvaluationScore(
    evaluationId: string,
    payload: { awardedMarks: number; reason?: string }
  ) {
    const res = await axiosInstance.patch(
      `/interview/admin/evaluations/${evaluationId}/override`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async downloadAdminReportPdf(sessionId: string, fileName?: string): Promise<void> {
    const res = await axiosInstance.get(`/interview/admin/reports/${sessionId}/pdf`, {
      headers: authHeaders(),
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName || `Interview_Report_${sessionId.slice(-6)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async downloadAnalyticsExport(
    params: {
      templateId?: string;
      category?: string;
      status?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
    },
    format: "csv" | "xlsx"
  ): Promise<void> {
    const res = await axiosInstance.get("/interview/admin/analytics/export", {
      params: { ...params, format },
      headers: authHeaders(),
      responseType: "blob",
    });
    const mime =
      format === "csv"
        ? "text/csv;charset=utf-8;"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const url = window.URL.createObjectURL(new Blob([res.data], { type: mime }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ai_interview_analytics_${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async fetchAdminResponseAudioBlob(responseId: string): Promise<Blob> {
    const res = await axiosInstance.get(`/interview/admin/responses/${responseId}/audio`, {
      headers: authHeaders(),
      responseType: "blob",
    });
    return res.data;
  },

  async terminateSession(sessionId: string, reason = "") {
    const res = await axiosInstance.post(
      `/interview/admin/sessions/${sessionId}/terminate`,
      { reason },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async fetchSessionTtsBlob(
    sessionId: string,
    payload: { text?: string; accent?: string } = {},
    signal?: AbortSignal
  ): Promise<{ blob: Blob; provider: string; voice: string }> {
    const res = await axiosInstance.post(`/interview/candidate/sessions/${sessionId}/tts`, payload, {
      headers: authHeaders(true),
      responseType: "blob",
      signal,
    });
    return {
      blob: res.data,
      provider: String(res.headers["x-tts-provider"] || "backend"),
      voice: String(res.headers["x-tts-voice"] || "default"),
    };
  },

  async fetchInstructionsTtsBlob(
    templateId: string,
    payload: { accent?: string } = {},
    signal?: AbortSignal
  ): Promise<{ blob: Blob; provider: string; voice: string }> {
    await ensureStudentCodingToken();
    const res = await axiosInstance.post(
      `/interview/candidate/interviews/${templateId}/instructions-tts`,
      payload,
      {
        headers: authHeaders(true),
        responseType: "blob",
        signal,
      }
    );
    return {
      blob: res.data,
      provider: String(res.headers["x-tts-provider"] || "backend"),
      voice: String(res.headers["x-tts-voice"] || "default"),
    };
  },

  async fetchAdminPreviewTtsBlob(
    payload: { text: string; accent?: string },
    signal?: AbortSignal
  ): Promise<{ blob: Blob; provider: string; voice: string }> {
    const res = await axiosInstance.post("/interview/admin/tts/preview", payload, {
      headers: authHeaders(),
      responseType: "blob",
      signal,
    });
    return {
      blob: res.data,
      provider: String(res.headers["x-tts-provider"] || "backend"),
      voice: String(res.headers["x-tts-voice"] || "default"),
    };
  },

  async resetTestAttempt(templateId: string): Promise<{ success: boolean; deletedCount: number }> {
    const res = await axiosInstance.post(
      `/interview/admin/templates/${templateId}/reset-test-attempt`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async resetCandidateAttempt(
    sessionId: string
  ): Promise<{ success: boolean; message?: string; deletedCount: number }> {
    const res = await axiosInstance.post(
      `/interview/admin/sessions/${sessionId}/reattempt`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async downloadAllReportsZip(
    sessionIds: string[],
    filters?: Record<string, any>
  ): Promise<void> {
    const res = await axiosInstance.post(
      `/interview/admin/reports/download-zip`,
      { sessionIds, filters },
      { headers: authHeaders(), responseType: "blob" }
    );
    const blob = new Blob([res.data], { type: "application/zip" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `interview_reports_${dateTag}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
