"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeAttendanceStatus, type AttendanceStatus } from "@/lib/attendance-status";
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
    initialDate?: string;
};

function bangkokToday() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}

export function useClassroomAttendanceFlow({
    classroomId,
    students,
    setClassroom,
    toast,
    t,
    initialActive = false,
    initialDate,
}: UseClassroomAttendanceFlowArgs) {
    const [attendanceSnapshot, setAttendanceSnapshot] =
        useState<ClassroomDashboardViewModel["students"] | null>(initialActive ? students : null);
    const [isAttendanceMode, setIsAttendanceMode] = useState(initialActive);
    const [selectedDate, setSelectedDate] = useState(initialDate || bangkokToday());
    const [loadingDate, setLoadingDate] = useState(false);
    const [hasSavedRecord, setHasSavedRecord] = useState(true);
    const initialDateLoaded = useRef(false);

    const enterAttendanceMode = useCallback(() => {
        setAttendanceSnapshot(students);
        setIsAttendanceMode(true);
    }, [students]);

    const setStudentAttendance = (studentId: string, status: AttendanceStatus) => {
        if (!attendanceSnapshot) {
            setAttendanceSnapshot(students);
        }

        setClassroom((prev) => ({
            ...prev,
            students: prev.students.map((student) => {
                if (student.id !== studentId) return student;
                return {
                    ...student,
                    attendance: status,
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

    const changeAttendanceDate = useCallback(async (date: string) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
        if (hasChanges && !window.confirm(t("classroomAttendanceChangeDateConfirm"))) return false;
        setLoadingDate(true);
        try {
            const response = await fetch(`/api/classrooms/${classroomId}/attendance?date=${encodeURIComponent(date)}`, { cache: "no-store" });
            if (!response.ok) throw new Error("attendance_date_load_failed");
            const body = await response.json() as { records: { studentId: string; status: string }[] };
            const statuses = new Map(body.records.map((record) => [record.studentId, record.status]));
            const nextStudents = students.map((student) => ({
                ...student,
                attendance: statuses.get(student.id) ?? "PRESENT",
            }));
            setClassroom((current) => ({ ...current, students: nextStudents }));
            setAttendanceSnapshot(nextStudents);
            setHasSavedRecord(body.records.length > 0);
            setSelectedDate(date);
            setIsAttendanceMode(true);
            return true;
        } catch {
            toast({
                title: t("toastAttendanceLoadDateFailTitle"),
                description: t("toastAttendanceLoadDateFailDesc"),
                variant: "destructive",
            });
            return false;
        } finally {
            setLoadingDate(false);
        }
    }, [classroomId, hasChanges, setClassroom, students, t, toast]);

    useEffect(() => {
        if (!initialActive || initialDateLoaded.current) return;
        initialDateLoaded.current = true;
        void changeAttendanceDate(initialDate || selectedDate);
    }, [changeAttendanceDate, initialActive, initialDate, selectedDate]);

    const saveAttendance = async () => {
        const updates = students.map((student) => ({
            studentId: student.id,
            status: normalizeAttendanceStatus(student.attendance),
        }));

        try {
            await saveClassroomAttendance({
                classroomId,
                date: selectedDate,
                updates,
            });
            toast({
                title: t("toastAttendanceSaveSuccessTitle"),
                description: t("toastAttendanceSaveSuccessDesc"),
            });
            setAttendanceSnapshot(students);
            setHasSavedRecord(true);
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
        hasSavedRecord,
        selectedDate,
        loadingDate,
        changeAttendanceDate,
        enterAttendanceMode,
        setStudentAttendance,
        restoreAttendanceSnapshot,
        exitAttendanceMode,
        discardAttendanceChanges,
        restartAttendanceMode,
        saveAttendance,
    };
}
