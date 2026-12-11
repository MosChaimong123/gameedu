"use client";

import { useMemo, useState, type ReactNode } from "react";
import { MoreHorizontal, Search, Unlink, UsersRound } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";
import { CLASSROOM_PANEL_CLASS, CLASSROOM_SECONDARY_BUTTON_CLASS, CLASSROOM_TABLE_HEADER_CLASS } from "./classroom-ui";

type Student = ClassroomDashboardViewModel["students"][number];
type StatusFilter = "all" | "linked" | "unlinked" | "line-linked" | "line-unlinked";

interface ClassroomStudentRosterProps {
    students: Student[];
    onlineStudentIds: Set<string>;
    isSelectMultiple: boolean;
    selectedStudentIds: string[];
    onManageRoster?: () => void;
    onUnlinkStudent?: (studentId: string) => void;
    toolbarActions?: ReactNode;
}

export function ClassroomStudentRoster({
    students,
    onlineStudentIds,
    isSelectMultiple,
    selectedStudentIds,
    onManageRoster,
    onUnlinkStudent,
    toolbarActions,
}: ClassroomStudentRosterProps) {
    const { t, language } = useLanguage();
    const googleStatus = (linked: boolean) => linked
        ? (language === "th" ? "เข้าได้แล้ว" : "Access ready")
        : (language === "th" ? "ยังไม่เชื่อม" : "Not linked");
    const lineStatus = (linked: boolean) => linked
        ? (language === "th" ? "เชื่อมแล้ว" : "Linked")
        : (language === "th" ? "ยังไม่เชื่อม" : "Not linked");
    const googleIdentity = (student: Student) => student.userId
        ? [student.user?.name, student.user?.email].filter(Boolean).join(" · ") || (language === "th" ? "เชื่อมบัญชีแล้ว" : "Account linked")
        : null;
    const lineIdentity = (student: Student) => student.lineLink?.linked
        ? student.lineLink.displayName || (language === "th" ? "เชื่อมแล้ว · ไม่พบชื่อ LINE" : "Linked · LINE name unavailable")
        : null;
    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

    const visibleStudents = useMemo(() => {
        const normalizedQuery = query.trim().toLocaleLowerCase();
        return [...students]
            .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
            .filter((student) => {
                const matchesQuery =
                    !normalizedQuery ||
                    [student.name, student.nickname, String(student.order + 1)]
                        .filter((value): value is string => Boolean(value))
                        .some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
                if (!matchesQuery) return false;

                if (statusFilter === "linked") return Boolean(student.userId);
                if (statusFilter === "unlinked") return !student.userId;
                if (statusFilter === "line-linked") return Boolean(student.lineLink?.linked);
                if (statusFilter === "line-unlinked") return !student.lineLink?.linked;
                return true;
            });
    }, [query, statusFilter, students]);

    const studentNumber = (student: Student, index: number) =>
        String((Number.isFinite(student.order) ? student.order : index) + 1).padStart(2, "0");

    return (
        <section className={`${CLASSROOM_PANEL_CLASS} overflow-hidden`}>
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between">
                <div>
                    <h2 className="font-black text-slate-950">{t("classroomStudentRosterTitle")}</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        {t("classroomStudentRosterCount", { visible: visibleStudents.length, total: students.length })}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <label className="relative min-w-0 flex-1 sm:min-w-64 sm:max-w-80">
                        <span className="sr-only">{t("classroomStudentRosterSearch")}</span>
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            name="student-search"
                            autoComplete="off"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder={t("classroomStudentRosterSearch")}
                            className="h-11 rounded-xl pl-9"
                        />
                    </label>
                    <select
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                        aria-label={t("classroomStudentRosterFilter")}
                        className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                    >
                        <option value="all">{t("classroomStudentRosterFilterAll")}</option>
                        <option value="linked">Google · {googleStatus(true)}</option>
                        <option value="unlinked">Google · {googleStatus(false)}</option>
                        <option value="line-linked">LINE · {lineStatus(true)}</option>
                        <option value="line-unlinked">LINE · {lineStatus(false)}</option>
                    </select>
                    {onManageRoster ? <Button type="button" variant="outline" className={CLASSROOM_SECONDARY_BUTTON_CLASS} onClick={onManageRoster}><UsersRound className="mr-2 h-4 w-4" />{t("classroomManageRoster")}</Button> : null}
                    {toolbarActions}
                </div>
            </div>

            {visibleStudents.length === 0 ? (
                <div className="px-6 py-14 text-center text-sm font-semibold text-slate-500">
                    {students.length === 0 ? t("noStudentsYet") : t("classroomStudentRosterNoResults")}
                </div>
            ) : (
                <>
                    <div className="space-y-3 p-3 md:hidden">
                        {visibleStudents.map((student, index) => {
                            const isOnline = onlineStudentIds.has(student.id);
                            const isSelected = selectedStudentIds.includes(student.id);
                            return (
                                <article
                                    key={student.id}
                                    className={cn(
                                        "rounded-2xl border border-slate-200 bg-white p-4",
                                        isSelected && "border-indigo-400 bg-indigo-50 ring-2 ring-indigo-100"
                                    )}
                                >
                                    <div className="flex w-full items-center gap-3 rounded-lg text-left">
                                        <span className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 px-2 font-black tabular-nums text-indigo-700 shadow-sm">
                                            {studentNumber(student, index)}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-bold text-slate-900">
                                                {student.name}
                                            </span>
                                            {student.nickname ? (
                                                <span className="block truncate text-xs text-slate-500">{student.nickname}</span>
                                            ) : null}
                                        </span>
                                        <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", isOnline ? "bg-emerald-500" : "bg-slate-300")} />
                                    </div>
                                    {googleIdentity(student) || lineIdentity(student) ? <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                                        {googleIdentity(student) ? <div className="rounded-xl bg-slate-50 px-3 py-2"><span className="block text-slate-400">Google</span><span className="block break-all font-bold text-slate-700">{googleIdentity(student)}</span></div> : null}
                                        {lineIdentity(student) ? <div className="rounded-xl bg-slate-50 px-3 py-2"><span className="block text-slate-400">LINE</span><span className="block break-words font-bold text-slate-700">{lineIdentity(student)}</span></div> : null}
                                    </div> : null}
                                    <div className="mt-3 flex flex-wrap justify-end gap-2">{student.userId && onUnlinkStudent ? <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11 rounded-xl" aria-label={t("classroomStudentRowActions", { name: student.name })}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-red-600 focus:text-red-700" onSelect={() => onUnlinkStudent(student.id)}><Unlink className="h-4 w-4" />{t("classroomUnlinkStudentAccount")}</DropdownMenuItem></DropdownMenuContent></DropdownMenu> : null}</div>
                                </article>
                            );
                        })}
                    </div>

                    <div className="hidden overflow-x-auto md:block">
                        <Table>
                            <TableHeader>
                                <TableRow className={CLASSROOM_TABLE_HEADER_CLASS}>
                                    <TableHead className="pl-5">{t("studentName")}</TableHead>
                                    <TableHead className="px-5">Google</TableHead>
                                    <TableHead className="px-5">LINE</TableHead>
                                    <TableHead className="w-36 text-right">{t("actions")}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visibleStudents.map((student, index) => {
                                    const isSelected = selectedStudentIds.includes(student.id);
                                    return (
                                        <TableRow
                                            key={student.id}
                                            className={cn("h-16 even:bg-slate-50/80 hover:bg-indigo-50/50", isSelected && "bg-indigo-50")}
                                            aria-selected={isSelectMultiple ? isSelected : undefined}
                                        >
                                            <TableCell className="pl-5 font-bold text-slate-900">
                                                <span className="flex items-center gap-3">
                                                    <span className="flex h-9 min-w-9 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 px-2 text-xs font-black tabular-nums text-indigo-700 shadow-sm">
                                                        {studentNumber(student, index)}
                                                    </span>
                                                    <span className="min-w-0"><span className="block truncate">{student.name}</span>{student.nickname ? <span className="block truncate text-xs font-normal text-slate-500">{student.nickname}</span> : null}</span>
                                                </span>
                                            </TableCell>
                                            <TableCell className="px-5">
                                                {student.userId ? <span className="block max-w-72"><span className="block truncate text-sm font-semibold text-slate-800">{student.user?.name || googleStatus(true)}</span><span className="block truncate text-xs text-slate-500">{student.user?.email || (language === "th" ? "ไม่พบอีเมล" : "Email unavailable")}</span></span> : <span aria-label={language === "th" ? "ยังไม่เชื่อมบัญชี Google" : "Google account not linked"} className="text-slate-300">—</span>}
                                            </TableCell>
                                            <TableCell className="px-5">
                                                {student.lineLink?.linked ? <span className="block max-w-56 truncate text-sm font-semibold text-slate-800">{lineIdentity(student)}</span> : <span aria-label={language === "th" ? "ยังไม่เชื่อม LINE" : "LINE not linked"} className="text-slate-300">—</span>}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {student.userId && onUnlinkStudent ? <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="ml-1 min-h-11 min-w-11" aria-label={t("classroomStudentRowActions", { name: student.name })} onClick={(event) => event.stopPropagation()}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-red-600 focus:text-red-700" onSelect={() => onUnlinkStudent(student.id)}><Unlink className="h-4 w-4" />{t("classroomUnlinkStudentAccount")}</DropdownMenuItem></DropdownMenuContent></DropdownMenu> : null}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
        </section>
    );
}
