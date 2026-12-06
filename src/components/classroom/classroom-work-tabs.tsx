"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/components/providers/language-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClassroomDashboard } from "./classroom-dashboard";
import { ClassroomLessonsProgressTab } from "./classroom-lessons-progress-tab";
import { ClassroomCoursesProgressTab } from "./classroom-courses-progress-tab";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

type ClassroomWorkTabsProps = {
    classroom: ClassroomDashboardViewModel;
    defaultSection: "assignments" | "lessons" | "courses";
    coursesEnabled: boolean;
    highlightAssignmentId?: string | null;
    googleSheetsEnabled?: boolean;
};

export function ClassroomWorkTabs({
    classroom,
    defaultSection,
    coursesEnabled,
    highlightAssignmentId,
    googleSheetsEnabled = false,
}: ClassroomWorkTabsProps) {
    const { t } = useLanguage();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const initialSection = defaultSection === "courses" && !coursesEnabled ? "lessons" : defaultSection;
    const rawAssignmentType = searchParams.get("assignmentType");
    const assignmentType = rawAssignmentType === "score" || rawAssignmentType === "checklist" || rawAssignmentType === "legacy"
        ? rawAssignmentType
        : "all";
    const rawAssignmentStatus = searchParams.get("assignmentStatus");
    const assignmentStatus = rawAssignmentStatus === "open" || rawAssignmentStatus === "overdue" || rawAssignmentStatus === "no_due" || rawAssignmentStatus === "hidden"
        ? rawAssignmentStatus
        : "all";

    const updateAssignmentFilter = (key: "assignmentType" | "assignmentStatus", value: string) => {
        const next = new URLSearchParams(searchParams.toString());
        next.set("tab", "work");
        next.set("work", "assignments");
        if (value === "all") next.delete(key);
        else next.set(key, value);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    };

    return (
        <Tabs
            defaultValue={initialSection}
            onValueChange={(section) => {
                const next = new URLSearchParams(searchParams.toString());
                next.set("tab", "work");
                next.set("work", section);
                next.delete("focus");
                next.delete("highlightAssignmentId");
                router.replace(`${pathname}?${next.toString()}`, { scroll: false });
            }}
            className="space-y-4"
        >
            <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl border bg-slate-50 p-1">
                <TabsTrigger value="assignments">{t("classroomWorkAssignments")}</TabsTrigger>
                <TabsTrigger value="lessons">{t("classroomWorkLessons")}</TabsTrigger>
                {coursesEnabled && <TabsTrigger value="courses">{t("classroomWorkCourses")}</TabsTrigger>}
            </TabsList>
            <TabsContent value="assignments" className="mt-0">
                <ClassroomDashboard
                    classroom={classroom}
                    initialClassFocus="assignments"
                    highlightAssignmentId={highlightAssignmentId}
                    workspace="work"
                    assignmentTypeFilter={assignmentType}
                    assignmentStatusFilter={assignmentStatus}
                    googleSheetsEnabled={googleSheetsEnabled}
                    workFilters={
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="min-w-[140px] flex-1 space-y-1.5 sm:max-w-56">
                                <label htmlFor="classroom-work-type-filter" className="text-xs font-bold text-slate-600">{t("classroomWorkTypeFilter")}</label>
                                <Select value={assignmentType} onValueChange={(value) => updateAssignmentFilter("assignmentType", value)}>
                                    <SelectTrigger id="classroom-work-type-filter" className="min-h-11"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">{t("classroomWorkFilterAll")}</SelectItem>
                                        <SelectItem value="score">{t("classroomWorkFilterScore")}</SelectItem>
                                        <SelectItem value="checklist">{t("classroomWorkFilterChecklist")}</SelectItem>
                                        <SelectItem value="legacy">{t("classroomWorkFilterLegacy")}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="min-w-[140px] flex-1 space-y-1.5 sm:max-w-56">
                                <label htmlFor="classroom-work-status-filter" className="text-xs font-bold text-slate-600">{t("classroomWorkStatusFilter")}</label>
                                <Select value={assignmentStatus} onValueChange={(value) => updateAssignmentFilter("assignmentStatus", value)}>
                                    <SelectTrigger id="classroom-work-status-filter" className="min-h-11"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">{t("classroomWorkFilterAll")}</SelectItem>
                                        <SelectItem value="open">{t("classroomWorkStatusOpen")}</SelectItem>
                                        <SelectItem value="overdue">{t("classroomWorkStatusOverdue")}</SelectItem>
                                        <SelectItem value="no_due">{t("classroomWorkStatusNoDue")}</SelectItem>
                                        <SelectItem value="hidden">{t("classroomWorkStatusHidden")}</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    }
                />
            </TabsContent>
            <TabsContent value="lessons" className="mt-0">
                <ClassroomLessonsProgressTab classId={classroom.id} studentCount={classroom.students.length} />
            </TabsContent>
            {coursesEnabled && (
                <TabsContent value="courses" className="mt-0">
                    <ClassroomCoursesProgressTab classId={classroom.id} studentCount={classroom.students.length} />
                </TabsContent>
            )}
        </Tabs>
    );
}
