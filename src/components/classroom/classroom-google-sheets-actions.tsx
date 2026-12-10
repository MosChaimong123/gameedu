"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudDownload, CloudUpload, ExternalLink, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { GoogleSheetsWorkbookPanel } from "./google-sheets-workbook-panel";
import { getGoogleSheetsSyncFailure } from "@/lib/google-workspace/google-sheets-sync-messages";

type GradebookWorkspace = {
    workbook: null | { url: string };
    preview: { ready: boolean; sourceRevision: string };
};

export function ClassroomGoogleSheetsActions({ classId }: { classId: string }) {
    const { t } = useLanguage();
    const { toast } = useToast();
    const [workspace, setWorkspace] = useState<GradebookWorkspace | null>(null);
    const [loading, setLoading] = useState(false);
    const [reviewOpen, setReviewOpen] = useState(false);

    const loadWorkspace = useCallback(async () => {
        const response = await fetch(`/api/classrooms/${classId}/google-sheets/workbook?includeFiles=false`, { cache: "no-store" });
        if (!response.ok) throw new Error("workspace_load_failed");
        const next = await response.json() as GradebookWorkspace;
        setWorkspace(next);
        return next;
    }, [classId]);

    useEffect(() => {
        void loadWorkspace().catch(() => setWorkspace(null));
    }, [loadWorkspace]);

    const sendScores = async () => {
        setLoading(true);
        try {
            const current = await loadWorkspace();
            if (!current.workbook) {
                toast({ title: t("googleSheetsQuickSyncNoWorkbook"), variant: "destructive" });
                return;
            }
            if (!current.preview.ready) {
                toast({ title: t("googleSheetsQuickSyncNoAssignments"), variant: "destructive" });
                return;
            }
            if (!window.confirm(t("googleSheetsSyncConfirm"))) return;
            const response = await fetch(`/api/classrooms/${classId}/google-sheets/sync`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sourceRevision: current.preview.sourceRevision }),
            });
            if (!response.ok) {
                const failure = await getGoogleSheetsSyncFailure(response, t);
                if (failure.stale) await loadWorkspace();
                toast({ title: failure.message, variant: "destructive" });
                return;
            }
            await loadWorkspace();
            toast({ title: t("googleSheetsSyncSucceeded") });
        } catch {
            toast({ title: t("googleSheetsSyncFailed"), variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <div className="flex flex-wrap items-center gap-2">
                <Button type="button" className="min-h-11 bg-emerald-600 font-bold text-white hover:bg-emerald-700" disabled={loading} onClick={() => void sendScores()}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
                    {t("googleSheetsQuickSyncAction")}
                </Button>
                <Button type="button" variant="outline" className="min-h-11" disabled={!workspace?.workbook} onClick={() => setReviewOpen(true)}>
                    <CloudDownload className="mr-2 h-4 w-4" />{t("googleSheetsImportPreviewAction")}
                </Button>
                {workspace?.workbook ? (
                    <Button asChild variant="outline" className="min-h-11">
                        <a href={workspace.workbook.url} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-2 h-4 w-4" />{t("googleSheetsOpenWorkbook")}
                        </a>
                    </Button>
                ) : (
                    <Button type="button" variant="outline" className="min-h-11" disabled>
                        <ExternalLink className="mr-2 h-4 w-4" />{t("googleSheetsOpenWorkbook")}
                    </Button>
                )}
            </div>

            <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
                <DialogContent size="wide" className="flex flex-col overflow-hidden p-0">
                    <DialogHeader className="border-b border-slate-200 px-5 py-4 pr-12 text-left">
                        <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-emerald-600" />{t("googleSheetsImportPreviewTitle")}</DialogTitle>
                        <DialogDescription>{t("googleSheetsImportPreviewReadOnlyHint")}</DialogDescription>
                    </DialogHeader>
                    <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4">
                        <GoogleSheetsWorkbookPanel classId={classId} active={reviewOpen} academicSettingsDirty={false} actionScope="import" autoPreview />
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
