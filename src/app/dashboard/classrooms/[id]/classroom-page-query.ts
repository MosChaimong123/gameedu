const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

export type ClassroomPageQuery = {
    defaultTab: "overview" | "students" | "work" | "line-work" | "attendance" | "results" | "board";
    workSection: "assignments" | "review" | "lessons" | "courses";
    attendanceSection: "take" | "history" | "behavior";
    classFocus: "assignments" | null;
    highlightAssignmentId: string | null;
    studentLookup: string | null;
    manageStudentId: string | null;
    rewardGamePin: string | null;
};

export function normalizeClassroomPageQuery(searchParams?: {
    tab?: string;
    work?: string;
    attendance?: string;
    focus?: string;
    highlightAssignmentId?: string;
    studentLookup?: string;
    manageStudentId?: string;
    rewardGamePin?: string;
}): ClassroomPageQuery {
    const focusParam = searchParams?.focus;
    const classFocus = focusParam === "assignments" ? "assignments" : null;
    const rawHighlight = searchParams?.highlightAssignmentId?.trim();
    const highlightAssignmentId =
        rawHighlight && OBJECT_ID_RE.test(rawHighlight) ? rawHighlight : null;
    const rawStudentLookup = searchParams?.studentLookup?.trim();
    const studentLookup = rawStudentLookup ? rawStudentLookup.slice(0, 80) : null;
    const rawManageStudentId = searchParams?.manageStudentId?.trim();
    const manageStudentId = rawManageStudentId && OBJECT_ID_RE.test(rawManageStudentId) ? rawManageStudentId : null;
    const rawRewardGamePin = searchParams?.rewardGamePin?.trim();
    const rewardGamePin = rawRewardGamePin ? rawRewardGamePin.slice(0, 32) : null;

    const requestedWorkSection = searchParams?.work;
    let workSection: ClassroomPageQuery["workSection"] =
        requestedWorkSection === "review" || requestedWorkSection === "lessons" || requestedWorkSection === "courses"
            ? requestedWorkSection
            : "assignments";
    const attendanceSection: ClassroomPageQuery["attendanceSection"] =
        searchParams?.attendance === "history" || searchParams?.attendance === "behavior"
            ? searchParams.attendance
            : "take";

    const tabParam = searchParams?.tab;
    let defaultTab: ClassroomPageQuery["defaultTab"] = "overview";
    if (tabParam === "students" || tabParam === "classroom") defaultTab = "students";
    if (tabParam === "work") defaultTab = "work";
    if (tabParam === "line-work") defaultTab = "line-work";
    if (tabParam === "attendance") defaultTab = "attendance";
    if (tabParam === "results" || tabParam === "analytics") defaultTab = "results";
    if (tabParam === "board") defaultTab = "board";
    if (tabParam === "lessons" || tabParam === "courses") {
        defaultTab = "work";
        workSection = tabParam;
    }

    // Specific deep-link intent wins over a generic tab so report and roster links
    // continue to open the relevant workspace.
    if (studentLookup || manageStudentId || rewardGamePin) {
        defaultTab = "students";
    }
    if (classFocus === "assignments" || highlightAssignmentId) {
        defaultTab = "work";
        workSection = "assignments";
    }

    return {
        defaultTab,
        workSection,
        attendanceSection,
        classFocus,
        highlightAssignmentId,
        studentLookup,
        manageStudentId,
        rewardGamePin,
    };
}
