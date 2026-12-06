"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { AddStudentDialog } from "./add-student-dialog";
import { ClassroomJoinCodeDialog } from "./classroom-join-code-dialog";
import { ClassroomStudentRoster } from "./classroom-student-roster";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

type JoinRequest = {
    id: string;
    createdAt: string;
    student: { id: string; name: string; order: number };
    user: { name: string | null; email: string | null };
};

type Props = {
    classroom: ClassroomDashboardViewModel;
    students: ClassroomDashboardViewModel["students"];
    onlineStudentIds: Set<string>;
    isSelectMultiple: boolean;
    selectedStudentIds: string[];
    onStudentClick: (student: ClassroomDashboardViewModel["students"][number]) => void;
    onHistoryStudent: (studentId: string) => void;
    onManageRoster: () => void;
    onStudentsAdded: (students: ClassroomDashboardViewModel["students"]) => void;
    onReviewed: () => Promise<void>;
};

export function ClassroomStudentsWorkspace({ classroom, students, onlineStudentIds, isSelectMultiple, selectedStudentIds, onStudentClick, onHistoryStudent, onManageRoster, onStudentsAdded, onReviewed }: Props) {
    const { language } = useLanguage();
    const th = language === "th";
    const { toast } = useToast();
    const [section, setSection] = useState<"roster" | "requests">("roster");
    const [requests, setRequests] = useState<JoinRequest[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [unlinkId, setUnlinkId] = useState<string | null>(null);
    const loadRequests = useCallback(async () => {
        const response = await fetch(`/api/classrooms/${classroom.id}/join-requests`, { cache: "no-store" });
        if (!response.ok) return;
        const body = await response.json() as { requests: JoinRequest[] };
        setRequests(body.requests);
    }, [classroom.id]);

    useEffect(() => { void loadRequests(); }, [loadRequests]);

    const review = async (requestId: string, decision: "approve" | "reject") => {
        setBusyId(requestId);
        try {
            const response = await fetch(`/api/classrooms/${classroom.id}/join-requests`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ requestId, decision }),
            });
            if (!response.ok) throw new Error("review_failed");
            await Promise.all([loadRequests(), onReviewed()]);
            toast({ title: decision === "approve" ? (th ? "อนุมัติแล้ว" : "Approved") : (th ? "ปฏิเสธแล้ว" : "Rejected") });
        } catch {
            toast({ title: th ? "ตรวจคำขอไม่สำเร็จ" : "Could not review request", variant: "destructive" });
        } finally {
            setBusyId(null);
        }
    };

    const unlink = async () => {
        if (!unlinkId) return;
        setBusyId(unlinkId);
        try {
            const response = await fetch(`/api/classrooms/${classroom.id}/students/${unlinkId}/link`, { method: "DELETE" });
            if (!response.ok) throw new Error("unlink_failed");
            await onReviewed();
            setUnlinkId(null);
            toast({ title: th ? "ยกเลิกการผูกบัญชีแล้ว" : "Account unlinked" });
        } catch {
            toast({ title: th ? "ยกเลิกการผูกไม่สำเร็จ" : "Could not unlink account", variant: "destructive" });
        } finally { setBusyId(null); }
    };

    const linkedCount = classroom.students.filter((student) => Boolean(student.userId)).length;
    const lineCount = classroom.students.filter((student) => student.lineLink?.linked).length;

    return <div className="mx-auto w-full max-w-[1280px] space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div><h2 className="text-lg font-black text-slate-950">{th ? "นักเรียนในห้อง" : "Students"}</h2><p className="text-sm text-slate-600">{classroom.students.length} {th ? "คน" : "students"} · {th ? "เข้าห้องได้แล้ว" : "Linked"} {linkedCount} · {th ? "รอยืนยัน" : "Pending"} {requests.length} · LINE {lineCount}/{classroom.students.length}</p></div>
        </div>
        <div role="group" aria-label={th ? "เมนูนักเรียน" : "Student menu"} className="flex gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button type="button" aria-pressed={section === "roster"} onClick={() => setSection("roster")} className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${section === "roster" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`}>{th ? "รายชื่อ" : "Roster"}</button>
            <button type="button" aria-pressed={section === "requests"} onClick={() => { setSection("requests"); void loadRequests(); }} className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${section === "requests" ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`}>{th ? "คำขอเข้าห้อง" : "Join requests"} {requests.length > 0 ? `(${requests.length})` : ""}</button>
        </div>
        {section === "roster" ? <ClassroomStudentRoster students={students} onlineStudentIds={onlineStudentIds} isSelectMultiple={isSelectMultiple} selectedStudentIds={selectedStudentIds} onStudentClick={onStudentClick} onHistoryStudent={onHistoryStudent} onManageRoster={onManageRoster} onUnlinkStudent={setUnlinkId} toolbarActions={<><AddStudentDialog classId={classroom.id} theme={classroom.theme || ""} onStudentAdded={(rows) => onStudentsAdded(rows as unknown as ClassroomDashboardViewModel["students"])} /><ClassroomJoinCodeDialog classId={classroom.id} /></>} /> : (
            <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                {requests.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">{th ? "ไม่มีคำขอที่รอยืนยัน" : "No pending requests"}</p> : requests.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                    <div className="min-w-0 break-words"><p className="font-bold">{String(entry.student.order + 1).padStart(2, "0")} · {entry.student.name}</p><p className="text-sm text-slate-600">Google: {entry.user.name || "—"} · {entry.user.email || "—"}</p></div>
                    <div className="flex gap-2"><Button type="button" className="min-h-11" disabled={busyId === entry.id} onClick={() => void review(entry.id, "approve")}>{th ? "อนุมัติ" : "Approve"}</Button><Button type="button" variant="outline" className="min-h-11" disabled={busyId === entry.id} onClick={() => void review(entry.id, "reject")}>{th ? "ปฏิเสธ" : "Reject"}</Button></div>
                </div>)}
            </section>
        )}
        <AlertDialog open={Boolean(unlinkId)} onOpenChange={(open) => { if (!open && !busyId) setUnlinkId(null); }}>
            <AlertDialogContent size="wide"><div className="mx-auto w-full max-w-2xl"><AlertDialogHeader><AlertDialogTitle>{th ? "ยกเลิกการผูกบัญชี Google?" : "Unlink Google account?"}</AlertDialogTitle><AlertDialogDescription>{th ? "นักเรียนจะเข้าใช้ข้อมูลของรายชื่อนี้ไม่ได้จนกว่าจะขอเข้าห้องและครูอนุมัติอีกครั้ง ข้อมูลการเรียนเดิมยังอยู่" : "The student will lose access to this roster record until joining and approval again. Learning data stays."}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={Boolean(busyId)}>{th ? "ยกเลิก" : "Cancel"}</AlertDialogCancel><AlertDialogAction disabled={Boolean(busyId)} onClick={(event) => { event.preventDefault(); void unlink(); }}>{th ? "ยืนยันยกเลิกการผูก" : "Confirm unlink"}</AlertDialogAction></AlertDialogFooter></div></AlertDialogContent>
        </AlertDialog>
    </div>;
}
