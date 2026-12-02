import { auth } from "@/auth"
import { DashboardContent } from "@/components/dashboard/dashboard-content"
import { getOptionalDbModel } from "@/lib/db"
import { resolvePlanIdForQuota } from "@/lib/plan/plan-access"
import { isTeacherOrAdmin } from "@/lib/role-guards"
import { getTeacherDashboardSummary } from "@/lib/services/teacher/get-teacher-dashboard-summary"
import { getTeacherOverview } from "@/lib/services/teacher/get-teacher-overview"

type TeacherNewsRow = {
    id: string
    title: string
    body: string
    publishedAt: Date
}

export default async function DashboardPage() {
    const session = await auth()
    const role = session?.user?.role ?? "STUDENT"
    const userId = session?.user?.id
    const plan = resolvePlanIdForQuota(session?.user?.plan, session?.user?.planStatus, session?.user?.planExpiry)
    const teacherNewsItem = getOptionalDbModel<{
        findMany: (args: unknown) => Promise<TeacherNewsRow[]>
    }>("teacherNewsItem")
    const canLoadTeacherData = Boolean(userId && isTeacherOrAdmin(role))

    const [summary, overview, newsRows] = await Promise.all([
        canLoadTeacherData ? getTeacherDashboardSummary(userId) : Promise.resolve(null),
        canLoadTeacherData ? getTeacherOverview(userId!).catch(() => null) : Promise.resolve(null),
        teacherNewsItem?.findMany({
            where: { isActive: true, audiencePlans: { has: plan } },
            orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
            take: 3,
        }).catch(() => []) ?? Promise.resolve([]),
    ])

    return (
        <DashboardContent
            role={role}
            displayName={session?.user?.name ?? null}
            summary={summary}
            overview={overview}
            news={newsRows.map((row) => ({ ...row, publishedAt: row.publishedAt.toISOString() }))}
        />
    )
}
