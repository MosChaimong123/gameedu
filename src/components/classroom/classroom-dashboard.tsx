"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, CheckSquare, ClipboardCheck, Plus } from "lucide-react";
import { PointMenu } from "./point-menu";
import { TimerWidget } from "./toolkit/timer-widget";
import { GroupMaker } from "./toolkit/group-maker";
import { ClassroomTable } from "./classroom-table";
import { AddAssignmentDialog } from "./add-assignment-dialog";
import { StudentManagerDialog } from "./student-manager-dialog";
import { StudentHistoryModal } from "./student-history-modal";
import { ClassroomSettingsDialog } from "./classroom-settings-dialog";
import { ClassroomDashboardToolbar } from "./classroom-dashboard-toolbar";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { useSocket } from "@/components/providers/socket-provider";
import useSound from "use-sound";
import { fetchClassroomDashboard } from "@/lib/classroom-dashboard-actions";
import {
    ClassroomAttendanceBanner,
    ClassroomSelectionBanner,
} from "./classroom-dashboard-banners";
import { useClassroomDashboardState } from "./use-classroom-dashboard-state";
import { useClassroomAttendanceFlow } from "./use-classroom-attendance-flow";
import { useClassroomDashboardUiState } from "./use-classroom-dashboard-ui-state";
import { useClassroomPointsFlow } from "./use-classroom-points-flow";
import { useClassroomPresence } from "./use-classroom-presence";
import { useClassroomSelectionFlow } from "./use-classroom-selection-flow";
import { ClassroomLineAssignmentPanel } from "./classroom-line-assignment-panel";
import type { AssignmentWithChecklist } from "./classroom-table";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { CLASSROOM_NAVIGATION_REQUEST_EVENT } from "./classroom-navigation-guard";
import { dbAssignmentTypeToFormType } from "@/lib/assignment-type";
import { isAssignmentDeadlinePast } from "@/lib/datetime-local";
import { ClassroomGoogleSheetsActions } from "./classroom-google-sheets-actions";
import { ClassroomStudentRoster } from "./classroom-student-roster";

interface ClassroomDashboardProps {
    classroom: ClassroomDashboardViewModel;
    /** When set (e.g. from `?focus=assignments`), open table view for assignment columns. */
    initialClassFocus?: "assignments" | null;
    /** When set (e.g. from `?highlightAssignmentId=`), scroll/highlight that assignment column. */
    highlightAssignmentId?: string | null;
    /** When set (e.g. from reward audit), filter students by roster match hints. */
    initialStudentLookup?: string | null;
    /** When set, open student manager and focus this student immediately. */
    initialManageStudentId?: string | null;
    /** When set, open history modal for this student immediately. */
    initialHistoryStudentId?: string | null;
    /** When set from reward audit deep-links, keep game pin context for remediation audit logs. */
    initialRewardGamePin?: string | null;
    workspace?: "default" | "work" | "attendance" | "behavior";
    assignmentTypeFilter?: "all" | "score" | "checklist" | "legacy";
    assignmentStatusFilter?: "all" | "open" | "overdue" | "no_due" | "hidden";
    initialAttendanceDate?: string;
    googleSheetsEnabled?: boolean;
}

