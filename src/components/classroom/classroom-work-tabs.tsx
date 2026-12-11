"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/components/providers/language-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClassroomDashboard } from "./classroom-dashboard";
import { ClassroomTable, type AssignmentWithChecklist } from "./classroom-table";
import { ClassroomLessonsProgressTab } from "./classroom-lessons-progress-tab";
import { ClassroomCoursesProgressTab } from "./classroom-courses-progress-tab";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { CLASSROOM_TABS_LIST_CLASS, CLASSROOM_TAB_TRIGGER_CLASS } from "./classroom-ui";

type ClassroomWorkTabsProps = {
    classroom: ClassroomDashboardViewModel;
    defaultSection: "assignments" | "review" | "lessons" | "courses";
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
    const rawAssignmentStatus = searchParams.get("assignmentStatus");
    const assignmentStatus = rawAssignmentStatus === "open" || rawAssignmentStatus === "overdue" || rawAssignmentStatus === "no_due" || rawAssignmentStatus === "hidden"
        ? rawAssignmentStatus
        : "all";

    const updateAssignmentFilter = (value: string) => {
        const next = new URLSearchParams(searchParams.toString());
        next.set("tab", "work");
        next.set("work", "assignments");
        if (value === "all") next.delete("assignmentStatus");
        else next.set("assignmentStatus", value);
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
            <TabsList className={CLASSROOM_TABS_LIST_CLASS}>
                <TabsTrigger className={CLASSROOM_TAB_TRIGGER_CLASS} value="assignments">{t("classroomWorkAssignments")}</TabsTrigger>
                <TabsTrigger className={CLASSROOM_TAB_TRIGGER_CLASS} value="review">{t("classroomWorkReview")}</TabsTrigger>
                <TabsTrigger className={CLASSROOM_TAB_TRIGGER_CLASS} value="lessons">{t("classroomWorkLessons")}</TabsTrigger>
                {coursesEnabled && <TabsTrigger className={CLASSROOM_TAB_TRIGGER_CLASS} value="courses">{t("classroomWorkCourses")}</TabsTrigger>}
            </TabsList>
            <TabsContent value="assignments" className="mt-0">
                <ClassroomDashboard
                    classroom={classroom}
                    initialClassFocus="assignments"
                    highlightAssignmentId={highlightAssignmentId}
                    workspace="work"
                    assignmentStatusFilter={assignmentStatus}
                    googleSheetsEnabled={googleSheetsEnabled}
                    workFilters={
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="min-w-[180px] flex-1 space-y-1.5 sm:max-w-56">
                                <label htmlFor="classroom-work-status-filter" className="text-xs font-bold text-slate-600">{t("classroomWorkStatusFilter")}</label>
                                <Select value={assignmentStatus} onValueChange={updateAssignmentFilter}>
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
            <TabsContent value="review" className="mt-0">
                <ClassroomTable
                    classId={classroom.id}
                    students={classroom.students}
                    assignments={classroom.assignments as AssignmentWithChecklist[]}
                    viewMode="review"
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
