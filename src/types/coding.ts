export type SupportedLanguage = "java" | "python" | "cpp" | "c" | "javascript";

export interface CodingExample {
  input: string;
  output: string;
  explanation?: string;
  imageUrl?: string;
}

export interface CodingLeetCodeMeta {
  methodName: string;
  params: Array<{ name: string; type: string }>;
  returnType: string;
}

export interface CodingSampleTestCase {
  _id?: string;
  input: string;
  expectedOutput: string;
  explanation?: string;
  visibility?: "sample" | "visible" | "hidden";
  isHidden?: boolean;
  weightage?: number;
  order?: number;
}

export interface CodingQuestionItem {
  _id: string;
  examId?: string | null;
  isBankQuestion?: boolean;
  isArchived?: boolean;
  sourceUrl?: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  topicTags: string[];
  problemStatement: string;
  problemHtml?: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples?: CodingExample[];
  leetcodeMeta?: CodingLeetCodeMeta | null;
  timeLimitMs: number;
  memoryLimitMb: number;
  allowedLanguages: SupportedLanguage[];
  starterTemplates: Partial<Record<SupportedLanguage, string>>;
  maxMarks: number;
  order: number;
  sampleTestCases: CodingSampleTestCase[];
  sampleCount?: number;
  hiddenCount?: number;
  totalTestCases?: number;
  validation?: { valid: boolean; issues: string[] };
}

export interface CodingExamSummary {
  _id: string;
  title: string;
  examCode: string;
  description?: string;
  durationMinutes: number;
  startTime: string;
  endTime: string;
  status: "draft" | "published" | "archived";
  totalMarks: number;
  questionsPerCandidate?: number;
  isResultReleased?: boolean;
  resultReleasedAt?: string | null;
  mailStats?: {
    totalResults: number;
    emailedCount: number;
    pendingCount: number;
  };
  questionIds?: string[];
  assignedCandidates?: string[];
  assignedRegisterIds?: string[];
  assignedBatches?: string[];
}

export interface CodingExamSettings {
  allowedLanguages: SupportedLanguage[];
  defaultLanguage: SupportedLanguage;
  enableFullscreen: boolean;
  requireFullscreenBeforeStart?: boolean;
  enableTabSwitchDetection: boolean;
  maxTabSwitches: number;
  maxFullscreenExits: number;
  violationThreshold?: number;
  thresholdAction?: "warn" | "flag_review" | "disable_attempts" | "auto_submit";
  disableClipboard: boolean;
  clipboardRestrictions?: {
    disableCopyQuestion: boolean;
    disablePasteExternal: boolean;
    disableCutCode: boolean;
    logRestrictedAttempts: boolean;
  };
  keyboardRestrictions?: {
    enabled: boolean;
    blockCopyShortcut: boolean;
    blockPasteShortcut: boolean;
    blockCutShortcut: boolean;
    blockSelectAll: boolean;
    blockInspectShortcuts: boolean;
    blockSavePrint: boolean;
  };
  enableDevToolsMonitoring?: boolean;
  kioskMode?: {
    allowSafeExamBrowser: boolean;
    requireManagedKiosk: boolean;
  };
  enableCameraProctoring: boolean;
  enableAiProctor: boolean;
  maxRunAttemptsPerMinute: number;
  showSampleDetails: boolean;
  showHiddenPassCountOnly: boolean;
  showScoresToCandidate?: boolean;
  autoSubmitOnTimeUp: boolean;
  autoDisqualifyOnMaxViolations: boolean;
  requireAdminSubmitApproval?: boolean;
  outputComparison?: {
    mode: "standard" | "strict" | "ignore_whitespace" | "case_insensitive";
    ignoreTrailingSpaces: boolean;
    ignoreTrailingNewlines: boolean;
    normalizeCarriageReturn: boolean;
  };
  scoringMode?: "weighted" | "partial_equal" | "all_or_nothing";
  submissionAggregation?: "best" | "last";
  maxSubmissionsPerQuestion?: number;
}

