"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { BookOpen, ClipboardList, LogOut, PanelsTopLeft, PlayCircle, Star, Trophy } from "lucide-react";
import { signOut } from "next-auth/react";
import { JoinClassDialog } from "@/components/student/join-class-dialog";
import { getThemeBgStyle } from "@/lib/classroom-utils";
import {
    assignmentTypeBadgeClassName,
    dbAssignmentTypeToFormType,
} from "@/lib/assignment-type";
import { useLanguage } from "@/components/providers/language-provider";
import { assignmentFormTypeLabel } from "@/lib/assignment-form-type-label";
import { LanguageToggle } from "@/components/language-toggle";
import { formatPointHistoryReason } from "@/lib/point-history-reason";
import { cancelClassroomJoinRequest } from "@/app/student/classroom-join-actions";

export type StudentHomeSerializableAssignment = {
    id: string;
    name: string;
    maxScore: number;
    type: string;
    description?: string | null;
    deadline?: string | null;
};

export type StudentHomeSerializableRecord = {
    id: string;
    behaviorPoints: number;
    classroom: {
        id: string;
        name: string;
        emoji: string | null;
        theme: string | null;
        teacherName: string | null;
        assignments: StudentHomeSerializableAssignment[];
    };
    submissions: { assignmentId: string; score: number | null }[];
    history: { id: string; reason: string; value: number }[];
};

