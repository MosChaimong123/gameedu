"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, FileSpreadsheet, Loader2, Link2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { GoogleSheetsWorkbookPanel } from "@/components/classroom/google-sheets-workbook-panel";

type ConnectionStatus = {
  configured: boolean;
  connected: boolean;
  availabilityReason: "feature_disabled" | "classroom_not_in_pilot" | "oauth_not_configured" | null;
  connection: null | {
    email: string;
    status: string;
    updatedAt: string;
  };
};

export function GoogleSheetsConnectionPanel({
  classId,
  active,
  hasUnsavedChanges,
}: {
  classId: string;
  active: boolean;
  hasUnsavedChanges: boolean;
}) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  const [statusLoadFailed, setStatusLoadFailed] = useState(false);
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);

  const loadStatus = useCallback(async () => {
    const response = await fetch(`/api/classrooms/${classId}/google-sheets/connection`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("connection_status_failed");
    setStatus(await response.json() as ConnectionStatus);
    setStatusLoadFailed(false);
  }, [classId]);

  useEffect(() => {
    if (!active) return;
    void loadStatus().catch(() => {
      setStatus(null);
      setStatusLoadFailed(true);
    });
  }, [active, loadStatus]);

  const connect = async () => {
    if (hasUnsavedChanges) return;
    setBusy("connect");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/connection`, { method: "POST" });
      if (!response.ok) throw new Error("connect_failed");
      const body = await response.json() as { authorizationUrl?: string };
      if (!body.authorizationUrl) throw new Error("connect_failed");
      window.location.assign(body.authorizationUrl);
    } catch {
      setBusy(null);
      toast({ title: t("googleSheetsConnectionFailed"), variant: "destructive" });
    }
  };

  const disconnect = async () => {
    if (!window.confirm(t("googleSheetsDisconnectConfirm"))) return;
    setBusy("disconnect");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/connection`, { method: "DELETE" });
      if (!response.ok) throw new Error("disconnect_failed");
      await loadStatus();
    } catch {
      toast({ title: t("googleSheetsDisconnectFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <div className="rounded-xl bg-emerald-600 p-2 text-white">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-black text-slate-900">{t("googleSheetsConnectionTitle")}</h3>
            <p className="mt-1 text-xs text-slate-600">{t("googleSheetsConnectionDescription")}</p>
            <p className={`mt-2 text-xs font-semibold ${status?.availabilityReason ? "text-amber-800" : "text-emerald-900"}`}>
              {statusLoadFailed
                ? t("googleSheetsStatusLoadFailed")
                : !status
                  ? t("loading")
                : status.availabilityReason === "feature_disabled"
                  ? t("googleSheetsFeatureDisabled")
                  : status.availabilityReason === "classroom_not_in_pilot"
                    ? t("googleSheetsClassNotInPilot")
                    : status.availabilityReason === "oauth_not_configured"
                      ? t("googleSheetsConfiguredMissing")
                      : status.connected && status.connection
                  ? t("googleSheetsConnectedAs", { email: status.connection.email })
                  : status.configured
                    ? t("googleSheetsNotConnected")
                    : t("googleSheetsConfiguredMissing")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!status?.connected ? (
            <Button type="button" size="sm" disabled={!status?.configured || status.availabilityReason !== null || busy !== null || hasUnsavedChanges} onClick={() => void connect()}>
              {busy === "connect" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
              {t("googleSheetsConnectAction")}
            </Button>
          ) : null}
        </div>
      </div>
      {status?.connected ? (
        <details className="group mt-3 rounded-xl border border-emerald-200 bg-white/70">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-emerald-900">
            {t("googleSheetsConnectionManageAction")}
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="flex flex-wrap gap-2 border-t border-emerald-100 p-3">
              <Button type="button" size="sm" variant="outline" disabled={busy !== null || hasUnsavedChanges} onClick={() => void connect()}>
                {busy === "connect" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                {t("googleSheetsReconnectAction")}
              </Button>
              <Button type="button" size="sm" variant="outline" className="text-rose-700" disabled={busy !== null} onClick={() => void disconnect()}>
                {busy === "disconnect" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlink className="mr-2 h-4 w-4" />}
                {t("googleSheetsDisconnectAction")}
              </Button>
          </div>
        </details>
      ) : null}
      <p className={`mt-3 text-xs ${hasUnsavedChanges ? "font-bold text-amber-700" : "text-slate-500"}`}>
        {hasUnsavedChanges ? t("googleSheetsUnsavedWarning") : t("googleSheetsPermissionHint")}
      </p>
    </section>
    {status?.connected ? (
      <GoogleSheetsWorkbookPanel
        classId={classId}
        active={active}
        academicSettingsDirty={hasUnsavedChanges}
      />
    ) : null}
    </div>
  );
}
