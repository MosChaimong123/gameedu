"use client";

import { useCallback, useEffect, useState } from "react";
import { format } from "date-fns";
import { useLanguage } from "@/components/providers/language-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CalendarDays, ChevronDown, ClipboardCheck, Loader2, Percent, UserRoundSearch } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import {
    loadAttendanceHistory,
    loadAttendanceTermSummary,
    type AttendanceHistoryRecord,
    type AttendanceTermSummary,
} from "@/lib/classroom-tab-loaders";
import {
    ATTENDANCE_STATUSES,
    attendanceHistorySelectClass,
    attendanceLabelKey,
} from "@/lib/attendance-status";
import {
    getLocalizedErrorMessageFromResponse,
    tryLocalizeFetchNetworkFailureMessage,
} from "@/lib/ui-error-messages";

interface AttendanceHistoryTabProps {
    classId: string;
    onOpenDate?: (date: string) => void;
}

function defaultSchoolTermRange(now = new Date()) {
    const year = now.getFullYear();
    const month = now.getMonth();
    if (month >= 4 && month <= 9) {
        return { from: `${year}-05-01`, to: `${year}-10-31` };
    }
    if (month >= 10) {
        return { from: `${year}-11-01`, to: `${year + 1}-04-30` };
    }
    return { from: `${year - 1}-11-01`, to: `${year}-04-30` };
}

