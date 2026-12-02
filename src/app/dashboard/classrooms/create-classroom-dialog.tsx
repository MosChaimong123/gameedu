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

const NO_SUBJECT_VALUE = "__none__";

type ClassroomCreateResponse = {
    id?: string;
};

export function CreateClassroomDialog() {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [grade, setGrade] = useState("");
    const [subjectId, setSubjectId] = useState(NO_SUBJECT_VALUE);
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
                    grade,
                    subjectId: subjectId === NO_SUBJECT_VALUE ? null : subjectId,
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
            setGrade("");
            setSubjectId(NO_SUBJECT_VALUE);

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
            <DialogContent className="sm:max-w-[425px]">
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
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="grade" className="text-right">
                                {t("classroomFieldGrade")}
                            </Label>
                            <Input
                                id="grade"
                                value={grade}
                                onChange={(e) => setGrade(e.target.value)}
                                className="col-span-3"
                                placeholder={t("classroomGradePlaceholder")}
                            />
                        </div>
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