export function StudentHomeContent({
    userName,
    userImage,
    studentRecords,
    pendingRequests,
}: {
    userName: string | null;
    userImage: string | null;
    studentRecords: StudentHomeSerializableRecord[];
    pendingRequests: { id: string; className: string; studentName: string }[];
}) {
    const { t, language } = useLanguage();
    const router = useRouter();
    const [cancelling, startCancel] = useTransition();
    const dateLocale = language === "th" ? "th-TH" : "en-US";

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-200">
            <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-700 p-4 shadow-xl shadow-indigo-200/30 sm:p-6">
                <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-white/30 bg-white/20 text-3xl shadow-inner">
                            {userImage ? (
                                <Image
                                    src={userImage}
                                    alt={userName || ""}
                                    width={56}
                                    height={56}
                                    unoptimized
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                "🎮"
                            )}
                        </div>
                        <div>
                            <p className="text-xs font-bold uppercase tracking-wider text-white/70">{t("welcomeBack")}</p>
                            <h1 className="text-2xl font-black text-white">{userName?.trim() || t("studentHomeDefaultName")}</h1>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        <LanguageToggle className="border-white/50 bg-white/15 text-white hover:bg-white/25 hover:text-white" />
                        <JoinClassDialog />
                        <button
                            type="button"
                            onClick={() => signOut()}
                            className="inline-flex h-10 items-center gap-2 rounded-2xl border border-white/40 bg-white/15 px-4 text-sm font-bold text-white transition-colors hover:bg-white/25"
                        >
                            <LogOut className="h-4 w-4" />
                            <span>{t("logout")}</span>
                        </button>
                    </div>
                </div>
            </div>

            <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
                {pendingRequests.map((entry) => <div key={entry.id} role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <span><strong>{language === "th" ? "รอครูอนุมัติ" : "Waiting for teacher approval"}</strong> · {entry.className} · {entry.studentName}</span>
                    <button type="button" disabled={cancelling} className="min-h-11 rounded-lg border border-amber-400 px-3 font-semibold hover:bg-amber-100 disabled:opacity-50" onClick={() => startCancel(async () => { const result = await cancelClassroomJoinRequest(entry.id); if (result.success) router.refresh(); })}>{language === "th" ? "ยกเลิกคำขอ" : "Cancel request"}</button>
                </div>)}
                {studentRecords.length === 0 ? (
                    <div className="rounded-3xl border border-slate-100 bg-white p-12 text-center shadow-md">
                        <Star className="mx-auto mb-4 h-16 w-16 text-slate-200" />
                        <h2 className="mb-2 text-xl font-bold text-slate-700">{t("studentHomeNoClassTitle")}</h2>
                        <p className="text-sm text-slate-400">{t("studentHomeNoClassDesc")}</p>
                    </div>
                ) : (
                    studentRecords.map((record) => {
                        const submissionMap = new Map(record.submissions.map((s) => [s.assignmentId, s]));
                        const pendingAssignments = record.classroom.assignments.filter((a) => !submissionMap.has(a.id));
                        const theme = record.classroom.theme || "from-indigo-500 to-purple-600";
                        const isCustom = theme.startsWith("custom:");
                        const themeClass = isCustom ? "" : `bg-gradient-to-br ${theme}`;
                        const themeStyle = isCustom ? getThemeBgStyle(theme) : {};

                        return (
                            <div key={record.id} className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-md">
                                <div
                                    className={`flex items-center justify-between px-6 py-4 text-white ${themeClass}`}
                                    style={themeStyle}
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="text-2xl">{record.classroom.emoji || "🏫"}</span>
                                        <div>
                                            <p className="text-lg font-black">{record.classroom.name}</p>
                                            <p className="text-xs text-white/70">
                                                {t("studentHomeTeacherLabel")}{" "}
                                                {record.classroom.teacherName ?? t("studentHomeTeacherUnknown")}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-3xl font-black">{record.behaviorPoints}</p>
                                        <p className="text-xs text-white/70">{t("studentHomeBehaviorPointsShort")}</p>
                                    </div>
                                </div>

                                <div className="space-y-4 p-5">
                                    {pendingAssignments.length > 0 && (
                                        <div>
                                            <p className="mb-2 flex items-center gap-1 text-sm font-bold text-slate-600">
                                                <BookOpen className="h-4 w-4 text-purple-500" /> {t("studentHomePendingWorkTitle")}
                                            </p>
                                            <div className="space-y-2">
                                                {pendingAssignments.slice(0, 3).map((a) => {
                                                    const formType = dbAssignmentTypeToFormType(a.type);
                                                    const isQuiz = formType === "quiz";
                                                    const isWorksheet = formType === "worksheet";
                                                    const deadlinePast =
                                                        a.deadline != null && new Date(a.deadline) < new Date();
                                                    const canOpenInteractive = (isQuiz || isWorksheet) && !deadlinePast;
                                                    const destination = canOpenInteractive
                                                        ? isWorksheet
                                                            ? `/student/access/worksheet/${a.id}`
                                                            : `/student/access/quiz/${a.id}`
                                                        : "/student/access";
                                                    const href = `/student/home/access/${record.id}?next=${encodeURIComponent(destination)}`;
                                                    return (
                                                        <Link
                                                            key={a.id}
                                                            href={href}
                                                            className="flex items-center justify-between rounded-xl border border-purple-100 bg-purple-50 p-3 transition-colors hover:bg-purple-100"
                                                        >
                                                            <div className="min-w-0 flex-1 pr-2">
                                                                <div className="flex flex-wrap items-center gap-1.5 gap-y-1">
                                                                    <p className="truncate text-sm font-semibold text-slate-800">{a.name}</p>
                                                                    <span
                                                                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${assignmentTypeBadgeClassName(formType)}`}
                                                                    >
                                                                        {assignmentFormTypeLabel(t, formType)}
                                                                    </span>
                                                                </div>
                                                                {a.description?.trim() ? (
                                                                    <p className="mt-0.5 line-clamp-2 text-[11px] font-medium text-slate-500">
                                                                        {a.description.trim()}
                                                                    </p>
                                                                ) : null}
                                                                {a.deadline ? (
                                                                    <p
                                                                        className={`mt-0.5 text-[10px] font-medium ${new Date(a.deadline) < new Date() ? "text-red-500" : "text-orange-500"}`}
                                                                    >
                                                                        {t("studentHomeDueLabel")}{" "}
                                                                        {new Date(a.deadline).toLocaleDateString(dateLocale)}
                                                                    </p>
                                                                ) : null}
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs text-slate-400">
                                                                    {t("maxScore", { score: a.maxScore })}
                                                                </span>
                                                                {isWorksheet ? (
                                                                    <PanelsTopLeft className="h-5 w-5 text-purple-500" />
                                                                ) : isQuiz ? (
                                                                    <PlayCircle className="h-5 w-5 text-purple-500" />
                                                                ) : (
                                                                    <ClipboardList className="h-5 w-5 text-purple-500" />
                                                                )}
                                                            </div>
                                                        </Link>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {record.history.length > 0 && (
                                        <div>
                                            <p className="mb-2 flex items-center gap-1 text-sm font-bold text-slate-600">
                                                <Trophy className="h-4 w-4 text-amber-500" /> {t("studentHomeRecentBehavior")}
                                            </p>
                                            <div className="space-y-1.5">
                                                {record.history.slice(0, 3).map((h) => (
                                                    <div key={h.id} className="flex items-center justify-between px-1 text-sm">
                                                        <span className="text-xs text-slate-600">
                                                            {formatPointHistoryReason(h.reason, t)}
                                                        </span>
                                                        <span
                                                            className={`text-sm font-bold ${h.value > 0 ? "text-green-600" : "text-red-500"}`}
                                                        >
                                                            {h.value > 0 ? "+" : ""}
                                                            {h.value}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <Link
                                        href={`/student/home/access/${record.id}?next=${encodeURIComponent("/student/access")}`}
                                        className="block w-full rounded-xl border border-dashed border-slate-200 py-1 text-center text-xs font-bold text-slate-400 transition-colors hover:border-purple-200 hover:text-purple-600"
                                    >
                                        {t("studentHomeOpenProfile")}
                                    </Link>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}
