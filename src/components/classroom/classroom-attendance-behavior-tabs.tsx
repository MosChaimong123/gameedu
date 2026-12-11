"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ClipboardCheck, History, Sparkles } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendanceHistoryTab } from "./attendance-history-tab";
import { ClassroomDashboard } from "./classroom-dashboard";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { requestClassroomNavigation } from "./classroom-navigation-guard";
import { CLASSROOM_TABS_LIST_CLASS, CLASSROOM_TAB_TRIGGER_CLASS } from "./classroom-ui";

type AttendanceWorkspace = "take" | "history" | "behavior";

type ClassroomAttendanceBehaviorTabsProps = {
    classroom: ClassroomDashboardViewModel;
    defaultSection: AttendanceWorkspace;
};

export function ClassroomAttendanceBehaviorTabs({
    classroom,
    defaultSection,
}: ClassroomAttendanceBehaviorTabsProps) {
    const { t } = useLanguage();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [activeSection, setActiveSection] = useState<AttendanceWorkspace>(defaultSection);
    const [attendanceDate, setAttendanceDate] = useState<string | undefined>();

    return (
        <Tabs
            value={activeSection}
            className="space-y-4"
            onValueChange={(section) => {
                if (!requestClassroomNavigation()) return;
                setActiveSection(section as AttendanceWorkspace);
                const next = new URLSearchParams(searchParams.toString());
                next.set("tab", "attendance");
                next.set("attendance", section);
                router.replace(`${pathname}?${next.toString()}`, { scroll: false });
            }}
        >
            <TabsList className={CLASSROOM_TABS_LIST_CLASS}>
                <TabsTrigger value="take" className={`${CLASSROOM_TAB_TRIGGER_CLASS} gap-2`}>
                    <ClipboardCheck className="h-4 w-4" />{t("classroomAttendanceTakeTab")}
                </TabsTrigger>
                <TabsTrigger value="history" className={`${CLASSROOM_TAB_TRIGGER_CLASS} gap-2`}>
                    <History className="h-4 w-4" />{t("classroomAttendanceHistoryTab")}
                </TabsTrigger>
                <TabsTrigger value="behavior" className={`${CLASSROOM_TAB_TRIGGER_CLASS} gap-2`}>
                    <Sparkles className="h-4 w-4" />{t("classroomBehaviorTab")}
                </TabsTrigger>
            </TabsList>

            <TabsContent value="take" className="mt-0">
                <ClassroomDashboard key={attendanceDate ?? "today"} classroom={classroom} workspace="attendance" initialAttendanceDate={attendanceDate} />
            </TabsContent>
            <TabsContent value="history" className="mt-0">
                <AttendanceHistoryTab classId={classroom.id} onOpenDate={(date) => {
                    setAttendanceDate(date);
                    setActiveSection("take");
                    const next = new URLSearchParams(searchParams.toString());
                    next.set("tab", "attendance");
                    next.set("attendance", "take");
                    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
                }} />
            </TabsContent>
            <TabsContent value="behavior" className="mt-0">
                <ClassroomDashboard classroom={classroom} workspace="behavior" />
            </TabsContent>
        </Tabs>
    );
}
