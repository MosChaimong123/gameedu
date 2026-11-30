"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudDownload, CloudUpload, ExternalLink, FileSpreadsheet, Loader2, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { GoogleSheetsWorkbookPanel } from "./google-sheets-workbook-panel";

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
            if (!response.ok) throw new Error("sync_failed");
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
            <div className="flex items-center gap-1">
                <Button type="button" className="min-h-11 bg-emerald-600 font-bold text-white hover:bg-emerald-700" disabled={loading} onClick={() => void sendScores()}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
                    {t("googleSheetsQuickSyncAction")}
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11" aria-label={t("googleSheetsActionsMenu")}>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                        <DropdownMenuItem disabled={!workspace?.workbook} onSelect={() => setReviewOpen(true)}>
                            <CloudDownload className="mr-2 h-4 w-4" />{t("googleSheetsImportPreviewAction")}
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={!workspace?.workbook} asChild={Boolean(workspace?.workbook)}>
                            {workspace?.workbook ? <a href={workspace.workbook.url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />{t("googleSheetsOpenWorkbook")}</a> : <span><ExternalLink className="mr-2 h-4 w-4" />{t("googleSheetsOpenWorkbook")}</span>}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
                <DialogContent className="flex max-h-[92vh] w-[96vw] max-w-6xl flex-col overflow-hidden p-0 sm:!max-w-6xl">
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
