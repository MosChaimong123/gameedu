"use client";

import { useEffect, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { useLanguage } from "@/components/providers/language-provider";

type JoinCodeState = { code: string | null; disabled: boolean };

export function ClassroomJoinCodeDialog({ classId }: { classId: string }) {
    const { language } = useLanguage();
    const th = language === "th";
    const { toast } = useToast();
    const [open, setOpen] = useState(false);
    const [state, setState] = useState<JoinCodeState | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        void fetch(`/api/classrooms/${classId}/join-code`, { cache: "no-store" })
            .then((response) => response.ok ? response.json() as Promise<JoinCodeState> : Promise.reject())
            .then(setState)
            .catch(() => toast({ title: th ? "โหลดรหัสห้องไม่สำเร็จ" : "Could not load room code", variant: "destructive" }));
    }, [classId, open, th, toast]);

    const change = async (action: "create" | "rotate" | "disable" | "enable") => {
        if (action === "rotate" && !window.confirm(th ? "เปลี่ยนรหัสห้องเดิมหรือไม่? นักเรียนที่ยังไม่ส่งคำขอต้องใช้รหัสใหม่" : "Rotate the room code? Students who have not requested access will need the new code.")) return;
        setBusy(true);
        try {
            const response = await fetch(`/api/classrooms/${classId}/join-code`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            });
            if (!response.ok) throw new Error("join_code_update_failed");
            setState(await response.json() as JoinCodeState);
        } catch {
            toast({ title: th ? "จัดการรหัสห้องไม่สำเร็จ" : "Could not update room code", variant: "destructive" });
        } finally {
            setBusy(false);
        }
    };

    return <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11 gap-2 rounded-xl"><KeyRound className="h-4 w-4" />{th ? "รหัสห้อง" : "Room code"}</Button></DialogTrigger>
        <DialogContent className="w-[min(94vw,28rem)] rounded-2xl">
            <DialogHeader><DialogTitle>{th ? "รหัสเข้าร่วมห้อง" : "Classroom join code"}</DialogTitle><DialogDescription>{th ? "นักเรียนทุกคนใช้รหัสเดียวกันเพื่อขอเข้าห้อง ครูต้องอนุมัติรายชื่อก่อนใช้งาน" : "Students share this code to request access. A teacher must approve each identity."}</DialogDescription></DialogHeader>
            {state ? <div className="space-y-4">
                {state.code ? <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-center"><p className="text-xs font-bold text-slate-600">{state.disabled ? (th ? "ปิดใช้งาน" : "Disabled") : (th ? "พร้อมใช้งาน" : "Active")}</p><p className="mt-2 select-all font-mono text-3xl font-black tracking-widest text-indigo-900">{state.code}</p></div> : <p className="text-sm text-slate-600">{th ? "ยังไม่มีรหัสห้อง" : "No room code yet"}</p>}
                <div className="flex flex-wrap gap-2">
                    {!state.code ? <Button disabled={busy} onClick={() => void change("create")}>{th ? "สร้างรหัสห้อง" : "Create code"}</Button> : <>
                        <Button variant="outline" disabled={busy} onClick={() => void navigator.clipboard.writeText(state.code!).then(() => toast({ title: th ? "คัดลอกแล้ว" : "Copied" }))}><Copy className="mr-2 h-4 w-4" />{th ? "คัดลอก" : "Copy"}</Button>
                        <Button variant="outline" disabled={busy} onClick={() => void change("rotate")}>{th ? "เปลี่ยนรหัส" : "Rotate"}</Button>
                        <Button variant="outline" disabled={busy} onClick={() => void change(state.disabled ? "enable" : "disable")}>{state.disabled ? (th ? "เปิดใช้งาน" : "Enable") : (th ? "ปิดใช้งาน" : "Disable")}</Button>
                    </>}
                </div>
            </div> : <p className="text-sm text-slate-500">{th ? "กำลังโหลด…" : "Loading…"}</p>}
        </DialogContent>
    </Dialog>;
}
