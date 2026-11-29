"use client";

import { ClassroomTable } from "./classroom-table";
import type { AssignmentWithChecklist } from "./classroom-table";
import type {
    ClassroomDashboardViewModel,
} from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

interface ClassroomDashboardContentProps {
    classroom: ClassroomDashboardViewModel;
    isAttendanceMode: boolean;
    isSelectMultiple: boolean;
    groupFilter: string;
    visibleStudentIds: string[];
    selectedStudentIds: string[];
    highlightAssignmentId?: string | null;
    onStudentClick: (student: ClassroomDashboardViewModel["students"][number]) => void;
    onHistoryStudent: (studentId: string) => void;
}

export function ClassroomDashboardContent({
    classroom,
    isAttendanceMode,
    isSelectMultiple,
    groupFilter,
    visibleStudentIds,
    selectedStudentIds,
    highlightAssignmentId,
    onStudentClick,
    onHistoryStudent,
}: ClassroomDashboardContentProps) {
    return (
        <div className="min-h-0 w-full flex-1 animate-in slide-in-from-bottom-2">
            <ClassroomTable
                classId={classroom.id}
                students={classroom.students.filter(
                    (student) =>
                        !isSelectMultiple ||
                        groupFilter === "all" ||
                        visibleStudentIds.includes(student.id)
                ) as never}
                assignments={classroom.assignments as AssignmentWithChecklist[]}
                isAttendanceMode={isAttendanceMode}
                isSelectMultiple={isSelectMultiple}
                selectedStudentIds={selectedStudentIds}
                onStudentClick={(student) => onStudentClick(student as never)}
                onHistoryStudent={onHistoryStudent}
                highlightAssignmentId={highlightAssignmentId}
            />
        </div>
    );
}
