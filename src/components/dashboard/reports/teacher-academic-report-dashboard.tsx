"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    AlertCircle,
    ArrowRight,
    BookOpenCheck,
    Building2,
    CheckCircle2,
    Download,
    Loader2,
    Percent,
    RefreshCw,
    TrendingDown,
    TrendingUp,
    UserRoundSearch,
    Users,
} from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type {
    TeacherAcademicReportPayload,
    TeacherAcademicReportStudent,
} from "@/lib/services/teacher/get-teacher-academic-report";

const ALL_VALUE = "__all__";

type ReportFilters = TeacherAcademicReportPayload["filters"];
type ExtremeSelection = {
    title: string;
    students: TeacherAcademicReportStudent[];
} | null;
type ClassroomSort = "name" | "average" | "attention";

function displayPercent(value: number | null) {
    return value === null ? "—" : `${value}%`;
}

function csvCell(value: string | number | null) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function SummaryCard({
    label,
    value,
    icon: Icon,
    tone,
    onClick,
}: {
    label: string;
    value: string | number;
    icon: typeof Users;
    tone: "indigo" | "sky" | "emerald" | "amber" | "rose";
    onClick?: () => void;
}) {
    const tones = {
        indigo: "border-indigo-100 bg-indigo-50 text-indigo-700",
        sky: "border-sky-100 bg-sky-50 text-sky-700",
        emerald: "border-emerald-100 bg-emerald-50 text-emerald-700",
        amber: "border-amber-100 bg-amber-50 text-amber-700",
        rose: "border-rose-100 bg-rose-50 text-rose-700",
    } as const;
    const content = (
        <>
            <Icon className="h-5 w-5" aria-hidden />
            <span className="mt-3 block text-xs font-bold text-slate-500">{label}</span>
            <span className="mt-1 block text-2xl font-black text-slate-950">{value}</span>
        </>
    );
    return onClick ? (
        <button
            type="button"
            onClick={onClick}
            className={`rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tones[tone]}`}
        >
            {content}
        </button>
    ) : (
        <div className={`rounded-2xl border p-4 shadow-sm ${tones[tone]}`}>{content}</div>
    );
}

function StudentList({ students }: { students: TeacherAcademicReportStudent[] }) {
    const { t } = useLanguage();
    if (students.length === 0) return <p className="text-sm text-slate-500">{t("reportNoScoreData")}</p>;
    return (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {students.map((student) => (
                <li key={`${student.classroomId}-${student.id}`} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                    <p className="font-bold text-slate-900">{student.name}</p>
                    <p className="text-xs text-slate-500">
                        {student.classroomName} · {t("reportScoreLabel")} {displayPercent(student.score)}
                    </p>
                </li>
            ))}
        </ul>
    );
}

