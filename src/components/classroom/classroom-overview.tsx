"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GoogleSheetsConnectionPanel } from "@/components/classroom/google-sheets-connection-panel";
import { ClassroomLineManagerPage } from "@/components/classroom/classroom-line-manager-page";
import {
    ArrowRight,
    AlertTriangle,
    BookOpenCheck,
    CalendarDays,
    CheckCircle2,
    Clock3,
    FileSpreadsheet,
    GraduationCap,
    MessageCircleMore,
    School,
    Settings2,
    Users,
} from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { parseClassroomAcademicConfig } from "@/lib/services/classroom-settings/academic-config";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { normalizeAttendanceStatus } from "@/lib/attendance-status";

type ClassroomOverviewProps = {
    classroom: ClassroomDashboardViewModel;
    googleSheetsEnabled?: boolean;
};

function formatDate(value: Date | string | null | undefined, language: "th" | "en") {
    if (!value) return null;
    return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(new Date(value));
}

export function ClassroomOverview({ classroom, googleSheetsEnabled = false }: ClassroomOverviewProps) {
    const { language, t } = useLanguage();
    const router = useRouter();
    const [now] = useState(() => Date.now());
    const [sheetsSettingsOpen, setSheetsSettingsOpen] = useState(false);
    const [lineConnectionOpen, setLineConnectionOpen] = useState(false);
    const academicConfig = parseClassroomAcademicConfig(classroom.academicConfig);
    const activeTerm = academicConfig.terms.find((term) => term.id === academicConfig.activeTermId);
    const visibleAssignments = classroom.assignments.filter((assignment) => assignment.visible);
    const scoredSubmissions = classroom.students.flatMap((student) => student.submissions).filter((submission) => submission.score !== null);
    const averagePercent = scoredSubmissions.length === 0
        ? null
        : Math.round(scoredSubmissions.reduce((sum, submission) => {
            const assignment = classroom.assignments.find((item) => item.id === submission.assignmentId);
            return sum + (assignment?.maxScore ? (Number(submission.score) / assignment.maxScore) * 100 : 0);
        }, 0) / scoredSubmissions.length);
    const attendanceReady = classroom.students.filter((student) => {
        const status = normalizeAttendanceStatus(student.attendance);
        return status === "PRESENT" || status === "LATE";
    }).length;
    const attendanceRate = classroom.students.length === 0
        ? null
        : Math.round((attendanceReady / classroom.students.length) * 100);
    const submissionSlots = visibleAssignments.length * classroom.students.length;
    const submittedSlots = classroom.students.reduce(
        (sum, student) => sum + student.submissions.filter((submission) => visibleAssignments.some((assignment) => assignment.id === submission.assignmentId)).length,
        0
    );
    const missingSubmissions = Math.max(submissionSlots - submittedSlots, 0);
    const missingByAssignment = visibleAssignments.map((assignment) => {
        const submittedStudentIds = new Set(classroom.students.flatMap((student) =>
            student.submissions.some((submission) => submission.assignmentId === assignment.id) ? [student.id] : []
        ));
        const missingStudents = classroom.students.filter((student) => !submittedStudentIds.has(student.id));
        return { assignment, missingStudents };
    }).filter((item) => item.missingStudents.length > 0)
        .sort((left, right) => right.missingStudents.length - left.missingStudents.length || left.assignment.name.localeCompare(right.assignment.name, "th"));
    const pendingReview = classroom.students.reduce(
        (sum, student) => sum + student.submissions.filter((submission) => submission.submittedAt && submission.score === null).length,
        0
    );
    const latestAssignment = [...classroom.assignments].sort(
        (left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
    )[0];
    const upcomingWindowEnd = now + 7 * 24 * 60 * 60 * 1000;
    const deadlineAssignments = visibleAssignments
        .filter((assignment) => assignment.deadline)
        .sort((left, right) => new Date(left.deadline!).getTime() - new Date(right.deadline!).getTime());
    const overdueAssignments = deadlineAssignments.filter((assignment) => new Date(assignment.deadline!).getTime() < now);
    const upcomingAssignments = deadlineAssignments.filter((assignment) => {
        const deadline = new Date(assignment.deadline!).getTime();
        return deadline >= now && deadline <= upcomingWindowEnd;
    });
    const workbook = classroom.gradebookSheet;
    const lineGroup = classroom.lineBotGroups[0];

    function handleLineConnectionDialogOpenChange(open: boolean) {
        setLineConnectionOpen(open);
        if (!open) router.refresh();
    }

    const summary = [
        { icon: Users, label: t("classroomNavStudents"), value: classroom.students.length, tone: "text-indigo-700 bg-indigo-50" },
        { icon: BookOpenCheck, label: t("classroomOverviewOpenAssignments"), value: visibleAssignments.length, tone: "text-cyan-700 bg-cyan-50" },
        { icon: Clock3, label: t("classroomOverviewPendingReview"), value: pendingReview, tone: "text-amber-700 bg-amber-50" },
        { icon: GraduationCap, label: t("analyticsClassAverageLabel"), value: averagePercent === null ? "–" : `${averagePercent}%`, tone: "text-violet-700 bg-violet-50" },
        { icon: CheckCircle2, label: t("classroomOverviewAttendanceRate"), value: attendanceRate === null ? "–" : `${attendanceRate}%`, tone: "text-emerald-700 bg-emerald-50" },
    ];

    return (
        <div className="space-y-5">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
                    <p className="text-sm font-semibold text-cyan-700">{t("classroomNavOverview")}</p>
                    <h1 className="mt-1 text-2xl font-black text-slate-950">{classroom.name}</h1>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                        <span className="inline-flex items-center gap-2"><School className="h-4 w-4" />{classroom.grade || t("classroomOverviewNotSpecified")}</span>
                        <span className="inline-flex items-center gap-2"><Users className="h-4 w-4" />{classroom.teacher.name || t("classroomOverviewTeacher")}</span>
                        <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" />{academicConfig.academicYear || t("academicConfigYearNotSet")} · {activeTerm?.name || t("academicConfigUnnamedTerm")}</span>
                    </div>
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-5">
                    {summary.map(({ icon: Icon, label, value, tone }) => (
                        <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
                            <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></div>
                            <p className="text-xs font-semibold text-slate-500">{label}</p>
                            <p className="mt-1 text-2xl font-black text-slate-950">{value}</p>
                        </div>
                    ))}
                </div>
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="font-black text-slate-950">{t("classroomOverviewAttentionTitle")}</h2>
                    <div className="mt-4 space-y-3">
                        {overdueAssignments.slice(0, 3).map((assignment) => (
                            <div key={`overdue-${assignment.id}`} className="flex items-start gap-3 rounded-xl bg-red-50 p-3 text-red-900"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><span>{t("classroomOverviewOverdueAssignment", { name: assignment.name, time: formatDate(assignment.deadline, language) || "–" })}</span></div>
                        ))}
                        {upcomingAssignments.slice(0, 3).map((assignment) => (
                            <div key={`upcoming-${assignment.id}`} className="flex items-start gap-3 rounded-xl bg-indigo-50 p-3 text-indigo-900"><CalendarDays className="mt-0.5 h-5 w-5 shrink-0" /><span>{t("classroomOverviewUpcomingAssignment", { name: assignment.name, time: formatDate(assignment.deadline, language) || "–" })}</span></div>
                        ))}
                        {missingSubmissions > 0 ? <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-amber-900"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><div className="min-w-0 flex-1"><p className="font-bold">รวมค้างส่ง {missingSubmissions} งาน</p><ol className="mt-2 space-y-2 text-sm">{missingByAssignment.map(({ assignment, missingStudents }) => <li key={`missing-${assignment.id}`} className="rounded-lg bg-white/70 p-2"><p className="font-bold">งาน “{assignment.name}” — ยังไม่ส่ง {missingStudents.length} คน</p><ul className="mt-1 list-inside list-disc break-words">{missingStudents.map((student) => { const studentName = student.nickname || student.name; const label = /^\d+$/.test(studentName.trim()) ? `เลขที่ ${studentName.trim()}` : studentName; return <li key={student.id}>{label}</li>; })}</ul></li>)}</ol></div></div> : null}
                        {pendingReview > 0 ? <div className="flex items-start gap-3 rounded-xl bg-sky-50 p-3 text-sky-900"><Clock3 className="mt-0.5 h-5 w-5 shrink-0" /><span>{t("classroomOverviewPendingReviews", { count: pendingReview })}</span></div> : null}
                        {missingSubmissions === 0 && pendingReview === 0 && overdueAssignments.length === 0 && upcomingAssignments.length === 0 ? <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3 text-emerald-900"><CheckCircle2 className="h-5 w-5" />{t("analyticsNoAttentionNeeded")}</div> : null}
                    </div>
                    <div className="mt-5 border-t border-slate-100 pt-4">
                        <h3 className="text-sm font-black text-slate-900">{t("classroomOverviewRecentActivity")}</h3>
                        <p className="mt-2 text-sm text-slate-600">
                            {latestAssignment
                                ? t("classroomOverviewLatestAssignment", { name: latestAssignment.name, time: formatDate(latestAssignment.updatedAt, language) || "–" })
                                : t("classroomOverviewNoRecentActivity")}
                        </p>
                    </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="font-black text-slate-950">{t("classroomOverviewConnectionsTitle")}</h2>
                    <div className="mt-4 space-y-3">
                        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
                            <div className="flex min-w-0 gap-3"><FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" /><div className="min-w-0"><p className="font-bold text-slate-900">{t("classroomOverviewGoogleSheetsTitle")}</p><p className="truncate text-xs text-slate-500">{workbook?.spreadsheetTitle || t("classroomOverviewNotConnected")}</p>{workbook?.lastSyncedAt ? <p className="mt-1 text-xs text-slate-500">{t("classroomOverviewLastSync", { time: formatDate(workbook.lastSyncedAt, language) || "–" })}</p> : null}</div></div>
                            <div className="flex shrink-0 items-center gap-2">
                                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${workbook?.status === "LINKED" && workbook.connection.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : workbook ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{workbook?.status === "LINKED" && workbook.connection.status === "ACTIVE" ? t("classroomOverviewConnectionReady") : workbook ? t("classroomOverviewConnectionAttention") : t("classroomOverviewNotConnected")}</span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="min-h-10"
                                    aria-label={`${t("classroomOverviewGoogleSheetsSettings")} · ${t("classroomOverviewGoogleSheetsTitle")}`}
                                    onClick={() => setSheetsSettingsOpen(true)}
                                >
                                    <Settings2 className="mr-2 h-4 w-4" aria-hidden="true" />
                                    {t("classroomOverviewGoogleSheetsSettings")}
                                </Button>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setLineConnectionOpen(true)}
                            className="group flex min-h-20 w-full items-center justify-between gap-4 rounded-xl border border-slate-200 p-4 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                            aria-label={`LINE · ${lineGroup?.name || t("classroomOverviewNotConnected")} · ${t("classroomOverviewManageLine")}`}
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <MessageCircleMore className="h-5 w-5 shrink-0 text-emerald-600" />
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900">LINE</p>
                                    <p className="truncate text-xs text-slate-500">{lineGroup?.name || t("classroomOverviewNotConnected")}</p>
                                    <p className="mt-1 text-xs font-medium text-emerald-700">{t("classroomOverviewManageLine")}</p>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${lineGroup?.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{lineGroup?.isActive ? t("classroomOverviewConnectionReady") : t("classroomOverviewNotConnected")}</span>
                                <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-700" aria-hidden="true" />
                            </div>
                        </button>
                    </div>
                </section>
            </div>
            {lineConnectionOpen ? (
                <ClassroomLineManagerPage
                    classroom={classroom}
                    connectionDialogOnly
                    openConnectionDialogOnMount
                    onConnectionDialogOpenChange={handleLineConnectionDialogOpenChange}
                />
            ) : null}
            <Dialog open={sheetsSettingsOpen} onOpenChange={setSheetsSettingsOpen}>
                <DialogContent
                    size="wide"
                    className={`flex ${googleSheetsEnabled ? "h-[min(calc(100dvh-32px),840px)]" : "h-auto min-h-[260px]"} flex-col gap-0 overflow-hidden rounded-2xl p-0`}
                >
                    <DialogHeader className="shrink-0 border-b border-slate-200 bg-white px-6 py-5 pr-14 text-left">
                        <DialogTitle className="text-xl font-black text-slate-950">{t("googleSheetsConnectionTitle")}</DialogTitle>
                        <DialogDescription>{t("googleSheetsConnectionDescription")}</DialogDescription>
                        <p className="max-w-3xl text-xs leading-5 text-slate-700">
                            {t("googleSheetsPrivacyNotice")} {" "}
                            <Link href="/privacy" className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950">
                                {t("googleSheetsPrivacyLink")}
                            </Link>
                        </p>
                    </DialogHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6">
                        {googleSheetsEnabled ? (
                            <GoogleSheetsConnectionPanel classId={classroom.id} active={sheetsSettingsOpen} hasUnsavedChanges={false} />
                        ) : (
                            <section role="status" className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950 sm:p-6">
                                <h3 className="font-black">{t("googleSheetsPilotDisabledTitle")}</h3>
                                <p className="mt-2 text-sm leading-6 text-amber-900">{t("googleSheetsPilotDisabledDescription")}</p>
                            </section>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