export type CodingViolationType =
  | "TAB_SWITCH"
  | "FULLSCREEN_EXIT"
  | "COPY_ATTEMPT"
  | "PASTE_ATTEMPT"
  | "CUT_ATTEMPT"
  | "COPY_PASTE_ATTEMPT"
  | "RESTRICTED_SHORTCUT"
  | "WINDOW_BLUR"
  | "SUSPICIOUS_ACTIVITY"
  | "DEVTOOLS_ATTEMPT"
  | "OS_KEY_BLOCKED";

export interface CodingViolationRecord {
  _id: string;
  attemptId: string;
  examId: string;
  candidateId?: string | null;
  candidateEmail: string;
  violationType: CodingViolationType | string;
  details: string;
  severity: "low" | "medium" | "high";
  occurredAt: string;
  clientTimestamp?: string | null;
  environment?: {
    isFullscreen?: boolean | null;
    visibilityState?: string;
    isKioskBrowser?: boolean;
    kioskType?: string;
    userAgent?: string;
  };
  reviewStatus: "pending_review" | "acknowledged" | "cleared" | "confirmed_violation";
  reviewNotes?: string;
  reviewedAt?: string | null;
}

export interface CodingSecurityAttemptRow {
  _id: string;
  candidateName?: string;
  candidateEmail: string;
  registerId?: string;
  status: string;
  totalScore: number;
  maxScore: number;
  violationCount: number;
  tabSwitchCount?: number;
  fullscreenExitCount?: number;
  clipboardViolationCount?: number;
  shortcutViolationCount?: number;
  flaggedForReview?: boolean;
  flagReason?: string;
  attemptsDisabled?: boolean;
  thresholdActionTaken?: string;
  environmentInfo?: {
    isKioskBrowser?: boolean;
    kioskType?: string;
    userAgent?: string;
  };
  isTerminated?: boolean;
  startedAt: string;
  submittedAt?: string | null;
}

export interface CodingSecurityDashboardPayload {
  exam: CodingExamSummary;
  settings: CodingExamSettings | null;
  summary: {
    totalAttempts: number;
    flaggedCount: number;
    terminatedCount: number;
    kioskCount: number;
    totalEvents: number;
    pendingReviewEvents: number;
    breakdownByType: Record<string, number>;
  };
  candidates: CodingSecurityAttemptRow[];
  events: CodingViolationRecord[];
}

export interface CodingDraft {
  questionId: string;
  language: SupportedLanguage;
  sourceCode: string;
  updatedAt?: string;
}

export interface CodingExecutionResult {
  provider: "judge0" | "local_sandbox";
  verdict: "OK" | "CE" | "TLE" | "MLE" | "RE" | "IE";
  statusDescription: string;
  stdout: string;
  printedOutput?: string;
  returnedOutput?: string;
  hasReturnValue?: boolean;
  stderr: string;
  compileOutput: string;
  executionTimeMs: number;
  memoryKb: number;
  exitCode: number;
  timedOut: boolean;
}

export interface CodingSubmissionResultItem {
  _id: string;
  testCaseId: string;
  isHidden: boolean;
  status: "PENDING" | "PASSED" | "FAILED" | "CE" | "TLE" | "MLE" | "RE" | "IE";
  passed: boolean;
  actualOutput?: string;
  errorOutput?: string;
  input?: string;
  expectedOutput?: string;
  executionTimeMs: number;
  memoryKb: number;
  marksAwarded: number;
  maxMarks: number;
}

export interface CodingSubmissionRecord {
  _id: string;
  attemptId: string;
  examId: string;
  questionId: string;
  submissionType: "save" | "run" | "test" | "submit";
  language: SupportedLanguage;
  sourceCode: string;
  verdict: "PENDING" | "SAVED" | "AC" | "WA" | "CE" | "TLE" | "MLE" | "RE" | "IE";
  compileOutput: string;
  executionTimeMs: number;
  memoryKb: number;
  samplePassed: number;
  sampleTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  scoreAwarded: number | null;
  maxMarks: number | null;
  createdAt: string;
}

export interface CodingSubmissionSummary {
  scoresHidden?: boolean;
  submittedOnly?: boolean;
  totalTestCases: number;
  passedTestCases: number;
  failedTestCases: number;
  executionTimeMs: number;
  memoryKb: number;
  verdict: "AC" | "WA" | "CE" | "TLE" | "MLE" | "RE" | "IE" | "SAVED";
  verdictLabel: string;
  scoreAwarded: number | null;
  maxMarks: number | null;
}

