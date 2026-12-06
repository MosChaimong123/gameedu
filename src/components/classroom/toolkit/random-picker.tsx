"use client";

import { useState } from "react";
import type { Student } from "@prisma/client";
import { Shuffle, Trophy, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/components/providers/language-provider";
import { getThemeBgStyle, getThemeHorizontalBgClass } from "@/lib/classroom-utils";

interface RandomPickerProps {
    students: Student[];
    theme: string;
    onClose: () => void;
    onSelect?: (student: Student) => void;
}

export function RandomPicker({ students, theme, onClose, onSelect }: RandomPickerProps) {
    const { t } = useLanguage();
    const [running, setRunning] = useState(false);
    const [currentStudent, setCurrentStudent] = useState<Student | null>(null);
    const [winner, setWinner] = useState<Student | null>(null);

    const pickRandom = () => {
        if (students.length === 0 || running) return;
        setRunning(true);
        setWinner(null);

        let counter = 0;
        const maxIterations = 20 + Math.floor(Math.random() * 10);
        const interval = window.setInterval(() => {
            setCurrentStudent(students[Math.floor(Math.random() * students.length)]);
            counter += 1;
            if (counter < maxIterations) return;

            window.clearInterval(interval);
            const selected = students[Math.floor(Math.random() * students.length)];
            setCurrentStudent(selected);
            setWinner(selected);
            setRunning(false);
            onSelect?.(selected);
        }, 100);
    };

    const themeButton = `${getThemeHorizontalBgClass(theme)} border-0 text-white shadow-md hover:opacity-95`;
    const initial = currentStudent?.name.trim().charAt(0).toUpperCase() || "?";

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent size="wide" showCloseButton={false} className="flex max-h-[calc(100dvh-32px)] flex-col gap-0 overflow-hidden overscroll-contain rounded-2xl border-slate-200 p-0 shadow-2xl">
                <button type="button" onClick={onClose} className="absolute right-3 top-3 z-10 rounded-full bg-white p-2 text-slate-600 shadow-sm ring-1 ring-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500" aria-label={t("close")}>
                    <X className="h-5 w-5" />
                </button>

                <div className="border-b border-slate-100 px-5 pb-4 pt-6 text-center">
                    <DialogTitle id="random-picker-title" className="text-xl font-extrabold text-slate-900 sm:text-2xl">{t("randomPicker")}</DialogTitle>
                    <DialogDescription className="mt-1 text-sm text-slate-600">{t("randomPickerSubtitle", { count: students.length })}</DialogDescription>
                </div>

                <div className="mx-auto flex min-h-64 w-full max-w-4xl flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-5 py-8">
                    {winner ? <Trophy className="h-9 w-9 text-amber-500" aria-hidden /> : null}
                    {currentStudent ? (
                        <>
                            <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-slate-200 bg-slate-100 text-4xl font-black text-slate-700" aria-hidden>{initial}</div>
                            <p className="max-w-full truncate text-center text-xl font-black text-slate-950">{currentStudent.name}</p>
                            {winner ? <p className="text-sm font-semibold text-emerald-700">{t("randomPickerChosenSubtitle")}</p> : null}
                        </>
                    ) : (
                        <div className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400">
                            <Shuffle className="h-12 w-12" aria-hidden />
                        </div>
                    )}
                </div>

                <div className="border-t border-slate-100 bg-slate-50 px-4 py-4">
                    <div className={winner ? "grid gap-2 sm:grid-cols-2" : "grid"}>
                        <Button size="lg" onClick={pickRandom} disabled={running || students.length === 0} className={`h-12 rounded-xl text-base font-bold ${themeButton}`} style={getThemeBgStyle(theme)}>
                            {running ? t("randomPickerSpinning") : winner ? t("pickAnother") : t("randomPicker")}
                        </Button>
                        {winner ? <Button size="lg" variant="outline" onClick={onClose} className="h-12 rounded-xl font-bold">{t("close")}</Button> : null}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
