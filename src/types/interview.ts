export type InterviewDifficulty = "Easy" | "Medium" | "Hard";
export type InterviewTemplateDifficulty = "Easy" | "Medium" | "Hard" | "Mixed";
export type InterviewSequenceMode = "fixed" | "predefined_groups";
export type InterviewFollowUpTrigger = "always" | "on_partial" | "on_shallow_explanation";

export interface InterviewCategoryItem {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  isDefault: boolean;
  createdBy?: string;
}

export interface InterviewKeyConcept {
  concept: string;
  description?: string;
  weight: number;
  required: boolean;
}

export interface InterviewCriterionConfig {
  weight: number;
  guidance: string;
}

export interface InterviewEvaluationCriteria {
  conceptualCorrectness: InterviewCriterionConfig;
  technicalAccuracy: InterviewCriterionConfig;
  explanationClarity: InterviewCriterionConfig;
  completeness: InterviewCriterionConfig;
}

export interface InterviewAnswerRubric {
  _id?: string;
  questionId?: string;
  referenceAnswer: string;
  expectedKeywords: string[];
  keyConcepts: InterviewKeyConcept[];
  evaluationCriteria: InterviewEvaluationCriteria;
  evaluationMode?: "semantic_rubric" | "hybrid_concept_rubric";
  semanticEvaluationNotes?: string;
}

export interface InterviewFollowUpConfig {
  enabled: boolean;
  prompt: string;
  triggerCondition: InterviewFollowUpTrigger;
}

export interface InterviewQuestionItem {
  _id: string;
  title: string;
  questionDescription: string;
  category: string;
  difficulty: InterviewDifficulty;
  groupTag: string;
  maxMarks: number;
  expectedAnswerDurationSeconds: number;
  followUpQuestion?: InterviewFollowUpConfig;
  isArchived?: boolean;
  createdBy?: string;
  rubric?: InterviewAnswerRubric | null;
}

export interface InterviewQuestionPreviewPayload {
  questionId: string;
  title: string;
  spokenQuestionText: string;
  category: string;
  difficulty: InterviewDifficulty;
  groupTag?: string;
  maxMarks: number;
  expectedAnswerDurationSeconds: number;
  followUpQuestion?: InterviewFollowUpConfig;
  referenceAnswer: string;
  expectedKeywords: string[];
  keyConcepts: InterviewKeyConcept[];
  evaluationCriteria: InterviewEvaluationCriteria;
  semanticEvaluationNotes?: string;
}

export interface InterviewSequenceItem {
  questionId: string;
  order: number;
  groupName?: string;
  enableFollowUp?: boolean;
  marksOverride?: number | null;
  question?: InterviewQuestionItem | null;
}

export interface InterviewTemplateItem {
  _id: string;
  title: string;
  interviewCode: string;
  description?: string;
  category: string;
  totalDurationMinutes: number;
  numberOfQuestions: number;
  difficultyLevel: InterviewTemplateDifficulty;
  allowedLanguage: string;
  allowedLanguages: string[];
  totalMarks: number;
  passingMarks: number;
  sequenceMode: InterviewSequenceMode;
  questionSequence: InterviewSequenceItem[];
  allowFollowUpQuestions: boolean;
  allowQuestionSkip?: boolean;
  maxAnswerDurationSeconds: number;
  silenceTimeoutSeconds?: number;
  audioRetentionPolicy?: "delete_after_transcription" | "retain_for_review";
  instructions?: string;
  assignedCandidates: string[];
  assignedRegisterIds: string[];
  assignedBatches: string[];
  availableFrom?: string | null;
  deadline?: string | null;
  allowedAttempts: number;
  isEnabled: boolean;
  allowCodeJoin: boolean;
  isResultReleased?: boolean;
  resultReleasedAt?: string | null;
  mailStats?: {
    totalResults: number;
    emailedCount: number;
    pendingCount: number;
  };
  status: "draft" | "published" | "archived";
  createdBy?: string;
  createdAt?: string;
}

export interface InterviewAssignableStudent {
  _id: string;
  name: string;
  email: string;
  registerId?: string;
  rollNumber?: string;
}

export type InterviewConversationState =
  | "NOT_STARTED"
  | "INITIALIZING"
  | "INTERVIEWER_SPEAKING"
  | "WAITING_FOR_STUDENT"
  | "STUDENT_SPEAKING"
  | "PROCESSING_ANSWER"
  | "EVALUATING_ANSWER"
  | "MOVING_TO_NEXT_QUESTION"
  | "COMPLETED"
  | "PAUSED"
  | "INTERRUPTED";

export interface InterviewConversationTurn {
  turnIndex: number;
  speaker: "interviewer" | "student";
  text: string;
  questionId?: string | null;
  subTurn: "greeting" | "main_question" | "clarification" | "follow_up" | "transition" | "closing";
  timestamp: string;
}

