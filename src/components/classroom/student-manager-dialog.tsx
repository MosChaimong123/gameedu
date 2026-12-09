"use client";

import { useEffect, useState } from "react";
import type { Student } from "@prisma/client";
import {
    Edit,
    Loader2,
    Plus,
    Save,
    Search,
    Trash2,
    UserPlus,
    UserRound,
    UserCog,
    Users,
} from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { getThemeBgStyle, getThemeHorizontalBgClass } from "@/lib/classroom-utils";
import { getLocalizedErrorMessageFromResponse, tryLocalizeFetchNetworkFailureMessage } from "@/lib/ui-error-messages";
import {
    removeStudentManagerRosterStudent,
    resolveStudentManagerEditStudent,
    sortStudentManagerRoster,
} from "./student-manager-dialog.helpers";

type StudentWithSubmissions = Student & { submissions: { score: number }[] };
type StudentEntry = { name: string; nickname: string };

interface StudentManagerDialogProps {
    classId: string;
    theme: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onChanged: (students: StudentWithSubmissions[]) => void;
    students: StudentWithSubmissions[];
    initialSearchTerm?: string | null;
    initialStudentId?: string | null;
    auditContext?: {
        source: string;
        studentLookup?: string | null;
        rewardGamePin?: string | null;
    } | null;
}

const emptyEntry = (): StudentEntry => ({ name: "", nickname: "" });

function parsePastedStudentRows(text: string): StudentEntry[] {
    const rows = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return rows.map((line) => {
        const cells = line.includes("\t") ? line.split("\t").map((value) => value.trim()) : line.split(",").map((value) => value.trim());
        const isIndex = (value: string) => /^\d{1,4}$/.test(value);
        // Excel rosters often contain number, student code, and name columns.
        // Use the rightmost non-empty text cell as the name in that layout.
        const nameIndex = cells.length >= 3 && isIndex(cells[0]) ? cells.length - 1 : 0;
        const name = cells[nameIndex] ?? "";
        const nickname = cells.length === 2 && nameIndex === 0 ? cells[1] : "";
        return { name: name.slice(0, 120), nickname: nickname.slice(0, 80) };
    }).filter((row) => row.name && !/^ชื่อ(?:-นามสกุล)?$|^name$/i.test(row.name));
}

