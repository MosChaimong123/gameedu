"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GraduationCap, User } from "lucide-react";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { useLanguage } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { appendCallbackUrl } from "@/lib/auth/callback-url";
import { cn } from "@/lib/utils";
import LoginForm from "@/app/login/login-form";
import SignupWizard from "@/app/register/signup-wizard";
import { isPublicSignupEnabledClient } from "@/lib/auth/signup-policy-client";
import { getLocalizedAuthErrorMessage } from "@/lib/ui-error-messages";

function RolePickCard({
    icon,
    title,
    description,
    onClick,
}: {
    icon: React.ReactNode;
    title: string;
    description: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "flex w-full flex-col items-center rounded-xl border-2 border-slate-200 bg-white p-6 text-center transition-all hover:border-indigo-400 hover:shadow-md"
            )}
        >
            {icon}
            <h3 className="mt-3 text-lg font-bold text-slate-800">{title}</h3>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
        </button>
    );
}

export function UnifiedAuthFlow() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { t, language } = useLanguage();

    const mode = searchParams.get("mode");
    const callbackUrl = searchParams.get("callbackUrl");
    const authError = searchParams.get("error");
    const audienceRaw = searchParams.get("audience");
    const audience =
        audienceRaw === "teacher" ? "teacher" : audienceRaw === "student" ? "student" : null;
    const isRegister = mode === "register";
    const signupEnabled = isPublicSignupEnabledClient();

    React.useEffect(() => {
        if (isRegister && !signupEnabled) {
            router.replace(appendCallbackUrl("/login", callbackUrl));
        }
    }, [isRegister, signupEnabled, router, callbackUrl]);

    if (isRegister && !signupEnabled) {
        return null;
    }

    if (isRegister) {
        const preset =
            audience === "teacher" ? ("TEACHER" as const) : audience === "student" ? ("STUDENT" as const) : null;
        return (
            <AuthSplitLayout mode="register" loginHref={appendCallbackUrl("/login", callbackUrl)}>
                <SignupWizard presetRole={preset} />
            </AuthSplitLayout>
        );
    }

    if (!audience && audienceRaw !== "admin") {
        return (
            <AuthSplitLayout mode="login">
                <div className="space-y-6">
                    {authError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{getLocalizedAuthErrorMessage(authError, language, t)}</p> : null}
                    <div className="space-y-1 text-center">
                        <h3 className="text-lg font-bold text-slate-800">{t("authEntryTitle")}</h3>
                        <p className="text-sm text-slate-500">{t("authEntrySubtitle")}</p>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                        <RolePickCard
                            icon={<User className="h-10 w-10 text-purple-500" />}
                            title={t("authEntryTeacher")}
                            description={t("authEntryTeacherDesc")}
                            onClick={() => router.replace(appendCallbackUrl("/login?audience=teacher", callbackUrl))}
                        />
                        <RolePickCard
                            icon={<GraduationCap className="h-10 w-10 text-emerald-500" />}
                            title={t("authEntryStudent")}
                            description={t("authEntryStudentDesc")}
                            onClick={() => router.replace(appendCallbackUrl("/login?audience=student", callbackUrl))}
                        />
                    </div>
                    <p className="text-center text-xs text-slate-500">
                        <Link href={appendCallbackUrl("/login?audience=admin", callbackUrl)} className="rounded font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-pink">
                            {t("authEntryAdmin")}
                        </Link>
                    </p>
                </div>
            </AuthSplitLayout>
        );
    }

    const selectedAudience = audienceRaw === "admin" ? "admin" : audience!;
    return (
        <AuthSplitLayout
            mode="login"
        >
            <div className="space-y-4">
                <Button
                    variant="ghost"
                    size="sm"
                    className="mb-2 -ml-2 w-fit"
                    onClick={() => router.replace(appendCallbackUrl("/login", callbackUrl))}
                >
                    {t("authBackToRolePick")}
                </Button>
                <LoginForm audience={selectedAudience} />
            </div>
        </AuthSplitLayout>
    );
}