export interface InterviewCandidateQuestionPrompt {
  questionId: string;
  order: number;
  title: string;
  questionDescription: string;
  category: string;
  difficulty: InterviewDifficulty;
  maxMarks: number;
  expectedAnswerDurationSeconds: number;
}

export interface InterviewQuestionCriteriaScores {
  conceptualCorrectness: number;
  technicalAccuracy: number;
  explanationClarity: number;
  completeness: number;
  relevance: number;
  practicalUnderstanding: number;
}

export interface InterviewPerformanceAnalysis {
  technicalKnowledge: number;
  conceptualUnderstanding: number;
  answerCompleteness: number;
  communicationClarity: number;
  problemSolvingExplanation: number;
}

export interface InterviewQuestionReportRow {
  questionId: string;
  order: number;
  title: string;
  category?: string;
  questionPrompt?: string;
  submittedAnswer?: string;
  maxMarks: number;
  awardedMarks: number;
  technicalCorrectnessStatus?: string;
  criteriaScores?: InterviewQuestionCriteriaScores;
  matchedConcepts: string[];
  missingConcepts: string[];
  incorrectStatements?: string[];
  improvementSuggestions?: string[];
  feedbackSummary: string;
  needsHumanReview?: boolean;
  evaluationModel?: string;
  rubricVersion?: number;
}

export interface InterviewReportPayload {
  _id: string;
  sessionId: string;
  templateId: string;
  interviewTitle?: string;
  interviewCategory?: string;
  category?: string;
  interviewCode?: string;
  interviewDate?: string;
  configuredDurationMinutes?: number;
  totalDurationSeconds?: number;
  candidateName?: string;
  candidateEmail?: string;
  registerId?: string;
  totalScore: number | null;
  maxScore: number | null;
  passingMarks: number;
  percentage: number | null;
  passed: boolean;
  questionsTotal: number;
  questionsAnswered: number;
  recommendation: string;
  performanceAnalysis?: InterviewPerformanceAnalysis;
  categoryBreakdown: Array<{ category: string; score: number; maxScore: number; percentage?: number }>;
  strengths: string[];
  weaknesses?: string[];
  areasForImprovement: string[];
  studyRecommendations?: string[];
  overallFeedback: string;
  questionWiseResults: InterviewQuestionReportRow[];
  isReleasedToCandidate?: boolean;
  isEmailed?: boolean;
  emailedAt?: string | null;
  emailError?: string;
  isQaTestAttempt?: boolean;
  statusMessage?: string;
  generatedAt: string;
}

export interface StudentAssignedInterviewCard {
  _id: string;
  title: string;
  interviewCode: string;
  description?: string;
  category: string;
  totalDurationMinutes: number;
  numberOfQuestions: number;
  difficultyLevel: string;
  allowedLanguage: string;
  totalMarks: number;
  passingMarks: number;
  maxAnswerDurationSeconds: number;
  allowQuestionSkip?: boolean;
  instructions?: string;
  availableFrom?: string | null;
  deadline?: string | null;
  allowedAttempts: number;
  attemptsUsed: number;
  completionStatus: "not_started" | "in_progress" | "completed";
  availabilityStatus: "available" | "upcoming" | "expired";
  resumableSessionId?: string | null;
  latestReport?: {
    sessionId: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    passed: boolean;
    recommendation: string;
    generatedAt: string;
  } | null;
}

export interface InterviewEligibilityPayload {
  eligible: boolean;
  conversationState: InterviewConversationState;
  hasResumableSession: boolean;
  resumableSessionId?: string | null;
  attemptsUsed: number;
  allowedAttempts: number;
  interview: {
    _id: string;
    title: string;
    interviewCode: string;
    description?: string;
    category: string;
    totalDurationMinutes: number;
    numberOfQuestions: number;
    difficultyLevel: string;
    allowedLanguage: string;
    totalMarks: number;
    passingMarks: number;
    maxAnswerDurationSeconds: number;
    allowQuestionSkip?: boolean;
    instructions?: string;
    availableFrom?: string | null;
    deadline?: string | null;
  };
}

