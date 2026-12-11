"use client";

import {
    ChevronDown,
    ChevronUp,
    Mail,
    MessageCircle,
    Shuffle,
    Timer,
    UserCog,
    Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StudentLoginsDialog } from "./student-logins-dialog";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { buildClassroomRoomIdentity } from "@/lib/classroom-room-identity";
import { CLASSROOM_SECONDARY_BUTTON_CLASS } from "./classroom-ui";

interface ClassroomDashboardToolbarProps {
    showStudentActions?: boolean;
    t: (key: string, params?: Record<string, string | number>) => string;
    classroom: ClassroomDashboardViewModel;
    onlineStudentIds: Set<string>;
    isConnected: boolean;
    mobileToolbarOpen: boolean;
    onToggleMobileToolbar: () => void;
    onOpenTimer: () => void;
    onOpenRandomPicker: () => void;
    onOpenGroupMaker: () => void;
    onOpenStudentManager: () => void;
}

export function ClassroomDashboardToolbar({
    showStudentActions = true,
    t,
    classroom,
    onlineStudentIds,
    isConnected,
    mobileToolbarOpen,
    onToggleMobileToolbar,
    onOpenTimer,
    onOpenRandomPicker,
    onOpenGroupMaker,
    onOpenStudentManager,
}: ClassroomDashboardToolbarProps) {
    const totalStudents = classroom.students.length;
    const onlineCount = classroom.students.filter((student) => onlineStudentIds.has(student.id)).length;
    const googleLinkedCount = classroom.students.filter((student) => Boolean(student.userId)).length;
    const lineLinkedCount = classroom.students.filter((student) => student.lineLink?.linked).length;
    const roomIdentity = buildClassroomRoomIdentity(classroom);

    return (
        <div
            className="mb-6 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-5">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white text-center shadow-sm">
                        <span className="text-lg font-black leading-none text-slate-900">{roomIdentity.primary}</span>
                        <span className="mt-1 max-w-12 truncate text-[9px] font-bold text-slate-400">{roomIdentity.secondary}</span>
                    </div>
                    <div>
                        <p className="text-xs font-normal uppercase tracking-[0.28px] text-[#93939f]">
                            {t("classroomHeaderLabel")}
                        </p>
                        <p className="text-xl font-medium leading-tight text-[#000000] md:text-2xl">
                            {classroom.name}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#64748b]">
                            <span className="inline-flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5" />
                                {t("studentsCount", { count: totalStudents })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" title={t("classroomStudentsOnlineLabel")} />
                                {t("classroomStudentsOnlineCount", { count: onlineCount })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Mail className="h-3.5 w-3.5" />
                                {t("classroomGoogleLinkedCount", { count: googleLinkedCount, total: totalStudents })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <MessageCircle className="h-3.5 w-3.5" />
                                {t("classroomLineLinkedCount", { count: lineLinkedCount, total: totalStudents })}
                            </span>
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    isConnected ? "bg-green-400" : "bg-red-400"
                                }`}
                                title={isConnected ? t("connected") : t("disconnected")}
                            />
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-1 sm:shrink-0">
                    <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-0.5">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className={`${CLASSROOM_SECONDARY_BUTTON_CLASS} gap-2`}
                                >
                                    <Timer className="mr-2 h-4 w-4" />
                                    {t("classroomToolsMenu")}
                                    <ChevronDown className="ml-1.5 h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2">
                                <DropdownMenuLabel>{t("classroomToolsMenu")}</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenTimer}>
                                    <Timer />
                                    {t("timer")}
                                </DropdownMenuItem>
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenRandomPicker}>
                                    <Shuffle />
                                    {t("randomPicker")}
                                </DropdownMenuItem>
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenGroupMaker}>
                                    <Users />
                                    {t("groups")}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>
            </div>

            {/* Mobile toggle */}
            <button
                type="button"
                onClick={onToggleMobileToolbar}
                className="flex min-h-10 w-full items-center justify-center gap-2 border-b border-slate-200 bg-white py-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 active:bg-slate-100 touch-manipulation lg:hidden"
                aria-expanded={mobileToolbarOpen}
            >
                {mobileToolbarOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0" />
                ) : (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                )}
                {t("toolbarMobileSummary")}
            </button>

            {/* Toolbar sections */}
            <div className={`w-full flex-wrap bg-white ${mobileToolbarOpen ? "flex" : "max-lg:hidden"}`}>
                {showStudentActions && <div className="flex flex-grow flex-col justify-center border-r border-b border-slate-200 px-5 py-4 sm:flex-grow-0">
                    <p className="mb-2.5 text-xs font-bold text-slate-500">
                        {t("toolbarSectionStudents")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className={CLASSROOM_SECONDARY_BUTTON_CLASS}
                            onClick={onOpenStudentManager}
                        >
                            <UserCog className="mr-1.5 h-4 w-4" />
                            {t("classroomManageStudents")}
                        </Button>
                        <StudentLoginsDialog
                            students={classroom.students}
                            classId={classroom.id}
                            theme={classroom.theme || ""}
                        />
                    </div>
                </div>}

            </div>
        </div>
    );
}
