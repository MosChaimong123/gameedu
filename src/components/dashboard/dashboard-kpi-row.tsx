"use client";

import Link from "next/link";
import { BarChart3, BookOpen, ClipboardCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import type { TeacherDashboardSummary } from "@/lib/services/teacher/get-teacher-dashboard-summary";
import type { TeacherOverviewPayload } from "@/lib/services/teacher/get-teacher-overview";

type KpiDef = {
    key: "questionSetCount" | "classroomCount" | "studentCount" | "missingSubmissionSlots";
    labelKey: string;
    href: string;
    icon: LucideIcon;
};

const KPIS: KpiDef[] = [
    { key: "questionSetCount", labelKey: "kpiQuestionSets", href: "/dashboard/my-sets", icon: BookOpen },
    { key: "classroomCount", labelKey: "kpiClassrooms", href: "/dashboard/classrooms", icon: BarChart3 },
    { key: "studentCount", labelKey: "kpiStudents", href: "/dashboard/classrooms", icon: Users },
    { key: "missingSubmissionSlots", labelKey: "teacherCommandMissingSubmissions", href: "/dashboard/reports", icon: ClipboardCheck },
];

export function DashboardKpiRow({ summary, overview }: { summary: TeacherDashboardSummary | null; overview: TeacherOverviewPayload | null }) {
    const { t, language } = useLanguage();
    const locale = language === "th" ? "th-TH" : "en-US";

    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {KPIS.map((kpi) => {
                const Icon = kpi.icon;
                const value = kpi.key === "missingSubmissionSlots"
                    ? overview?.totals.missingSubmissionSlots
                    : summary?.[kpi.key];
                return (
                    <Link
                        key={kpi.key}
                        href={kpi.href}
                        className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan focus-visible:ring-offset-2"
                    >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                            <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-slate-500">
                                {t(kpi.labelKey)}
                            </span>
                            <span className="block text-2xl font-black leading-tight tabular-nums text-slate-900">
                                {value?.toLocaleString(locale) ?? "—"}
                            </span>
                        </span>
                    </Link>
                );
            })}
        </div>
    );
}
