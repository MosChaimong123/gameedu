"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend
} from "recharts";
import { motion } from "framer-motion";
import {
  TrendingUp, Star, Trophy,
  FileSpreadsheet, Loader2, BarChart3,
  ClipboardList, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  BookOpenCheck, Gauge, UserRoundSearch,
  Settings2,
  Calculator,
  CloudUpload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/providers/language-provider";
import {
  attendanceAnalyticsPillClass,
  attendanceLabelKey,
  isAttendanceStatus,
  normalizeAttendanceStatus,
} from "@/lib/attendance-status";
import { loadClassroomAnalytics, type AnalyticsData } from "@/lib/classroom-tab-loaders";
import { AcademicGradingSettingsDialog } from "@/components/classroom/academic-grading-settings-dialog";
import { useToast } from "@/components/ui/use-toast";

function attendanceSegmentLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  status?: string,
  legacyName?: string
) {
  if (status && isAttendanceStatus(status)) {
    return t(attendanceLabelKey(status));
  }
  return legacyName ?? status ?? "";
}

function csvCell(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export function AnalyticsDashboard({ classId, googleSheetsEnabled = false }: { classId: string; googleSheetsEnabled?: boolean }) {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialGoogleSheetsStatus = searchParams.get("googleSheets");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedAssignment, setExpandedAssignment] = useState<string | null>(null);
  const [assignmentSearch, setAssignmentSearch] = useState("");
  const [academicSettingsOpen, setAcademicSettingsOpen] = useState(
    googleSheetsEnabled && initialGoogleSheetsStatus === "connected"
  );
  const [googleSheetsSyncing, setGoogleSheetsSyncing] = useState(false);

  useEffect(() => {
    const googleSheetsStatus = searchParams.get("googleSheets");
    if (!googleSheetsStatus) return;
    if (googleSheetsStatus === "connected") {
      toast({ title: t("googleSheetsConnectionSucceeded") });
    } else {
      toast({
        title: googleSheetsStatus === "denied"
          ? t("googleSheetsConnectionDenied")
          : t("googleSheetsConnectionFailed"),
        variant: "destructive",
      });
    }
    const next = new URLSearchParams(searchParams.toString());
    next.delete("googleSheets");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }, [pathname, router, searchParams, t, toast]);

  useEffect(() => {
    let active = true;

    void loadClassroomAnalytics(fetch, classId, t, language).then((result) => {
      if (!active) return;
      if (result.ok) {
        setData(result.data);
        setErrorMessage(null);
      } else {
        setData(null);
        setErrorMessage(result.message);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [classId, language, t]);

  const handleExportCsv = () => {
    if (!data) return;
    const studentsData = [
      [
        t("studentName"),
        t("analyticsAcademicAverageLabel"),
        t("academicGradeColumnLabel"),
        t("analyticsSubmittedWorkLabel"),
        t("analyticsMissingWorkLabel"),
        t("analyticsBelowPassLabel"),
        t("analyticsTableBehaviorColumn"),
        t("analyticsExportEarnedSum"),
        t("analyticsExportDeductedSum"),
        t("analyticsTeacherRewardsTotalLabel"),
        t("attendance"),
      ],
      ...data.studentStats.sort((a, b) => b.behaviorPoints - a.behaviorPoints).map((student) => {
        const academic = data.academicStudentStats.find((entry) => entry.id === student.id);
        const weighted = data.gradePreview.students.find((entry) => entry.id === student.id);
        return [
          student.name,
          data.gradePreview.status === "active" ? weighted?.weightedPercent ?? 0 : academic?.averagePercent ?? 0,
          data.gradePreview.status === "active" ? weighted?.gradeLabel ?? "" : "",
          academic ? `${academic.submittedCount}/${academic.totalAssignments}` : "0/0",
          academic?.missingCount ?? 0,
          academic?.failedCount ?? 0,
          student.behaviorPoints,
          student.totalPositive,
          student.totalNeedsWork,
          student.achievementCount,
          student.attendance,
        ];
      })
    ];
    const csv = studentsData.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `analytics_${new Date().toLocaleDateString("th-TH").replace(/\//g, "-")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleGoogleSheetsQuickSync = async () => {
    setGoogleSheetsSyncing(true);
    try {
      const workspaceResponse = await fetch(
        `/api/classrooms/${classId}/google-sheets/workbook?includeFiles=false`,
        { cache: "no-store" }
      );
      if (!workspaceResponse.ok) throw new Error("workspace_load_failed");
      const workspace = await workspaceResponse.json() as {
        workbook: null | { spreadsheetId: string };
        preview: { ready: boolean; sourceRevision: string; mappedAssignmentCount: number };
      };
      if (!workspace.workbook) {
        toast({ title: t("googleSheetsQuickSyncNoWorkbook") });
        setAcademicSettingsOpen(true);
        return;
      }
      if (!workspace.preview.ready) {
        toast({ title: t("googleSheetsQuickSyncNoAssignments"), variant: "destructive" });
        return;
      }
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRevision: workspace.preview.sourceRevision }),
      });
      if (!response.ok) throw new Error("sync_failed");
      toast({ title: t("googleSheetsSyncSucceeded") });
    } catch {
      toast({ title: t("googleSheetsSyncFailed"), variant: "destructive" });
    } finally {
      setGoogleSheetsSyncing(false);
    }
  };

  const attentionStudents = useMemo(() => {
    return [...(data?.academicStudentStats ?? [])]
      .filter((student) => student.missingCount > 0 || student.failedCount > 0)
      .sort((a, b) =>
        b.missingCount - a.missingCount ||
        b.failedCount - a.failedCount ||
        a.averagePercent - b.averagePercent
      );
  }, [data?.academicStudentStats]);

  const assignmentsNeedingAction = useMemo(() => {
    return [...(data?.assignmentStats ?? [])]
      .filter((assignment) => assignment.notSubmitted.length > 0 || assignment.worksheetPendingSubmissionCount > 0)
      .sort((a, b) =>
        b.notSubmitted.length - a.notSubmitted.length ||
        b.worksheetPendingSubmissionCount - a.worksheetPendingSubmissionCount ||
        a.submissionRate - b.submissionRate
      );
  }, [data?.assignmentStats]);

  const activeAcademicTerm = data?.academicConfig.terms.find(
    (term) => term.id === data.academicConfig.activeTermId
  );
  const weightedFormulaActive = data?.gradePreview.status === "active";
  const effectiveClassAverage = weightedFormulaActive && data?.gradePreview.classAveragePercent !== null
    ? data.gradePreview.classAveragePercent
    : data?.academicSummary.classAveragePercent ?? 0;

  const filteredAssignments = useMemo(() => {
    const q = assignmentSearch.toLowerCase();
    return (data?.assignmentStats ?? []).filter((a) =>
      !q || a.name.toLowerCase().includes(q)
    );
  }, [data?.assignmentStats, assignmentSearch]);

  const attendancePieData = useMemo(() => {
    if (!data) return [];
    return data.attendanceSummary.map((e) => ({
      ...e,
      name: attendanceSegmentLabel(t, e.status, e.name),
    }));
  }, [data, t]);

  if (loading) return (
    <div className="flex items-center justify-center h-64 text-slate-300">
      <Loader2 className="w-10 h-10 animate-spin" />
    </div>
  );
  if (!data) return (
    <div className="flex h-64 flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
        <AlertCircle className="h-6 w-6" />
      </div>
      <p className="max-w-md text-sm font-medium text-red-600">{errorMessage ?? t("analyticsLoadFailed")}</p>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setLoading(true);
          setErrorMessage(null);
          void loadClassroomAnalytics(fetch, classId, t, language).then((result) => {
            if (result.ok) {
              setData(result.data);
              setErrorMessage(null);
            } else {
              setData(null);
              setErrorMessage(result.message);
            }
            setLoading(false);
          });
        }}
        className="rounded-xl border-red-200 text-red-600"
      >
        {t("leaderboardRetry")}
      </Button>
    </div>
  );

  const barData = [...data.studentStats]
    .sort((a, b) => b.behaviorPoints - a.behaviorPoints)
    .slice(0, 12)
    .map(s => ({
      name: s.nickname || s.name.split(" ")[0] || s.name,
      earned: s.totalPositive,
      deducted: s.totalNeedsWork,
    }));

  return (
    <div className="space-y-6 animate-in fade-in">

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-800">{t("analyticsResultsPageTitle")}</h2>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">{t("analyticsPageSubtitle")}</p>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {t("academicConfigSummary", {
              year: data.academicConfig.academicYear || t("academicConfigYearNotSet"),
              term: activeAcademicTerm?.name || t("academicConfigUnnamedTerm"),
              count: data.academicConfig.categories.length,
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {googleSheetsEnabled ? (
            <Button
              onClick={() => void handleGoogleSheetsQuickSync()}
              disabled={googleSheetsSyncing}
              size="sm"
              className="gap-2 rounded-xl bg-emerald-600 font-black text-white hover:bg-emerald-700"
            >
              {googleSheetsSyncing
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <CloudUpload className="h-4 w-4" />}
              {t("googleSheetsQuickSyncAction")}
            </Button>
          ) : null}
          <Button onClick={() => setAcademicSettingsOpen(true)} size="sm" variant="outline" className="gap-2 rounded-xl font-bold">
            <Settings2 className="h-4 w-4" /> {t("academicConfigOpenAction")}
          </Button>
          <Button onClick={handleExportCsv} size="sm" className="gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black">
            <FileSpreadsheet className="w-4 h-4" /> {t("analyticsExportCsvButton")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { icon: <BookOpenCheck className="w-5 h-5 text-indigo-500" />, label: t("analyticsAssignmentCountLabel"), value: String(data.academicSummary.assignmentCount), bg: "bg-indigo-50", border: "border-indigo-100" },
          { icon: <CheckCircle2 className="w-5 h-5 text-emerald-500" />, label: t("analyticsOverallSubmissionRateLabel"), value: `${data.academicSummary.submissionRate}%`, bg: "bg-emerald-50", border: "border-emerald-100" },
          { icon: <Gauge className="w-5 h-5 text-sky-500" />, label: weightedFormulaActive ? t("academicWeightedClassAverageLabel") : t("analyticsClassAverageLabel"), value: `${effectiveClassAverage}%`, bg: "bg-sky-50", border: "border-sky-100" },
          { icon: <UserRoundSearch className="w-5 h-5 text-rose-500" />, label: t("analyticsStudentsNeedAttentionLabel"), value: String(data.academicSummary.studentsNeedingAttention), bg: "bg-rose-50", border: "border-rose-100" },
        ].map((card, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
            className={`rounded-2xl border-2 ${card.border} ${card.bg} p-4 flex items-center gap-3 shadow-sm`}>
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center shadow-sm shrink-0">
              {card.icon}
            </div>
            <div>
              <p className="text-xs text-slate-400 font-bold">{card.label}</p>
              <p className="font-black text-slate-800 text-base leading-tight">{card.value}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-indigo-100 bg-indigo-50/70 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 font-black text-slate-900">
              <Calculator className="h-4 w-4 text-indigo-600" />
              {t("academicGradePreviewTitle")}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {t("academicGradePreviewDescription", {
                term: activeAcademicTerm?.name || t("academicConfigUnnamedTerm"),
              })}
            </p>
          </div>
          <span className={weightedFormulaActive
            ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700"
            : "rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-700"}
          >
            {weightedFormulaActive ? t("academicConfigStatusActive") : t("academicConfigStatusDraft")}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-4 text-center">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase text-slate-500">{t("academicMappedAssignmentsLabel")}</p>
            <p className="text-lg font-black text-indigo-700">{data.gradePreview.mappedAssignmentCount}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase text-slate-500">{t("academicUnmappedAssignmentsLabel")}</p>
            <p className="text-lg font-black text-amber-700">{data.gradePreview.unmappedAssignmentCount}</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase text-slate-500">{t("academicWeightedClassAverageLabel")}</p>
            <p className="text-lg font-black text-sky-700">
              {data.gradePreview.classAveragePercent === null ? "—" : `${data.gradePreview.classAveragePercent}%`}
            </p>
          </div>
        </div>
        {data.gradePreview.mappedAssignmentCount === 0 ? (
          <p className="px-5 py-6 text-center text-sm font-semibold text-slate-500">
            {t("academicGradePreviewEmpty")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-left">{t("analyticsTableNameHeader")}</th>
                  <th className="px-4 py-3 text-center">{t("academicWeightedScoreLabel")}</th>
                  <th className="px-4 py-3 text-center">{t("academicGradeColumnLabel")}</th>
                  <th className="px-4 py-3 text-center">{t("analyticsMissingWorkLabel")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.gradePreview.students.map((student) => (
                  <tr key={student.id}>
                    <td className="px-4 py-3 font-bold text-slate-800">{student.name}</td>
                    <td className="px-4 py-3 text-center font-black text-sky-700">{student.weightedPercent ?? "—"}{student.weightedPercent !== null ? "%" : ""}</td>
                    <td className="px-4 py-3 text-center font-black text-indigo-700">{student.gradeLabel ?? "—"}</td>
                    <td className="px-4 py-3 text-center font-bold text-amber-700">{student.missingMappedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/60 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-200/70 px-5 py-4">
          <div>
            <p className="flex items-center gap-2 font-black text-slate-900">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              {t("analyticsAttentionTitle")}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-600">
              {t("analyticsAttentionSubtitle", {
                missing: data.academicSummary.missingSubmissionCount,
                review: data.academicSummary.pendingReviewCount,
              })}
            </p>
          </div>
          {attentionStudents.length === 0 && assignmentsNeedingAction.length === 0 ? (
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">
              {t("analyticsNoAttentionNeeded")}
            </span>
          ) : null}
        </div>

        {(attentionStudents.length > 0 || assignmentsNeedingAction.length > 0) ? (
          <div className="grid gap-4 p-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/80 bg-white p-4">
              <h3 className="text-sm font-black text-slate-800">{t("analyticsStudentsToFollowTitle")}</h3>
              <div className="mt-3 space-y-2">
                {attentionStudents.slice(0, 8).map((student) => (
                  <div key={student.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{student.name}</p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {t("analyticsStudentAttentionDetail", {
                          missing: student.missingCount,
                          failed: student.failedCount,
                        })}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-sky-50 px-2 py-1 text-xs font-black text-sky-700">
                      {student.averagePercent}%
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-white/80 bg-white p-4">
              <h3 className="text-sm font-black text-slate-800">{t("analyticsWorkToFollowTitle")}</h3>
              <div className="mt-3 space-y-2">
                {assignmentsNeedingAction.slice(0, 8).map((assignment) => (
                  <div key={assignment.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-800">{assignment.name}</p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {t("analyticsWorkAttentionDetail", {
                          missing: assignment.notSubmitted.length,
                          review: assignment.worksheetPendingSubmissionCount,
                        })}
                      </p>
                    </div>
                    <Button asChild variant="outline" size="sm" className="h-9 shrink-0 rounded-lg">
                      <Link href={`/dashboard/classrooms/${classId}?tab=work&work=assignments&highlightAssignmentId=${assignment.id}`}>
                        {t("analyticsOpenWorkAction")}
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}
      </div>

      <div className="flex items-center gap-2 pt-2">
        <div className="h-px flex-1 bg-slate-200" />
        <p className="text-xs font-black uppercase tracking-wider text-slate-400">
          {t("analyticsBehaviorAttendanceSectionTitle")}
        </p>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <p className="font-black text-slate-800 mb-1 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-indigo-500" /> {t("analyticsGrowthTitle")}</p>
              <p className="text-xs text-slate-400 mb-4">{t("analyticsGrowthSubtitle")}</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.growthData}>
                    <defs>
                      <linearGradient id="gPoints" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 8px 20px -4px rgba(0,0,0,0.1)" }} />
                    <Area type="monotone" dataKey="points" stroke="#6366f1" strokeWidth={3} fill="url(#gPoints)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <p className="font-black text-slate-800 mb-1">{t("analyticsAttendanceTodayTitle")}</p>
              <p className="text-xs text-slate-400 mb-4">{t("analyticsAttendanceTodaySubtitle")}</p>
              {data.attendanceSummary.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-slate-300 text-sm">{t("analyticsNoAttendanceYet")}</div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={attendancePieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                        {attendancePieData.map((e, i) => <Cell key={i} fill={e.fill} />)}
                      </Pie>
                      <Tooltip
                        contentStyle={{ borderRadius: "12px", border: "none" }}
                        formatter={(v) => [
                          t("analyticsTooltipPeopleCount", { count: Number(v) }),
                          t("analyticsTooltipAmountLabel"),
                        ]}
                      />
                      <Legend verticalAlign="bottom" height={30} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <p className="font-black text-slate-800 mb-1 flex items-center gap-2"><Star className="w-4 h-4 text-amber-400" /> {t("analyticsStudentBehaviorTop")}</p>
              <p className="text-xs text-slate-400 mb-4">{t("analyticsStudentBehaviorBarsHint")}</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} margin={{ top: 0, right: 10, left: -20, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-30} textAnchor="end" interval={0} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "none" }} />
                    <Bar dataKey="earned" name={t("analyticsTableEarnedHeader")} fill="#22c55e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="deducted" name={t("analyticsTableDeductedHeader")} fill="#f87171" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <p className="font-black text-slate-800 mb-1 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-indigo-400" /> {t("analyticsTopSkillsTitle")}</p>
              <p className="text-xs text-slate-400 mb-4">{t("analyticsSkillUsesSubtitle")}</p>
              <div className="h-56">
                {data.skillDistribution.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-300 text-sm">{t("analyticsNoDataYet")}</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart layout="vertical" data={data.skillDistribution} margin={{ left: 50, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" hide />
                      <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fontWeight: "bold" }} width={120} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "none" }} />
                      <Bar dataKey="count" fill="#818cf8" radius={[0, 4, 4, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {data.achievementDistribution.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
              <p className="font-black text-slate-800 mb-1 flex items-center gap-2"><Trophy className="w-4 h-4 text-purple-500" /> {t("analyticsTeacherRewardsFrequentTitle")}</p>
              <div className="h-48 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.achievementDistribution.slice(0, 10)} margin={{ left: 8, right: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="id" tick={{ fontSize: 9 }} interval={0} angle={-25} textAnchor="end" height={60} />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#a855f7" radius={[4, 4, 0, 0]} name={t("analyticsChartTimesUnit")} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Assignment Submission Analytics */}
          {(data.assignmentStats ?? []).length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 flex-wrap gap-3">
                <p className="font-black text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-indigo-500" /> {t("analyticsAssignmentReportTitle")}
                </p>
                <input
                  type="text"
                  placeholder={t("analyticsSearchAssignmentsPlaceholder")}
                  value={assignmentSearch}
                  onChange={(e) => setAssignmentSearch(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-300 w-40"
                />
              </div>
              <div className="divide-y divide-slate-50">
                {filteredAssignments.map((a) => {
                  const isExpanded = expandedAssignment === a.id;
                  const rateColor =
                    a.submissionRate >= 80 ? "bg-emerald-500"
                    : a.submissionRate >= 50 ? "bg-amber-400"
                    : "bg-red-400";
                  return (
                    <div key={a.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedAssignment(isExpanded ? null : a.id)}
                        className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-4"
                      >
                        {/* Submission rate bar */}
                        <div className="shrink-0 w-24">
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${rateColor}`}
                              style={{ width: `${a.submissionRate}%` }}
                            />
                          </div>
                          <p className="text-[10px] font-black text-slate-400 mt-0.5 tabular-nums">
                            {t("analyticsSubmissionRateLabel", { rate: a.submissionRate })}
                          </p>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-slate-800 truncate">{a.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {t("analyticsSubmittedOfStudents", { submitted: a.submittedCount, total: a.totalStudents })}
                            {a.avgScore > 0
                              ? t("analyticsAvgScoreSnippet", { avg: a.avgScore, max: a.maxScore })
                              : ""}
                            {a.passCount !== null
                              ? t("analyticsPassCountSnippet", { count: a.passCount })
                              : ""}
                            {a.type === "worksheet" && a.submittedCount > 0
                              ? t("analyticsWorksheetReviewCompletionSnippet", {
                                  rate: a.worksheetReviewCompletionRate,
                                })
                              : ""}
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          {a.type === "worksheet" && a.worksheetPendingReviewCount > 0 && (
                            <span className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-700">
                              <AlertCircle className="w-3 h-3" />
                              {t("analyticsWorksheetPendingItemsBadge", {
                                count: a.worksheetPendingReviewCount,
                              })}
                            </span>
                          )}
                          {a.notSubmitted.length > 0 && (
                            <span className="flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-black text-red-600">
                              <AlertCircle className="w-3 h-3" />
                              {t("analyticsNotSubmittedBadge", { count: a.notSubmitted.length })}
                            </span>
                          )}
                          {a.notSubmitted.length === 0 && a.submittedCount > 0 && (
                            <span className="flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-600">
                              <CheckCircle2 className="w-3 h-3" /> {t("analyticsAllSubmittedBadge")}
                            </span>
                          )}
                          {isExpanded
                            ? <ChevronUp className="w-4 h-4 text-slate-400" />
                            : <ChevronDown className="w-4 h-4 text-slate-400" />}
                        </div>
                      </button>

                      {/* Expanded: who hasn't submitted */}
                      {isExpanded && a.notSubmitted.length > 0 && (
                        <div className="px-5 pb-4 pt-1 bg-red-50/40 border-t border-red-100/60">
                          <p className="text-[10px] font-black uppercase tracking-wider text-red-400 mb-2">
                            {t("analyticsNotSubmittedListTitle", { count: a.notSubmitted.length })}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {a.notSubmitted.map((s) => (
                              <span key={s.id} className="rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                                {s.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {isExpanded && a.notSubmitted.length === 0 && (
                        <div className="px-5 pb-3 pt-1 bg-emerald-50/40 border-t border-emerald-100/60">
                          <p className="text-xs font-bold text-emerald-600">✓ {t("analyticsEveryoneSubmitted")}</p>
                        </div>
                      )}
                      {isExpanded && a.type === "worksheet" && (
                        <div className="border-t border-amber-100/70 bg-amber-50/30 px-5 py-4">
                          <p className="mb-3 text-[10px] font-black uppercase tracking-wider text-amber-700">
                            {t("analyticsWorksheetReviewPanelTitle")}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-3">
                            <div className="rounded-xl border border-amber-200 bg-white px-3 py-2">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                {t("analyticsWorksheetPendingItemsBadge", {
                                  count: a.worksheetPendingReviewCount,
                                })}
                              </p>
                              <p className="mt-1 text-lg font-black text-amber-700">
                                {a.worksheetPendingReviewCount}
                              </p>
                            </div>
                            <div className="rounded-xl border border-sky-200 bg-white px-3 py-2">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                {t("analyticsWorksheetPendingSubmissionsBadge", {
                                  count: a.worksheetPendingSubmissionCount,
                                })}
                              </p>
                              <p className="mt-1 text-lg font-black text-sky-700">
                                {a.worksheetPendingSubmissionCount}
                              </p>
                            </div>
                            <div className="rounded-xl border border-emerald-200 bg-white px-3 py-2">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                                {t("analyticsWorksheetReviewedSubmissionsBadge", {
                                  count: a.worksheetReviewedSubmissionCount,
                                })}
                              </p>
                              <p className="mt-1 text-lg font-black text-emerald-700">
                                {a.worksheetReviewedSubmissionCount}
                              </p>
                              <p className="mt-1 text-[11px] font-semibold text-slate-500">
                                {t("analyticsWorksheetReviewCompletionSnippet", {
                                  rate: a.worksheetReviewCompletionRate,
                                }).trim()}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredAssignments.length === 0 && (
                  <p className="px-5 py-6 text-sm text-slate-400 text-center">{t("analyticsNoMatchingAssignments")}</p>
                )}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <p className="font-black text-slate-800">{t("analyticsStudentReportTitle")}</p>
            </div>
            <div className="overflow-x-auto scrollbar-hide">
              <table className="w-full min-w-[820px] divide-y divide-slate-50 text-sm text-slate-600">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left">{t("analyticsTableNameHeader")}</th>
                    <th className="px-4 py-3 text-center text-sky-700">{t("analyticsAcademicAverageLabel")}</th>
                    <th className="px-4 py-3 text-center text-indigo-700">{t("academicGradeColumnLabel")}</th>
                    <th className="px-4 py-3 text-center">{t("analyticsSubmittedWorkLabel")}</th>
                    <th className="px-4 py-3 text-center text-amber-700">{t("analyticsMissingWorkLabel")}</th>
                    <th className="px-4 py-3 text-center text-rose-600">{t("analyticsBelowPassLabel")}</th>
                    <th className="px-4 py-3 text-center">{t("analyticsTableBehaviorColumn")}</th>
                    <th className="px-4 py-3 text-center">{t("analyticsTableAttendanceHeader")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {[...data.academicStudentStats]
                    .sort((a, b) => b.missingCount - a.missingCount || b.failedCount - a.failedCount || a.name.localeCompare(b.name))
                    .map((student) => {
                      const behavior = data.studentStats.find((entry) => entry.id === student.id);
                      const weighted = data.gradePreview.students.find((entry) => entry.id === student.id);
                      const attendance = normalizeAttendanceStatus(behavior?.attendance);
                      const displayedAverage = weightedFormulaActive ? weighted?.weightedPercent : student.averagePercent;
                      return (
                    <tr key={student.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-slate-800">{student.name}</td>
                      <td className="px-4 py-3 text-center font-black text-sky-700">{displayedAverage ?? "—"}{displayedAverage !== null && displayedAverage !== undefined ? "%" : ""}</td>
                      <td className="px-4 py-3 text-center font-black text-indigo-700">{weightedFormulaActive ? weighted?.gradeLabel ?? "—" : "—"}</td>
                      <td className="px-4 py-3 text-center font-bold text-slate-700">
                        {student.submittedCount}/{student.totalAssignments}
                      </td>
                      <td className="px-4 py-3 text-center font-black text-amber-700">{student.missingCount}</td>
                      <td className="px-4 py-3 text-center font-black text-rose-600">{student.failedCount}</td>
                      <td className="px-4 py-3 text-center font-black text-indigo-600">{behavior?.behaviorPoints ?? 0}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${attendanceAnalyticsPillClass(attendance)}`}>
                          {t(attendanceLabelKey(attendance))}
                        </span>
                      </td>
                    </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>
      <AcademicGradingSettingsDialog
        googleSheetsEnabled={googleSheetsEnabled}
        classId={classId}
        config={data.academicConfig}
        open={academicSettingsOpen}
        onOpenChange={setAcademicSettingsOpen}
        onSaved={(academicConfig) =>
          void loadClassroomAnalytics(fetch, classId, t, language).then((result) => {
            if (result.ok) setData(result.data);
            else setData((current) => current ? { ...current, academicConfig } : current);
          })
        }
        assignments={data.assignmentStats.map((assignment) => ({ id: assignment.id, name: assignment.name }))}
      />
    </div>
  );
}
