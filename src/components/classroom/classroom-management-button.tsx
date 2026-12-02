"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, MoreVertical, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/ui/use-toast";

interface ClassroomManagementButtonProps { classId: string; className?: string; name: string; }

export function ClassroomManagementButton({ classId, className, name }: ClassroomManagementButtonProps) {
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
      router.push(`/dashboard/classrooms/${result.classroom.id}/settings`);
      router.refresh();
    } catch { toast({ title: "สำเนาห้องเรียนไม่สำเร็จ", variant: "destructive" }); }
    finally { setLoading(false); }
  };

  const remove = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/classrooms/${classId}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      toast({ title: "ลบห้องเรียนแล้ว" });
      setDeleteOpen(false);
      router.push("/dashboard/classrooms");
      router.refresh();
    } catch { toast({ title: "ลบห้องเรียนไม่สำเร็จ", variant: "destructive" }); }
    finally { setLoading(false); }
  };

  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" className={`h-9 w-9 rounded-full bg-white/90 shadow-sm hover:bg-white ${className || ""}`} aria-label="จัดการห้องเรียน"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => router.push(`/dashboard/classrooms/${classId}/settings`)}><Settings />ตั้งค่าห้องเรียน</DropdownMenuItem>
        <DropdownMenuItem disabled={loading} onSelect={duplicate}><Copy />ทำสำเนาห้องเรียน</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => setDeleteOpen(true)}><Trash2 />ลบห้องเรียน</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <DialogContent><DialogHeader><DialogTitle>ลบห้องเรียน “{name}”</DialogTitle><DialogDescription>การลบจะลบนักเรียน งาน คะแนน และข้อมูลที่เกี่ยวข้องทั้งหมด พิมพ์ชื่อห้องเพื่อยืนยัน</DialogDescription></DialogHeader><Input value={confirmName} onChange={(event) => setConfirmName(event.target.value)} placeholder={name} /><DialogFooter><Button variant="outline" onClick={() => setDeleteOpen(false)}>ยกเลิก</Button><Button variant="destructive" disabled={loading || confirmName !== name} onClick={remove}>ยืนยันลบถาวร</Button></DialogFooter></DialogContent>
    </Dialog>
  </>;
}