export function ClassroomDashboard({
    classroom: initialClassroom,
    highlightAssignmentId = null,
    initialStudentLookup = null,
    initialManageStudentId = null,
    initialHistoryStudentId = null,
    initialRewardGamePin = null,
    workspace = "default",
    assignmentTypeFilter = "all",
    assignmentStatusFilter = "all",
    initialAttendanceDate,
    googleSheetsEnabled = false,
}: ClassroomDashboardProps) {
    const { t } = useLanguage();
    const [selectedStudent, setSelectedStudent] = useState<ClassroomDashboardViewModel["students"][number] | null>(null);
    const [lineManagerOpen, setLineManagerOpen] = useState(false);
    const [activeHighlightAssignmentId, setActiveHighlightAssignmentId] = useState<string | null>(
        highlightAssignmentId
    );
    const { toast } = useToast();
    const { socket, isConnected } = useSocket();
    const {
        classroom,
        setClassroom,
        replaceClassroomSnapshot,
        applyUpdatedStudentPoints,
        updateAssignments,
        updateStudents,
        appendStudents,
        updateSkills,
        updateClassroomBasics,
        resetLocalBehaviorPoints,
    } = useClassroomDashboardState(initialClassroom);
    const {
        menuOpen,
        setMenuOpen,
        loading,
        setLoading,
        showTimer,
        setShowTimer,
        showGroupMaker,
        setShowGroupMaker,
        showResetConfirm,
        setShowResetConfirm,
        showAddAssignment,
        setShowAddAssignment,
        showStudentManager,
        setShowStudentManager,
        showSettings,
        setShowSettings,
        historyStudentId,
        setHistoryStudentId,
        mobileToolbarOpen,
        setMobileToolbarOpen,
    } = useClassroomDashboardUiState();
    const {
        isAttendanceMode,
        hasChanges,
        enterAttendanceMode,
        cycleStudentAttendance,
        exitAttendanceMode,
        discardAttendanceChanges,
        restartAttendanceMode,
        saveAttendance,
        selectedDate,
        loadingDate,
        changeAttendanceDate,
    } = useClassroomAttendanceFlow({
        classroomId: classroom.id,
        students: classroom.students,
        setClassroom,
        toast,
        t,
        initialActive: workspace === "attendance",
        initialDate: initialAttendanceDate,
    });
    const {
        isSelectMultiple,
        setIsSelectMultiple,
        selectedStudentIds,
        setSelectedStudentIds,
        groupFilter,
        setGroupFilter,
        savedGroups,
        setSavedGroups,
        visibleStudentIds,
        toggleStudentSelection,
        clearSelectionMode,
    } = useClassroomSelectionFlow({
        classroomId: classroom.id,
        studentIds: classroom.students.map((student) => student.id),
    });

    // Sound Effects
    const [playDing] = useSound("/sounds/ding.mp3");
    const [playThud] = useSound("/sounds/thud.mp3");
    const onlineStudentIds = useClassroomPresence({
        classroomId: classroom.id,
        socket,
        isConnected,
    });
    const { awardPoints, resetPoints } = useClassroomPointsFlow({
        classroomId: classroom.id,
        selectedStudent: selectedStudent as never,
        selectedStudentIds,
        isSelectMultiple,
        socket,
        isConnected,
        playDing,
        playThud,
        setClassroom,
        applyUpdatedStudentPoints,
        toast,
        t,
    });

    const handleStudentClick = (student: ClassroomDashboardViewModel["students"][number]) => {
        if (isAttendanceMode) {
            cycleStudentAttendance(student.id);
        } else if (isSelectMultiple) {
            toggleStudentSelection(student.id);
        } else if (workspace === "default") {
            setHistoryStudentId(student.id);
        } else {
            setSelectedStudent(student);
            setMenuOpen(true);
        }
    };

    const handleSaveAttendance = async () => {
        setLoading(true);
        try {
            const ok = await saveAttendance();
            if (ok) {
                if (workspace === "attendance") restartAttendanceMode();
                else exitAttendanceMode();
            }
        } catch {
        } finally {
            setLoading(false);
        }
    };

    const handleResetPoints = async () => {
        setLoading(true);
        try {
            await resetPoints();
        } catch {
        } finally {
            setLoading(false);
            setShowResetConfirm(false);
        }
    };

    const handleAwardPoint = async (skillId: string, weight: number) => {
        if (!selectedStudent && selectedStudentIds.length === 0) return;
        setLoading(true);

        setMenuOpen(false);
        try {
            await awardPoints(skillId, weight);
        } finally {
            setLoading(false);
            if (!isSelectMultiple) {
                setSelectedStudent(null);
            } else {
                setIsSelectMultiple(false);
                setSelectedStudentIds([]);
            }
        }
    };

    const normalizedStudentLookup = initialStudentLookup?.trim().toLowerCase() ?? "";
    const studentLookupMatches = normalizedStudentLookup
        ? classroom.students.filter((student) => {
            const haystacks = [student.name, student.nickname, student.loginCode]
                .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
                .map((value) => value.toLowerCase());
            return haystacks.some((value) => value.includes(normalizedStudentLookup));
        })
        : [];
    const studentLookupMatchedIds = new Set(studentLookupMatches.map((student) => student.id));
    const singleStudentLookupMatch = studentLookupMatches.length === 1 ? studentLookupMatches[0] : null;
    const legacyAssignmentCount = classroom.assignments.filter((assignment) => {
        const type = dbAssignmentTypeToFormType(assignment.type);
        return type === "quiz" || type === "worksheet";
    }).length;
    const visibleAssignments = classroom.assignments.filter((assignment) => {
        const type = dbAssignmentTypeToFormType(assignment.type);
        const typeMatches =
            assignmentTypeFilter === "all" ||
            type === assignmentTypeFilter ||
            (assignmentTypeFilter === "legacy" && (type === "quiz" || type === "worksheet"));
        if (!typeMatches) return false;

        if (assignmentStatusFilter === "hidden") return !assignment.visible;
        if (assignmentStatusFilter === "overdue") {
            return assignment.visible && Boolean(assignment.deadline) && isAssignmentDeadlinePast(assignment.deadline);
        }
        if (assignmentStatusFilter === "no_due") return assignment.visible && !assignment.deadline;
        if (assignmentStatusFilter === "open") {
            return assignment.visible && (!assignment.deadline || !isAssignmentDeadlinePast(assignment.deadline));
        }
        return true;
    });

    useEffect(() => {
        if (!initialManageStudentId) return;
        setShowStudentManager(true);
    }, [initialManageStudentId, setShowStudentManager]);

    useEffect(() => {
        if (!initialHistoryStudentId) return;
        setHistoryStudentId(initialHistoryStudentId);
    }, [initialHistoryStudentId, setHistoryStudentId]);

    useEffect(() => {
        setActiveHighlightAssignmentId(highlightAssignmentId);
    }, [highlightAssignmentId]);

    useEffect(() => {
        if (workspace !== "attendance" || !hasChanges) return;

        const confirmNavigation = (event: Event) => {
            if (!window.confirm(t("classroomAttendanceUnsavedConfirm"))) {
                event.preventDefault();
            }
        };
        const confirmUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
        };

        window.addEventListener(CLASSROOM_NAVIGATION_REQUEST_EVENT, confirmNavigation);
        window.addEventListener("beforeunload", confirmUnload);
        return () => {
            window.removeEventListener(CLASSROOM_NAVIGATION_REQUEST_EVENT, confirmNavigation);
            window.removeEventListener("beforeunload", confirmUnload);
        };
    }, [hasChanges, t, workspace]);

    return (
        <div className="flex flex-col h-full space-y-6 relative">
            {/* Toolbar */}
            {workspace === "default" && !isAttendanceMode && (
                <ClassroomDashboardToolbar
                    t={t}
                    classroom={classroom}
                    onlineStudentIds={onlineStudentIds}
                    isConnected={isConnected}
                    mobileToolbarOpen={mobileToolbarOpen}
                    isSelectMultiple={isSelectMultiple}
                    selectedStudentIds={selectedStudentIds}
                    onToggleMobileToolbar={() => setMobileToolbarOpen((open) => !open)}
                    onOpenTimer={() => setShowTimer(true)}
                    onOpenGroupMaker={() => setShowGroupMaker(true)}
                    onStudentsAdded={appendStudents as never}
                    onOpenStudentManager={() => setShowStudentManager(true)}
                    onToggleSelectMultiple={() => setIsSelectMultiple((value) => !value)}
                    onOpenLineManager={() => setLineManagerOpen(true)}
                    onOpenSettings={() => setShowSettings(true)}
                />
            )}

            {workspace === "behavior" && !isSelectMultiple && (
                <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-lg font-black text-slate-950">{t("classroomBehaviorWorkspaceTitle")}</h2>
                        <p className="mt-1 text-sm text-slate-600">{t("classroomBehaviorWorkspaceDesc")}</p>
                    </div>
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => setIsSelectMultiple(true)}>
                        <CheckSquare className="mr-2 h-4 w-4" />
                        {t("selectMultipleStudents")}
                    </Button>
                </div>
            )}

            {workspace === "work" && (
                <div className="space-y-3">
                    <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="text-lg font-black text-slate-950">{t("classroomWorkTitle")}</h2>
                            <p className="mt-1 text-sm text-slate-600">{t("classroomWorkDesc")}</p>
                            <p className="mt-2 text-xs font-bold text-slate-500">
                                {t("classroomWorkVisibleCount", { visible: visibleAssignments.length, total: classroom.assignments.length })}
                            </p>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <Button type="button" className="min-h-11" onClick={() => setShowAddAssignment(true)}>
                                <Plus className="mr-2 h-4 w-4" />{t("classroomWorkCreateClasswork")}
                            </Button>
                            <Button asChild type="button" variant="outline" className="min-h-11">
                                <Link href={`/dashboard/lessons?assignClassId=${classroom.id}`}>
                                    <BookOpen className="mr-2 h-4 w-4" />{t("classroomWorkManageLessons")}
                                </Link>
                            </Button>
                            {googleSheetsEnabled ? <ClassroomGoogleSheetsActions classId={classroom.id} /> : null}
                        </div>
                    </div>
                    {legacyAssignmentCount > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
                            {t("classroomWorkLegacyNotice", { count: legacyAssignmentCount })}
                        </div>
                    )}
                </div>
            )}

            {workspace === "attendance" && !isAttendanceMode && (
                <div className="flex items-center justify-between rounded-2xl border border-sky-200 bg-sky-50 p-5">
                    <div>
                        <h2 className="font-black text-sky-950">{t("classroomAttendanceWorkspaceTitle")}</h2>
                        <p className="text-sm text-sky-800">{t("classroomAttendanceWorkspaceDesc")}</p>
                    </div>
                    <Button type="button" onClick={enterAttendanceMode}>
                        <ClipboardCheck className="mr-2 h-4 w-4" />{t("takeAttendance")}
                    </Button>
                </div>
            )}

            {isAttendanceMode && (
                <ClassroomAttendanceBanner
                    theme={classroom.theme || ""}
                    hasChanges={hasChanges}
                    loading={loading}
                    onCancel={workspace === "attendance" ? discardAttendanceChanges : exitAttendanceMode}
                    onSave={handleSaveAttendance}
                    selectedDate={selectedDate}
                    loadingDate={loadingDate}
                    onDateChange={(date) => void changeAttendanceDate(date)}
                />
            )}

            {isSelectMultiple && !isAttendanceMode && (
                <ClassroomSelectionBanner
                    theme={classroom.theme || ""}
                    selectedStudentIds={selectedStudentIds}
                    savedGroups={savedGroups}
                    groupFilter={groupFilter}
                    loading={loading}
                    visibleStudentIds={visibleStudentIds}
                    onSelectAll={() => setSelectedStudentIds(visibleStudentIds)}
                    onClearSelection={() => setSelectedStudentIds([])}
                    onGroupFilterChange={(value) => {
                        setGroupFilter(value);
                        setSelectedStudentIds([]);
                    }}
                    onCancel={clearSelectionMode}
                    onOpenFeedback={() => {
                        if (selectedStudentIds.length === 0) {
                            toast({
                                title: t("error"),
                                description: t("toastSelectAtLeastOneStudent"),
                                variant: "destructive",
                            });
                            return;
                        }
                        setMenuOpen(true);
                    }}
                />
            )}

            {normalizedStudentLookup ? (
                <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <span className="font-black">{t("classroomStudentLookupTitle")}: </span>
                            <span>{initialStudentLookup}</span>
                            <span className="ml-2 font-semibold text-sky-700">
                                {t("classroomStudentLookupMatches", { count: studentLookupMatches.length })}
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="border-sky-200 bg-white text-sky-800 hover:bg-sky-100"
                                onClick={() => setShowStudentManager(true)}
                            >
                                {t("classroomStudentLookupManage")}
                            </Button>
                            {singleStudentLookupMatch ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="border-sky-200 bg-white text-sky-800 hover:bg-sky-100"
                                    onClick={() => setHistoryStudentId(singleStudentLookupMatch.id)}
                                >
                                    {t("classroomStudentLookupHistory")}
                                </Button>
                            ) : null}
                        </div>
                    </div>
                </div>
            ) : null}

            <Dialog open={lineManagerOpen} onOpenChange={setLineManagerOpen}>
                <DialogContent className="flex h-[100dvh] !w-screen !max-w-none flex-col overflow-hidden rounded-none border-0 border-slate-200 p-0 shadow-2xl sm:h-[min(92dvh,900px)] sm:!w-[min(96vw,1500px)] sm:!max-w-[min(96vw,1500px)] sm:rounded-[28px] sm:border">
                    <DialogHeader className="shrink-0 border-b border-slate-100 px-4 pb-3 pt-4 pr-12 text-left sm:px-6 sm:pb-4 sm:pt-5">
                        <DialogTitle className="text-xl font-black text-slate-950">จัดการ LINE และงานมอบหมาย</DialogTitle>
                        <DialogDescription className="text-sm text-slate-600">
                            ส่งประกาศ ทวงงาน และตรวจสถานะการเชื่อม LINE ของห้องนี้
                        </DialogDescription>
                    </DialogHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/70 p-2 sm:p-4 lg:p-5">
                        <ClassroomLineAssignmentPanel
                            classroom={classroom}
                            className="mx-auto w-full max-w-none"
                            onOpenAssignment={(assignmentId) => {
                                setActiveHighlightAssignmentId(assignmentId ?? null);
                                setLineManagerOpen(false);
                            }}
                            onRefreshBindingStatus={async () => {
                                const refreshed = await fetchClassroomDashboard(classroom.id);
                                replaceClassroomSnapshot(refreshed);
                            }}
                        />
                    </div>
                </DialogContent>
            </Dialog>

            {workspace === "default" && !isAttendanceMode ? (
                <ClassroomStudentRoster
                    students={classroom.students.filter(
                        (student) =>
                            (!isSelectMultiple || groupFilter === "all" || visibleStudentIds.includes(student.id)) &&
                            (!normalizedStudentLookup || studentLookupMatchedIds.has(student.id))
                    )}
                    onlineStudentIds={onlineStudentIds}
                    isSelectMultiple={isSelectMultiple}
                    selectedStudentIds={selectedStudentIds}
                    onStudentClick={handleStudentClick}
                    onHistoryStudent={setHistoryStudentId}
                />
            ) : (
            <div className="min-h-0 w-full flex-1 animate-in slide-in-from-bottom-2">
                <ClassroomTable
                    classId={classroom.id}
                    students={classroom.students
                        .filter(
                            (student) =>
                                !isSelectMultiple ||
                                groupFilter === "all" ||
                                visibleStudentIds.includes(student.id)
                        )
                        .filter(
                            (student) =>
                                !normalizedStudentLookup ||
                                studentLookupMatchedIds.has(student.id)
                        ) as never}
                    assignments={(
                        workspace === "attendance" || workspace === "behavior"
                            ? []
                            : workspace === "work"
                                ? visibleAssignments
                                : classroom.assignments
                    ) as AssignmentWithChecklist[]}
                    isAttendanceMode={isAttendanceMode}
                    isSelectMultiple={isSelectMultiple}
                    selectedStudentIds={selectedStudentIds}
                    onStudentClick={handleStudentClick as never}
                    onHistoryStudent={setHistoryStudentId}
                    highlightAssignmentId={activeHighlightAssignmentId}
                    viewMode={workspace === "attendance" || workspace === "behavior" ? workspace : "full"}
                    assignmentEmptyMessage={
                        workspace === "work" && classroom.assignments.length > 0 && visibleAssignments.length === 0
                            ? t("classroomWorkNoFilterResults")
                            : undefined
                    }
                />
            </div>
            )}

            <PointMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                studentName={isSelectMultiple ? t("selectedCount", { count: selectedStudentIds.length }) : (selectedStudent?.name || "")}
                skills={classroom.skills}
                onSelectSkill={handleAwardPoint}
                loading={loading}
                classId={classroom.id}
                onSkillsChanged={(skills) => updateSkills(skills as never)}
                theme={classroom.theme || ""}
            />

            {/* Confirmation Dialogs */}
            <Dialog open={showResetConfirm} onOpenChange={setShowResetConfirm}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{t("resetPoints")}</DialogTitle>
                        <DialogDescription className="py-3 text-base text-slate-600">
                            {t("resetPointsConfirm")}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="flex sm:justify-end gap-2 mt-4">
                        <Button variant="outline" onClick={() => setShowResetConfirm(false)} disabled={loading}>
                            {t("cancel")}
                        </Button>
                        <Button variant="destructive" onClick={handleResetPoints} disabled={loading} className="bg-red-600 hover:bg-red-700 shadow-sm">
                            {t("resetPoints")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AddAssignmentDialog 
                classId={classroom.id}
                theme={classroom.theme || ""}
                classroomQuizReviewMode={classroom.quizReviewMode}
                open={showAddAssignment}
                onOpenChange={setShowAddAssignment}
                onAdded={updateAssignments}
                assignments={classroom.assignments}
            />

            <StudentManagerDialog
                classId={classroom.id}
                theme={classroom.theme || ''}
                open={showStudentManager}
                onOpenChange={setShowStudentManager}
                onChanged={(students) => updateStudents(students as never)}
                students={classroom.students as never}
                initialSearchTerm={initialStudentLookup}
                initialStudentId={initialManageStudentId}
                auditContext={
                    initialStudentLookup || initialManageStudentId || initialRewardGamePin
                        ? {
                            source: "negamon_reward_audit",
                            studentLookup: initialStudentLookup,
                            rewardGamePin: initialRewardGamePin,
                        }
                        : null
                }
            />

            {/* Widgets */}
            {showTimer && <TimerWidget onClose={() => setShowTimer(false)} />}
            {showGroupMaker && (
                <GroupMaker
                    students={classroom.students as never}
                    skills={classroom.skills}
                    theme={classroom.theme || ''}
                    onSavedGroupsChange={setSavedGroups}
                    onClose={() => setShowGroupMaker(false)}
                />
            )}

            <StudentHistoryModal
                classId={classroom.id}
                studentId={historyStudentId}
                open={!!historyStudentId}
                onOpenChange={(o) => !o && setHistoryStudentId(null)}
                theme={classroom.theme || ''}
            />

            <ClassroomSettingsDialog
                classroom={classroom}
                open={showSettings}
                onOpenChange={setShowSettings}
                onSaved={updateClassroomBasics as never}
                onPointsReset={resetLocalBehaviorPoints}
            />


        </div>
    );
}