export function AttendanceHistoryTab({ classId, onOpenDate }: AttendanceHistoryTabProps) {
    const { t, language } = useLanguage();
    const { toast } = useToast();
    const [records, setRecords] = useState<AttendanceHistoryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
    const initialTermRange = defaultSchoolTermRange();
    const [termFrom, setTermFrom] = useState(initialTermRange.from);
    const [termTo, setTermTo] = useState(initialTermRange.to);
    const [termSummary, setTermSummary] = useState<AttendanceTermSummary | null>(null);
    const [summaryLoading, setSummaryLoading] = useState(true);
    const [summaryError, setSummaryError] = useState<string | null>(null);

    const fetchHistory = useCallback(async () => {
        setLoading(true);
        const result = await loadAttendanceHistory(fetch, classId, selectedDate, t, language);
        if (result.ok) {
            setRecords(result.records);
            setErrorMessage(null);
        } else {
            setRecords([]);
            setErrorMessage(result.message);
        }
        setLoading(false);
    }, [classId, language, selectedDate, t]);

    useEffect(() => {
        void fetchHistory();
    }, [fetchHistory]);

    const fetchTermSummary = useCallback(async () => {
        setSummaryLoading(true);
        const result = await loadAttendanceTermSummary(fetch, classId, termFrom, termTo, t, language);
        if (result.ok) {
            setTermSummary(result.data);
            setSummaryError(null);
        } else {
            setTermSummary(null);
            setSummaryError(result.message);
        }
        setSummaryLoading(false);
    }, [classId, language, termFrom, termTo, t]);

    useEffect(() => {
        void fetchTermSummary();
    }, [fetchTermSummary]);

    const updateStatus = async (recordId: string, newStatus: string) => {
        const previousRecords = [...records];
        setRecords(prev => prev.map(r => r.id === recordId ? { ...r, status: newStatus } : r));
        
        try {
            const res = await fetch(`/api/classrooms/${classId}/attendance/history/${recordId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus })
            });
            if (!res.ok) {
                throw new Error(
                    await getLocalizedErrorMessageFromResponse(
                        res,
                        "toastAttendanceSaveFailDesc",
                        t,
                        language
                    )
                );
            }
            await fetchTermSummary();
        } catch (error) {
            console.error("Failed to update status", error);
            setRecords(previousRecords);
            const raw = error instanceof Error ? error.message : null;
            toast({
                title: t("toastAttendanceSaveFailTitle"),
                description:
                    tryLocalizeFetchNetworkFailureMessage(raw, t) ??
                    raw ??
                    t("toastAttendanceSaveFailDesc"),
                variant: "destructive",
            });
        }
    };

    return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4">
            <Card className="shadow-sm">
                <CardHeader className="flex flex-col gap-4 space-y-0 border-b border-slate-100 pb-5 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <CardTitle>{t("attendanceTermSummaryTitle")}</CardTitle>
                        <CardDescription>{t("attendanceTermSummaryDesc")}</CardDescription>
                    </div>
                    <div className="grid w-full gap-2 sm:grid-cols-2 lg:w-auto lg:min-w-[430px]">
                        <label className="text-xs font-bold text-slate-600">{t("attendanceTermFromLabel")}<input type="date" value={termFrom} max={termTo} onChange={(event) => setTermFrom(event.target.value)} className="mt-1 flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" /></label>
                        <label className="text-xs font-bold text-slate-600">{t("attendanceTermToLabel")}<input type="date" value={termTo} min={termFrom} onChange={(event) => setTermTo(event.target.value)} className="mt-1 flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" /></label>
                    </div>
                </CardHeader>
                <CardContent className="space-y-6 pt-5">
                    {summaryLoading ? (
                        <div className="flex min-h-40 items-center justify-center text-slate-400"><Loader2 className="h-7 w-7 animate-spin" /></div>
                    ) : summaryError ? (
                        <div className="flex flex-col items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"><span>{summaryError}</span><Button type="button" size="sm" variant="outline" onClick={() => void fetchTermSummary()}>{t("leaderboardRetry")}</Button></div>
                    ) : termSummary?.recordCount ? (
                        <>
                            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                                <div className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4"><CalendarDays className="h-5 w-5 text-indigo-600" /><p className="mt-2 text-xs font-bold text-slate-500">{t("attendanceTermRecordedDays")}</p><p className="text-2xl font-black text-slate-950">{termSummary.recordedDays}</p></div>
                                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><Percent className="h-5 w-5 text-emerald-600" /><p className="mt-2 text-xs font-bold text-slate-500">{t("attendanceTermClassRate")}</p><p className="text-2xl font-black text-slate-950">{termSummary.classAttendancePercent}%</p></div>
                                <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4"><UserRoundSearch className="h-5 w-5 text-amber-600" /><p className="mt-2 text-xs font-bold text-slate-500">{t("attendanceTermBelowThreshold")}</p><p className="text-2xl font-black text-slate-950">{termSummary.belowThresholdCount}</p></div>
                                <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4"><ClipboardCheck className="h-5 w-5 text-rose-600" /><p className="mt-2 text-xs font-bold text-slate-500">{t("attendanceTermAbsentTotal")}</p><p className="text-2xl font-black text-slate-950">{termSummary.totals.ABSENT}</p></div>
                            </div>
                            <div className="overflow-x-auto rounded-2xl border border-slate-200">
                                <table className="w-full min-w-[980px] text-sm">
                                    <thead className="bg-slate-50 text-xs font-black text-slate-600"><tr><th className="px-4 py-3 text-left">{t("studentName")}</th><th className="px-3 py-3 text-center">{t("attendanceTermRate")}</th>{ATTENDANCE_STATUSES.map((status) => <th key={status} className="px-3 py-3 text-center">{t(attendanceLabelKey(status))}</th>)}<th className="px-3 py-3 text-center">{t("attendanceTermUnrecorded")}</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {[...termSummary.students].sort((left, right) => left.attendancePercent - right.attendancePercent || left.order - right.order).map((student) => (
                                            <tr key={student.id} className="hover:bg-slate-50/70"><td className="px-4 py-3 font-bold text-slate-900">{student.name}{student.nickname ? <span className="ml-2 text-xs font-medium text-slate-400">({student.nickname})</span> : null}</td><td className="px-3 py-3 text-center"><span className={`rounded-full px-2.5 py-1 text-xs font-black ${student.attendancePercent >= 80 ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{student.attendancePercent}%</span></td>{ATTENDANCE_STATUSES.map((status) => <td key={status} className="px-3 py-3 text-center font-bold text-slate-700">{student.counts[status]}</td>)}<td className="px-3 py-3 text-center font-bold text-slate-400">{student.unrecordedCount}</td></tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500 ring-1 ring-slate-200">{t("attendanceTermSummaryEmpty")}</p>
                    )}

                    <details className="group overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-black text-slate-900"><span>{t("attendanceDailyDetailTitle")}</span><ChevronDown className="h-5 w-5 text-slate-500 transition-transform group-open:rotate-180" /></summary>
                        <div className="border-t border-slate-100 p-4">
                            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                                <label className="w-full text-xs font-bold text-slate-600 sm:max-w-56">{t("classroomAttendanceDateLabel")}<input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} className="mt-1 flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" /></label>
                                {onOpenDate ? <Button type="button" size="sm" variant="outline" onClick={() => onOpenDate(selectedDate)}>{t("classroomAttendanceOpenDate")}</Button> : null}
                            </div>
                            {loading ? (
                        <div className="flex items-center justify-center p-12 text-slate-400">
                            <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                    ) : errorMessage ? (
                        <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
                                <AlertCircle className="h-6 w-6" />
                            </div>
                            <p className="max-w-md text-sm font-medium text-red-600">{errorMessage}</p>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void fetchHistory()}
                                className="rounded-xl border-red-200 text-red-600"
                            >
                                {t("leaderboardRetry")}
                            </Button>
                        </div>
                    ) : records.length === 0 ? (
                        <div className="text-center p-8 text-slate-500">
                            {t("noAttendanceRecords")}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left text-slate-500 divide-y divide-slate-200">
                                <thead className="bg-slate-50 text-slate-700 uppercase">
                                    <tr>
                                        <th className="px-6 py-3 rounded-tl-lg">{t("studentName")}</th>
                                        <th className="px-6 py-3 text-center rounded-tr-lg">{t("status")}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {records.map((record) => (
                                        <tr key={record.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                                                    <span className="flex h-full w-full items-center justify-center text-xs font-black text-slate-700" aria-hidden="true">{record.student.name.trim().charAt(0).toLocaleUpperCase() || "–"}</span>
                                                </div>
                                                {record.student.name}
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <select
                                                    value={record.status}
                                                    onChange={(e) => updateStatus(record.id, e.target.value)}
                                                    className={`px-2.5 py-1 rounded-full text-xs font-medium border appearance-none cursor-pointer outline-none focus:ring-2 focus:ring-slate-400 text-center ${attendanceHistorySelectClass(record.status)}`}
                                                >
                                                    {ATTENDANCE_STATUSES.map((status) => (
                                                        <option key={status} value={status}>
                                                            {t(attendanceLabelKey(status))}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                            )}
                        </div>
                    </details>
                </CardContent>
            </Card>
        </div>
    );
}