export function TeacherAcademicReportDashboard() {
    const { t, language } = useLanguage();
    const [data, setData] = useState<TeacherAcademicReportPayload | null>(null);
    const [filters, setFilters] = useState<ReportFilters>({
        subjectId: "",
        grade: "",
        academicYear: "",
        termId: "term-1",
        classroomId: "",
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [extremeSelection, setExtremeSelection] = useState<ExtremeSelection>(null);
    const [classroomSort, setClassroomSort] = useState<ClassroomSort>("name");

    const load = useCallback(async (nextFilters?: Partial<ReportFilters>) => {
        const requested = { ...filters, ...nextFilters };
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (requested.subjectId) params.set("subjectId", requested.subjectId);
            if (requested.grade) params.set("grade", requested.grade);
            if (requested.academicYear) params.set("academicYear", requested.academicYear);
            if (requested.termId) params.set("termId", requested.termId);
            if (requested.classroomId) params.set("classroomId", requested.classroomId);
            const response = await fetch(`/api/teacher/academic-report?${params.toString()}`, { cache: "no-store" });
            if (!response.ok) throw new Error("report_load_failed");
            const payload = (await response.json()) as TeacherAcademicReportPayload;
            setData(payload);
            setFilters(payload.filters);
            setExtremeSelection(null);
        } catch {
            setError(t("reportLoadError"));
        } finally {
            setLoading(false);
        }
    }, [filters, t]);

    useEffect(() => {
        void load();
        // Initial request only; subsequent requests are driven by filter changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const subjectLabel = useMemo(() => {
        const subject = data?.options.subjects.find((option) => option.id === filters.subjectId);
        return subject ? (language === "th" ? subject.labelTh : subject.labelEn) : t("reportAllSubjects");
    }, [data?.options.subjects, filters.subjectId, language, t]);

    const sortedClassrooms = useMemo(() => {
        if (!data) return [];
        return [...data.classrooms].sort((left, right) => {
            if (classroomSort === "average") {
                return (right.averageScore ?? -1) - (left.averageScore ?? -1) || left.name.localeCompare(right.name, language);
            }
            if (classroomSort === "attention") {
                return right.attentionCount - left.attentionCount || left.name.localeCompare(right.name, language);
            }
            return left.name.localeCompare(right.name, language);
        });
    }, [classroomSort, data, language]);

    function changeFilter(patch: Partial<ReportFilters>) {
        const next = { ...patch };
        if ("subjectId" in patch || "grade" in patch || "academicYear" in patch) next.classroomId = "";
        setFilters((current) => ({ ...current, ...next }));
        void load(next);
    }

    function openExtremes(kind: "highest" | "lowest", students?: TeacherAcademicReportStudent[]) {
        const source = students ?? data?.scoreExtremes[kind] ?? [];
        setExtremeSelection({
            title: kind === "highest" ? t("reportHighestStudentsTitle") : t("reportLowestStudentsTitle"),
            students: source,
        });
    }

    function exportCsv() {
        if (!data) return;
        const rows: Array<Array<string | number | null>> = [
            [t("reportCsvClassroom"), t("reportCsvStudents"), t("reportAverageScore"), t("reportHighestScore"), t("reportLowestScore"), t("reportSubmissionRate"), t("reportAttendanceRate"), t("reportAttentionCount")],
            ...data.classrooms.map((classroom) => [
                classroom.name,
                classroom.studentCount,
                classroom.averageScore,
                classroom.highestScore,
                classroom.lowestScore,
                classroom.submissionRate,
                classroom.attendanceRate,
                classroom.attentionCount,
            ]),
            [],
            [t("reportFollowUpStudents"), t("reportCsvClassroom"), t("reportScoreLabel"), t("reportMissingWork"), t("reportAttendanceRate"), t("reportAbsentCount")],
            ...data.studentsNeedingAttention.map((student) => [
                student.name,
                student.classroomName,
                student.score,
                student.missingAssignments,
                student.attendancePercent,
                student.absentCount,
            ]),
        ];
        const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `teacher-report-${filters.academicYear || "all"}-${filters.termId}.csv`;
        anchor.click();
        URL.revokeObjectURL(url);
    }

    if (loading && !data) {
        return <div className="flex min-h-80 items-center justify-center rounded-3xl border border-slate-200 bg-white"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" /></div>;
    }
    if (error && !data) {
        return (
            <div className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
                <AlertCircle className="h-10 w-10 text-rose-500" />
                <p className="font-semibold text-rose-900">{error}</p>
                <Button type="button" variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />{t("reportRetry")}</Button>
            </div>
        );
    }
    if (!data) return null;

    return (
        <div className="space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                    <div>
                        <h2 className="text-xl font-black text-slate-950">{t("reportFilterTitle")}</h2>
                        <p className="mt-1 text-sm text-slate-500">{t("reportFilterDesc")}</p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                        <Select value={filters.subjectId || ALL_VALUE} onValueChange={(value) => changeFilter({ subjectId: value === ALL_VALUE ? "" : value })}>
                            <SelectTrigger aria-label={t("classroomSubjectLabel")}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value={ALL_VALUE}>{t("reportAllSubjects")}</SelectItem>{data.options.subjects.map((option) => <SelectItem key={option.id} value={option.id}>{language === "th" ? option.labelTh : option.labelEn}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filters.grade || ALL_VALUE} onValueChange={(value) => changeFilter({ grade: value === ALL_VALUE ? "" : value })}>
                            <SelectTrigger aria-label={t("reportGradeFilter")}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value={ALL_VALUE}>{t("reportAllGrades")}</SelectItem>{data.options.grades.map((grade) => <SelectItem key={grade} value={grade}>{grade}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filters.academicYear || ALL_VALUE} onValueChange={(value) => changeFilter({ academicYear: value === ALL_VALUE ? "" : value })}>
                            <SelectTrigger aria-label={t("academicYear")}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value={ALL_VALUE}>{t("reportAllAcademicYears")}</SelectItem>{data.options.academicYears.map((year) => <SelectItem key={year} value={year}>{year}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filters.termId} onValueChange={(value) => changeFilter({ termId: value as "term-1" | "term-2" })}>
                            <SelectTrigger aria-label={t("reportTermFilter")}><SelectValue /></SelectTrigger>
                            <SelectContent>{data.options.terms.map((term) => <SelectItem key={term.id} value={term.id}>{term.name}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={filters.classroomId || ALL_VALUE} onValueChange={(value) => changeFilter({ classroomId: value === ALL_VALUE ? "" : value })}>
                            <SelectTrigger aria-label={t("reportClassroomFilter")}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value={ALL_VALUE}>{t("reportAllClassrooms")}</SelectItem>{data.options.classrooms.map((classroom) => <SelectItem key={classroom.id} value={classroom.id}>{classroom.name}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <p className="text-sm font-semibold text-slate-600">{subjectLabel}{data.attendanceRange ? ` · ${data.attendanceRange.from} – ${data.attendanceRange.to}` : ""}</p>
                    <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />{t("reportRefresh")}</Button><Button type="button" onClick={exportCsv} disabled={data.classrooms.length === 0}><Download className="mr-2 h-4 w-4" />{t("reportExportCsv")}</Button></div>
                </div>
            </section>

            {data.classrooms.length === 0 ? (
                <section className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50 p-12 text-center"><BookOpenCheck className="mx-auto h-10 w-10 text-slate-400" /><h2 className="mt-4 text-lg font-black text-slate-800">{t("reportEmptyTitle")}</h2><p className="mt-2 text-sm text-slate-500">{t("reportEmptyDesc")}</p></section>
            ) : (
                <>
                    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                        <SummaryCard label={t("reportStudentCount")} value={data.summary.studentCount} icon={Users} tone="indigo" />
                        <SummaryCard label={t("reportAverageScore")} value={displayPercent(data.summary.averageScore)} icon={Percent} tone="sky" />
                        <SummaryCard label={t("reportHighestScore")} value={displayPercent(data.summary.highestScore)} icon={TrendingUp} tone="emerald" onClick={() => openExtremes("highest")} />
                        <SummaryCard label={t("reportLowestScore")} value={displayPercent(data.summary.lowestScore)} icon={TrendingDown} tone="rose" onClick={() => openExtremes("lowest")} />
                        <SummaryCard label={t("reportSubmissionRate")} value={displayPercent(data.summary.submissionRate)} icon={CheckCircle2} tone="emerald" />
                        <SummaryCard label={t("reportAttendanceRate")} value={displayPercent(data.summary.attendanceRate)} icon={Building2} tone="amber" />
                        <SummaryCard label={t("reportAttentionCount")} value={data.summary.attentionCount} icon={UserRoundSearch} tone="rose" />
                    </section>

                    {extremeSelection ? <section className="rounded-3xl border border-indigo-200 bg-indigo-50/60 p-5"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-950">{extremeSelection.title}</h2><Button type="button" size="sm" variant="ghost" onClick={() => setExtremeSelection(null)}>{t("close")}</Button></div><StudentList students={extremeSelection.students} /></section> : null}

                    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-xl font-black text-slate-950">{t("reportClassroomComparison")}</h2><p className="mt-1 text-sm text-slate-500">{t("reportClassroomComparisonDesc")}</p></div><Select value={classroomSort} onValueChange={(value) => setClassroomSort(value as ClassroomSort)}><SelectTrigger className="w-full sm:w-56" aria-label={t("reportSortClassrooms")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name">{t("reportSortByName")}</SelectItem><SelectItem value="average">{t("reportSortByAverage")}</SelectItem><SelectItem value="attention">{t("reportSortByAttention")}</SelectItem></SelectContent></Select></div>
                        <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-sm"><thead className="bg-slate-50 text-xs font-black text-slate-600"><tr><th className="px-4 py-3 text-left">{t("reportCsvClassroom")}</th><th className="px-3 py-3 text-center">{t("reportCsvStudents")}</th><th className="px-3 py-3 text-center">{t("reportAverageScore")}</th><th className="px-3 py-3 text-center">{t("reportHighestScore")}</th><th className="px-3 py-3 text-center">{t("reportLowestScore")}</th><th className="px-3 py-3 text-center">{t("reportSubmissionRate")}</th><th className="px-3 py-3 text-center">{t("reportAttendanceRate")}</th><th className="px-3 py-3 text-center">{t("reportAttentionCount")}</th><th className="px-3 py-3 text-right">{t("reportDetails")}</th></tr></thead><tbody className="divide-y divide-slate-100">{sortedClassrooms.map((classroom) => <tr key={classroom.id} className="hover:bg-slate-50"><td className="px-4 py-3"><p className="font-black text-slate-900">{classroom.name}</p><p className="text-xs text-slate-500">{classroom.grade || t("reportGradeNotSet")} · {classroom.trackedAssignmentCount} {t("reportTrackedWorkUnit")}</p></td><td className="px-3 py-3 text-center font-bold">{classroom.studentCount}</td><td className="px-3 py-3 text-center font-black text-sky-700">{displayPercent(classroom.averageScore)}</td><td className="px-3 py-3 text-center"><button type="button" className="font-black text-emerald-700 hover:underline" onClick={() => openExtremes("highest", classroom.highestStudents)}>{displayPercent(classroom.highestScore)}</button></td><td className="px-3 py-3 text-center"><button type="button" className="font-black text-rose-700 hover:underline" onClick={() => openExtremes("lowest", classroom.lowestStudents)}>{displayPercent(classroom.lowestScore)}</button></td><td className="px-3 py-3 text-center font-bold">{displayPercent(classroom.submissionRate)}</td><td className="px-3 py-3 text-center font-bold">{displayPercent(classroom.attendanceRate)}</td><td className="px-3 py-3 text-center"><span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700">{classroom.attentionCount}</span></td><td className="px-3 py-3 text-right"><Button asChild size="sm" variant="ghost"><Link href={`/dashboard/classrooms/${classroom.id}?tab=analytics`}>{t("reportOpenClassroom")}<ArrowRight className="ml-1 h-4 w-4" /></Link></Button></td></tr>)}</tbody></table></div>
                    </section>

                    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-100 p-5"><h2 className="text-xl font-black text-slate-950">{t("reportAssignmentPerformance")}</h2><p className="mt-1 text-sm text-slate-500">{t("reportAssignmentPerformanceDesc")}</p></div>
                        {data.assignments.length === 0 ? <p className="p-6 text-sm text-slate-500">{t("reportNoTrackedAssignments")}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50 text-xs font-black text-slate-600"><tr><th className="px-4 py-3 text-left">{t("reportWorkName")}</th><th className="px-3 py-3 text-center">{t("reportClassroomCount")}</th><th className="px-3 py-3 text-center">{t("reportAverageScore")}</th><th className="px-3 py-3 text-center">{t("reportSubmitted")}</th><th className="px-3 py-3 text-center">{t("reportMissingWork")}</th><th className="px-3 py-3 text-center">{t("reportStatus")}</th></tr></thead><tbody className="divide-y divide-slate-100">{data.assignments.map((assignment) => <tr key={assignment.key}><td className="px-4 py-3 font-bold text-slate-900">{assignment.name}</td><td className="px-3 py-3 text-center">{assignment.classroomCount}</td><td className="px-3 py-3 text-center font-black text-sky-700">{displayPercent(assignment.averagePercent)}</td><td className="px-3 py-3 text-center">{assignment.submittedCount}/{assignment.expectedCount}</td><td className="px-3 py-3 text-center font-bold text-rose-700">{assignment.missingCount}</td><td className="px-3 py-3 text-center"><span className={`rounded-full px-2.5 py-1 text-xs font-black ${assignment.submissionRate >= 80 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{displayPercent(assignment.submissionRate)}</span></td></tr>)}</tbody></table></div>}
                    </section>

                    <section className="overflow-hidden rounded-3xl border border-amber-200 bg-white shadow-sm">
                        <div className="border-b border-amber-100 bg-amber-50/70 p-5"><h2 className="text-xl font-black text-slate-950">{t("reportFollowUpStudents")}</h2><p className="mt-1 text-sm text-slate-600">{t("reportFollowUpStudentsDesc")}</p></div>
                        {data.studentsNeedingAttention.length === 0 ? <p className="p-6 text-sm text-slate-500">{t("reportNoFollowUpStudents")}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-sm"><thead className="bg-slate-50 text-xs font-black text-slate-600"><tr><th className="px-4 py-3 text-left">{t("studentName")}</th><th className="px-3 py-3 text-left">{t("reportCsvClassroom")}</th><th className="px-3 py-3 text-center">{t("reportScoreLabel")}</th><th className="px-3 py-3 text-center">{t("reportMissingWork")}</th><th className="px-3 py-3 text-center">{t("reportAttendanceRate")}</th><th className="px-3 py-3 text-center">{t("reportAbsentCount")}</th><th className="px-3 py-3 text-left">{t("reportReason")}</th><th className="px-3 py-3 text-right">{t("reportDetails")}</th></tr></thead><tbody className="divide-y divide-slate-100">{data.studentsNeedingAttention.map((student) => <tr key={`${student.classroomId}-${student.id}`}><td className="px-4 py-3 font-black text-slate-900">{student.name}{student.nickname ? <span className="ml-1 text-xs font-medium text-slate-400">({student.nickname})</span> : null}</td><td className="px-3 py-3 text-slate-600">{student.classroomName}</td><td className="px-3 py-3 text-center font-black text-sky-700">{displayPercent(student.score)}</td><td className="px-3 py-3 text-center font-bold text-rose-700">{student.missingAssignments}</td><td className="px-3 py-3 text-center">{displayPercent(student.attendancePercent)}</td><td className="px-3 py-3 text-center">{student.absentCount}</td><td className="px-3 py-3"><div className="flex flex-wrap gap-1">{student.reasons.map((reason) => <span key={reason} className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{t(`reportReason_${reason}`)}</span>)}</div></td><td className="px-3 py-3 text-right"><Button asChild size="sm" variant="ghost"><Link href={`/dashboard/classrooms/${student.classroomId}?tab=students`}>{t("reportOpenStudent")}</Link></Button></td></tr>)}</tbody></table></div>}
                    </section>
                </>
            )}
        </div>
    );
}
