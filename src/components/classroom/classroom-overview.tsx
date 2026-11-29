"use client";

import Link from "next/link";
import { ArrowRight, BookOpenCheck, ClipboardCheck, Users } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";

type ClassroomOverviewProps = {
    classId: string;
    className: string;
    grade: string | null;
    studentCount: number;
    assignmentCount: number;
};

export function ClassroomOverview({
    classId,
    className,
    grade,
    studentCount,
    assignmentCount,
}: ClassroomOverviewProps) {
    const { t } = useLanguage();
    const baseHref = `/dashboard/classrooms/${classId}`;

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
                <p className="text-sm font-semibold text-cyan-700">{t("classroomNavOverview")}</p>
                <h1 className="mt-1 text-2xl font-black text-slate-950">{className}</h1>
                {grade && <p className="mt-1 text-sm text-slate-500">{grade}</p>}
            </div>
            <div className="grid divide-y divide-slate-200 md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="space-y-4 p-5 sm:p-7">
                    <h2 className="font-bold text-slate-900">{t("classroomOverviewSummary")}</h2>
                    <div className="flex items-center justify-between py-2">
                        <span className="flex items-center gap-2 text-slate-600"><Users className="h-5 w-5" />{t("classroomNavStudents")}</span>
                        <strong className="text-xl text-slate-950">{studentCount}</strong>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 py-2">
                        <span className="flex items-center gap-2 text-slate-600"><BookOpenCheck className="h-5 w-5" />{t("classroomWorkAssignments")}</span>
                        <strong className="text-xl text-slate-950">{assignmentCount}</strong>
                    </div>
                </div>
                <div className="space-y-3 p-5 sm:p-7">
                    <h2 className="font-bold text-slate-900">{t("classroomOverviewQuickActions")}</h2>
                    <Button asChild variant="outline" className="h-12 w-full justify-between">
                        <Link href={`${baseHref}?tab=attendance`}><span className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5" />{t("classroomOverviewTakeAttendance")}</span><ArrowRight className="h-4 w-4" /></Link>
                    </Button>
                    <Button asChild variant="outline" className="h-12 w-full justify-between">
                        <Link href={`${baseHref}?tab=work&work=assignments`}><span className="flex items-center gap-2"><BookOpenCheck className="h-5 w-5" />{t("classroomOverviewOpenWork")}</span><ArrowRight className="h-4 w-4" /></Link>
                    </Button>
                    <Button asChild variant="outline" className="h-12 w-full justify-between">
                        <Link href={`${baseHref}?tab=students`}><span className="flex items-center gap-2"><Users className="h-5 w-5" />{t("classroomOverviewOpenStudents")}</span><ArrowRight className="h-4 w-4" /></Link>
                    </Button>
                </div>
            </div>
        </section>
    );
}