export function StudentManagerDialog({
    classId,
    theme,
    open,
    onOpenChange,
    onChanged,
    students: initialStudents,
    initialSearchTerm = null,
    initialStudentId = null,
    auditContext = null,
}: StudentManagerDialogProps) {
    const { t, language } = useLanguage();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [panelMode, setPanelMode] = useState<"idle" | "edit" | "add">("idle");
    const [localStudents, setLocalStudents] = useState<StudentWithSubmissions[]>(() => sortStudentManagerRoster(initialStudents));
    const [searchTerm, setSearchTerm] = useState(initialSearchTerm ?? "");
    const [editName, setEditName] = useState("");
    const [editNickname, setEditNickname] = useState("");
    const [editOrder, setEditOrder] = useState("");
    const [addRows, setAddRows] = useState<StudentEntry[]>([emptyEntry()]);

    const activeEditStudent = resolveStudentManagerEditStudent(
        selectedStudentId ? localStudents.find((student) => student.id === selectedStudentId) ?? null : null,
        localStudents
    );
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase(language === "th" ? "th-TH" : "en-US");
    const visibleStudents = normalizedSearch
        ? localStudents.filter((student) => `${student.name} ${student.nickname ?? ""}`.toLocaleLowerCase(language === "th" ? "th-TH" : "en-US").includes(normalizedSearch))
        : localStudents;
    const readyRows = addRows.filter((row) => row.name.trim());

    useEffect(() => {
        setLocalStudents(sortStudentManagerRoster(initialStudents));
    }, [initialStudents]);

    useEffect(() => {
        if (!open) return;
        setSearchTerm(initialSearchTerm ?? "");
        if (!initialStudentId) return;
        const target = initialStudents.find((student) => student.id === initialStudentId);
        if (!target) return;
        setSelectedStudentId(target.id);
        setPanelMode("edit");
        setEditName(target.name);
        setEditNickname(target.nickname ?? "");
        setEditOrder(String(target.order + 1));
    }, [open, initialSearchTerm, initialStudentId, initialStudents]);

    const resolveMutationFailureDescription = (error: unknown, fallbackKey: string) => {
        const raw = error instanceof Error ? error.message : null;
        return tryLocalizeFetchNetworkFailureMessage(raw, t) ?? raw ?? t(fallbackKey);
    };

    const selectStudent = (student: StudentWithSubmissions) => {
        setSelectedStudentId(student.id);
        setPanelMode("edit");
        setEditName(student.name);
        setEditNickname(student.nickname ?? "");
        setEditOrder(String(student.order + 1));
    };

    const showAddForm = () => {
        setSelectedStudentId(null);
        setPanelMode("add");
        setAddRows([emptyEntry()]);
    };

    const closePanel = () => {
        setPanelMode("idle");
        setSelectedStudentId(null);
    };

    const saveStudent = async () => {
        if (!activeEditStudent || !editName.trim()) return;
        const requestedNumber = Number(editOrder);
        if (!Number.isInteger(requestedNumber) || requestedNumber < 1 || requestedNumber > localStudents.length) {
            toast({ title: t("studentOrderInvalid"), variant: "destructive" });
            return;
        }
        setLoading(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/students/${activeEditStudent.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: editName.trim(), nickname: editNickname.trim() || null, order: requestedNumber - 1, auditContext }),
            });
            if (!response.ok) {
                throw new Error(await getLocalizedErrorMessageFromResponse(response, "toastStudentProfileSaveFailDesc", t, language));
            }
            const reordered = [...localStudents].sort((left, right) => left.order - right.order);
            const movedIndex = reordered.findIndex((student) => student.id === activeEditStudent.id);
            const [moved] = reordered.splice(movedIndex, 1);
            reordered.splice(requestedNumber - 1, 0, moved);
            const next = reordered.map((student, order) => ({
                ...student,
                order,
                ...(student.id === activeEditStudent.id ? { name: editName.trim(), nickname: editNickname.trim() || null } : {}),
            }));
            setLocalStudents(next);
            onChanged(next);
            toast({ title: t("toastStudentProfileSaveSuccessTitle"), description: t("toastStudentProfileSaveSuccessDesc") });
        } catch (error) {
            toast({ title: t("toastStudentProfileSaveFailTitle"), description: resolveMutationFailureDescription(error, "toastStudentProfileSaveFailDesc"), variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const addStudents = async () => {
        if (!readyRows.length) return;
        setLoading(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/students`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ students: readyRows.map((row) => ({ name: row.name.trim(), nickname: row.nickname.trim() || null })) }),
            });
            if (!response.ok) {
                throw new Error(await getLocalizedErrorMessageFromResponse(response, "toastAddStudentFailDesc", t, language));
            }
            const created = await response.json() as Student[];
            const added = created.map((student) => ({ ...student, submissions: [] }));
            const next = sortStudentManagerRoster([...localStudents, ...added]);
            setLocalStudents(next);
            onChanged(next);
            setAddRows([emptyEntry()]);
            setPanelMode("idle");
            toast({ title: t("toastAddStudentSuccessTitle"), description: t("toastAddStudentSuccessDesc", { count: added.length }) });
        } catch (error) {
            toast({ title: t("toastAddStudentFailTitle"), description: resolveMutationFailureDescription(error, "toastAddStudentFailDesc"), variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const deleteStudent = async () => {
        if (!deleteId) return;
        setLoading(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/students/${deleteId}`, { method: "DELETE" });
            if (!response.ok) {
                throw new Error(await getLocalizedErrorMessageFromResponse(response, "toastStudentRemoveFailDesc", t, language));
            }
            const next = removeStudentManagerRosterStudent(localStudents, deleteId);
            setLocalStudents(next);
            onChanged(next);
            if (selectedStudentId === deleteId) closePanel();
            setDeleteId(null);
            toast({ title: t("toastStudentRemoveSuccessTitle"), description: t("toastStudentRemoveSuccessDesc") });
        } catch (error) {
            toast({ title: t("toastStudentRemoveFailTitle"), description: resolveMutationFailureDescription(error, "toastStudentRemoveFailDesc"), variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const updateAddRow = (index: number, field: keyof StudentEntry, value: string) => {
        setAddRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
    };

    const handlePasteStudentRows = (event: React.ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        if (!/[\r\n]/.test(pasted) && !pasted.includes("\t")) return;
        const rows = parsePastedStudentRows(pasted);
        if (rows.length < 2 && !pasted.includes("\t")) return;
        event.preventDefault();
        const activeIndex = Number(event.currentTarget.dataset.rowIndex);
        setAddRows((current) => {
            const next = [...current];
            next.splice(activeIndex, 1, ...rows);
            return next;
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="wide" className="flex h-[min(calc(100dvh-32px),52rem)] flex-col gap-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
                <DialogHeader className={`shrink-0 px-5 py-4 text-white sm:px-7 sm:py-5 ${getThemeHorizontalBgClass(theme)}`} style={getThemeBgStyle(theme)}>
                    <DialogTitle className="flex items-center gap-3 pr-10 text-xl font-black text-white sm:text-2xl">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-white/20"><UserCog className="h-5 w-5" /></span>
                        <span>{t("studentManagerDialogTitle")}</span>
                        <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold">{t("studentsCount", { count: localStudents.length })}</span>
                    </DialogTitle>
                    <DialogDescription className="text-white/85">{t("studentManagerDescription")}</DialogDescription>
                </DialogHeader>

                <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-2">
                    <section className="flex min-h-0 flex-col border-b border-slate-200 bg-slate-50 lg:border-b-0 lg:border-r">
                        <div className="flex shrink-0 flex-col gap-3 border-b border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                            <div className="flex min-w-0 items-center gap-2 font-bold text-slate-900"><Users className="h-5 w-5 text-indigo-600" /><span>{t("studentListHeading")}</span><span className="text-sm font-medium text-slate-500">{localStudents.length}</span></div>
                            <Button type="button" className="min-h-11 shrink-0" onClick={showAddForm}><UserPlus className="mr-2 h-4 w-4" />{t("studentManagerAddStudents")}</Button>
                        </div>
                        <div className="shrink-0 border-b border-slate-200 p-4 sm:px-5">
                            <Label htmlFor="student-manager-search" className="sr-only">{t("studentManagerSearchPlaceholder")}</Label>
                            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input id="student-manager-search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t("studentManagerSearchPlaceholder")} className="h-11 bg-white pl-9" /></div>
                        </div>
                        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 sm:p-4">
                            {visibleStudents.length === 0 ? (
                                <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">
                                    <Users className="h-7 w-7 text-slate-400" />
                                    <p className="text-sm">{normalizedSearch ? t("studentManagerSearchEmpty") : t("studentListEmpty")}</p>
                                </div>
                            ) : visibleStudents.map((student) => {
                                const selected = panelMode === "edit" && selectedStudentId === student.id;
                                const studentNumber = String(student.order + 1).padStart(2, "0");
                                return (
                                    <div key={student.id} className={`flex items-center gap-2 rounded-xl border p-2 transition-colors ${selected ? "border-indigo-300 bg-indigo-50 ring-1 ring-indigo-100" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                                        <button type="button" onClick={() => selectStudent(student)} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700">{studentNumber}</span>
                                            <span className="min-w-0"><span className="block truncate font-bold text-slate-900">{student.name}</span><span className="block truncate text-sm text-slate-500">{student.nickname || t("studentManagerNoNickname")}</span></span>
                                        </button>
                                        <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label={t("studentManagerEditStudentAria", { name: student.name })} onClick={() => selectStudent(student)}><Edit className="h-4 w-4" /></Button>
                                        <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={t("studentManagerRemoveStudentAria", { name: student.name })} onClick={() => setDeleteId(student.id)}><Trash2 className="h-4 w-4" /></Button>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="flex min-h-0 flex-col overflow-hidden bg-white">
                        {panelMode === "edit" && activeEditStudent ? (
                            <>
                                <div className="shrink-0 border-b border-slate-200 p-4 sm:p-5"><h2 className="flex items-center gap-2 text-lg font-black text-slate-900"><Edit className="h-5 w-5 text-indigo-600" />{t("studentEditFormTitle")}</h2><p className="mt-1 text-sm text-slate-500">{t("studentManagerEditHint")}</p></div>
                                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
                                    <div className="space-y-2"><Label htmlFor="student-manager-name">{t("studentLegalNameLabel")}</Label><Input id="student-manager-name" value={editName} onChange={(event) => setEditName(event.target.value)} placeholder={t("studentLegalNamePlaceholder")} className="h-11" maxLength={120} /></div>
                                    <div className="space-y-2"><Label htmlFor="student-manager-nickname">{t("studentNicknameFieldLabel")}</Label><Input id="student-manager-nickname" value={editNickname} onChange={(event) => setEditNickname(event.target.value)} placeholder={t("studentNicknameFieldPlaceholder")} className="h-11" maxLength={80} /></div>
                                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4"><Label htmlFor="student-manager-order">{t("studentOrderLabel")}</Label><Input id="student-manager-order" type="number" min={1} max={localStudents.length} step={1} value={editOrder} onChange={(event) => setEditOrder(event.target.value)} className="h-11 bg-white" /><p className="text-xs text-slate-500">{t("studentOrderEditHint", { count: localStudents.length })}</p></div>
                                </div>
                                <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:justify-end sm:p-5">
                                    <Button type="button" variant="outline" className="min-h-11" onClick={closePanel} disabled={loading}>{t("cancel")}</Button>
                                    <Button type="button" className="min-h-11" onClick={() => void saveStudent()} disabled={loading || !editName.trim()}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{t("save")}</Button>
                                </div>
                            </>
                        ) : panelMode === "add" ? (
                            <>
                                <div className="shrink-0 border-b border-slate-200 p-4 sm:p-5"><h2 className="flex items-center gap-2 text-lg font-black text-slate-900"><UserPlus className="h-5 w-5 text-indigo-600" />{t("studentManagerAddStudents")}</h2><p className="mt-1 text-sm text-slate-500">{t("studentManagerJoinFlowHint")}</p></div>
                                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                                    {addRows.map((row, index) => (
                                        <div key={index} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)_40px] sm:items-end">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">{index + 1}</span>
                                            <div className="space-y-1.5"><Label htmlFor={`new-student-name-${index}`}>{t("addStudentColFullName")}</Label><Input id={`new-student-name-${index}`} data-row-index={index} onPaste={handlePasteStudentRows} value={row.name} onChange={(event) => updateAddRow(index, "name", event.target.value)} placeholder={t("addStudentFullNamePlaceholder")} className="h-11 bg-white" maxLength={120} /></div>
                                            <div className="space-y-1.5"><Label htmlFor={`new-student-nickname-${index}`}>{t("addStudentColNickname")}</Label><Input id={`new-student-nickname-${index}`} value={row.nickname} onChange={(event) => updateAddRow(index, "nickname", event.target.value)} placeholder={t("addStudentNicknamePlaceholder")} className="h-11 bg-white" maxLength={80} /></div>
                                            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-slate-500 hover:bg-rose-50 hover:text-rose-700" aria-label={t("addStudentRemoveRowAria")} onClick={() => setAddRows((current) => current.length === 1 ? [emptyEntry()] : current.filter((_, rowIndex) => rowIndex !== index))}><Trash2 className="h-4 w-4" /></Button>
                                        </div>
                                    ))}
                                    <Button type="button" variant="outline" className="min-h-11 w-full border-dashed" onClick={() => setAddRows((current) => [...current, emptyEntry()])}><Plus className="mr-2 h-4 w-4" />{t("addStudentAddRow")}</Button>
                                </div>
                                <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                                    <span className="text-sm font-medium text-slate-600">{t("addStudentReadySummary", { count: readyRows.length })}</span>
                                    <div className="flex flex-col-reverse gap-2 sm:flex-row"><Button type="button" variant="outline" className="min-h-11" onClick={closePanel} disabled={loading}>{t("cancel")}</Button><Button type="button" className="min-h-11" onClick={() => void addStudents()} disabled={loading || readyRows.length === 0}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}{t("addStudentSubmitWithCount", { count: readyRows.length })}</Button></div>
                                </div>
                            </>
                        ) : (
                            <div className="flex min-h-56 flex-1 flex-col items-center justify-center p-6 text-center">
                                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><UserRound className="h-7 w-7" /></span>
                                <h2 className="mt-4 font-bold text-slate-900">{t("studentPickToEditTitle")}</h2>
                                <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">{t("studentManagerEmptyPanelHint")}</p>
                                <Button type="button" variant="outline" className="mt-5 min-h-11" onClick={showAddForm}><UserPlus className="mr-2 h-4 w-4" />{t("studentManagerAddStudents")}</Button>
                            </div>
                        )}
                    </section>
                </div>
            </DialogContent>

            <AlertDialog open={Boolean(deleteId)} onOpenChange={(isOpen) => { if (!isOpen && !loading) setDeleteId(null); }}>
                <AlertDialogContent size="wide">
                    <div className="mx-auto w-full max-w-2xl">
                        <AlertDialogHeader><AlertDialogTitle>{t("deleteStudentConfirmTitle")}</AlertDialogTitle><AlertDialogDescription>{t("deleteStudentBehaviorDataWarning")}</AlertDialogDescription></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel disabled={loading}>{t("cancel")}</AlertDialogCancel><AlertDialogAction disabled={loading} className="bg-rose-600 hover:bg-rose-700" onClick={(event) => { event.preventDefault(); void deleteStudent(); }}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}{t("deleteStudentConfirmAction")}</AlertDialogAction></AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </Dialog>
    );
}