export interface InterviewSessionStatePayload {
  sessionId: string;
  templateId: string;
  interviewCode: string;
  title: string;
  category: string;
  allowedLanguage: string;
  maxAnswerDurationSeconds: number;
  silenceTimeoutSeconds?: number;
  audioRetentionPolicy?: "delete_after_transcription" | "retain_for_review";
  allowQuestionSkip?: boolean;
  instructions?: string;
  attemptNumber: number;
  conversationState: InterviewConversationState;
  status: string;
  terminated?: boolean;
  terminationReason?: string;
  currentQuestionIndex: number;
  totalQuestions: number;
  currentSubTurn: "greeting" | "main_question" | "follow_up" | "completed";
  currentQuestion: InterviewCandidateQuestionPrompt | null;
  lastInterviewerMessage: {
    text: string;
    subTurn: string;
    generatedAt: string;
  };
  conversationTurns: InterviewConversationTurn[];
  answeredCount: number;
  startedAt: string;
  expiresAt: string;
  completedAt?: string | null;
  remainingSeconds: number;
  serverTime: string;
  resumed?: boolean;
  clarificationRequested?: boolean;
  followUpTriggered?: boolean;
  deduplicated?: boolean;
  lastQuestionFeedback?: {
    questionTitle: string;
    constructiveFeedback: string;
    improvementSuggestions?: string[];
  };
  resultPendingRelease?: boolean;
  report?: InterviewReportPayload;
}

export interface InterviewTranscribeResponsePayload {
  success: boolean;
  transcript: string;
  sttSource: "whisper" | "deepgram" | "browser_stt";
  confidence?: number | null;
  audioStorageKey?: string;
  audioMimeType?: string;
  retained?: boolean;
  fallbackNote?: string;
}

export interface InterviewTopicPerformanceItem {
  category: string;
  totalScore: number;
  maxScore: number;
  attemptsCount: number;
  averagePercentage: number;
}

export interface InterviewQuestionAnalyticsItem {
  questionId: string;
  title: string;
  category: string;
  attempts: number;
  averageMarks: number;
  maxMarks: number;
  averagePercentage: number;
  needsReviewCount: number;
}

export interface InterviewActiveSessionRow {
  sessionId: string;
  templateId: string;
  interviewTitle: string;
  interviewCode: string;
  candidateName: string;
  candidateEmail: string;
  registerId?: string;
  status: string;
  conversationState: InterviewConversationState;
  currentQuestionNumber: number;
  totalQuestions: number;
  remainingSeconds: number;
  startedAt: string;
  lastActivityAt: string;
}

export interface InterviewAnalyticsOverviewPayload {
  summary: {
    totalInterviewsConducted: number;
    completedInterviews: number;
    pendingInterviews: number;
    averageScorePercentage: number;
    highestScorePercentage: number;
    lowestScorePercentage: number;
    passRatePercentage: number;
    totalReportsGenerated: number;
  };
  activeSessions: InterviewActiveSessionRow[];
  topicPerformance: InterviewTopicPerformanceItem[];
  questionAnalytics: InterviewQuestionAnalyticsItem[];
  candidateReports: InterviewReportPayload[];
  templates: Array<{
    _id: string;
    title: string;
    interviewCode: string;
    category: string;
    isResultReleased?: boolean;
    resultReleasedAt?: string | null;
    totalReports?: number;
    emailedCount?: number;
  }>;
  categories: string[];
}

export interface InterviewCandidateComparisonPayload {
  template: { _id: string; title: string; interviewCode: string; category: string } | null;
  questionsMeta: Array<{
    order: number;
    questionId: string;
    title: string;
    category: string;
    maxMarks: number;
  }>;
  candidates: Array<{
    sessionId: string;
    reportId: string;
    templateId: string;
    interviewTitle: string;
    interviewCategory: string;
    candidateName: string;
    candidateEmail: string;
    registerId: string;
    totalScore: number;
    maxScore: number;
    percentage: number;
    passed: boolean;
    recommendation: string;
    technicalScore: number;
    performanceAnalysis: InterviewPerformanceAnalysis;
    questionScores: Array<{
      order: number;
      title: string;
      awardedMarks: number | null;
      maxMarks: number;
      percentage: number | null;
    }>;
    generatedAt: string;
  }>;
}

export interface InterviewAdminDetailedReportPayload {
  report: InterviewReportPayload;
  session: {
    _id: string;
    status: string;
    conversationState: string;
    startedAt: string;
    completedAt?: string | null;
    conversationTurns: InterviewConversationTurn[];
  };
  responses: Array<{
    _id: string;
    questionId: string;
    questionOrder: number;
    subTurn: string;
    promptSpoken: string;
    transcript: string;
    audioDurationSeconds: number;
    sttSource: string;
    hasRetainedAudio: boolean;
    audioUrl: string | null;
    submittedAt: string;
  }>;
  evaluations: Array<{
    _id: string;
    questionId: string;
    responseId: string;
    awardedMarks: number;
    maxMarks: number;
    adminOverrideMarks?: number | null;
    needsHumanReview?: boolean;
    humanReviewReason?: string;
    evaluationModel?: string;
    rubricVersion?: number;
    constructiveFeedback?: string;
  }>;
}
