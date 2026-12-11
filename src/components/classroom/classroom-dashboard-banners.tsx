"use client";

import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";
import { getThemeBgStyle, getThemeHorizontalBgClass } from "@/lib/classroom-utils";
import { CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Users } from "lucide-react";
import type { SavedGroupSummary } from "./toolkit/group-maker";
import { CLASSROOM_ATTENDANCE_BANNER_CLASS } from "./classroom-ui";

type AttendanceBannerProps = {
    theme: string;
    hasChanges: boolean;
    hasSavedRecord: boolean;
    loading: boolean;
    onCancel: () => void;
    onSave: () => void;
    selectedDate: string;
    loadingDate: boolean;
    onDateChange: (date: string) => void;
};

export function ClassroomAttendanceBanner({
    theme,
    hasChanges,
    hasSavedRecord,
    loading,
    onCancel,
    onSave,
    selectedDate,
    loadingDate,
    onDateChange,
}: AttendanceBannerProps) {
    const { t, language } = useLanguage();

    return (
        <div
            className={cn(
                "mb-6 flex flex-col gap-4 rounded-xl p-4 text-white shadow-md animate-in slide-in-from-top-2 lg:flex-row lg:items-center lg:justify-between",
                CLASSROOM_ATTENDANCE_BANNER_CLASS
            )}
        >
            <div className="flex items-center gap-4">
                <div className="rounded-lg bg-white/18 p-2 ring-1 ring-white/20 backdrop-blur-sm">
                    <Users className="w-6 h-6" />
                </div>
                <div>
                    <h2 className="text-lg font-bold italic tracking-tight uppercase text-white">
                        {t("attendanceMode")}
                    </h2>
                    <p className="text-xs font-medium text-white/85">
                        {t("attendanceDesc")}
                    </p>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="ghost" size="icon" className="border border-white/15 bg-white/10 text-white hover:bg-white/20" disabled={loadingDate} aria-label={t("classroomAttendancePreviousDay")} onClick={() => {
                    const date = new Date(`${selectedDate}T00:00:00.000Z`);
                    date.setUTCDate(date.getUTCDate() - 1);
                    onDateChange(date.toISOString().slice(0, 10));
                }}><ChevronLeft className="h-4 w-4" /></Button>
                <label className="relative flex min-h-9 items-center gap-2 rounded-lg border border-white/20 bg-white/95 px-3 text-sm font-bold text-slate-900">
                    <CalendarDays className="h-4 w-4" />
                    <span className="sr-only">{t("classroomAttendanceDateLabel")}</span>
                    <input type="date" value={selectedDate} disabled={loadingDate} onChange={(event) => onDateChange(event.target.value)} className="bg-transparent outline-none" />
                </label>
                <Button type="button" variant="ghost" size="icon" className="border border-white/15 bg-white/10 text-white hover:bg-white/20" disabled={loadingDate} aria-label={t("classroomAttendanceNextDay")} onClick={() => {
                    const date = new Date(`${selectedDate}T00:00:00.000Z`);
                    date.setUTCDate(date.getUTCDate() + 1);
                    onDateChange(date.toISOString().slice(0, 10));
                }}><ChevronRight className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" className="border border-white/15 bg-white/10 text-white hover:bg-white/20" disabled={loadingDate} onClick={() => onDateChange(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()))}>{t("classroomAttendanceTodayAction")}</Button>
                <div role="status" className="rounded-full border border-white/15 bg-black/10 px-3 py-1 text-xs font-bold text-white/95">
                    {!hasSavedRecord ? (language === "th" ? "ยังไม่บันทึก" : "Not saved yet") : hasChanges ? t("unsavedChanges") : t("ready")}
                </div>
                <Button
                    variant="ghost"
                    size="sm"
                    className="border border-white/15 bg-white/10 text-white hover:bg-white/20"
                    onClick={onCancel}
                >
                    {t("cancel")}
                </Button>
                <Button
                    size="sm"
                    className="border-0 bg-white/95 px-6 font-black text-slate-900 shadow-lg shadow-slate-950/15 hover:bg-white"
                    onClick={onSave}
                    disabled={loading || loadingDate}
                >
                    {t("classroomAttendanceSaveForDate", { date: new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${selectedDate}T00:00:00.000Z`)) })}
                </Button>
            </div>
        </div>
    );
}

type SelectionBannerProps = {
    theme: string;
    selectedStudentIds: string[];
    savedGroups: SavedGroupSummary[];
    groupFilter: string;
    loading: boolean;
    visibleStudentIds: string[];
    onSelectAll: () => void;
    onClearSelection: () => void;
    onGroupFilterChange: (value: string) => void;
    onCancel: () => void;
    onOpenFeedback: () => void;
};

export function ClassroomSelectionBanner({
    theme,
    selectedStudentIds,
    savedGroups,
    groupFilter,
    loading,
    visibleStudentIds,
    onSelectAll,
    onClearSelection,
    onGroupFilterChange,
    onCancel,
    onOpenFeedback,
}: SelectionBannerProps) {
    const { t } = useLanguage();
    void visibleStudentIds;

    return (
        <div
            className={cn(
                "mb-6 rounded-xl text-white shadow-md animate-in slide-in-from-top-2",
                getThemeHorizontalBgClass(theme)
            )}
            style={getThemeBgStyle(theme)}
        >
            <div className="flex items-center justify-between p-4 flex-wrap gap-3">
                <div className="flex items-center gap-4">
                    <div className="shrink-0 rounded-lg bg-white/18 p-2 shadow-lg ring-1 ring-white/20 backdrop-blur-sm">
                        <CheckSquare className="w-6 h-6" />
                    </div>
                    <div>
                        <h2 className="text-lg font-black italic tracking-tight uppercase text-white">
                            {t("selectionMode")}
                        </h2>
                        <p className="text-xs font-medium text-white/85">
                            {t("selectedCount", { count: selectedStudentIds.length })}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 bg-white/10 px-3 text-xs font-black text-white hover:bg-white/20"
                        onClick={onSelectAll}
                    >
                        {t("selectAllStudents")}
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 border border-white/10 bg-black/10 px-3 text-xs font-bold text-white/90 hover:bg-black/15"
                        onClick={onClearSelection}
                    >
                        {t("clearSelection")}
                    </Button>

                    {savedGroups.length > 0 && (
                        <select
                            value={groupFilter}
                            onChange={(event) => onGroupFilterChange(event.target.value)}
                            className="rounded-lg border border-white/20 bg-white/10 px-2 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-1 focus:ring-white/40"
                        >
                            <option value="all" className="text-slate-800">{t("filterAllStudents")}</option>
                            {savedGroups.map((group) => (
                                <option key={group.id} value={group.id} className="text-slate-800">
                                    {group.name}
                                </option>
                            ))}
                        </select>
                    )}

                    <div className="h-6 w-px bg-white/20" />

                    <Button
                        variant="ghost"
                        size="sm"
                        className="border border-white/10 bg-black/10 text-white/90 hover:bg-black/15"
                        onClick={onCancel}
                    >
                        {t("cancel")}
                    </Button>
                    <Button
                        size="sm"
                        className="border-0 bg-white/95 px-6 font-black text-slate-900 shadow-lg shadow-slate-950/15 hover:bg-white disabled:bg-white/60"
                        onClick={onOpenFeedback}
                        disabled={loading || selectedStudentIds.length === 0}
                    >
                        {t("giveFeedback")}
                    </Button>
                </div>
            </div>
        </div>
    );
}
