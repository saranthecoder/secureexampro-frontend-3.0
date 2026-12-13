import axiosInstance from "@/config/axiosClient";
import {
  CodingAssignableStudent,
  CodingDetailedCandidateReportPayload,
  CodingExamWorkspacePayload,
  CodingExecutionResult,
  CodingHeartbeatPayload,
  CodingLiveMonitorPayload,
  CodingReportsOverviewPayload,
  CodingSubmissionRecord,
  CodingSubmissionResultItem,
  CodingSubmissionSummary,
  SupportedLanguage,
} from "@/types/coding";

const CODING_TOKEN_KEY = "codingAuthToken";
const EXAM_SESSION_KEY = "sepCodingTabSessionId";

export function getExamSessionId(): string {
  let id = sessionStorage.getItem(EXAM_SESSION_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(EXAM_SESSION_KEY, id);
  }
  return id;
}

export function getCodingToken(): string | null {
  return localStorage.getItem(CODING_TOKEN_KEY);
}

export function setCodingToken(token: string) {
  localStorage.setItem(CODING_TOKEN_KEY, token);
}

export function clearCodingToken() {
  localStorage.removeItem(CODING_TOKEN_KEY);
}

export function isCodingTokenValid(token?: string | null): boolean {
  if (!token) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (!payload?.exp) return false;
    return payload.exp * 1000 > Date.now() + 10000;
  } catch {
    return false;
  }
}

export async function ensureAdminCodingSession(forceRefresh = false): Promise<boolean> {
  const existing = getCodingToken();
  if (!forceRefresh && isCodingTokenValid(existing)) {
    return true;
  }

  // 1. Try cryptographic signature-verified refresh if any previous token exists
  if (existing) {
    try {
      const res = await axiosInstance.post(
        "/coding/auth/refresh",
        {},
        { headers: { Authorization: `Bearer ${existing}` } }
      );
      if (res.data?.token) {
        setCodingToken(res.data.token);
        return true;
      }
    } catch {
      // Fall through to adminCredentials check
    }
  }

  // 2. Fallback for logged-in Core Admin session using saved adminCredentials
  try {
    const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
    const savedAdmin = JSON.parse(localStorage.getItem("adminCredentials") || "{}");
    if (
      localStorage.getItem("coreAdmin") === "true" ||
      storedUser?.role === "admin" ||
      storedUser?.email === "coreadmin@secureexam.com"
    ) {
      const res = await axiosInstance.post("/coding/auth/token", {
        email: savedAdmin.email || storedUser.email || "coreadmin@secureexam.com",
        password: savedAdmin.password || "Secure@123",
      });
      if (res.data?.token) {
        setCodingToken(res.data.token);
        return true;
      }
    }
  } catch {
    // Ignore if admin changed password or isn't coreadmin
  }

  return isCodingTokenValid(getCodingToken());
}

function authHeaders(withSession = false) {
  const token = getCodingToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(withSession ? { "x-exam-session-id": getExamSessionId() } : {}),
  };
}

export async function ensureStudentCodingToken(forceRefresh = false): Promise<string | null> {
  const existing = getCodingToken();
  if (!forceRefresh && isCodingTokenValid(existing)) {
    return existing;
  }

  let parsedUser: any = null;
  try {
    const rawUser = localStorage.getItem("user");
    parsedUser = rawUser ? JSON.parse(rawUser) : null;
  } catch {
    parsedUser = null;
  }

  const isCoreAdminFlag = localStorage.getItem("coreAdmin") === "true";
  if (
    isCoreAdminFlag ||
    parsedUser?.role === "admin" ||
    parsedUser?.role === "examiner"
  ) {
    const ok = await ensureAdminCodingSession(forceRefresh);
    if (ok) return getCodingToken();
  }

  try {
    if (!parsedUser || parsedUser?.role !== "student") return getCodingToken();
    const reg = parsedUser.registerId || parsedUser.rollNumber;
    if (!parsedUser.pin || (!reg && !parsedUser.email)) return null;
    const res = await codingApi.issueToken({
      registerId: reg,
      rollNumber: reg,
      email: parsedUser.email,
      pin: String(parsedUser.pin),
    });
    return res?.token || getCodingToken();
  } catch {
    return getCodingToken();
  }
}

