import { auth } from "@/auth";
import { TeacherAcademicReportDashboard } from "@/components/dashboard/reports/teacher-academic-report-dashboard";
import { PageBackLink } from "@/components/ui/page-back-link";
import { formatTranslation } from "@/lib/format-translation";
import { getRequestLanguage } from "@/lib/request-language";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
    const session = await auth();
    const lang = await getRequestLanguage();
    const t = (key: string, params?: Record<string, string | number>) =>
        formatTranslation(lang, key, params);

    if (!session?.user) return <div>{t("commonUnauthorized")}</div>;
    if (!isTeacherOrAdmin(session.user.role)) redirect("/dashboard");

    return (
        <div className="mx-auto w-full max-w-6xl space-y-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-3">
                    <PageBackLink href="/dashboard" labelKey="navBackDashboard" />
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                            {t("gameReportsListTitle")}
                        </h1>
                        <p className="mt-2 text-slate-500">{t("gameReportsListSubtitle")}</p>
                    </div>
                </div>
            </div>

            <TeacherAcademicReportDashboard />
        </div>
    );
}
