"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, BookOpen, Copy, ExternalLink, MessageCircleMore, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { classroomSettingsSchema, type ClassroomSettingsValues } from "@/lib/classroom-settings-schema";
import { CLASSROOM_GRADE_OPTIONS, CUSTOM_GRADE_VALUE, NO_GRADE_VALUE } from "@/lib/classroom-grade-options";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";
import { buildClassroomRoomIdentity } from "@/lib/classroom-room-identity";
import { CORE_SUBJECT_OPTIONS } from "@/lib/lessons/lesson-curriculum-context";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { getThemeBgClass, getThemeBgStyle } from "@/lib/classroom-utils";

const NO_SUBJECT = "__none__";
const CUSTOM_SUBJECT = "__custom__";

type SettingsClassroom = {
  id: string; name: string; grade: string | null; customGradeName: string | null; roomNumber: string | null;
  subjectId: string | null; customSubjectName: string | null; theme: string | null;
  gradebookSheet: { status: string; connection: { status: string } } | null;
  _count: { lineBotGroups: number };
};

export function ClassroomSettingsPage({ classroom }: { classroom: SettingsClassroom }) {
  const router = useRouter();
  const { toast } = useToast();
  const [subjectMode, setSubjectMode] = useState(classroom.customSubjectName ? CUSTOM_SUBJECT : classroom.subjectId || NO_SUBJECT);
  const [gradeMode, setGradeMode] = useState(classroom.customGradeName ? CUSTOM_GRADE_VALUE : classroom.grade || NO_GRADE_VALUE);
  const [loading, setLoading] = useState(false);
  const [deleteName, setDeleteName] = useState("");
  const initialCustomColors = classroom.theme?.startsWith("custom:") ? classroom.theme.slice(7).split(",") : ["#2563eb", "#06b6d4"];
  const [customStart, setCustomStart] = useState(initialCustomColors[0] || "#2563eb");
  const [customEnd, setCustomEnd] = useState(initialCustomColors[1] || "#06b6d4");
  const form = useForm<ClassroomSettingsValues>({
    resolver: zodResolver(classroomSettingsSchema),
    defaultValues: {
      name: classroom.name, grade: classroom.grade, customGradeName: classroom.customGradeName,
      roomNumber: classroom.roomNumber, subjectId: classroom.subjectId,
      customSubjectName: classroom.customSubjectName, theme: classroom.theme || CLASSROOM_THEME_PRESETS[0].value,
    },
  });
  const values = form.watch();
  const identity = buildClassroomRoomIdentity(values);

  const save = form.handleSubmit(async (data) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/classrooms/${classroom.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error(await response.text());
      toast({ title: "บันทึกการตั้งค่าห้องเรียนแล้ว" });
      router.refresh();
    } catch { toast({ title: "บันทึกไม่สำเร็จ", description: "กรุณาตรวจข้อมูลแล้วลองใหม่", variant: "destructive" }); }
    finally { setLoading(false); }
  });

  const duplicate = async () => {
    setLoading(true);
    try { const response = await fetch(`/api/classrooms/${classroom.id}/duplicate`, { method: "POST" }); if (!response.ok) throw new Error(); const result = await response.json(); router.push(`/dashboard/classrooms/${result.classroom.id}/settings`); }
    catch { toast({ title: "ทำสำเนาไม่สำเร็จ", variant: "destructive" }); } finally { setLoading(false); }
  };
  const resetPoints = async () => {
    setLoading(true);
    try { const response = await fetch(`/api/classrooms/${classroom.id}/points/reset`, { method: "POST" }); if (!response.ok) throw new Error(); toast({ title: "รีเซ็ตแต้มพฤติกรรมแล้ว" }); }
    catch { toast({ title: "รีเซ็ตไม่สำเร็จ", variant: "destructive" }); } finally { setLoading(false); }
  };
  const remove = async () => {
    setLoading(true);
    try { const response = await fetch(`/api/classrooms/${classroom.id}`, { method: "DELETE" }); if (!response.ok) throw new Error(); router.push("/dashboard/classrooms"); router.refresh(); }
    catch { toast({ title: "ลบห้องเรียนไม่สำเร็จ", variant: "destructive" }); } finally { setLoading(false); }
  };

  return <main className="mx-auto w-full max-w-6xl space-y-6 pb-24">
    <div className="flex items-center justify-between gap-4"><div><Button asChild variant="ghost" className="mb-2 -ml-3"><Link href={`/dashboard/classrooms/${classroom.id}`}><ArrowLeft />กลับไปห้องเรียน</Link></Button><h1 className="text-3xl font-black text-slate-950">ตั้งค่าห้องเรียน</h1><p className="text-slate-500">จัดการข้อมูลและรูปลักษณ์ของห้องจากหน้าเดียว</p></div><Button onClick={save} disabled={loading}><Save />บันทึกการแก้ไข</Button></div>
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <section className="rounded-3xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-black">ข้อมูลพื้นฐาน</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label>ชื่อห้องเรียน</Label><Input className="mt-2" {...form.register("name")} />{form.formState.errors.name ? <p className="mt-1 text-xs text-red-600">{form.formState.errors.name.message}</p> : null}</div>
          <div><Label>ระดับชั้น</Label><Select value={gradeMode} onValueChange={(value) => { setGradeMode(value); form.setValue("grade", value === NO_GRADE_VALUE || value === CUSTOM_GRADE_VALUE ? null : value); form.setValue("customGradeName", value === CUSTOM_GRADE_VALUE ? values.customGradeName || "" : null); }}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NO_GRADE_VALUE}>ยังไม่ระบุ</SelectItem>{CLASSROOM_GRADE_OPTIONS.map((grade) => <SelectItem value={grade} key={grade}>{grade}</SelectItem>)}<SelectItem value={CUSTOM_GRADE_VALUE}>กำหนดเอง…</SelectItem></SelectContent></Select>{gradeMode === CUSTOM_GRADE_VALUE ? <Input className="mt-2" placeholder="เช่น ห้องเรียนพิเศษ" {...form.register("customGradeName")} /> : null}</div>
          <div><Label>เลข/รหัสห้อง</Label><Input className="mt-2" placeholder="เช่น 13, A, EP1" {...form.register("roomNumber")} /></div>
          <div className="sm:col-span-2"><Label>วิชา</Label><Select value={subjectMode} onValueChange={(value) => { setSubjectMode(value); form.setValue("subjectId", value === NO_SUBJECT || value === CUSTOM_SUBJECT ? null : value); form.setValue("customSubjectName", value === CUSTOM_SUBJECT ? values.customSubjectName || "" : null); }}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NO_SUBJECT}>ยังไม่ระบุวิชา</SelectItem>{CORE_SUBJECT_OPTIONS.map((id) => <SelectItem key={id} value={id}>{getCanonicalSubjectById(id)?.displayNameTh || id}</SelectItem>)}<SelectItem value={CUSTOM_SUBJECT}>กรอกชื่อวิชาเอง…</SelectItem></SelectContent></Select>{subjectMode === CUSTOM_SUBJECT ? <Input className="mt-2" placeholder="ชื่อวิชา" {...form.register("customSubjectName")} /> : null}</div>
        </div></section>
        <section className="rounded-3xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-black">ธีมสีห้อง</h2><p className="text-sm text-slate-500">เลือก 1 จาก 16 ธีม สีจะใช้กับการ์ดและหัวห้องเรียน</p><div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{CLASSROOM_THEME_PRESETS.map((preset) => <button key={preset.value} type="button" onClick={() => form.setValue("theme", preset.value)} className={`rounded-2xl border-2 p-2 text-left transition ${values.theme === preset.value ? "border-slate-950 ring-2 ring-slate-300" : "border-transparent"}`}><span className={`block h-16 rounded-xl bg-gradient-to-br ${preset.value}`} /><span className="mt-2 block text-xs font-bold">{preset.name}</span></button>)}</div><details className="mt-5 rounded-2xl border p-4"><summary className="cursor-pointer font-bold">สีไล่ระดับกำหนดเอง (ขั้นสูง)</summary><div className="mt-4 flex items-center gap-4"><input type="color" value={customStart} onChange={(e) => { setCustomStart(e.target.value); form.setValue("theme", `custom:${e.target.value},${customEnd}`); }} className="h-12 w-20" /><span>ถึง</span><input type="color" value={customEnd} onChange={(e) => { setCustomEnd(e.target.value); form.setValue("theme", `custom:${customStart},${e.target.value}`); }} className="h-12 w-20" /></div></details></section>
        <section className="rounded-3xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-black">การเชื่อมต่อ</h2><p className="text-sm text-slate-500">ดูสถานะและจัดการ Google Sheets กับ LINE ในหน้าภาพรวมของห้อง</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><Button asChild variant="outline" className="justify-between"><Link href={`/dashboard/classrooms/${classroom.id}?tab=overview`}><span className="flex items-center gap-2"><BookOpen />Google Sheets</span><span className="flex items-center gap-2 text-xs">{classroom.gradebookSheet?.connection.status === "active" ? "เชื่อมต่อแล้ว" : "ยังไม่เชื่อมต่อ"}<ExternalLink /></span></Link></Button><Button asChild variant="outline" className="justify-between"><Link href={`/dashboard/classrooms/${classroom.id}?tab=overview`}><span className="flex items-center gap-2"><MessageCircleMore />LINE</span><span className="flex items-center gap-2 text-xs">{classroom._count.lineBotGroups > 0 ? `เชื่อม ${classroom._count.lineBotGroups} กลุ่ม` : "ยังไม่เชื่อมต่อ"}<ExternalLink /></span></Link></Button></div></section>
        <section className="rounded-3xl border bg-white p-6 shadow-sm"><h2 className="text-lg font-black">ขั้นสูง</h2><div className="mt-4 flex flex-wrap gap-3"><Button type="button" variant="outline" onClick={duplicate} disabled={loading}><Copy />ทำสำเนาห้องเรียน</Button><Button type="button" variant="outline" onClick={resetPoints} disabled={loading}><RotateCcw />รีเซ็ตแต้มพฤติกรรม</Button></div></section>
        <section className="rounded-3xl border border-red-200 bg-red-50 p-6"><h2 className="text-lg font-black text-red-800">พื้นที่อันตราย</h2><p className="mt-1 text-sm text-red-700">พิมพ์ชื่อ “{classroom.name}” เพื่อเปิดปุ่มลบถาวร</p><div className="mt-4 flex flex-col gap-3 sm:flex-row"><Input value={deleteName} onChange={(e) => setDeleteName(e.target.value)} className="bg-white" /><Button type="button" variant="destructive" disabled={loading || deleteName !== classroom.name} onClick={remove}><Trash2 />ลบห้องเรียน</Button></div></section>
      </div>
      <aside className="lg:sticky lg:top-6 lg:self-start"><div className={`overflow-hidden rounded-3xl bg-gradient-to-br text-white shadow-xl ${getThemeBgClass(values.theme)}`} style={getThemeBgStyle(values.theme)}><div className="flex min-h-52 items-center justify-center p-8 text-center"><div><div className="text-6xl font-black leading-none">{identity.primary}</div><div className="mt-2 text-sm font-bold text-white/80">{identity.secondary}</div></div></div><div className="bg-white p-5 text-slate-900"><p className="text-xs font-bold uppercase text-slate-400">ตัวอย่างการ์ดห้อง</p><p className="mt-1 truncate text-xl font-black">{values.name || "ชื่อห้องเรียน"}</p></div></div></aside>
    </form><div className="fixed inset-x-0 bottom-0 z-40 border-t bg-white/95 p-3 backdrop-blur lg:hidden"><Button onClick={save} disabled={loading} className="w-full"><Save />บันทึกการแก้ไข</Button></div>
  </main>;
}
