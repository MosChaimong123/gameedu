"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, MoreVertical, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";
import { ClassroomBasicsDialog } from "./classroom-basics-dialog";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

type ClassroomBasics = Pick<ClassroomDashboardViewModel, "id" | "name" | "grade" | "customGradeName" | "roomNumber" | "subjectId" | "customSubjectName" | "theme">;

export function ClassroomManagementButton({ classroom }: { classroom: ClassroomBasics }) {
  const { id: classId, name } = classroom;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const duplicate = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/classrooms/${classId}/duplicate`, { method: "POST" });
      if (!response.ok) throw new Error();
      const result = await response.json();
      toast({ title: "สำเนาห้องเรียนแล้ว" });
      router.push(`/dashboard/classrooms/${result.classroom.id}`);
      router.refresh();
    } catch { toast({ title: "สำเนาห้องเรียนไม่สำเร็จ", variant: "destructive" }); }
    finally { setLoading(false); }
  };

  const remove = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/classrooms/${classId}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null;
        throw new Error(payload?.error?.code ? `${payload.error.code}: ${payload.error.message ?? ""} (HTTP ${response.status})` : `HTTP ${response.status}`);
      }
      toast({ title: "ลบห้องเรียนแล้ว" });
      setDeleteOpen(false);
      router.push("/dashboard/classrooms");
      router.refresh();
    } catch (error) { toast({ title: "ลบห้องเรียนไม่สำเร็จ", description: error instanceof Error ? error.message : undefined, variant: "destructive" }); }
    finally { setLoading(false); }
  };

  return <>
    <Button type="button" variant="outline" size="sm" className="h-10 rounded-full border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 shadow-none hover:border-indigo-300 hover:text-indigo-700" onClick={() => setSettingsOpen(true)}>
      <Settings2 className="mr-2 h-4 w-4" />ตั้งค่าห้อง
    </Button>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" className="h-9 w-9 rounded-full bg-slate-50 shadow-sm hover:bg-slate-100" aria-label={`เมนูจัดการห้อง ${name}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem disabled={loading} onSelect={duplicate}><Copy />ทำสำเนาห้องเรียน</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => setDeleteOpen(true)}><Trash2 />ลบห้องเรียน</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <DialogContent size="wide"><div className="mx-auto w-full max-w-2xl"><DialogHeader><DialogTitle>ลบห้องเรียน “{name}”</DialogTitle><DialogDescription>การลบจะลบนักเรียน งาน คะแนน และข้อมูลที่เกี่ยวข้องทั้งหมด พิมพ์ชื่อห้องเพื่อยืนยัน</DialogDescription></DialogHeader><Input value={confirmName} onChange={(event) => setConfirmName(event.target.value)} placeholder={name} /><DialogFooter><Button variant="outline" onClick={() => setDeleteOpen(false)}>ยกเลิก</Button><Button variant="destructive" disabled={loading || confirmName !== name} onClick={remove}>ยืนยันลบถาวร</Button></DialogFooter></div></DialogContent>
    </Dialog>
    <ClassroomBasicsDialog classroom={classroom} open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={async () => { router.refresh(); }} />
  </>;
}
