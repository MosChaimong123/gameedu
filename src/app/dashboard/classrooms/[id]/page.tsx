import { auth } from "@/auth";
import { redirect, notFound } from "next/navigation";
import { ClassroomDashboard } from "@/components/classroom/classroom-dashboard";
import { TabsContent, TabsList } from "@/components/ui/tabs";
import { AnalyticsDashboard } from "@/components/classroom/AnalyticsDashboard";
import { ClassroomAttendanceBehaviorTabs } from "@/components/classroom/classroom-attendance-behavior-tabs";
import { TranslatedTabsTriggers } from "@/components/classroom/translated-tabs-triggers";
import { ClassBoard } from "@/components/board/ClassBoard";
import { ClassroomOverview } from "@/components/classroom/classroom-overview";
import { ClassroomWorkTabs } from "@/components/classroom/classroom-work-tabs";
import { ClassroomLineManagerPage } from "@/components/classroom/classroom-line-manager-page";
import { ClassroomPageBackLink } from "./classroom-page-back-link";
import { getClassroomDashboardForTeacher } from "@/lib/services/classroom-dashboard/get-classroom-dashboard";
import { normalizeClassroomPageQuery } from "./classroom-page-query";
import { isCoursesUiEnabled } from "@/lib/courses-ui-enabled";
import { ClassroomPageTabs } from "./classroom-page-tabs";
import { isGoogleSheetsGradebookEnabledForClass } from "@/lib/google-workspace/google-sheets-rollout";
import { getLineGroupName } from "@/lib/line-bot/client";
import { CLASSROOM_CONTENT_CLASS, CLASSROOM_TABS_LIST_CLASS } from "@/components/classroom/classroom-ui";

interface ClassroomPageProps {
    params: Promise<{
        id: string;
    }>;
    searchParams?: Promise<{
        tab?: string;
        work?: string;
        attendance?: string;
        focus?: string;
        highlightAssignmentId?: string;
        studentLookup?: string;
        manageStudentId?: string;
        rewardGamePin?: string;
    }>;
}

export default async function ClassroomPage(props: ClassroomPageProps) {
    const params = await props.params;
    const searchParams = await props.searchParams;
    const {
        defaultTab: requestedTab,
        workSection: requestedWorkSection,
        attendanceSection,
        classFocus,
        highlightAssignmentId,
        studentLookup,
        manageStudentId,
        rewardGamePin,
    } = normalizeClassroomPageQuery(searchParams);
    const coursesEnabled = isCoursesUiEnabled();
    const workSection = requestedWorkSection === "courses" && !coursesEnabled ? "lessons" : requestedWorkSection;
    const session = await auth();
    if (!session?.user) return redirect("/");
    if (!session.user.id) return redirect("/dashboard/classrooms");

    const classroomResult = await getClassroomDashboardForTeacher(params.id, session.user.id);

    if (classroomResult.status === "not_found") {
        return notFound();
    }

    if (classroomResult.status === "forbidden") {
        return redirect("/dashboard/classrooms");
    }

    const classroom = {
        ...classroomResult.classroom,
        lineBotGroups: await Promise.all((classroomResult.classroom.lineBotGroups ?? []).map(async (group) => ({
            ...group,
            name: await getLineGroupName(group.lineGroupId) ?? group.name,
        }))),
    };

    return (
        <div className="flex min-h-[calc(100dvh-6rem)] flex-col">
            <ClassroomPageBackLink className="mb-3 shrink-0 self-start" />
            <ClassroomPageTabs
                key={`${params.id}-${requestedTab}-${workSection}-${attendanceSection}-${classFocus ?? ""}-${highlightAssignmentId ?? ""}-${studentLookup ?? ""}-${manageStudentId ?? ""}-${rewardGamePin ?? ""}`}
                defaultValue={requestedTab}
                className="flex w-full flex-1 flex-col"
            >
                <TabsList className={`${CLASSROOM_TABS_LIST_CLASS} mb-4`}>
                    <TranslatedTabsTriggers />
                </TabsList>

                <TabsContent value="overview" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto`}>
                    <ClassroomOverview
                        classroom={classroom}
                        googleSheetsEnabled={isGoogleSheetsGradebookEnabledForClass(classroom.id)}
                    />
                </TabsContent>

                <TabsContent value="students" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1`}>
                    <ClassroomDashboard
                        classroom={classroom}
                        initialStudentLookup={studentLookup}
                        initialManageStudentId={manageStudentId}
                        initialRewardGamePin={rewardGamePin}
                    />
                </TabsContent>

                <TabsContent value="work" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto`}>
                    <ClassroomWorkTabs
                        classroom={classroom}
                        defaultSection={workSection}
                        coursesEnabled={coursesEnabled}
                        highlightAssignmentId={highlightAssignmentId}
                        googleSheetsEnabled={isGoogleSheetsGradebookEnabledForClass(classroom.id)}
                    />
                </TabsContent>

                <TabsContent value="line-work" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto`}>
                    <ClassroomLineManagerPage classroom={classroom} />
                </TabsContent>

                <TabsContent value="attendance" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto`}>
                    <ClassroomAttendanceBehaviorTabs
                        key={attendanceSection}
                        classroom={classroom}
                        defaultSection={attendanceSection}
                    />
                </TabsContent>

                <TabsContent value="results" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto`}>
                    <AnalyticsDashboard
                        classId={classroom.id}
                        googleSheetsEnabled={isGoogleSheetsGradebookEnabledForClass(classroom.id)}
                    />
                </TabsContent>

                <TabsContent value="board" className={`${CLASSROOM_CONTENT_CLASS} mt-0 flex-1 overflow-y-auto bg-slate-50/50 p-4`}>
                    <ClassBoard classId={classroom.id} userId={session.user.id} isTeacher={true} />
                </TabsContent>

            </ClassroomPageTabs>
        </div>
    );
}
