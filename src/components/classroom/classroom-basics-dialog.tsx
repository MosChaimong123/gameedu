"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { CLASSROOM_GRADE_OPTIONS } from "@/lib/classroom-grade-options";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";
import { CORE_SUBJECT_OPTIONS } from "@/lib/lessons/lesson-curriculum-context";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { classroomSettingsSchema } from "@/lib/classroom-settings-schema";
import { useLanguage } from "@/components/providers/language-provider";
import type { ClassroomDashboardViewModel } from "@/lib/services/classroom-dashboard/classroom-dashboard.types";

type Basics = Pick<ClassroomDashboardViewModel, "id" | "name" | "grade" | "customGradeName" | "roomNumber" | "subjectId" | "customSubjectName" | "theme">;
type Values = { name: string; grade: string; customGradeName: string; roomNumber: string; subjectId: string; customSubjectName: string; theme: string };
const initial = (classroom: Basics): Values => ({
    name: classroom.name,
    grade: classroom.grade || "",
    customGradeName: classroom.customGradeName || "",
    roomNumber: classroom.roomNumber || "",
    subjectId: classroom.subjectId || "",
    customSubjectName: classroom.customSubjectName || "",
    theme: classroom.theme || CLASSROOM_THEME_PRESETS[0].value,
});

export function ClassroomBasicsDialog({ classroom, open, onOpenChange, onSaved }: { classroom: Basics; open: boolean; onOpenChange: (value: boolean) => void; onSaved: () => Promise<void> }) {
    const { language } = useLanguage();
    const th = language === "th";
    const { toast } = useToast();
    const [values, setValues] = useState<Values>(() => initial(classroom));
    const [busy, setBusy] = useState(false);
    const [gradeMode, setGradeMode] = useState(classroom.customGradeName ? "custom" : classroom.grade || "none");
    const [subjectMode, setSubjectMode] = useState(classroom.customSubjectName ? "custom" : classroom.subjectId || "none");
    const previous = useRef({ open: false, classId: classroom.id });
    useEffect(() => {
        if (open && (!previous.current.open || previous.current.classId !== classroom.id)) {
            setValues(initial(classroom));
            setGradeMode(classroom.customGradeName ? "custom" : classroom.grade || "none");
            setSubjectMode(classroom.customSubjectName ? "custom" : classroom.subjectId || "none");
        }
        previous.current = { open, classId: classroom.id };
    }, [open, classroom]);
    const update = (key: keyof Values, value: string) => setValues((current) => ({ ...current, [key]: value }));
    const save = async () => {
        const parsed = classroomSettingsSchema.safeParse({
            name: values.name,
            grade: values.grade || null,
            customGradeName: values.customGradeName || null,
            roomNumber: values.roomNumber || null,
            subjectId: values.subjectId || null,
            customSubjectName: values.customSubjectName || null,
            theme: values.theme,
        });
        if (!parsed.success) { toast({ title: parsed.error.issues[0]?.message || "Invalid classroom", variant: "destructive" }); return; }
        setBusy(true);
        try {
            const response = await fetch(`/api/classrooms/${classroom.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
            if (!response.ok) throw new Error("save_failed");
            await onSaved();
            onOpenChange(false);
            toast({ title: th ? "บันทึกข้อมูลห้องแล้ว" : "Classroom updated" });
        } catch {
            toast({ title: th ? "บันทึกไม่สำเร็จ" : "Could not save classroom", variant: "destructive" });
        } finally { setBusy(false); }
    };
    const customTheme = values.theme.startsWith("custom:");
    const [startColor, endColor] = customTheme ? values.theme.slice(7).split(",") : ["#2563eb", "#ec4899"];
    return <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] w-[min(94vw,38rem)] overflow-y-auto rounded-2xl">
            <DialogHeader><DialogTitle>{th ? "แก้ข้อมูลห้อง" : "Edit classroom"}</DialogTitle><DialogDescription>{th ? "ชื่อ ชั้น วิชา และสีของห้อง" : "Name, grade, subject and theme"}</DialogDescription></DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">{th ? "ชื่อห้อง" : "Classroom name"}<Input className="mt-1 h-11" value={values.name} onChange={(event) => update("name", event.target.value)} maxLength={120} /></label>
                <label className="text-sm font-semibold">{th ? "ระดับชั้น" : "Grade"}<select className="mt-1 h-11 w-full rounded-lg border px-3" value={gradeMode} onChange={(event) => { const next = event.target.value; setGradeMode(next); setValues((current) => ({ ...current, grade: next === "custom" || next === "none" ? "" : next, customGradeName: next === "custom" ? current.customGradeName : "" })); }}><option value="none">{th ? "ยังไม่ระบุ" : "None"}</option>{CLASSROOM_GRADE_OPTIONS.map((grade) => <option key={grade} value={grade}>{grade}</option>)}<option value="custom">{th ? "กำหนดเอง" : "Custom"}</option></select>{gradeMode === "custom" ? <Input className="mt-2 h-11" value={values.customGradeName} onChange={(event) => update("customGradeName", event.target.value)} maxLength={40} /> : null}</label>
                <label className="text-sm font-semibold">{th ? "เลขห้อง" : "Room number"}<Input className="mt-1 h-11" value={values.roomNumber} onChange={(event) => update("roomNumber", event.target.value)} maxLength={16} /></label>
                <label className="text-sm font-semibold sm:col-span-2">{th ? "วิชา" : "Subject"}<select className="mt-1 h-11 w-full rounded-lg border px-3" value={subjectMode} onChange={(event) => { const next = event.target.value; setSubjectMode(next); setValues((current) => ({ ...current, subjectId: next === "custom" || next === "none" ? "" : next, customSubjectName: next === "custom" ? current.customSubjectName : "" })); }}><option value="none">{th ? "ยังไม่ระบุ" : "None"}</option>{CORE_SUBJECT_OPTIONS.map((id) => <option key={id} value={id}>{getCanonicalSubjectById(id)?.displayNameTh || id}</option>)}<option value="custom">{th ? "กรอกชื่อวิชาเอง" : "Custom subject"}</option></select>{subjectMode === "custom" ? <Input className="mt-2 h-11" value={values.customSubjectName} onChange={(event) => update("customSubjectName", event.target.value)} maxLength={120} /> : null}</label>
                <label className="text-sm font-semibold sm:col-span-2">{th ? "ธีมสีห้อง" : "Classroom theme"}<select className="mt-1 h-11 w-full rounded-lg border px-3" value={customTheme ? "custom" : values.theme} onChange={(event) => update("theme", event.target.value === "custom" ? `custom:${startColor},${endColor}` : event.target.value)}>{CLASSROOM_THEME_PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.name}</option>)}<option value="custom">{th ? "สีที่กำหนดเอง" : "Custom colors"}</option></select></label>
                {customTheme ? <div className="flex gap-4 sm:col-span-2"><label className="text-sm">{th ? "สีต้น" : "Start"}<input type="color" className="ml-2 h-11 w-16" value={startColor} onChange={(event) => update("theme", `custom:${event.target.value},${endColor}`)} /></label><label className="text-sm">{th ? "สีปลาย" : "End"}<input type="color" className="ml-2 h-11 w-16" value={endColor} onChange={(event) => update("theme", `custom:${startColor},${event.target.value}`)} /></label></div> : null}
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{th ? "ยกเลิก" : "Cancel"}</Button><Button type="button" disabled={busy} onClick={() => void save()}>{th ? "บันทึก" : "Save"}</Button></DialogFooter>
        </DialogContent>
    </Dialog>;
}
