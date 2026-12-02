"use client"

import Link from "next/link"
import { ArrowRight, BookOpen, ClipboardCheck, FilePlus2, Users, ChartNoAxesColumnIncreasing, GraduationCap, Clock3, Newspaper, CircleAlert } from "lucide-react"
import { useLanguage } from "@/components/providers/language-provider"
import { DashboardKpiRow } from "@/components/dashboard/dashboard-kpi-row"
import { DashboardContinueWorking } from "@/components/dashboard/dashboard-continue-working"
import { QuickActions } from "@/components/dashboard/quick-actions"
import type { LucideIcon } from "lucide-react"
import type { TeacherDashboardSummary } from "@/lib/services/teacher/get-teacher-dashboard-summary"
import type { TeacherOverviewPayload } from "@/lib/services/teacher/get-teacher-overview"

type NewsItem = { id: string; title: string; body: string; publishedAt: string }

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan focus-visible:ring-offset-2"

export function DashboardContent({
    role,
    displayName,
    summary,
    overview,
    news,
}: {
    role: string
    displayName: string | null
    summary: TeacherDashboardSummary | null
    overview: TeacherOverviewPayload | null
    news: NewsItem[]
}) {
    const { t, language } = useLanguage()
    const isStudent = role === "STUDENT"
    const locale = language === "th" ? "th-TH" : "en-US"

    if (isStudent) {
        return <div className="mx-auto w-full max-w-[1600px]"><QuickActions role={role} /></div>
    }

    const pending = overview?.totals.missingSubmissionSlots ?? 0
    const missingAttendance = overview?.totals.classroomsMissingAttendanceToday ?? 0
    const assignmentsNeedingAttention = overview?.recentAssignments.filter((item) => item.missingSubmissions > 0).slice(0, 4) ?? []
    const overviewTime = overview ? Date.parse(overview.generatedAt) : 0

    return (
        <div className="mx-auto w-full min-w-0 max-w-[1440px] space-y-6">
            <header className="flex flex-col gap-4 rounded-2xl border border-brand-lavender/40 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-500">{t("teacherDashboardEyebrow")}</p>
                    <h1 className="mt-1 text-2xl font-black tracking-tight text-brand-navy sm:text-3xl">{t("teacherDashboardGreeting").replace("{name}", displayName?.trim() || t("teacherDashboardFallbackName"))}</h1>
                    <p className="mt-1 text-sm text-slate-600">{t("teacherDashboardSubtitle")}</p>
                </div>
                <Link href="/dashboard/create-set" className={`${focus} inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-pink px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-pink-700`}>
                    <FilePlus2 className="size-4" aria-hidden="true" />{t("teacherDashboardPrimaryAction")}
                </Link>
            </header>

            <DashboardKpiRow summary={summary} overview={overview} />

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
                <section className={`${panel} min-w-0 lg:col-span-3`} aria-labelledby="dashboard-followup-heading">
                    <div className="mb-4 flex items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-pink/10 text-brand-pink"><ClipboardCheck className="size-5" aria-hidden="true" /></span>
                        <div><h2 id="dashboard-followup-heading" className="text-lg font-black text-brand-navy">{t("teacherDashboardFollowUp")}</h2><p className="text-sm text-slate-500">{t("teacherDashboardFollowUpHint")}</p></div>
                    </div>
                    {!overview ? <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t("teacherDashboardDataUnavailable")}</p> : overview.classrooms.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{t("teacherCommandNoClassrooms")}</p> : (
                        <ul className="divide-y divide-slate-100">
                            {overview.classrooms.filter((item) => item.missingAttendanceToday || item.missingSubmissionSlots > 0).slice(0, 5).map((item) => (
                                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                                    <Link href={`/dashboard/classrooms/${item.id}`} className={`${focus} group flex min-h-12 items-center gap-3 rounded-lg px-2 py-1 hover:bg-brand-surface`}>
                                        <CircleAlert className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
                                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{item.name}</span><span className="block text-xs text-slate-500">{[
                                            item.missingAttendanceToday ? t("teacherDashboardAttendanceNeeded") : "",
                                            item.missingSubmissionSlots > 0 ? t("teacherDashboardMissingWork").replace("{count}", item.missingSubmissionSlots.toLocaleString(locale)) : "",
                                        ].filter(Boolean).join(" · ")}</span></span>
                                        <ArrowRight className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                    </Link>
                                </li>
                            ))}
                            {pending === 0 && missingAttendance === 0 ? <li className="rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">{t("teacherDashboardAllCaughtUp")}</li> : null}
                        </ul>
                    )}
                    {assignmentsNeedingAttention.length > 0 ? <div className="mt-5 border-t border-slate-100 pt-4"><h3 className="mb-2 text-sm font-bold text-brand-navy">{t("teacherDashboardAssignmentsFollowUp")}</h3><ul className="divide-y divide-slate-100">{assignmentsNeedingAttention.map((item) => {
                        const dueTime = item.deadline ? Date.parse(item.deadline) : null
                        const dueLabel = dueTime === null ? "" : dueTime < overviewTime ? t("assignmentCommandBadgeOverdue") : dueTime <= overviewTime + 3 * 24 * 60 * 60 * 1000 ? t("assignmentCommandBadgeDueSoon") : t("teacherCommandDue")
                        return <li key={item.id}><Link href={`/dashboard/classrooms/${item.classId}`} className={`${focus} group flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 hover:bg-brand-surface`}><ClipboardCheck className="size-5 shrink-0 text-amber-600" aria-hidden="true" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{item.name}</span><span className="block truncate text-xs text-slate-500">{item.classroomName}{dueTime !== null ? ` · ${dueLabel} ${new Date(item.deadline!).toLocaleDateString(locale, { dateStyle: "medium" })}` : ""} · {t("teacherCommandMissingSlotsBadge").replace("{count}", item.missingSubmissions.toLocaleString(locale))}</span></span><ArrowRight className="size-4 text-slate-400" aria-hidden="true" /></Link></li>
                    })}</ul></div> : null}
                </section>

                <section className={`${panel} min-w-0 lg:col-span-2`} aria-labelledby="dashboard-continue-heading">
                    <div className="mb-4 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-brand-cyan/15 text-brand-navy"><Clock3 className="size-5" aria-hidden="true" /></span><h2 id="dashboard-continue-heading" className="text-lg font-black text-brand-navy">{t("continueWorkingTitle")}</h2></div>
                    <DashboardContinueWorking items={summary?.pendingItems ?? []} />
                </section>
            </div>

            <section className={panel} aria-labelledby="dashboard-shortcuts-heading">
                <h2 id="dashboard-shortcuts-heading" className="mb-4 text-lg font-black text-brand-navy">{t("teacherDashboardShortcuts")}</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Shortcut href="/dashboard/my-sets" icon={BookOpen} title={t("kpiQuestionSets")} description={t("manageSetsDesc")} />
                    <Shortcut href="/dashboard/classrooms" icon={Users} title={t("teacherDashboardClassesShortcut")} description={t("manageStudents")} />
                    <Shortcut href="/dashboard/lessons" icon={GraduationCap} title={t("lessons")} description={t("lessonsDesc")} />
                    <Shortcut href="/dashboard/reports" icon={ChartNoAxesColumnIncreasing} title={t("viewReports")} description={t("checkProgress")} />
                </div>
            </section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
                <section className={`${panel} min-w-0 lg:col-span-3`} aria-labelledby="dashboard-classes-heading">
                    <div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-brand-cyan/15 text-brand-navy"><Users className="size-5" aria-hidden="true" /></span><h2 id="dashboard-classes-heading" className="text-lg font-black text-brand-navy">{t("teacherDashboardRecentClasses")}</h2></div><Link href="/dashboard/classrooms" className={`${focus} inline-flex items-center gap-1 text-sm font-bold text-brand-navy hover:text-brand-pink`}>{t("teacherDashboardSeeAll")}<ArrowRight className="size-4" aria-hidden="true" /></Link></div>
                    {!overview?.classrooms.length ? <p className="text-sm text-slate-500">{t("teacherCommandNoClassrooms")}</p> : <ul className="divide-y divide-slate-100">{overview.classrooms.slice(0, 4).map((item) => <li key={item.id}><Link href={`/dashboard/classrooms/${item.id}`} className={`${focus} flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 hover:bg-brand-surface`}><span className="flex size-9 items-center justify-center rounded-lg bg-brand-surface text-brand-navy"><Users className="size-4" aria-hidden="true" /></span><span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{item.name}</span><span className="shrink-0 text-xs text-slate-500">{t("teacherDashboardStudentCount").replace("{count}", item.studentCount.toLocaleString(locale))}</span><ArrowRight className="size-4 text-slate-400" aria-hidden="true" /></Link></li>)}</ul>}
                </section>
                <section className={`${panel} min-w-0 lg:col-span-2`} aria-labelledby="dashboard-news-heading">
                    <div className="mb-4 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-brand-pink/10 text-brand-pink"><Newspaper className="size-5" aria-hidden="true" /></span><h2 id="dashboard-news-heading" className="text-lg font-black text-brand-navy">{t("newsAndUpdates")}</h2></div>
                    {news.length === 0 ? <p className="text-sm text-slate-500">{t("topInsightsEmptyNews")}</p> : <ul className="divide-y divide-slate-100">{news.slice(0, 3).map((item) => <li key={item.id} className="py-3 first:pt-0"><h3 className="line-clamp-2 text-sm font-bold text-slate-800">{item.title}</h3>{item.body ? <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.body}</p> : null}<time className="mt-1 block text-xs text-slate-400" dateTime={item.publishedAt}>{new Date(item.publishedAt).toLocaleDateString(locale, { dateStyle: "medium" })}</time></li>)}</ul>}
                </section>
            </div>
        </div>
    )
}
function Shortcut({ href, icon: Icon, title, description }: { href: string; icon: LucideIcon; title: string; description: string }) {
    return <Link href={href} className={`${focus} group flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:border-brand-pink/50 hover:bg-brand-surface`}><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-pink/10 text-brand-pink"><Icon className="size-5" aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-brand-navy">{title}</span><span className="block truncate text-xs text-slate-500">{description}</span></span><ArrowRight className="size-4 shrink-0 text-slate-400 group-hover:text-brand-pink" aria-hidden="true" /></Link>
}
