const BUILTIN_QA_STAFF_EMAILS = new Set([
  "coreadmin@secureexam.com",
  "admin@secureexam.com",
  "systemadmin@secureexam.com",
]);

function getStoredStaffEmail(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem("user");
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    const role = String(parsed?.role || "").toLowerCase();
    if (role === "admin" || role === "examiner") {
      return String(parsed?.email || "").trim().toLowerCase();
    }
  } catch {
    // ignore storage parse failure
  }
  return "";
}

/**
 * Identifies Admin / Examiner QA testing exam rows so score emails never go to staff accounts.
 */
export function isQaTestCandidateRow(
  row: {
    isQaTestAttempt?: boolean;
    candidateEmail?: string;
    studentEmail?: string;
  },
  extraStaffEmails: Array<string | undefined | null> = []
): boolean {
  if (row?.isQaTestAttempt) return true;

  const email = String(row?.candidateEmail || row?.studentEmail || "")
    .trim()
    .toLowerCase();
  if (!email) return false;
  if (BUILTIN_QA_STAFF_EMAILS.has(email)) return true;

  const currentStaffEmail = getStoredStaffEmail();
  if (currentStaffEmail && currentStaffEmail === email) return true;

  for (const extra of extraStaffEmails) {
    const cleanExtra = String(extra || "").trim().toLowerCase();
    if (cleanExtra && cleanExtra === email) return true;
  }

  return false;
}
