"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useLanguage } from "@/components/providers/language-provider";
import { getCanonicalSubjectById } from "@/lib/curriculum/subject-catalog";
import { CORE_SUBJECT_OPTIONS } from "@/lib/lessons/lesson-curriculum-context";
import { CLASSROOM_GRADE_OPTIONS, CUSTOM_GRADE_VALUE, NO_GRADE_VALUE } from "@/lib/classroom-grade-options";
import { CLASSROOM_THEME_PRESETS, DEFAULT_CLASSROOM_THEME } from "@/lib/classroom-theme-presets";
import { buildClassroomRoomIdentity } from "@/lib/classroom-room-identity";

const NO_SUBJECT_VALUE = "__none__";
const CUSTOM_SUBJECT_VALUE = "__custom__";

type ClassroomCreateResponse = {
    id?: string;
};

export function CreateClassroomDialog() {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [grade, setGrade] = useState("");
    const [customGradeName, setCustomGradeName] = useState("");
    const [roomNumber, setRoomNumber] = useState("");
    const [subjectId, setSubjectId] = useState(NO_SUBJECT_VALUE);
    const [customSubjectName, setCustomSubjectName] = useState("");
    const [theme, setTheme] = useState<string>(DEFAULT_CLASSROOM_THEME);
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const { toast } = useToast();
    const { t, language } = useLanguage();

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const res = await fetch("/api/classrooms", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    grade: grade === NO_GRADE_VALUE || grade === CUSTOM_GRADE_VALUE ? null : grade,
                    customGradeName: grade === CUSTOM_GRADE_VALUE ? customGradeName : null,
                    roomNumber,
                    subjectId: subjectId === NO_SUBJECT_VALUE || subjectId === CUSTOM_SUBJECT_VALUE ? null : subjectId,
                    customSubjectName: subjectId === CUSTOM_SUBJECT_VALUE ? customSubjectName : null,
                    theme,
                })
            });

            if (!res.ok) throw new Error();

            const classroom = (await res.json()) as ClassroomCreateResponse;

            toast({
                title: t("classroomCreateSuccessTitle"),
                description: t("classroomCreateSuccessDesc"),
            });

            setOpen(false);
            setName("");
            setGrade(NO_GRADE_VALUE);
            setCustomGradeName("");
            setRoomNumber("");
            setSubjectId(NO_SUBJECT_VALUE);
            setCustomSubjectName("");
            setTheme(DEFAULT_CLASSROOM_THEME);

            if (classroom.id) {
                router.push(`/dashboard/classrooms/${classroom.id}`);
            } else {
                router.refresh();
            }
        } catch {
            toast({
                title: t("classroomCreateFailTitle"),
                description: t("classroomCreateFailDesc"),
                variant: "destructive"
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    {t("classroomDialogNewButton")}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>{t("classroomDialogTitle")}</DialogTitle>
                    <DialogDescription>
                        {t("classroomDialogDesc")}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={onSubmit}>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="name" className="text-right">
                                {t("classroomFieldName")}
                            </Label>
                            <Input
                                id="name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="col-span-3"
                                placeholder={t("classroomNamePlaceholder")}
                                required
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="subject" className="text-right">
                                {t("classroomSubjectLabel")}
                            </Label>
                            <Select value={subjectId} onValueChange={setSubjectId}>
                                <SelectTrigger id="subject" className="col-span-3">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NO_SUBJECT_VALUE}>{t("classroomSubjectNotSet")}</SelectItem>
                                    {CORE_SUBJECT_OPTIONS.map((optionId) => (
                                        <SelectItem key={optionId} value={optionId}>
                                            {language === "th"
                                                ? getCanonicalSubjectById(optionId)?.displayNameTh ?? optionId
                                                : getCanonicalSubjectById(optionId)?.displayNameEn ?? optionId}
                                        </SelectItem>
                                    ))}
                                    <SelectItem value={CUSTOM_SUBJECT_VALUE}>กรอกชื่อวิชาเอง…</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {subjectId === CUSTOM_SUBJECT_VALUE ? (
                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label className="text-right">ชื่อวิชา</Label>
                                <Input value={customSubjectName} onChange={(e) => setCustomSubjectName(e.target.value)} className="col-span-3" required />
                            </div>
                        ) : null}
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="grade" className="text-right">
                                {t("classroomFieldGrade")}
                            </Label>
                            <Select value={grade || NO_GRADE_VALUE} onValueChange={setGrade}><SelectTrigger id="grade" className="col-span-3"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={NO_GRADE_VALUE}>ยังไม่ระบุ</SelectItem>{CLASSROOM_GRADE_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}<SelectItem value={CUSTOM_GRADE_VALUE}>กำหนดเอง…</SelectItem></SelectContent></Select>
                        </div>
                        {grade === CUSTOM_GRADE_VALUE ? <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">ระดับชั้น</Label><Input value={customGradeName} onChange={(e) => setCustomGradeName(e.target.value)} className="col-span-3" required /></div> : null}
                        <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">เลขห้อง</Label><Input value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} className="col-span-3" placeholder="เช่น 13, A, EP1" /></div>
                        <div className="grid grid-cols-4 gap-4"><Label className="pt-2 text-right">ตัวอย่าง</Label><div className={`col-span-3 flex min-h-28 items-center justify-center rounded-2xl bg-gradient-to-br text-white ${theme}`}><div className="text-center"><div className="text-4xl font-black">{buildClassroomRoomIdentity({ name: name || "ห้องเรียน", grade: grade === CUSTOM_GRADE_VALUE ? null : grade, customGradeName: grade === CUSTOM_GRADE_VALUE ? customGradeName : null, roomNumber }).primary}</div><div className="text-xs font-bold text-white/80">{buildClassroomRoomIdentity({ name: name || "ห้องเรียน", grade: grade === CUSTOM_GRADE_VALUE ? null : grade, customGradeName: grade === CUSTOM_GRADE_VALUE ? customGradeName : null, roomNumber }).secondary}</div></div></div></div>
                        <div className="grid grid-cols-4 gap-4"><Label className="pt-2 text-right">ธีมสี</Label><div className="col-span-3 grid grid-cols-4 gap-2">{CLASSROOM_THEME_PRESETS.map((preset) => <button key={preset.value} type="button" title={preset.name} onClick={() => setTheme(preset.value)} className={`h-9 rounded-lg bg-gradient-to-br ${preset.value} ${theme === preset.value ? "ring-2 ring-slate-950 ring-offset-2" : ""}`} />)}</div></div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" disabled={loading}>
                            {loading ? t("classroomCreating") : t("classroomCreateSubmit")}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
