"use client";

import { useState } from "react";
import { ClassroomLineAssignmentPanel } from "./classroom-line-assignment-panel";
import { fetchClassroomDashboard } from "@/lib/classroom-dashboard-actions";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

export function ClassroomLineManagerPage({
    classroom: initialClassroom,
    connectionDialogOnly = false,
    openConnectionDialogOnMount = false,
    onConnectionDialogOpenChange,
}: {
    classroom: ClassroomDashboardViewModel;
    connectionDialogOnly?: boolean;
    openConnectionDialogOnMount?: boolean;
    onConnectionDialogOpenChange?: (open: boolean) => void;
}) {
    const [classroom, setClassroom] = useState(initialClassroom);
    return (
        <ClassroomLineAssignmentPanel
            classroom={classroom}
            className="w-full"
            onRefreshBindingStatus={async () => setClassroom(await fetchClassroomDashboard(classroom.id))}
            connectionDialogOnly={connectionDialogOnly}
            openConnectionDialogOnMount={openConnectionDialogOnMount}
            onConnectionDialogOpenChange={onConnectionDialogOpenChange}
        />
    );
}
