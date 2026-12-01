import { getLocalizedErrorMessageFromResponse, tryLocalizeFetchNetworkFailureMessage } from "@/lib/ui-error-messages";
import type { Language } from "@/lib/translations";
import type { ClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

const DEFAULT_CLASSROOM_TAB_RETRIES = 1;

async function fetchClassroomTabJson<T>(
  fetchImpl: typeof fetch,
  url: string,
  fallbackTranslationKey: string,
  t: TranslateFn,
  language: Language,
  retries = DEFAULT_CLASSROOM_TAB_RETRIES
): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  let attemptsRemaining = retries;

  while (true) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) {
        return {
          ok: false,
          message: await getLocalizedErrorMessageFromResponse(
            res,
            fallbackTranslationKey,
            t,
            language
          ),
        };
      }

      return {
        ok: true,
        data: (await res.json()) as T,
      };
    } catch (error) {
      if (attemptsRemaining > 0) {
        attemptsRemaining -= 1;
        continue;
      }

      const raw = error instanceof Error ? error.message : null;
      return {
        ok: false,
        message:
          tryLocalizeFetchNetworkFailureMessage(raw, t) ??
          t(fallbackTranslationKey),
      };
    }
  }
}

export type AttendanceHistoryRecord = {
  id: string;
  studentId: string;
  student: {
    name: string;
    avatar: string | null;
  };
  status: string;
  note: string | null;
  date: string;
};

export type AttendanceHistoryLoadResult =
  | { ok: true; records: AttendanceHistoryRecord[] }
  | { ok: false; message: string };

export async function loadAttendanceHistory(
  fetchImpl: typeof fetch,
  classId: string,
  selectedDate: string,
  t: TranslateFn,
  language: Language
): Promise<AttendanceHistoryLoadResult> {
  const result = await fetchClassroomTabJson<{ records?: AttendanceHistoryRecord[] }>(
    fetchImpl,
    `/api/classrooms/${classId}/attendance/history?date=${selectedDate}`,
    "toastGenericError",
    t,
    language
  );

  if (result.ok) {
    return {
      ok: true,
      records: Array.isArray(result.data.records) ? result.data.records : [],
    };
  }

  return result;
}

export type AttendanceTermSummary = {
  from: string;
  to: string;
  recordedDays: number;
  recordCount: number;
  expectedRecordCount: number;
  classAttendancePercent: number;
  belowThresholdCount: number;
  totals: Record<"PRESENT" | "ABSENT" | "LEAVE" | "SICK" | "LATE" | "LEFT_EARLY", number>;
  students: {
    id: string;
    name: string;
    nickname: string | null;
    order: number;
    counts: Record<"PRESENT" | "ABSENT" | "LEAVE" | "SICK" | "LATE" | "LEFT_EARLY", number>;
    recordedCount: number;
    unrecordedCount: number;
    attendancePercent: number;
    entries: {
      date: string;
      status: "PRESENT" | "ABSENT" | "LEAVE" | "SICK" | "LATE" | "LEFT_EARLY";
      note: string | null;
    }[];
  }[];
};

export async function loadAttendanceTermSummary(
  fetchImpl: typeof fetch,
  classId: string,
  from: string,
  to: string,
  t: TranslateFn,
  language: Language
) {
  return fetchClassroomTabJson<AttendanceTermSummary>(
    fetchImpl,
    `/api/classrooms/${classId}/attendance/summary?from=${from}&to=${to}`,
    "attendanceTermSummaryLoadFailed",
    t,
    language
  );
}

export type AnalyticsHistoryEntry = {
  createdAt?: string;
  reason?: string;
  value?: number;
};

export type AnalyticsStudentStat = {
  id: string;
  name: string;
  nickname?: string | null;
  behaviorPoints: number;
  totalPositive: number;
  totalNeedsWork: number;
  achievementCount: number;
  attendance: string;
};

export type AssignmentStat = {
  id: string;
  name: string;
  type: string | null;
  maxScore: number;
  passScore: number | null;
  submittedCount: number;
  totalStudents: number;
  submissionRate: number;
  avgScore: number;
  passCount: number | null;
  worksheetPendingReviewCount: number;
  worksheetPendingSubmissionCount: number;
  worksheetReviewedSubmissionCount: number;
  worksheetReviewCompletionRate: number;
  notSubmitted: { id: string; name: string }[];
  tracked: boolean;
};

export type AnalyticsData = {
  summary: { name: string; value: number; fill: string }[];
  growthData: { date: string; points: number }[];
  skillDistribution: { name: string; count: number }[];
  recentHistory: AnalyticsHistoryEntry[];
  studentStats: AnalyticsStudentStat[];
  attendanceSummary: { status?: string; name?: string; value: number; fill: string }[];
  achievementSummary: {
    total: number;
    avgPerStudent: number;
  };
  achievementDistribution: { id: string; count: number }[];
  assignmentStats: AssignmentStat[];
  academicSummary: {
    assignmentCount: number;
    submissionRate: number;
    classAveragePercent: number;
    missingSubmissionCount: number;
    pendingReviewCount: number;
    studentsNeedingAttention: number;
  };
  academicStudentStats: {
    id: string;
    name: string;
    nickname: string | null;
    submittedCount: number;
    totalAssignments: number;
    missingCount: number;
    failedCount: number;
    averagePercent: number;
  }[];
  academicConfig: ClassroomAcademicConfig;
  gradePreview: {
    status: "draft" | "active";
    missingScorePolicy: "exclude" | "zero";
    activeTermId: string;
    mappedAssignmentCount: number;
    unmappedAssignmentCount: number;
    classAveragePercent: number | null;
    students: {
      id: string;
      name: string;
      weightedPercent: number | null;
      gradeLabel: string | null;
      missingMappedCount: number;
      categoryBreakdown: {
        categoryId: string;
        name: string;
        weight: number;
        assignmentCount: number;
        percent: number | null;
      }[];
    }[];
  };
};

export type AnalyticsLoadResult =
  | { ok: true; data: AnalyticsData }
  | { ok: false; message: string };

export async function loadClassroomAnalytics(
  fetchImpl: typeof fetch,
  classId: string,
  t: TranslateFn,
  language: Language
): Promise<AnalyticsLoadResult> {
  return fetchClassroomTabJson<AnalyticsData>(
    fetchImpl,
    `/api/classrooms/${classId}/analytics`,
    "analyticsLoadFailed",
    t,
    language
  );
}