export interface CodingHeartbeatPayload {
  serverTime: string;
  expiresAt: string;
  remainingSeconds: number;
  status: string;
  isLocked: boolean;
  terminated?: boolean;
  terminationReason?: string;
  autoSubmitted: boolean;
  submitUnlocked?: boolean;
  requireAdminSubmitApproval?: boolean;
  scoresHidden?: boolean;
  totalScore: number | null;
  maxScore: number;
  lastSavedAt?: string | null;
  lastActiveQuestionId?: string | null;
}

export interface CodingExamWorkspacePayload {
  exam: {
    _id: string;
    title: string;
    examCode: string;
    durationMinutes: number;
    startTime: string;
    endTime: string;
    totalMarks: number;
  };
  candidate?: {
    name: string;
    email: string;
    registerId: string;
  };
  attemptId: string;
  expiresAt: string;
  serverTime?: string;
  remainingSeconds?: number;
  submitUnlocked?: boolean;
  requireAdminSubmitApproval?: boolean;
  lastActiveQuestionId?: string | null;
  lastSavedAt?: string | null;
  seatInfo?: {
    roomName: string;
    row: number;
    col: number;
    seatLabel: string;
    assignedSet?: string;
  } | null;
  settings: CodingExamSettings | null;
  questions: CodingQuestionItem[];
  savedDrafts: CodingDraft[];
}

export interface CodingCandidateResultRow {
  attemptId: string;
  examId: string;
  examCode: string;
  examTitle: string;
  batch: string;
  candidateName: string;
  candidateId: string;
  candidateEmail: string;
  registerId: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  totalQuestions: number;
  questionsAttempted: number;
  questionsPassed: number;
  questionsFailed: number;
  totalTestCases?: number;
  passedTestCases?: number;
  failedTestCases?: number;
  lastEvaluatedAt?: string | null;
  isResultReleased?: boolean;
  isEmailed?: boolean;
  emailedAt?: string | null;
  emailError?: string;
  isQaTestAttempt?: boolean;
  completionStatus: string;
  submissionMode: string;
  passedOverall: boolean;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  flaggedForReview: boolean;
  isTerminated: boolean;
  startedAt: string;
  submittedAt?: string | null;
}

export interface CodingQuestionAnalyticRow {
  questionId: string;
  title: string;
  difficulty: string;
  examId: string;
  examCode: string;
  examTitle: string;
  maxMarks: number;
  totalAttempts: number;
  totalSubmissions: number;
  acceptedSubmissions: number;
  wrongAnswers: number;
  compilationErrors: number;
  otherErrors: number;
  averageScore: number;
  successRate: number;
}

export interface CodingReportsOverviewPayload {
  dashboardStats: {
    totalExams: number;
    activeExams: number;
    completedExams: number;
    totalCandidates: number;
    candidatesAttempting: number;
    totalSubmissions: number;
  };
  candidateResults: CodingCandidateResultRow[];
  questionAnalytics: CodingQuestionAnalyticRow[];
  securityReport: {
    summary: {
      totalEvents: number;
      tabSwitches: number;
      fullscreenExits: number;
      restrictedShortcuts: number;
      copyPasteAttempts: number;
      windowBlurs: number;
      suspiciousActivities: number;
    };
    candidateSummaries: Array<{
      attemptId: string;
      candidateName: string;
      candidateId: string;
      candidateEmail: string;
      examCode: string;
      examTitle: string;
      totalEvents: number;
      tabSwitches: number;
      fullscreenExits: number;
      restrictedShortcuts: number;
      copyPasteAttempts: number;
      windowBlurs: number;
      suspiciousActivities: number;
      flaggedForReview: boolean;
      latestEventAt?: string | null;
    }>;
    events: Array<{
      _id: string;
      attemptId: string;
      examId: string;
      examCode: string;
      examTitle: string;
      candidateName: string;
      candidateId: string;
      candidateEmail: string;
      violationType: string;
      details: string;
      severity: string;
      occurredAt: string;
      reviewStatus: string;
    }>;
  };
  filterOptions: {
    exams: Array<{
      _id: string;
      examCode: string;
      title: string;
      isResultReleased?: boolean;
      resultReleasedAt?: string | null;
      totalResults?: number;
      emailedCount?: number;
    }>;
    batches: string[];
  };
}

