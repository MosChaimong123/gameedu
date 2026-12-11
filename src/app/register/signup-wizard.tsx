"use client"

import { useState } from "react"
import Link from "next/link"
import { GraduationCap, User, Loader2, CheckCircle2 } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { useLanguage } from "@/components/providers/language-provider"
import { useAuthProvidersStatus } from "@/lib/auth/use-auth-providers-status"
import { signInWithGoogleRole } from "@/lib/auth/google-sign-in-client"
import { getLocalizedAuthErrorMessage } from "@/lib/ui-error-messages"

type Role = "STUDENT" | "TEACHER"

export default function SignupWizard({ presetRole = null }: { presetRole?: Role | null }) {
    const { t, language } = useLanguage()
    const searchParams = useSearchParams()
    const callbackUrl = searchParams.get("callbackUrl")
    const urlError = searchParams.get("error")
    const [role, setRole] = useState<Role | null>(presetRole)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")
    const { loading, googleEnabled } = useAuthProvidersStatus()

    function startSignup() {
        if (!role) return
        setBusy(true)
        setError("")
        void signInWithGoogleRole(role, callbackUrl, "signup").catch(() => {
            setError(t("signupGoogleIntentFailed"))
            setBusy(false)
        })
    }

    return (
        <div className="w-full space-y-6">
            <div className="space-y-2 text-center">
                <h2 className="text-2xl font-bold tracking-tight text-slate-800">{t("signupWhoAreYou")}</h2>
                <p className="text-sm text-slate-500">{t("signupGoogleOnlyHint")}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <RoleCard icon={<GraduationCap className="mb-3 h-10 w-10 text-emerald-500" />} title={t("signupRoleStudent")} description={t("signupRoleStudentDesc")} selected={role === "STUDENT"} onClick={() => setRole("STUDENT")} />
                <RoleCard icon={<User className="mb-3 h-10 w-10 text-purple-500" />} title={t("signupRoleTeacher")} description={t("signupRoleTeacherDesc")} selected={role === "TEACHER"} onClick={() => setRole("TEACHER")} />
            </div>
            {role && googleEnabled && <Button type="button" disabled={busy || loading} onClick={startSignup} className="h-11 w-full rounded-xl bg-brand-pink font-bold text-white">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("signupWithGoogle")}</Button>}
            {role && !loading && !googleEnabled && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center text-sm text-amber-800">{t("signupGoogleOnlyUnavailable")}</p>}
            {(error || urlError) && <p role="alert" aria-live="assertive" className="text-center text-sm text-red-600">{error || getLocalizedAuthErrorMessage(urlError, language, t)}</p>}
            <p className="text-center text-xs text-slate-500">{t("signupLegalPrefix")} <Link href="/terms" className="font-semibold underline">{t("signupLegalTerms")}</Link> {t("signupLegalAnd")} <Link href="/privacy" className="font-semibold underline">{t("signupLegalPrivacy")}</Link>{t("signupLegalSuffix")}</p>
        </div>
    )
}

function RoleCard({ icon, title, description, selected, onClick }: { icon: React.ReactNode; title: string; description: string; selected: boolean; onClick: () => void }) {
    return <button type="button" aria-pressed={selected} onClick={onClick} className={`relative flex w-full flex-col items-center rounded-xl border-2 p-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-pink ${selected ? "border-brand-pink bg-brand-pink/10" : "border-slate-200 bg-white hover:border-brand-pink/50"}`}>
        {selected && <CheckCircle2 aria-hidden className="absolute right-3 top-3 h-5 w-5 text-brand-pink" />}
        {icon}<span className="font-bold text-slate-800">{title}</span><span className="mt-1 text-sm text-slate-500">{description}</span>
    </button>
}
