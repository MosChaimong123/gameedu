"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertCircle, Backpack, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "@/components/providers/language-provider";
import { LanguageToggle } from "@/components/language-toggle";
import {
    MAX_STUDENT_LOGIN_CODE_LENGTH,
    STUDENT_LOGIN_CODE_LENGTH,
} from "@/lib/student-login-code";
import { getSafeStudentNextPath } from "@/lib/auth/student-next-path";

export function StudentLoginForm({ isLoggedIn }: { isLoggedIn: boolean }) {
    const [code, setCode] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const router = useRouter();
    const { t } = useLanguage();
    const searchParams = useSearchParams();
    const error = searchParams.get("error");
    const invalidCode = error === "invalid_code";

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!code.trim()) return;
        
        setIsLoading(true);
        const cleanCode = code.trim().toUpperCase();
        const response = await fetch("/api/student/access/exchange", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: cleanCode }),
        });
        if (!response.ok) {
            setIsLoading(false);
            router.replace("/student?error=invalid_code");
            return;
        }
        router.replace(getSafeStudentNextPath(searchParams.get("next")));
    };

    return (
        <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-100 bg-white p-8 shadow-xl animate-in zoom-in-95 duration-500">
            <div className="absolute right-4 top-4 z-20">
                <LanguageToggle />
            </div>
            <div className="flex flex-col items-center justify-center space-y-6 text-center">
                <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center shadow-inner">
                    <Backpack className="w-10 h-10" />
                </div>
                
                <div className="space-y-2">
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">{t("studentPortalTitle")}</h1>
                    <p className="text-slate-500">
                        {t("studentPortalSubtitle", {
                            newLen: STUDENT_LOGIN_CODE_LENGTH,
                        })}
                    </p>
                </div>

                {invalidCode ? (
                    <div className="flex w-full items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{t("joinClassErrInvalidCode")}</span>
                    </div>
                ) : null}

                {isLoggedIn && (
                    <Link href="/student/home" 
                        className="w-full py-4 bg-indigo-50 text-indigo-700 rounded-2xl font-bold flex items-center justify-center gap-2 border border-indigo-100 hover:bg-indigo-100 transition-all mb-2">
                        <LayoutDashboard className="w-5 h-5" />
                        {t("studentPortalGoDashboard")}
                    </Link>
                )}

                <form onSubmit={handleLogin} className="w-full space-y-4 pt-4">
                    <div className="space-y-2">
                        <Input 
                            type="text" 
                            placeholder={t("studentPortalCodePlaceholder")}
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            className="text-center text-2xl tracking-widest font-mono py-6 uppercase placeholder:normal-case placeholder:tracking-normal placeholder:text-sm"
                            maxLength={MAX_STUDENT_LOGIN_CODE_LENGTH}
                            required
                        />
                    </div>
                    <Button 
                        type="submit" 
                        className="w-full py-6 text-lg font-bold bg-indigo-600 hover:bg-indigo-700 shadow-md transition-all rounded-2xl"
                        disabled={
                            isLoading ||
                            code.trim().length !== STUDENT_LOGIN_CODE_LENGTH
                        }
                    >
                        {isLoading ? t("studentPortalSubmitLoading") : t("studentPortalSubmit")}
                    </Button>
                </form>

                <div className="pt-6 border-t border-slate-100 w-full text-xs text-slate-500">
                    <p>
                        {t("studentPortalGmailHintPrefix")}{" "}
                        <Link href="/student" className="font-semibold text-indigo-600 underline hover:text-indigo-800">
                            {t("authStudentCodeCta")}
                        </Link>
                        . {t("studentPortalGmailHintSuffix")}{" "}
                        <Link
                            href="/login?audience=student"
                            className="font-semibold text-indigo-600 underline hover:text-indigo-800"
                        >
                            {t("studentPortalGmailAccountLink")}
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
