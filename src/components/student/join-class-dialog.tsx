"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { lookupClassroomJoinCode, requestClassroomJoin } from "@/app/student/classroom-join-actions";
import { normalizeClassroomJoinCode } from "@/lib/classroom-join-code-format";
import { useLanguage } from "@/components/providers/language-provider";

type RosterChoice = { id: string; name: string; order: number };

export function JoinClassDialog() {
    const { language } = useLanguage();
    const th = language === "th";
    const { toast } = useToast();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [code, setCode] = useState("");
    const [className, setClassName] = useState("");
    const [students, setStudents] = useState<RosterChoice[]>([]);
    const [studentId, setStudentId] = useState("");
    const [busy, setBusy] = useState(false);

    const findClassroom = async () => {
        setBusy(true);
        try {
            const result = await lookupClassroomJoinCode(code);
            if ("error" in result) {
                toast({ title: result.error, variant: "destructive" });
                return;
            }
            setClassName(result.className);
            setStudents(result.students);
        } finally {
            setBusy(false);
        }
    };

    const requestJoin = async () => {
        if (!studentId) return;
        setBusy(true);
        try {
            const result = await requestClassroomJoin(code, studentId);
            if ("error" in result) {
                toast({ title: result.error, variant: "destructive" });
                return;
            }
            toast({ title: th ? "ส่งคำขอแล้ว" : "Request sent", description: th ? "รอครูตรวจและอนุมัติรายชื่อ" : "Your teacher will review your identity." });
            setOpen(false);
            setCode("");
            setClassName("");
            setStudents([]);
            setStudentId("");
            router.refresh();
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button className="min-h-11 gap-2 rounded-xl bg-indigo-600 font-bold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" />{th ? "เข้าร่วมห้อง" : "Join classroom"}</Button>
            </DialogTrigger>
            <DialogContent className="w-[min(94vw,28rem)] rounded-2xl">
                <DialogHeader>
                    <DialogTitle>{th ? "เข้าร่วมห้องเรียน" : "Join a classroom"}</DialogTitle>
                    <DialogDescription>{th ? "ใช้รหัสห้องที่ครูให้ แล้วเลือกรายชื่อของตนเองเพื่อขออนุมัติ" : "Enter your teacher’s room code and select your name for approval."}</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                    <label className="block text-sm font-semibold">{th ? "รหัสห้อง" : "Room code"}
                        <Input name="classroom-code" value={code} onChange={(event) => { setCode(normalizeClassroomJoinCode(event.target.value).slice(0, 8)); setClassName(""); setStudentId(""); }} maxLength={8} autoComplete="off" spellCheck={false} className="mt-2 h-11 font-mono tracking-widest" />
                    </label>
                    {!className ? <Button type="button" variant="outline" className="min-h-11 w-full" disabled={busy || code.length !== 8} onClick={() => void findClassroom()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{th ? "ค้นหาห้อง" : "Find classroom"}</Button> : (
                        <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
                            <p className="font-bold text-indigo-900">{className}</p>
                            <label className="block text-sm font-semibold">{th ? "เลือกรายชื่อของฉัน" : "Select my name"}
                                <select name="student-id" value={studentId} onChange={(event) => setStudentId(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                                    <option value="">{th ? "เลือกรายชื่อ" : "Choose a name"}</option>
                                    {students.map((student) => <option key={student.id} value={student.id}>{String(student.order + 1).padStart(2, "0")} · {student.name}</option>)}
                                </select>
                            </label>
                            <p className="text-xs text-slate-600">{th ? "ครูต้องยืนยันก่อนจึงจะเข้าถึงงานและคะแนนได้" : "Your teacher must approve before you can access work or scores."}</p>
                        </div>
                    )}
                </div>
                {className ? <DialogFooter><Button type="button" className="min-h-11 w-full" disabled={busy || !studentId} onClick={() => void requestJoin()}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{th ? "ส่งคำขอเข้าห้อง" : "Request to join"}</Button></DialogFooter> : null}
            </DialogContent>
        </Dialog>
    );
}
