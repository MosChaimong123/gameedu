"use client";

import type { CSSProperties } from "react";
import Image from "next/image";
import {
    CheckSquare,
    ChevronDown,
    ChevronUp,
    ClipboardCheck,
    MessageCircleMore,
    Settings,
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
import { AddStudentDialog } from "./add-student-dialog";
import { StudentLoginsDialog } from "./student-logins-dialog";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { getThemeAccentColor } from "@/lib/classroom-utils";

interface ClassroomDashboardToolbarProps {
    t: (key: string, params?: Record<string, string | number>) => string;
    classroom: ClassroomDashboardViewModel;
    onlineStudentIds: Set<string>;
    isConnected: boolean;
    mobileToolbarOpen: boolean;
    isSelectMultiple: boolean;
    selectedStudentIds: string[];
    onToggleMobileToolbar: () => void;
    onOpenTimer: () => void;
    onOpenRandomPicker: () => void;
    onOpenGroupMaker: () => void;
    onStudentsAdded: (students: ClassroomDashboardViewModel["students"]) => void;
    onOpenStudentManager: () => void;
    onEnterAttendanceMode: () => void;
    onToggleSelectMultiple: () => void;
    onOpenLineManager: () => void;
    onOpenSettings: () => void;
}

export function ClassroomDashboardToolbar({
    t,
    classroom,
    onlineStudentIds,
    isConnected,
    mobileToolbarOpen,
    isSelectMultiple,
    selectedStudentIds,
    onToggleMobileToolbar,
    onOpenTimer,
    onOpenRandomPicker,
    onOpenGroupMaker,
    onStudentsAdded,
    onOpenStudentManager,
    onEnterAttendanceMode,
    onToggleSelectMultiple,
    onOpenLineManager,
    onOpenSettings,
}: ClassroomDashboardToolbarProps) {
    const totalStudents = classroom.students.length;
    const onlineCount = classroom.students.filter((student) => onlineStudentIds.has(student.id)).length;
    const offlineCount = Math.max(totalStudents - onlineCount, 0);
    const toolbarAccent = getThemeAccentColor(classroom.theme);
    const toolbarChromeStyle = {
        "--toolbar-accent": toolbarAccent,
    } as CSSProperties;

    return (
        <div
            className="mb-6 flex flex-col overflow-hidden rounded-[22px] border border-[#d9d9dd] bg-white shadow-sm"
            style={toolbarChromeStyle}
        >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f2f2f2] bg-[#fafafa] px-6 py-5">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-[16px] border border-[#e5e7eb] bg-white p-2 text-2xl md:p-2.5">
                        {classroom.emoji?.startsWith("data:image") || classroom.emoji?.startsWith("http") ? (
                            <Image
                                src={classroom.emoji}
                                alt={t("classroomIconAlt")}
                                width={56}
                                height={56}
                                className="h-full w-full object-cover"
                                unoptimized
                            />
                        ) : (
                            <span>{classroom.emoji || classroom.image || "🏫"}</span>
                        )}
                    </div>
                    <div>
                        <p className="text-xs font-normal uppercase tracking-[0.28px] text-[#93939f]">
                            {t("classroomHeaderLabel")}
                        </p>
                        <p className="text-xl font-medium leading-tight text-[#000000] md:text-2xl">
                            {classroom.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#93939f]">
                            <span className="inline-flex items-center gap-1.5">
                                <Users className="h-3.5 w-3.5" />
                                {t("studentsCount", { count: totalStudents })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" title={t("classroomStudentsOnlineLabel")} />
                                {t("classroomStudentsOnlineCount", { count: onlineCount })}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full bg-slate-300" title={t("classroomStudentsOfflineLabel")} />
                                {t("classroomStudentsOfflineCount", { count: offlineCount })}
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

                <div className="rounded-2xl border border-[#e5e7eb] bg-white p-1 sm:shrink-0 sm:rounded-full">
                    <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-0.5">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-11 min-h-[44px] rounded-full px-3 text-sm font-medium text-[#212121] shadow-none hover:text-[color:var(--toolbar-accent)]"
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
                                    {t("random")}
                                </DropdownMenuItem>
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenGroupMaker}>
                                    <Users />
                                    {t("groups")}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-11 min-h-[44px] rounded-full px-3 text-sm font-medium text-[#212121] shadow-none hover:text-[color:var(--toolbar-accent)]"
                                >
                                    <Settings className="mr-2 h-4 w-4" />
                                    {t("classroomManageMenu")}
                                    <ChevronDown className="ml-1.5 h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-60 rounded-2xl p-2">
                                <DropdownMenuLabel>{t("classroomManageMenu")}</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenLineManager}>
                                    <MessageCircleMore />
                                    {t("classroomManageLine")}
                                </DropdownMenuItem>
                                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={onOpenSettings}>
                                    <Settings />
                                    {t("openSettings")}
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
                className="flex w-full items-center justify-center gap-2 border-b border-[#f2f2f2] bg-white py-3 text-sm font-medium text-[#93939f] transition-colors hover:text-[color:var(--toolbar-accent)] active:bg-[#fafafa] touch-manipulation lg:hidden"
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
                <div className="flex flex-grow flex-col justify-center border-r border-b border-[#f2f2f2] px-5 py-4 sm:flex-grow-0">
                    <p className="mb-2.5 text-xs font-normal uppercase tracking-[0.28px] text-[#93939f]">
                        {t("toolbarSectionStudents")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="touch-manipulation [&_button]:min-h-[44px] lg:[&_button]:min-h-0">
                            <AddStudentDialog
                                classId={classroom.id}
                                theme={classroom.theme || ""}
                                onStudentAdded={(students) =>
                                    onStudentsAdded(students as never)
                                }
                            />
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 min-h-[44px] rounded-full border-[#d9d9dd] bg-white px-3 text-sm font-medium leading-snug text-[#212121] shadow-none hover:border-[color:var(--toolbar-accent)] hover:text-[color:var(--toolbar-accent)] touch-manipulation lg:h-8 lg:min-h-0"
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
                </div>

                <div className="flex flex-grow flex-col justify-center border-b border-[#f2f2f2] px-5 py-4 sm:flex-grow-0">
                    <p className="mb-2.5 text-xs font-normal uppercase tracking-[0.28px] text-[#93939f]">
                        {t("toolbarSectionActions")}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 min-h-[44px] rounded-full border-[#d9d9dd] bg-white px-3 text-sm font-medium leading-snug text-[#212121] shadow-none hover:border-[color:var(--toolbar-accent)] hover:text-[color:var(--toolbar-accent)] touch-manipulation lg:h-8 lg:min-h-0"
                            onClick={onEnterAttendanceMode}
                        >
                            <ClipboardCheck className="mr-1.5 h-4 w-4" />
                            {t("takeAttendance")}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className={`h-9 min-h-[44px] rounded-full px-3 text-sm font-medium leading-snug shadow-none touch-manipulation lg:h-8 lg:min-h-0 ${
                                isSelectMultiple
                                    ? "border-[color:var(--toolbar-accent)] bg-[color:var(--toolbar-accent)] text-white hover:opacity-85"
                                    : "border-[#d9d9dd] bg-white text-[#212121] hover:border-[color:var(--toolbar-accent)] hover:text-[color:var(--toolbar-accent)]"
                            }`}
                            onClick={onToggleSelectMultiple}
                        >
                            <CheckSquare className="mr-1.5 h-4 w-4" />
                            {t("selectMultipleStudents")}
                            {isSelectMultiple ? ` (${selectedStudentIds.length})` : ""}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
