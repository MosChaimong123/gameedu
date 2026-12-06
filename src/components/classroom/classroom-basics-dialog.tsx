"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { CLASSROOM_GRADE_OPTIONS } from "@/lib/classroom-grade-options";
import { CLASSROOM_THEME_PRESETS } from "@/lib/classroom-theme-presets";
import { CORE_SUBJECT_OPTIONS } from "@/lib/lessons/lesson-curriculum-context";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { classroomSettingsSchema } from "@/lib/classroom-settings-schema";
import { getThemeBgClass, getThemeBgStyle } from "@/lib/classroom-utils";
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
        <DialogContent size="wide" className="w-[calc(100vw-24px)] max-w-[1120px] max-h-[calc(100dvh-32px)] overflow-y-auto overscroll-contain rounded-2xl">
            <DialogHeader><DialogTitle>{th ? "แก้ข้อมูลห้อง" : "Edit classroom"}</DialogTitle><DialogDescription>{th ? "ชื่อ ชั้น วิชา และสีของห้อง" : "Name, grade, subject and theme"}</DialogDescription></DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">{th ? "ชื่อห้อง" : "Classroom name"}<Input className="mt-1 h-11" value={values.name} onChange={(event) => update("name", event.target.value)} maxLength={120} /></label>
                <label className="text-sm font-semibold">{th ? "ระดับชั้น" : "Grade"}<select className="mt-1 h-11 w-full rounded-lg border px-3" value={gradeMode} onChange={(event) => { const next = event.target.value; setGradeMode(next); setValues((current) => ({ ...current, grade: next === "custom" || next === "none" ? "" : next, customGradeName: next === "custom" ? current.customGradeName : "" })); }}><option value="none">{th ? "ยังไม่ระบุ" : "None"}</option>{CLASSROOM_GRADE_OPTIONS.map((grade) => <option key={grade} value={grade}>{grade}</option>)}<option value="custom">{th ? "กำหนดเอง" : "Custom"}</option></select>{gradeMode === "custom" ? <Input className="mt-2 h-11" value={values.customGradeName} onChange={(event) => update("customGradeName", event.target.value)} maxLength={40} /> : null}</label>
                <label className="text-sm font-semibold">{th ? "เลขห้อง" : "Room number"}<Input className="mt-1 h-11" value={values.roomNumber} onChange={(event) => update("roomNumber", event.target.value)} maxLength={16} /></label>
                <label className="text-sm font-semibold sm:col-span-2">{th ? "วิชา" : "Subject"}<select className="mt-1 h-11 w-full rounded-lg border px-3" value={subjectMode} onChange={(event) => { const next = event.target.value; setSubjectMode(next); setValues((current) => ({ ...current, subjectId: next === "custom" || next === "none" ? "" : next, customSubjectName: next === "custom" ? current.customSubjectName : "" })); }}><option value="none">{th ? "ยังไม่ระบุ" : "None"}</option>{CORE_SUBJECT_OPTIONS.map((id) => <option key={id} value={id}>{getCanonicalSubjectById(id)?.displayNameTh || id}</option>)}<option value="custom">{th ? "กรอกชื่อวิชาเอง" : "Custom subject"}</option></select>{subjectMode === "custom" ? <Input className="mt-2 h-11" value={values.customSubjectName} onChange={(event) => update("customSubjectName", event.target.value)} maxLength={120} /> : null}</label>
                <fieldset className="space-y-3 sm:col-span-2">
                    <legend className="mb-2 text-sm font-semibold">{th ? "ธีมสีห้อง" : "Classroom theme"}</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" role="group" aria-label={th ? "เลือกธีมสีห้อง" : "Choose classroom theme"}>
                        {CLASSROOM_THEME_PRESETS.map((preset) => {
                            const selected = values.theme === preset.value;
                            return <button key={preset.value} type="button" aria-pressed={selected} onClick={() => update("theme", preset.value)} className={`flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${selected ? "border-indigo-500 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                                <span aria-hidden="true" className={`h-7 w-10 shrink-0 rounded-md bg-gradient-to-r ${getThemeBgClass(preset.value)}`} style={getThemeBgStyle(preset.value)} />
                                <span className="min-w-0 flex-1 truncate">{preset.name}</span>
                                {selected ? <Check className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" /> : null}
                            </button>;
                        })}
                        <button type="button" aria-pressed={customTheme} onClick={() => update("theme", customTheme ? values.theme : `custom:${startColor},${endColor}`)} className={`flex min-h-12 min-w-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${customTheme ? "border-indigo-500 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                            <span aria-hidden="true" className="h-7 w-10 shrink-0 rounded-md" style={{ backgroundImage: `linear-gradient(to right, ${startColor}, ${endColor})` }} />
                            <span className="min-w-0 flex-1 truncate">{th ? "กำหนดสีเอง" : "Custom colors"}</span>
                            {customTheme ? <Check className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" /> : null}
                        </button>
                    </div>
                    {customTheme ? <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <label className="flex items-center gap-2 text-sm font-medium">{th ? "สีต้น" : "Start color"}<input type="color" className="h-10 w-14 cursor-pointer rounded-md border border-slate-200 bg-white p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" value={startColor} onChange={(event) => update("theme", `custom:${event.target.value},${endColor}`)} /></label>
                        <label className="flex items-center gap-2 text-sm font-medium">{th ? "สีปลาย" : "End color"}<input type="color" className="h-10 w-14 cursor-pointer rounded-md border border-slate-200 bg-white p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" value={endColor} onChange={(event) => update("theme", `custom:${startColor},${event.target.value}`)} /></label>
                    </div> : null}
                </fieldset>
            </div>
            <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{th ? "ยกเลิก" : "Cancel"}</Button><Button type="button" disabled={busy} onClick={() => void save()}>{th ? "บันทึก" : "Save"}</Button></DialogFooter>
        </DialogContent>
    </Dialog>;
}
