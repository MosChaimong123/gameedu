import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = vi.fn();
const mockGameHistoryFindMany = vi.fn();
const mockGameHistoryFindUnique = vi.fn();
const mockQuestionSetFindUnique = vi.fn();
const mockRedirect = vi.fn(() => {
  throw new Error("NEXT_REDIRECT");
});

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/db", () => ({
  db: {
    gameHistory: {
      findMany: mockGameHistoryFindMany,
      findUnique: mockGameHistoryFindUnique,
    },
    questionSet: {
      findUnique: mockQuestionSetFindUnique,
    },
  },
}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(() => undefined),
  })),
}));

vi.mock("next/link", () => ({
  default: ({ children }: { children: unknown }) => children,
}));

vi.mock("lucide-react", () => ({
  Calendar: "CalendarIcon",
  Clock: "ClockIcon",
  Users: "UsersIcon",
  ArrowRight: "ArrowRightIcon",
  BarChart3: "BarChart3Icon",
  TrendingUp: "TrendingUpIcon",
  Trophy: "TrophyIcon",
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children }: { children: unknown }) => children,
}));

vi.mock("@/components/ui/page-back-link", () => ({
  PageBackLink: () => null,
}));

vi.mock("@/components/ui/card", () => ({
  Card: ({ children }: { children: unknown }) => children,
  CardContent: ({ children }: { children: unknown }) => children,
  CardHeader: ({ children }: { children: unknown }) => children,
  CardTitle: ({ children }: { children: unknown }) => children,
}));

vi.mock("@/components/dashboard/reports/analysis-dashboard", () => ({
  AnalysisDashboard: () => null,
}));

vi.mock("@/components/dashboard/teacher-command-center", () => ({
  TeacherCommandCenter: () => null,
}));

vi.mock("@/components/dashboard/assignment-command-center", () => ({
  AssignmentCommandCenter: () => null,
}));

vi.mock("@/components/dashboard/reports/reports-tabs", () => ({
  ReportsTabs: () => null,
}));

vi.mock("@/components/dashboard/reports/teacher-academic-report-dashboard", () => ({
  TeacherAcademicReportDashboard: () => null,
}));

describe("history and reports pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: "teacher-1", role: "TEACHER" } });
    mockGameHistoryFindMany.mockResolvedValue([]);
    mockGameHistoryFindUnique.mockResolvedValue({
      id: "history-1",
      hostId: "teacher-1",
      setId: "set-1",
      gameMode: "GOLD_QUEST",
      startedAt: new Date("2026-04-02T09:00:00.000Z"),
      endedAt: new Date("2026-04-02T09:10:00.000Z"),
      players: [],
      settings: {},
    });
    mockQuestionSetFindUnique.mockResolvedValue({ questions: [] });
  });

  it("redirects the retired history page to the dashboard", async () => {
    const HistoryPage = (await import("@/app/dashboard/history/page")).default;

    expect(() => HistoryPage()).toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
  });

  it("does not query game history for the reports overview", async () => {
    const ReportsPage = (await import("@/app/dashboard/reports/page")).default;

    await ReportsPage();

    expect(mockGameHistoryFindMany).not.toHaveBeenCalled();
  });

  it("redirects retired game report details to the reports overview", async () => {
    const ReportDetailPage = (await import("@/app/dashboard/reports/[id]/page")).default;

    expect(() => ReportDetailPage()).toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/dashboard/reports");
  });

  it("redirects retired history details to the dashboard", async () => {
    const HistoryDetailPage = (await import("@/app/dashboard/history/[id]/page")).default;

    expect(() => HistoryDetailPage()).toThrow("NEXT_REDIRECT");
    expect(mockRedirect).toHaveBeenCalledWith("/dashboard");
  });
});
