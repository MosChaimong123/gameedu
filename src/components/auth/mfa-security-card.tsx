"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Status = {
  totpEnabled: boolean;
  recoveryCodesRemaining: number;
};

export function MfaSecurityCard() {
  const { t } = useLanguage();
  const [status, setStatus] = useState<Status | null>(null);
  const [password, setPassword] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/mfa/status", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const nextStatus: Status = await response.json();
      if (active) setStatus(nextStatus);
    });
    return () => { active = false; };
  }, []);

  async function regenerate() {
    setError("");
    const response = await fetch("/api/auth/mfa/recovery-codes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword: password || undefined }),
    });
    if (response.ok) setRecoveryCodes((await response.json()).recoveryCodes);
    else setError(t("mfaRecoveryRegenerateFailed"));
  }

  return (
    <Card className="rounded-3xl border-slate-200 shadow-sm lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-cyan-600" />{t("mfaTitle")}</CardTitle>
        <CardDescription>{t("mfaDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {status && (
          <div className="rounded-2xl bg-slate-50 p-4 text-sm">
            <p><span>{t("mfaAuthenticatorMethod")}: </span><strong>{t(status.totpEnabled ? "mfaTotpEnabled" : "mfaTotpDisabled")}</strong></p>
            <p>{t("mfaRecoveryRemaining")}: <strong>{status.recoveryCodesRemaining}</strong></p>
          </div>
        )}
        {!status?.totpEnabled && <Button asChild><Link href="/auth/mfa/setup">{t("mfaSetupAuthenticator")}</Link></Button>}
        {status?.totpEnabled && <Button type="button" variant="outline" onClick={() => void regenerate()}>{t("mfaRegenerateRecovery")}</Button>}
        <div>
          <label className="sr-only" htmlFor="mfa-security-password">{t("securityCurrentPassword")}</label>
          <Input id="mfa-security-password" name="current-password" type="password" autoComplete="current-password" placeholder={t("securityCurrentPassword")} value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        {recoveryCodes.length > 0 && <pre className="grid grid-cols-2 gap-2 overflow-x-auto rounded-xl bg-slate-950 p-4 text-center text-white">{recoveryCodes.map((code) => <span key={code}>{code}</span>)}</pre>}
        {error && <p role="alert" aria-live="assertive" className="text-sm text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}