export const codingApi = {
  async issueToken(credentials: {
    email?: string;
    password?: string;
    registerId?: string;
    rollNumber?: string;
    pin?: string;
  }) {
    const res = await axiosInstance.post("/coding/auth/token", credentials);
    if (res.data?.token) {
      setCodingToken(res.data.token);
    }
    return res.data;
  },

  async joinExamByCode(examCode: string) {
    await ensureStudentCodingToken();
    try {
      const res = await axiosInstance.post(
        "/coding/candidate/exams/join-by-code",
        { examCode: examCode.trim().toUpperCase() },
        { headers: authHeaders() }
      );
      return res.data;
    } catch (err: any) {
      if (err?.response?.status === 401) {
        await ensureStudentCodingToken(true);
        const retry = await axiosInstance.post(
          "/coding/candidate/exams/join-by-code",
          { examCode: examCode.trim().toUpperCase() },
          { headers: authHeaders() }
        );
        return retry.data;
      }
      throw err;
    }
  },

  async getAssignedExams() {
    const res = await axiosInstance.get("/coding/candidate/exams", {
      headers: authHeaders(),
    });
    return res.data;
  },

  async startExam(examId: string, options?: { forceTakeover?: boolean }) {
    try {
      const res = await axiosInstance.post(
        `/coding/candidate/exams/${examId}/start`,
        { forceTakeover: Boolean(options?.forceTakeover) },
        { headers: authHeaders(true) }
      );
      return res.data;
    } catch (err: any) {
      if (err?.response?.status === 401) {
        await ensureStudentCodingToken(true);
        const retry = await axiosInstance.post(
          `/coding/candidate/exams/${examId}/start`,
          { forceTakeover: Boolean(options?.forceTakeover) },
          { headers: authHeaders(true) }
        );
        return retry.data;
      }
      throw err;
    }
  },

  async getExamQuestions(examId: string, options?: { forceTakeover?: boolean }): Promise<CodingExamWorkspacePayload> {
    const res = await axiosInstance.get(`/coding/candidate/exams/${examId}/questions`, {
      params: options?.forceTakeover ? { forceTakeover: "true" } : undefined,
      headers: authHeaders(true),
    });
    return res.data;
  },

  async heartbeatAttempt(attemptId: string): Promise<CodingHeartbeatPayload> {
    const res = await axiosInstance.get(`/coding/candidate/attempts/${attemptId}/heartbeat`, {
      headers: authHeaders(true),
    });
    return res.data;
  },

  async saveCode(
    attemptId: string,
    payload: {
      questionId: string;
      currentQuestionId?: string;
      language: SupportedLanguage;
      sourceCode: string;
    }
  ) {
    const res = await axiosInstance.put(
      `/coding/candidate/attempts/${attemptId}/save-code`,
      payload,
      { headers: authHeaders(true) }
    );
    return res.data;
  },

  async runCode(
    attemptId: string,
    payload: {
      questionId?: string;
      language: SupportedLanguage;
      sourceCode: string;
      stdin?: string;
    }
  ): Promise<CodingExecutionResult> {
    const res = await axiosInstance.post(
      `/coding/candidate/attempts/${attemptId}/run`,
      payload,
      { headers: authHeaders() }
    );
    return res.data.result;
  },

  async submitProblemCode(
    attemptId: string,
    payload: {
      questionId: string;
      language: SupportedLanguage;
      sourceCode: string;
      submissionType?: "test" | "submit";
      clientSubmissionId?: string;
    }
  ): Promise<{
    submission: CodingSubmissionRecord;
    results: CodingSubmissionResultItem[];
    summary?: CodingSubmissionSummary;
    duplicateRetry?: boolean;
  }> {
    const idempotencyKey =
      payload.clientSubmissionId ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
    const res = await axiosInstance.post(
      `/coding/candidate/attempts/${attemptId}/submissions`,
      {
        ...payload,
        submissionType: payload.submissionType || "submit",
        clientSubmissionId: idempotencyKey,
      },
      {
        headers: {
          ...authHeaders(true),
          "x-idempotency-key": idempotencyKey,
        },
      }
    );
    return res.data;
  },

  async getAttemptSubmissions(attemptId: string, questionId?: string): Promise<CodingSubmissionRecord[]> {
    const res = await axiosInstance.get(`/coding/candidate/attempts/${attemptId}/submissions`, {
      params: questionId ? { questionId } : undefined,
      headers: authHeaders(),
    });
    return res.data.submissions || [];
  },

  async getSubmissionResults(
    submissionId: string
  ): Promise<{ submission: CodingSubmissionRecord; results: CodingSubmissionResultItem[] }> {
    const res = await axiosInstance.get(`/coding/candidate/submissions/${submissionId}/results`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async runAdminPlaygroundCode(payload: {
    language: SupportedLanguage;
    sourceCode: string;
    stdin?: string;
    leetcodeMeta?: {
      methodName: string;
      params: Array<{ name: string; type: string }>;
      returnType: string;
    } | null;
  }): Promise<CodingExecutionResult> {
    const res = await axiosInstance.post("/coding/admin/run", payload, {
      headers: authHeaders(),
    });
    return res.data.result;
  },

  async logViolation(
    attemptId: string,
    payload: {
      violationType: string;
      details?: string;
      severity?: "low" | "medium" | "high";
      clientTimestamp?: string;
      environment?: {
        isFullscreen?: boolean;
        visibilityState?: string;
        isKioskBrowser?: boolean;
        kioskType?: string;
        userAgent?: string;
      };
    }
  ) {
    const res = await axiosInstance.post(
      `/coding/candidate/attempts/${attemptId}/violations`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async finishAttempt(attemptId: string, isAuto = false) {
    const res = await axiosInstance.post(
      `/coding/candidate/attempts/${attemptId}/finish`,
      { isAuto },
      { headers: authHeaders(true) }
    );
    return res.data;
  },

  // ======================== ADMIN QUESTION BANK & EXAMS ========================
  async listAdminExams() {
    const res = await axiosInstance.get("/coding/admin/exams", { headers: authHeaders() });
    return res.data;
  },

  async createAdminExam(payload: {
    title: string;
    examCode: string;
    description?: string;
    durationMinutes: number;
    questionsPerCandidate?: number;
    startTime: string;
    endTime: string;
    status?: "draft" | "published" | "archived";
  }) {
    const res = await axiosInstance.post("/coding/admin/exams", payload, { headers: authHeaders() });
    return res.data;
  },

  async updateAdminExam(examId: string, payload: Record<string, any>) {
    const res = await axiosInstance.put(`/coding/admin/exams/${examId}`, payload, { headers: authHeaders() });
    return res.data;
  },

  async deleteAdminExam(examId: string, force = false) {
    const res = await axiosInstance.delete(`/coding/admin/exams/${examId}`, {
      params: force ? { force: "true" } : undefined,
      headers: authHeaders(),
    });
    return res.data;
  },

  async assignAdminExam(examId: string, payload: { candidateEmails?: string[]; registerIds?: string[]; batches?: string[] }) {
    const res = await axiosInstance.post(`/coding/admin/exams/${examId}/assign`, payload, { headers: authHeaders() });
    return res.data;
  },

  async configureExamSettings(examId: string, payload: Record<string, any>) {
    const res = await axiosInstance.put(`/coding/admin/exams/${examId}/settings`, payload, { headers: authHeaders() });
    return res.data;
  },

  async getAdminExamDetails(examId: string) {
    const res = await axiosInstance.get(`/coding/admin/exams/${examId}`, { headers: authHeaders() });
    return res.data;
  },

  async listBankQuestions(params?: {
    search?: string;
    difficulty?: string;
    topic?: string;
    includeArchived?: boolean;
  }) {
    const res = await axiosInstance.get("/coding/admin/questions", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async getAdminQuestionDetails(questionId: string) {
    const res = await axiosInstance.get(`/coding/admin/questions/${questionId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async createBankQuestion(payload: Record<string, any>) {
    const res = await axiosInstance.post("/coding/admin/questions", payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async updateBankQuestion(questionId: string, payload: Record<string, any>) {
    const res = await axiosInstance.put(`/coding/admin/questions/${questionId}`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async setQuestionArchived(questionId: string, isArchived: boolean) {
    const res = await axiosInstance.patch(
      `/coding/admin/questions/${questionId}/archive`,
      { isArchived },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async deleteBankQuestion(questionId: string) {
    const res = await axiosInstance.delete(`/coding/admin/questions/${questionId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async addQuestionTestCases(questionId: string, testCases: any[]) {
    const res = await axiosInstance.post(
      `/coding/admin/questions/${questionId}/test-cases`,
      { testCases },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async updateTestCase(testCaseId: string, payload: Record<string, any>) {
    const res = await axiosInstance.put(`/coding/admin/test-cases/${testCaseId}`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async deleteTestCase(testCaseId: string) {
    const res = await axiosInstance.delete(`/coding/admin/test-cases/${testCaseId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async importFromLeetCode(url: string) {
    const res = await axiosInstance.post(
      "/coding/admin/questions/import-leetcode",
      { url },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async attachQuestionsToExam(examId: string, questionIds: string[]) {
    const res = await axiosInstance.post(
      `/coding/admin/exams/${examId}/questions/attach`,
      { questionIds },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async getExamSecurityDashboard(examId: string) {
    const res = await axiosInstance.get(`/coding/admin/exams/${examId}/security`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async reviewSecurityViolation(
    violationId: string,
    payload: {
      reviewStatus: "pending_review" | "acknowledged" | "cleared" | "confirmed_violation";
      reviewNotes?: string;
    }
  ) {
    const res = await axiosInstance.patch(
      `/coding/admin/violations/${violationId}/review`,
      payload,
      { headers: authHeaders() }
    );
    return res.data;
  },

  async getAdminReportsOverview(params?: {
    examId?: string;
    batch?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    resultStatus?: string;
    minScore?: string;
    maxScore?: string;
  }): Promise<CodingReportsOverviewPayload> {
    const res = await axiosInstance.get("/coding/admin/reports/overview", {
      params,
      headers: authHeaders(),
    });
    return res.data;
  },

  async getAdminCandidateReport(attemptId: string): Promise<CodingDetailedCandidateReportPayload> {
    const res = await axiosInstance.get(`/coding/admin/reports/attempts/${attemptId}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async evaluateAdminAttempt(attemptId: string): Promise<{
    success: boolean;
    summary: {
      attemptId: string;
      candidateName: string;
      candidateEmail: string;
      registerId: string;
      examCode: string;
      totalScore: number;
      maxScore: number;
      percentage: number;
      totalTestCases: number;
      passedTestCases: number;
      failedTestCases: number;
      questionsAttempted: number;
      questionsPassed: number;
      questionsFailed: number;
      lastEvaluatedAt: string;
    };
  }> {
    const res = await axiosInstance.post(
      `/coding/admin/attempts/${attemptId}/evaluate`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async toggleCodingResultRelease(
    examId: string,
    isResultReleased?: boolean
  ): Promise<{
    success: boolean;
    examId: string;
    examCode: string;
    title: string;
    isResultReleased: boolean;
    resultReleasedAt?: string | null;
  }> {
    const res = await axiosInstance.post(
      `/coding/admin/exams/${examId}/release-results`,
      typeof isResultReleased === "boolean" ? { isResultReleased } : {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async sendCodingReportEmail(attemptId: string): Promise<{
    success: boolean;
    attemptId: string;
    recipient: string;
    isEmailed: boolean;
    emailedAt: string;
    examCode: string;
    totalScore: number;
    maxScore: number;
  }> {
    const res = await axiosInstance.post(
      `/coding/admin/attempts/${attemptId}/send-email`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },

  async downloadAdminReportsCsv(params?: {
    examId?: string;
    batch?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
    resultStatus?: string;
    minScore?: string;
    maxScore?: string;
    reportType?: "candidates" | "questions" | "security";
  }) {
    const res = await axiosInstance.get("/coding/admin/reports/export", {
      params,
      headers: authHeaders(),
      responseType: "blob",
    });
    const disposition = String(res.headers?.["content-disposition"] || "");
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || `coding_report_${Date.now()}.csv`;
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },

  async listAssignableStudents(): Promise<{ students: CodingAssignableStudent[] }> {
    const res = await axiosInstance.get("/coding/admin/students", {
      headers: authHeaders(),
    });
    return res.data;
  },

  async getLiveExamMonitor(examId: string): Promise<CodingLiveMonitorPayload> {
    const res = await axiosInstance.get(`/coding/admin/exams/${examId}/live-monitor`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async executeProctorAction(
    attemptId: string,
    payload: {
      action: "force_submit" | "terminate" | "clear_flag" | "unlock_submit" | "lock_submit" | "allow_reattempt";
      reason?: string;
    }
  ) {
    const res = await axiosInstance.post(`/coding/admin/attempts/${attemptId}/proctor-action`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async bulkAllowReattempt(
    attemptIds: string[]
  ): Promise<{ success: boolean; deletedCount: number; requestedCount: number }> {
    const res = await axiosInstance.post(
      "/coding/admin/attempts/bulk-reattempt",
      { attemptIds },
      { headers: authHeaders() }
    );
    return res.data;
  },

  async bulkUpdateSubmitAccess(
    examId: string,
    payload: { attemptIds: string[]; action: "unlock_submit" | "lock_submit" }
  ): Promise<{ success: boolean; modifiedCount: number; requestedCount: number; submitUnlocked: boolean }> {
    const res = await axiosInstance.post(`/coding/admin/exams/${examId}/bulk-submit-access`, payload, {
      headers: authHeaders(),
    });
    return res.data;
  },

  async resetTestAttempt(examId: string): Promise<{ success: boolean; deletedCount: number }> {
    const res = await axiosInstance.post(
      `/coding/admin/exams/${examId}/reset-test-attempt`,
      {},
      { headers: authHeaders() }
    );
    return res.data;
  },
};
