"use client";

import { useCallback, useMemo, useState } from "react";
import { cycleAttendanceStatus, normalizeAttendanceStatus } from "@/lib/attendance-status";
import { saveClassroomAttendance } from "@/lib/classroom-dashboard-actions";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import type { DashboardToastFn, DashboardTranslateFn } from "./classroom-dashboard.types";

function resolveDashboardErrorMessage(
    raw: string | null | undefined,
    t: DashboardTranslateFn,
    fallbackKey: string
) {
    const normalized = (raw ?? "").trim();
    if (!normalized) return t(fallbackKey);
    if (normalized.startsWith("apiError_")) {
        const localized = t(normalized);
        if (localized !== normalized) return localized;
    }
    const direct = t(normalized);
    if (direct !== normalized) return direct;
    return normalized;
}

type UseClassroomAttendanceFlowArgs = {
    classroomId: string;
    students: ClassroomDashboardViewModel["students"];
    setClassroom: React.Dispatch<React.SetStateAction<ClassroomDashboardViewModel>>;
    toast: DashboardToastFn;
    t: DashboardTranslateFn;
    initialActive?: boolean;
};

export function useClassroomAttendanceFlow({
    classroomId,
    students,
    setClassroom,
    toast,
    t,
    initialActive = false,
}: UseClassroomAttendanceFlowArgs) {
    const [attendanceSnapshot, setAttendanceSnapshot] =
        useState<ClassroomDashboardViewModel["students"] | null>(initialActive ? students : null);
    const [isAttendanceMode, setIsAttendanceMode] = useState(initialActive);

    const enterAttendanceMode = useCallback(() => {
        setAttendanceSnapshot(students);
        setIsAttendanceMode(true);
    }, [students]);

    const cycleStudentAttendance = (studentId: string) => {
        if (!attendanceSnapshot) {
            setAttendanceSnapshot(students);
        }

        setClassroom((prev) => ({
            ...prev,
            students: prev.students.map((student) => {
                if (student.id !== studentId) return student;
                return {
                    ...student,
                    attendance: cycleAttendanceStatus(student.attendance),
                };
            }),
        }));
    };

    const restoreAttendanceSnapshot = useCallback(() => {
        if (!attendanceSnapshot) return;

        setClassroom((prev) => ({
            ...prev,
            students: attendanceSnapshot ?? prev.students,
        }));
        setAttendanceSnapshot(null);
    }, [attendanceSnapshot, setClassroom]);

    const exitAttendanceMode = useCallback(() => {
        restoreAttendanceSnapshot();
        setIsAttendanceMode(false);
    }, [restoreAttendanceSnapshot]);

    const discardAttendanceChanges = useCallback(() => {
        if (!attendanceSnapshot) return;
        setClassroom((prev) => ({ ...prev, students: attendanceSnapshot }));
        setIsAttendanceMode(true);
    }, [attendanceSnapshot, setClassroom]);

    const restartAttendanceMode = useCallback(() => {
        setAttendanceSnapshot(students);
        setIsAttendanceMode(true);
    }, [students]);

    const hasChanges = useMemo(() => {
        if (!isAttendanceMode || !attendanceSnapshot) return false;
        const snap = attendanceSnapshot;
        return students.some((s) => {
            const orig = snap.find((x) => x.id === s.id);
            return (
                !orig ||
                normalizeAttendanceStatus(s.attendance) !== normalizeAttendanceStatus(orig.attendance)
            );
        });
    }, [attendanceSnapshot, students, isAttendanceMode]);

    const saveAttendance = async () => {
        const updates = students.map((student) => ({
            studentId: student.id,
            status: normalizeAttendanceStatus(student.attendance),
        }));

        try {
            await saveClassroomAttendance({
                classroomId,
                updates,
            });
            toast({
                title: t("toastAttendanceSaveSuccessTitle"),
                description: t("toastAttendanceSaveSuccessDesc"),
            });
            setAttendanceSnapshot(null);
            return true;
        } catch (error) {
            toast({
                title: t("toastAttendanceSaveFailTitle"),
                description: resolveDashboardErrorMessage(
                    error instanceof Error ? error.message : null,
                    t,
                    "toastAttendanceSaveFailDesc"
                ),
                variant: "destructive",
            });
            return false;
        }
    };

    return {
        isAttendanceMode,
        setIsAttendanceMode,
        hasChanges,
        enterAttendanceMode,
        cycleStudentAttendance,
        restoreAttendanceSnapshot,
        exitAttendanceMode,
        discardAttendanceChanges,
        restartAttendanceMode,
        saveAttendance,
    };
}