export interface CodingDetailedCandidateReportPayload {
  candidate: {
    name: string;
    email: string;
    registerId: string;
    rollNumber: string;
    batch: string;
    environmentInfo?: {
      isKioskBrowser?: boolean;
      kioskType?: string;
      userAgent?: string;
    };
  };
  exam: {
    _id: string;
    title: string;
    examCode: string;
    durationMinutes: number;
    totalMarks: number;
    scoringMode: string;
    submissionAggregation: string;
    isResultReleased?: boolean;
    resultReleasedAt?: string | null;
  };
  attempt: {
    _id: string;
    status: string;
    submissionMode: string;
    startedAt: string;
    submittedAt?: string | null;
    expiresAt: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    totalTestCases?: number;
    passedTestCases?: number;
    failedTestCases?: number;
    lastEvaluatedAt?: string | null;
    isEmailed?: boolean;
    emailedAt?: string | null;
    emailError?: string;
    violationCount: number;
    flaggedForReview: boolean;
    flagReason: string;
    isTerminated: boolean;
    terminationReason: string;
  };
  questionReports: Array<{
    questionId: string;
    title: string;
    difficulty: string;
    maxMarks: number;
    awardedScore: number;
    bestVerdict: string;
    submissionsCount: number;
    passedCases?: number;
    failedCases?: number;
    totalCases?: number;
    testCaseBreakdown?: Array<{
      caseNumber: number;
      testCaseId: string;
      visibility: string;
      isHidden: boolean;
      input: string;
      expectedOutput: string;
      actualOutput: string;
      errorOutput: string;
      status: string;
      passed: boolean;
      marksAwarded: number;
      maxMarks: number;
      executionTimeMs: number;
      memoryKb: number;
    }>;
    finalSourceCode: string;
    finalLanguage: string;
    executionTimeMs: number;
    memoryKb: number;
    compilationErrors: Array<{ submissionId: string; createdAt: string; compileOutput: string }>;
    runtimeErrors: Array<{ submissionId: string; status: string; errorOutput: string; createdAt: string }>;
    latestTestCaseResults: CodingSubmissionResultItem[];
    submissionHistory: Array<{
      _id: string;
      verdict: string;
      scoreAwarded: number;
      maxMarks: number;
      executionTimeMs: number;
      memoryKb: number;
      samplePassed: number;
      sampleTotal: number;
      hiddenPassed: number;
      hiddenTotal: number;
      compileOutput: string;
      sourceCode: string;
      language: string;
      createdAt: string;
    }>;
  }>;
  securityViolations: CodingViolationRecord[];
}

export interface CodingAssignableStudent {
  _id: string;
  name?: string;
  email?: string;
  registerId?: string;
  rollNumber?: string;
  batch?: string;
}

export interface CodingLiveMonitorCandidate {
  attemptId: string | null;
  candidateName: string;
  registerId: string;
  candidateEmail: string;
  status: string;
  liveState: "online_active" | "idle_or_offline" | "submitted" | "terminated" | "expired" | "not_started";
  currentQuestionLabel: string;
  remainingSeconds: number;
  questionsSolved: number;
  questionsSubmitted: number;
  totalQuestions: number;
  totalScore: number;
  maxScore: number;
  violationCount: number;
  tabSwitchCount: number;
  fullscreenExitCount: number;
  flaggedForReview: boolean;
  submitUnlocked?: boolean;
  submitUnlockedAt?: string | null;
  draftCount?: number;
  drafts?: Array<{
    questionId: string;
    title: string;
    language: string;
    sourceCode: string;
    updatedAt?: string | null;
  }>;
  kioskType: string;
  lastHeartbeatAt?: string | null;
  lastSavedAt?: string | null;
  startedAt?: string | null;
}

export interface CodingLiveMonitorPayload {
  serverTime: string;
  exam: CodingExamSummary & {
    questionCount: number;
    assignedCount: number;
  };
  summary: {
    totalTracked: number;
    activeNowCount: number;
    idleOrOfflineCount: number;
    submittedCount: number;
    terminatedCount: number;
    flaggedCount: number;
    notStartedCount: number;
  };
  candidates: CodingLiveMonitorCandidate[];
}
