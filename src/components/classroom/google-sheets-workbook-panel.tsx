"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Clock3, CloudDownload, CloudUpload, ExternalLink, FilePlus2, GitCompareArrows, History, Link2, Loader2, RefreshCw, RotateCcw, Settings2, Unlink, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/components/providers/language-provider";
import { useToast } from "@/components/ui/use-toast";
import { getGoogleSheetsSyncFailure } from "@/lib/google-workspace/google-sheets-sync-messages";

type WorkbookWorkspace = {
  workbook: null | {
    spreadsheetId: string;
    title: string;
    url: string;
    status: string;
    syncRevision: number;
    lastSyncedSourceRevision: string | null;
    lastSyncedAt: string | null;
  };
  availableSpreadsheets: { id: string; name: string; url: string; modifiedTime: string | null }[];
  filesError: string | null;
  preview: {
    ready: boolean;
    blockingReasons: string[];
    sourceRevision: string;
    classroom: { id: string; name: string };
    academicYear: string;
    term: { id: string; name: string } | null;
    formulaStatus: string;
    mappedAssignmentCount: number;
    classAveragePercent: number | null;
    rows: {
      studentId: string;
      order: number;
      name: string;
      nickname: string | null;
      weightedPercent: number | null;
      gradeLabel: string | null;
      missingMappedCount: number;
    }[];
  };
};

type SyncHistoryJob = {
  id: string;
  sourceRevision: string;
  targetRevision: number;
  status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "STALE";
  attempts: number;
  lastErrorCode: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

type ImportPreview = {
  diffRevision: string;
  generatedAt: string;
  counts: { added: number; changed: number; deleted: number; unknown: number; unchanged: number };
  changes: {
    kind: "ADDED" | "CHANGED" | "DELETED";
    studentId: string;
    studentName: string;
    assignmentId: string;
    assignmentName: string;
    previousScore: number | null;
    sheetScore: number | null;
    maxScore: number;
    importMode: "SCORE";
  }[];
  issues: {
    code: string;
    row?: number;
    column?: number;
    studentId?: string;
    studentName?: string;
    assignmentId?: string;
    assignmentName?: string;
    sheetValue?: string | number | boolean | null;
  }[];
  truncated: boolean;
  canApply: false;
};

type ImportDraft = {
  id: string;
  status: string;
  diffRevision: string;
  changeCount: number;
  selectedCounts: { ADDED: number; CHANGED: number; DELETED: number };
  expiresAt: string;
};

type ImportHistoryGroup = {
  draftId: string;
  appliedAt: string;
  actor: { id: string; name: string | null; email: string | null };
  counts: { added: number; changed: number; deleted: number; total: number };
  changes: {
    id: string;
    changeKind: "ADDED" | "CHANGED" | "DELETED";
    studentId: string;
    studentName: string;
    assignmentId: string;
    assignmentName: string;
    previousScore: number | null;
    newScore: number | null;
  }[];
};

type ImportDraftStatus = {
  id: string;
  status: string;
  displayStatus: string;
  changeCount: number;
  expiresAt: string;
  appliedAt: string | null;
  createdAt: string;
};

type ImportHistoryStats = {
  academicYear: string | null;
  termId: string | null;
  termName: string | null;
  counts: { added: number; changed: number; deleted: number; total: number };
};

type ImportHistoryResponse = {
  imports: ImportHistoryGroup[];
  drafts: ImportDraftStatus[];
  nextCursor: string | null;
  hasMore: boolean;
  filterOptions: {
    students: { id: string; name: string }[];
    assignments: { id: string; name: string }[];
    terms: { academicYear: string | null; termId: string | null; termName: string | null }[];
  };
  stats: ImportHistoryStats[];
};

function mergeImportHistoryGroups(current: ImportHistoryGroup[], incoming: ImportHistoryGroup[]) {
  const groups = new Map(current.map((group) => [group.draftId, { ...group, changes: [...group.changes] }]));
  for (const group of incoming) {
    const existing = groups.get(group.draftId);
    if (!existing) {
      groups.set(group.draftId, group);
      continue;
    }
    const changes = new Map(existing.changes.map((change) => [change.id, change]));
    group.changes.forEach((change) => changes.set(change.id, change));
    const mergedChanges = [...changes.values()];
    groups.set(group.draftId, {
      ...existing,
      changes: mergedChanges,
      counts: {
        added: mergedChanges.filter((change) => change.changeKind === "ADDED").length,
        changed: mergedChanges.filter((change) => change.changeKind === "CHANGED").length,
        deleted: mergedChanges.filter((change) => change.changeKind === "DELETED").length,
        total: mergedChanges.length,
      },
    });
  }
  return [...groups.values()].sort((left, right) => new Date(right.appliedAt).getTime() - new Date(left.appliedAt).getTime());
}

export function GoogleSheetsWorkbookPanel({
  classId,
  active,
  academicSettingsDirty,
  actionScope = "settings",
  autoPreview = false,
}: {
  classId: string;
  active: boolean;
  academicSettingsDirty: boolean;
  actionScope?: "settings" | "import" | "all";
  autoPreview?: boolean;
}) {
  const { language, t } = useLanguage();
  const { toast } = useToast();
  const [workspace, setWorkspace] = useState<WorkbookWorkspace | null>(null);
  const [syncHistory, setSyncHistory] = useState<SyncHistoryJob[]>([]);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [selectedImportKeys, setSelectedImportKeys] = useState<Set<string>>(new Set());
  const [importDraft, setImportDraft] = useState<ImportDraft | null>(null);
  const [importHistory, setImportHistory] = useState<ImportHistoryGroup[]>([]);
  const [importDraftStatuses, setImportDraftStatuses] = useState<ImportDraftStatus[]>([]);
  const [importHistoryCursor, setImportHistoryCursor] = useState<string | null>(null);
  const [importHistoryHasMore, setImportHistoryHasMore] = useState(false);
  const [importHistoryLoadingMore, setImportHistoryLoadingMore] = useState(false);
  const [importHistoryFiltering, setImportHistoryFiltering] = useState(false);
  const [importHistorySearch, setImportHistorySearch] = useState("");
  const [importHistoryKind, setImportHistoryKind] = useState<"ALL" | "ADDED" | "CHANGED" | "DELETED">("ALL");
  const [importHistoryStudentId, setImportHistoryStudentId] = useState("ALL");
  const [importHistoryAssignmentId, setImportHistoryAssignmentId] = useState("ALL");
  const [importHistoryTerm, setImportHistoryTerm] = useState("ALL");
  const [importHistoryOptions, setImportHistoryOptions] = useState<ImportHistoryResponse["filterOptions"]>({ students: [], assignments: [], terms: [] });
  const [importHistoryStats, setImportHistoryStats] = useState<ImportHistoryStats[]>([]);
  const [diffFilter, setDiffFilter] = useState<"ALL" | "ADDED" | "CHANGED" | "DELETED" | "ISSUES">("ALL");
  const [diffSearch, setDiffSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<"create" | "select" | "unlink" | "sync" | "import" | "draft" | "apply" | "cancel" | null>(null);
  const [title, setTitle] = useState("");
  const [spreadsheetId, setSpreadsheetId] = useState("");
  const autoPreviewStarted = useRef(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [response, historyResponse, importHistoryResponse] = await Promise.all([
        fetch(`/api/classrooms/${classId}/google-sheets/workbook`, { cache: "no-store" }),
        fetch(`/api/classrooms/${classId}/google-sheets/sync?limit=10`, { cache: "no-store" }),
        fetch(`/api/classrooms/${classId}/google-sheets/import-history?limit=50`, { cache: "no-store" }),
      ]);
      if (!response.ok || !historyResponse.ok || !importHistoryResponse.ok) throw new Error("workspace_load_failed");
      const [next, history, imported] = await Promise.all([
        response.json() as Promise<WorkbookWorkspace>,
        historyResponse.json() as Promise<{ jobs: SyncHistoryJob[] }>,
        importHistoryResponse.json() as Promise<ImportHistoryResponse>,
      ]);
      setWorkspace(next);
      setSyncHistory(history.jobs);
      setImportHistory(imported.imports);
      setImportDraftStatuses(imported.drafts);
      setImportHistoryCursor(imported.nextCursor);
      setImportHistoryHasMore(imported.hasMore);
      setImportHistoryOptions(imported.filterOptions);
      setImportHistoryStats(imported.stats);
      setImportPreview(null);
      setSelectedImportKeys(new Set());
      setImportDraft(null);
      setTitle((current) => current || `${next.preview.classroom.name} - ${t("googleSheetsGradebookDefaultTitle")}`);
    } catch {
      toast({ title: t("googleSheetsWorkbookLoadFailed"), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [classId, t, toast]);

  useEffect(() => {
    if (!active) return;
    void loadWorkspace();
  }, [active, loadWorkspace]);

  const mutateWorkbook = async (payload: { action: "create"; title: string } | { action: "select"; spreadsheetId: string }) => {
    setBusy(payload.action);
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/workbook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("workbook_mutation_failed");
      await loadWorkspace();
      toast({ title: payload.action === "create" ? t("googleSheetsWorkbookCreated") : t("googleSheetsWorkbookLinked") });
    } catch {
      toast({ title: t("googleSheetsWorkbookSaveFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const unlink = async () => {
    if (!window.confirm(t("googleSheetsWorkbookUnlinkConfirm"))) return;
    setBusy("unlink");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/workbook`, { method: "DELETE" });
      if (!response.ok) throw new Error("workbook_unlink_failed");
      await loadWorkspace();
      toast({ title: t("googleSheetsWorkbookUnlinked") });
    } catch {
      toast({ title: t("googleSheetsWorkbookSaveFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const confirmSync = async (sourceRevision = workspace?.preview.sourceRevision, retry = false) => {
    if (!workspace?.workbook || !sourceRevision || (!retry && !workspace.preview.ready)) return;
    if (!window.confirm(t(retry ? "googleSheetsSyncRetryConfirm" : "googleSheetsSyncConfirm"))) return;
    setBusy("sync");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceRevision }),
      });
      if (!response.ok) {
        const failure = await getGoogleSheetsSyncFailure(response, t);
        toast({ title: failure.message, variant: "destructive" });
        if (failure.stale) await loadWorkspace();
        return;
      }
      await loadWorkspace();
      toast({ title: t("googleSheetsSyncSucceeded") });
    } catch {
      toast({ title: t("googleSheetsSyncFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const previewSheetChanges = useCallback(async () => {
    setBusy("import");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/import-preview`, { cache: "no-store" });
      if (!response.ok) throw new Error("import_preview_failed");
      const preview = await response.json() as ImportPreview;
      setImportPreview(preview);
      setSelectedImportKeys(new Set());
      setImportDraft(null);
      setDiffFilter("ALL");
      setDiffSearch("");
      toast({ title: t("googleSheetsImportPreviewLoaded") });
    } catch {
      setImportPreview(null);
      toast({ title: t("googleSheetsImportPreviewFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }, [classId, t, toast]);

  useEffect(() => {
    if (!active || !autoPreview || !workspace?.workbook || autoPreviewStarted.current) return;
    autoPreviewStarted.current = true;
    void previewSheetChanges();
  }, [active, autoPreview, previewSheetChanges, workspace?.workbook]);

  const importChangeKey = (change: { studentId: string; assignmentId: string }) => `${change.studentId}:${change.assignmentId}`;

  const toggleImportChange = (key: string, checked: boolean) => {
    setSelectedImportKeys((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
    setImportDraft(null);
  };

  const toggleVisibleImportChanges = (checked: boolean) => {
    setSelectedImportKeys((current) => {
      const next = new Set(current);
      filteredDiff.changes.forEach((change) => {
        const key = importChangeKey(change);
        if (checked) next.add(key);
        else next.delete(key);
      });
      return next;
    });
    setImportDraft(null);
  };

  const createImportDraft = async () => {
    if (!importPreview || selectedImportKeys.size === 0) return;
    const selected = importPreview.changes
      .filter((change) => selectedImportKeys.has(importChangeKey(change)))
      .map((change) => ({ studentId: change.studentId, assignmentId: change.assignmentId }));
    setBusy("draft");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/import-draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diffRevision: importPreview.diffRevision, selected }),
      });
      if (response.status === 409) {
        toast({ title: t("googleSheetsImportDraftStale"), variant: "destructive" });
        await previewSheetChanges();
        return;
      }
      if (!response.ok) throw new Error("import_draft_failed");
      const body = await response.json() as { draft: Omit<ImportDraft, "selectedCounts"> };
      const selectedCounts = { ADDED: 0, CHANGED: 0, DELETED: 0 };
      importPreview.changes.forEach((change) => {
        if (selectedImportKeys.has(importChangeKey(change))) selectedCounts[change.kind] += 1;
      });
      setImportDraft({ ...body.draft, selectedCounts });
      toast({ title: t("googleSheetsImportDraftCreated") });
    } catch {
      toast({ title: t("googleSheetsImportDraftFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const applyImportDraft = async () => {
    if (!importDraft || !window.confirm(t("googleSheetsImportApplyConfirm", { count: importDraft.changeCount }))) return;
    setBusy("apply");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/import-draft/${importDraft.id}/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, diffRevision: importDraft.diffRevision }),
      });
      if (response.status === 409) {
        toast({ title: t("googleSheetsImportApplyStale"), variant: "destructive" });
        await previewSheetChanges();
        return;
      }
      if (!response.ok) throw new Error("import_apply_failed");
      const body = await response.json() as { result?: { total?: number } };
      toast({ title: t("googleSheetsImportApplySucceeded", { count: body.result?.total ?? importDraft.changeCount }) });
      await loadWorkspace();
    } catch {
      toast({ title: t("googleSheetsImportApplyFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const cancelImportDraft = async () => {
    if (!importDraft || !window.confirm(t("googleSheetsImportCancelConfirm"))) return;
    setBusy("cancel");
    try {
      const response = await fetch(`/api/classrooms/${classId}/google-sheets/import-draft/${importDraft.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("import_cancel_failed");
      setImportDraft(null);
      toast({ title: t("googleSheetsImportCancelSucceeded") });
    } catch {
      toast({ title: t("googleSheetsImportCancelFailed"), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  const buildImportHistoryUrl = (cursor?: string) => {
    const params = new URLSearchParams({ limit: "50" });
    if (cursor) params.set("cursor", cursor);
    if (importHistoryStudentId !== "ALL") params.set("studentId", importHistoryStudentId);
    if (importHistoryAssignmentId !== "ALL") params.set("assignmentId", importHistoryAssignmentId);
    if (importHistoryKind !== "ALL") params.set("changeKind", importHistoryKind);
    if (importHistoryTerm !== "ALL") {
      const [academicYear, termId] = importHistoryTerm.split("::");
      if (academicYear) params.set("academicYear", academicYear);
      if (termId) params.set("termId", termId);
      else params.set("termUnspecified", "true");
    }
    return `/api/classrooms/${classId}/google-sheets/import-history?${params.toString()}`;
  };

  const reloadImportHistory = async () => {
    if (importHistoryFiltering) return;
    setImportHistoryFiltering(true);
    try {
      const response = await fetch(buildImportHistoryUrl(), { cache: "no-store" });
      if (!response.ok) throw new Error("import_history_failed");
      const body = await response.json() as ImportHistoryResponse;
      setImportHistory(body.imports);
      setImportDraftStatuses(body.drafts);
      setImportHistoryCursor(body.nextCursor);
      setImportHistoryHasMore(body.hasMore);
      setImportHistoryOptions(body.filterOptions);
      setImportHistoryStats(body.stats);
    } catch {
      toast({ title: t("googleSheetsImportHistoryLoadFailed"), variant: "destructive" });
    } finally {
      setImportHistoryFiltering(false);
    }
  };

  const loadMoreImportHistory = async () => {
    if (!importHistoryCursor || importHistoryLoadingMore) return;
    setImportHistoryLoadingMore(true);
    try {
      const response = await fetch(buildImportHistoryUrl(importHistoryCursor), { cache: "no-store" });
      if (!response.ok) throw new Error("import_history_failed");
      const body = await response.json() as ImportHistoryResponse;
      setImportHistory((current) => mergeImportHistoryGroups(current, body.imports));
      setImportDraftStatuses(body.drafts);
      setImportHistoryCursor(body.nextCursor);
      setImportHistoryHasMore(body.hasMore);
      setImportHistoryOptions(body.filterOptions);
      setImportHistoryStats(body.stats);
    } catch {
      toast({ title: t("googleSheetsImportHistoryLoadFailed"), variant: "destructive" });
    } finally {
      setImportHistoryLoadingMore(false);
    }
  };

  const filteredDiff = useMemo(() => {
    if (!importPreview) return { changes: [], issues: [] };
    const query = diffSearch.trim().toLocaleLowerCase(language === "th" ? "th-TH" : "en-US");
    const includesQuery = (values: (string | number | undefined)[]) => !query || values.some((value) =>
      value !== undefined && String(value).toLocaleLowerCase(language === "th" ? "th-TH" : "en-US").includes(query)
    );
    return {
      changes: diffFilter === "ISSUES" ? [] : importPreview.changes.filter((change) =>
        (diffFilter === "ALL" || change.kind === diffFilter) &&
        includesQuery([change.studentName, change.studentId, change.assignmentName, change.assignmentId])
      ),
      issues: diffFilter !== "ALL" && diffFilter !== "ISSUES" ? [] : importPreview.issues.filter((issue) =>
        includesQuery([issue.code, issue.studentName, issue.studentId, issue.assignmentName, issue.assignmentId, issue.row, issue.column])
      ),
    };
  }, [diffFilter, diffSearch, importPreview, language]);

  const filteredImportHistory = useMemo(() => {
    const query = importHistorySearch.trim().toLocaleLowerCase(language === "th" ? "th-TH" : "en-US");
    return importHistory.flatMap((group) => {
      const changes = group.changes.filter((change) => {
        if (importHistoryKind !== "ALL" && change.changeKind !== importHistoryKind) return false;
        if (!query) return true;
        return [change.studentName, change.studentId, change.assignmentName, change.assignmentId]
          .some((value) => value.toLocaleLowerCase(language === "th" ? "th-TH" : "en-US").includes(query));
      });
      if (changes.length === 0) return [];
      return [{
        ...group,
        changes,
        counts: {
          added: changes.filter((change) => change.changeKind === "ADDED").length,
          changed: changes.filter((change) => change.changeKind === "CHANGED").length,
          deleted: changes.filter((change) => change.changeKind === "DELETED").length,
          total: changes.length,
        },
      }];
    });
  }, [importHistory, importHistoryKind, importHistorySearch, language]);

  if (loading && !workspace) {
    return <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-slate-500"><Loader2 className="mr-2 h-5 w-5 animate-spin" />{t("loading")}</div>;
  }
  if (!workspace) return null;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-black text-slate-900">{t("googleSheetsWorkbookTitle")}</h3>
          <p className="text-xs text-slate-500">{t("googleSheetsWorkbookDescription")}</p>
        </div>
        {!workspace.workbook ? <Button type="button" size="sm" variant="ghost" disabled={loading || busy !== null} onClick={() => void loadWorkspace()}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />{t("refresh")}
        </Button> : null}
      </div>

      {workspace.workbook ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-emerald-950">{workspace.workbook.title}</p>
            <p className="text-xs text-emerald-800">
              {workspace.workbook.lastSyncedAt
                ? t("googleSheetsWorkbookSyncedStatus", { revision: workspace.workbook.syncRevision })
                : t("googleSheetsWorkbookLinkedStatus")}
            </p>
          </div>
          {actionScope === "all" ? <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!workspace.preview.ready || academicSettingsDirty || busy !== null} onClick={() => void confirmSync()}>
              {busy === "sync" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
              {t("googleSheetsQuickSyncAction")}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy !== null || academicSettingsDirty} onClick={() => void previewSheetChanges()}>
              {busy === "import" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudDownload className="mr-2 h-4 w-4" />}
              {t("googleSheetsImportPreviewAction")}
            </Button>
            <Button type="button" size="sm" variant="outline" asChild>
              <a href={workspace.workbook.url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />{t("googleSheetsOpenWorkbook")}</a>
            </Button>
          </div> : null}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div><p className="text-sm font-black text-slate-900">{t("googleSheetsCreateWorkbookTitle")}</p><p className="text-xs text-slate-500">{t("googleSheetsCreateWorkbookHint")}</p></div>
            <Label htmlFor="google-sheet-title">{t("googleSheetsWorkbookNameLabel")}</Label>
            <Input id="google-sheet-title" value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} />
            <Button type="button" size="sm" disabled={!title.trim() || busy !== null} onClick={() => void mutateWorkbook({ action: "create", title })}>
              {busy === "create" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus2 className="mr-2 h-4 w-4" />}{t("googleSheetsCreateWorkbookAction")}
            </Button>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div><p className="text-sm font-black text-slate-900">{t("googleSheetsSelectWorkbookTitle")}</p><p className="text-xs text-slate-500">{t("googleSheetsSelectWorkbookHint")}</p></div>
            {workspace.availableSpreadsheets.length > 0 ? (
              <Select value={spreadsheetId || undefined} onValueChange={setSpreadsheetId}>
                <SelectTrigger><SelectValue placeholder={t("googleSheetsSelectWorkbookPlaceholder")} /></SelectTrigger>
                <SelectContent>{workspace.availableSpreadsheets.map((file) => <SelectItem key={file.id} value={file.id}>{file.name}</SelectItem>)}</SelectContent>
              </Select>
            ) : <p className="rounded-lg bg-white p-3 text-xs text-slate-500">{workspace.filesError ? t("googleSheetsFileListFailed") : t("googleSheetsNoAccessibleFiles")}</p>}
            <Input value={spreadsheetId} onChange={(event) => setSpreadsheetId(event.target.value)} placeholder={t("googleSheetsWorkbookIdPlaceholder")} />
            <Button type="button" size="sm" variant="outline" disabled={!spreadsheetId.trim() || busy !== null} onClick={() => void mutateWorkbook({ action: "select", spreadsheetId })}>
              {busy === "select" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}{t("googleSheetsSelectWorkbookAction")}
            </Button>
          </div>
        </div>
      )}

      <details className="group rounded-xl border border-slate-200 bg-slate-50/70">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3 text-sm font-black text-slate-800">
          <span className="flex items-center gap-2"><Settings2 className="h-4 w-4" />{t("googleSheetsAdvancedToolsTitle")}</span>
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-slate-200 p-3">
          {workspace.workbook ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-600">{t("googleSheetsAdvancedToolsDescription")}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="ghost" disabled={loading || busy !== null} onClick={() => void loadWorkspace()}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />{t("refresh")}
                </Button>
                <Button type="button" size="sm" variant="outline" className="text-rose-700" disabled={busy !== null} onClick={() => void unlink()}>
                  {busy === "unlink" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlink className="mr-2 h-4 w-4" />}{t("googleSheetsWorkbookUnlink")}
                </Button>
              </div>
            </div>
          ) : null}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-black text-indigo-950">{t("googleSheetsPreviewTitle")}</p>
            <p className="text-xs text-indigo-800">{t("googleSheetsPreviewContext", { year: workspace.preview.academicYear || "-", term: workspace.preview.term?.name ?? "-" })}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-black ${workspace.preview.ready ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
            {workspace.preview.ready ? t("googleSheetsPreviewReady") : t("googleSheetsPreviewBlocked")}
          </span>
        </div>
        {academicSettingsDirty ? <p className="mt-2 text-xs font-bold text-amber-700">{t("googleSheetsPreviewSavedConfigWarning")}</p> : null}
        {!workspace.preview.ready ? <p className="mt-2 text-xs text-amber-800">{t("googleSheetsPreviewBlockedHint")}</p> : null}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg bg-white p-2"><b className="block text-base text-slate-900">{workspace.preview.rows.length}</b>{t("students")}</div>
          <div className="rounded-lg bg-white p-2"><b className="block text-base text-slate-900">{workspace.preview.mappedAssignmentCount}</b>{t("analyticsAssignmentCountLabel")}</div>
          <div className="rounded-lg bg-white p-2"><b className="block text-base text-slate-900">{workspace.preview.classAveragePercent ?? "-"}</b>{t("analyticsClassAverageLabel")}</div>
        </div>
        <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-indigo-100 bg-white">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="sticky top-0 bg-slate-100 text-slate-600"><tr><th className="px-3 py-2">{t("studentOrderLabel")}</th><th className="px-3 py-2">{t("studentName")}</th><th className="px-3 py-2">{t("academicWeightedScoreLabel")}</th><th className="px-3 py-2">{t("academicGradeColumnLabel")}</th><th className="px-3 py-2">{t("analyticsMissingWorkLabel")}</th></tr></thead>
            <tbody>{workspace.preview.rows.map((row) => <tr key={row.studentId} className="border-t border-slate-100"><td className="px-3 py-2">{row.order}</td><td className="px-3 py-2 font-semibold">{row.name}</td><td className="px-3 py-2">{row.weightedPercent ?? "-"}</td><td className="px-3 py-2">{row.gradeLabel ?? "-"}</td><td className="px-3 py-2">{row.missingMappedCount}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-2 break-all font-mono text-[10px] text-slate-400">revision: {workspace.preview.sourceRevision.slice(0, 16)}</p>
        {workspace.workbook && actionScope === "all" ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200 pt-3">
            <p className="max-w-xl text-xs text-indigo-900">{t("googleSheetsSyncSafetyHint")}</p>
            <Button type="button" disabled={!workspace.preview.ready || academicSettingsDirty || busy !== null} onClick={() => void confirmSync()}>
              {busy === "sync" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus2 className="mr-2 h-4 w-4" />}
              {t("googleSheetsSyncConfirmAction")}
            </Button>
          </div>
        ) : null}
      </div>

      {workspace.workbook ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <div>
                <p className="text-sm font-black text-slate-900">{t("googleSheetsSyncHistoryTitle")}</p>
                <p className="text-xs text-slate-500">{t("googleSheetsSyncHistoryHint")}</p>
              </div>
            </div>
            {actionScope !== "settings" ? <Button type="button" size="sm" variant="outline" disabled={busy !== null || academicSettingsDirty} onClick={() => void previewSheetChanges()}>
              {busy === "import" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <GitCompareArrows className="mr-2 h-4 w-4" />}
              {t("googleSheetsImportPreviewAction")}
            </Button> : null}
          </div>
          {syncHistory.length === 0 ? (
            <p className="mt-3 rounded-lg bg-white p-3 text-xs text-slate-500">{t("googleSheetsSyncHistoryEmpty")}</p>
          ) : (
            <div className="mt-3 space-y-2">
              {syncHistory.map((job) => {
                const succeeded = job.status === "SUCCEEDED";
                const failed = job.status === "FAILED";
                const stale = job.status === "STALE";
                const pending = job.status === "PENDING" || job.status === "PROCESSING";
                const timestamp = job.completedAt ?? job.startedAt ?? job.createdAt;
                return (
                  <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex min-w-0 items-start gap-2">
                      {succeeded ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : failed || stale ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" /> : <Clock3 className={`mt-0.5 h-4 w-4 shrink-0 text-amber-600 ${pending ? "animate-pulse" : ""}`} />}
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900">
                          {t(`googleSheetsSyncStatus${job.status}`)}
                          {job.targetRevision > 0 ? ` · #${job.targetRevision}` : ""}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(timestamp).toLocaleString(language === "th" ? "th-TH" : "en-US")}
                          {` · ${t("googleSheetsSyncAttemptCount", { count: job.attempts })}`}
                        </p>
                        {failed || stale ? <p className="mt-1 text-[11px] text-rose-700">{t(stale ? "googleSheetsSyncStaleHistoryHint" : "googleSheetsSyncErrorHint")}</p> : null}
                      </div>
                    </div>
                    {failed ? (
                      <Button type="button" size="sm" variant="outline" disabled={busy !== null || academicSettingsDirty} onClick={() => void confirmSync(job.sourceRevision, true)}>
                        {busy === "sync" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                        {t("googleSheetsSyncRetryAction")}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
        </div>
      </details>

      {importPreview ? (
        <div className="rounded-xl border border-cyan-200 bg-cyan-50/60 p-3">
          <div className="flex items-start gap-2">
            <GitCompareArrows className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700" />
            <div>
              <p className="text-sm font-black text-cyan-950">{t("googleSheetsImportPreviewTitle")}</p>
              <p className="text-xs text-cyan-800">{t("googleSheetsImportPreviewReadOnlyHint")}</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-white p-2"><b className="block text-base text-emerald-700">{importPreview.counts.added}</b>{t("googleSheetsImportAdded")}</div>
            <div className="rounded-lg bg-white p-2"><b className="block text-base text-blue-700">{importPreview.counts.changed}</b>{t("googleSheetsImportChanged")}</div>
            <div className="rounded-lg bg-white p-2"><b className="block text-base text-rose-700">{importPreview.counts.deleted}</b>{t("googleSheetsImportDeleted")}</div>
            <div className="rounded-lg bg-white p-2"><b className="block text-base text-amber-700">{importPreview.counts.unknown}</b>{t("googleSheetsImportUnknown")}</div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[200px_1fr]">
            <Select value={diffFilter} onValueChange={(value) => setDiffFilter(value as typeof diffFilter)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("googleSheetsImportFilterAll")}</SelectItem>
                <SelectItem value="ADDED">{t("googleSheetsImportKindADDED")}</SelectItem>
                <SelectItem value="CHANGED">{t("googleSheetsImportKindCHANGED")}</SelectItem>
                <SelectItem value="DELETED">{t("googleSheetsImportKindDELETED")}</SelectItem>
                <SelectItem value="ISSUES">{t("googleSheetsImportUnknown")}</SelectItem>
              </SelectContent>
            </Select>
            <Input value={diffSearch} onChange={(event) => setDiffSearch(event.target.value)} placeholder={t("googleSheetsImportSearchPlaceholder")} />
          </div>
          {filteredDiff.changes.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-100 bg-white p-2 text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 accent-cyan-600"
                  checked={filteredDiff.changes.every((change) => selectedImportKeys.has(importChangeKey(change)))}
                  onChange={(event) => toggleVisibleImportChanges(event.target.checked)}
                />
                {t("googleSheetsImportSelectVisible")}
              </label>
              <span className="font-bold text-cyan-800">{t("googleSheetsImportSelectedCount", { count: selectedImportKeys.size })}</span>
            </div>
          ) : null}
          {filteredDiff.changes.length > 0 ? (
            <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-cyan-100 bg-white">
              <div className="space-y-2 p-2 sm:hidden">
                {filteredDiff.changes.map((change) => {
                  const key = importChangeKey(change);
                  return <label key={key} className="flex gap-3 rounded-lg border border-slate-100 p-3 text-xs">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-600" checked={selectedImportKeys.has(key)} onChange={(event) => toggleImportChange(key, event.target.checked)} aria-label={t("googleSheetsImportSelectRow", { student: change.studentName, assignment: change.assignmentName })} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap justify-between gap-2 font-bold"><span className="truncate">{change.studentName}</span><span>{t(`googleSheetsImportKind${change.kind}`)}</span></span>
                      <span className="mt-1 block truncate text-slate-600">{change.assignmentName}</span>
                      <span className="mt-1 block text-slate-500">{change.previousScore ?? "-"} → {change.sheetScore ?? "-"} / {change.maxScore}</span>
                    </span>
                  </label>;
                })}
              </div>
              <table className="hidden w-full min-w-[640px] text-left text-xs sm:table">
                <thead className="sticky top-0 hidden bg-slate-100 text-slate-600 sm:table-header-group"><tr><th className="w-10 px-3 py-2"><span className="sr-only">{t("googleSheetsImportSelect")}</span></th><th className="px-3 py-2">{t("googleSheetsImportChangeType")}</th><th className="px-3 py-2">{t("studentName")}</th><th className="px-3 py-2">{t("googleSheetsImportAssignment")}</th><th className="px-3 py-2">{t("googleSheetsImportPreviousScore")}</th><th className="px-3 py-2">{t("googleSheetsImportSheetScore")}</th></tr></thead>
                <tbody className="hidden sm:table-row-group">{filteredDiff.changes.map((change) => {
                  const key = importChangeKey(change);
                  return <tr key={key} className="border-t border-slate-100"><td className="px-3 py-2"><input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-cyan-600" checked={selectedImportKeys.has(key)} onChange={(event) => toggleImportChange(key, event.target.checked)} aria-label={t("googleSheetsImportSelectRow", { student: change.studentName, assignment: change.assignmentName })} /></td><td className="px-3 py-2 font-bold">{t(`googleSheetsImportKind${change.kind}`)}</td><td className="px-3 py-2">{change.studentName}</td><td className="px-3 py-2">{change.assignmentName}</td><td className="px-3 py-2">{change.previousScore ?? "-"}</td><td className="px-3 py-2">{change.sheetScore ?? "-"} / {change.maxScore}</td></tr>;
                })}</tbody>
              </table>
            </div>
          ) : null}
          {filteredDiff.issues.length > 0 ? (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{t("googleSheetsImportIssuesHint", { count: filteredDiff.issues.length })}</p>
              </div>
              <div className="mt-2 max-h-72 space-y-2 overflow-auto">
                {filteredDiff.issues.map((issue, index) => (
                  <div key={`${issue.code}:${issue.row ?? 0}:${issue.column ?? 0}:${issue.studentId ?? ""}:${issue.assignmentId ?? ""}:${index}`} className="rounded-md border border-amber-100 bg-white p-2 text-xs">
                    <p className="font-bold text-amber-950">{t(`googleSheetsImportIssue${issue.code}`)}</p>
                    <p className="mt-1 text-slate-600">
                      {[issue.studentName, issue.assignmentName, issue.row ? t("googleSheetsImportRow", { row: issue.row }) : undefined, issue.column ? t("googleSheetsImportColumn", { column: issue.column }) : undefined].filter(Boolean).join(" · ")}
                    </p>
                    {issue.sheetValue !== undefined ? <p className="mt-1 text-slate-500">{t("googleSheetsImportSheetValue", { value: String(issue.sheetValue ?? "-") })}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {filteredDiff.changes.length === 0 && filteredDiff.issues.length === 0 ? <p className="mt-3 rounded-lg bg-white p-3 text-xs text-slate-600">{diffSearch || diffFilter !== "ALL" ? t("googleSheetsImportNoFilterResults") : t("googleSheetsImportNoChanges")}</p> : null}
          {importPreview.truncated ? <p className="mt-2 text-xs font-bold text-amber-700">{t("googleSheetsImportTruncated")}</p> : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-cyan-200 pt-3">
            <p className="max-w-xl text-xs text-cyan-900">{t("googleSheetsImportDraftSafetyHint")}</p>
            <Button type="button" disabled={selectedImportKeys.size === 0 || busy !== null || academicSettingsDirty} onClick={() => void createImportDraft()}>
              {busy === "draft" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              {t("googleSheetsImportCreateDraftAction", { count: selectedImportKeys.size })}
            </Button>
          </div>
          {importDraft ? (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-black">{t("googleSheetsImportDraftReady", { count: importDraft.changeCount })}</p>
                  <div className="mt-2 flex flex-wrap gap-2 font-bold" aria-label={t("googleSheetsImportSummaryLabel")}>
                    {(["ADDED", "CHANGED", "DELETED"] as const).map((kind) => {
                      const count = importDraft.selectedCounts[kind];
                      return <span key={kind} className="rounded-full bg-white px-2 py-1">{t(`googleSheetsImportKind${kind}`)}: {count}</span>;
                    })}
                  </div>
                  <p className="mt-1">{t("googleSheetsImportDraftExpires", { time: new Date(importDraft.expiresAt).toLocaleString(language === "th" ? "th-TH" : "en-US") })}</p>
                  <p className="mt-1 font-semibold">{t("googleSheetsImportDraftNoApply")}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="text-rose-700" disabled={busy !== null} onClick={() => void cancelImportDraft()}>
                    {busy === "cancel" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <XCircle className="mr-2 h-4 w-4" />}
                    {t("googleSheetsImportCancelAction")}
                  </Button>
                  <Button type="button" disabled={busy !== null || academicSettingsDirty} onClick={() => void applyImportDraft()}>
                    {busy === "apply" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                    {t("googleSheetsImportApplyAction", { count: importDraft.changeCount })}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
          <p className="mt-2 break-all font-mono text-[10px] text-cyan-700">diff: {importPreview.diffRevision.slice(0, 16)}</p>
        </div>
      ) : null}
      {workspace.workbook ? (
        <details className="group rounded-xl border border-violet-200 bg-violet-50/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-3">
            <span className="flex items-center gap-2 text-sm font-black text-violet-950"><History className="h-4 w-4" />{t("googleSheetsImportHistoryTitle")}</span>
            <ChevronDown className="h-4 w-4 text-violet-700 transition-transform group-open:rotate-180" />
          </summary>
        <div className="border-t border-violet-200 p-3">
          <p className="text-xs text-violet-800">{t("googleSheetsImportHistoryHint")}</p>
          {importDraftStatuses.length > 0 ? (
            <div className="mt-3">
              <p className="mb-2 text-xs font-black text-slate-700">{t("googleSheetsImportDraftStatusTitle")}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {importDraftStatuses.map((draft) => (
                  <div key={draft.id} className="min-w-48 rounded-lg border border-violet-100 bg-white p-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{t("googleSheetsImportDraftStatusCount", { count: draft.changeCount })}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${draft.displayStatus === "DRAFT" ? "bg-cyan-100 text-cyan-800" : draft.displayStatus === "APPLIED" ? "bg-emerald-100 text-emerald-800" : draft.displayStatus === "EXPIRED" || draft.displayStatus === "STALE" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>{t(`googleSheetsImportDraftStatus${draft.displayStatus}`)}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">{new Date(draft.createdAt).toLocaleString(language === "th" ? "th-TH" : "en-US")}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {importHistoryStats.length > 0 ? (
            <div className="mt-3">
              <p className="mb-2 text-xs font-black text-slate-700">{t("googleSheetsImportHistoryStatsTitle")}</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {importHistoryStats.map((stat) => (
                  <div key={`${stat.academicYear ?? "none"}:${stat.termId ?? "none"}`} className="min-w-52 rounded-lg border border-violet-100 bg-white p-2 text-xs">
                    <p className="font-black text-slate-900">{stat.academicYear || t("googleSheetsImportHistoryUnspecifiedTerm")} · {stat.termName || t("googleSheetsImportHistoryUnspecifiedTerm")}</p>
                    <p className="mt-1 text-slate-600">{t("googleSheetsImportHistoryStatsSummary", { total: stat.counts.total, added: stat.counts.added, changed: stat.counts.changed, deleted: stat.counts.deleted })}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Select value={importHistoryStudentId} onValueChange={setImportHistoryStudentId}>
              <SelectTrigger><SelectValue placeholder={t("googleSheetsImportHistoryStudentFilter")} /></SelectTrigger>
              <SelectContent><SelectItem value="ALL">{t("googleSheetsImportHistoryAllStudents")}</SelectItem>{importHistoryOptions.students.map((student) => <SelectItem key={student.id} value={student.id}>{student.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={importHistoryAssignmentId} onValueChange={setImportHistoryAssignmentId}>
              <SelectTrigger><SelectValue placeholder={t("googleSheetsImportHistoryAssignmentFilter")} /></SelectTrigger>
              <SelectContent><SelectItem value="ALL">{t("googleSheetsImportHistoryAllAssignments")}</SelectItem>{importHistoryOptions.assignments.map((assignment) => <SelectItem key={assignment.id} value={assignment.id}>{assignment.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={importHistoryTerm} onValueChange={setImportHistoryTerm}>
              <SelectTrigger><SelectValue placeholder={t("googleSheetsImportHistoryTermFilter")} /></SelectTrigger>
              <SelectContent><SelectItem value="ALL">{t("googleSheetsImportHistoryAllTerms")}</SelectItem>{importHistoryOptions.terms.map((term) => <SelectItem key={`${term.academicYear ?? "none"}:${term.termId ?? "none"}`} value={`${term.academicYear ?? ""}::${term.termId ?? ""}`}>{term.academicYear || t("googleSheetsImportHistoryUnspecifiedTerm")} · {term.termName || t("googleSheetsImportHistoryUnspecifiedTerm")}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={importHistoryKind} onValueChange={(value) => setImportHistoryKind(value as typeof importHistoryKind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="ALL">{t("googleSheetsImportFilterAll")}</SelectItem><SelectItem value="ADDED">{t("googleSheetsImportKindADDED")}</SelectItem><SelectItem value="CHANGED">{t("googleSheetsImportKindCHANGED")}</SelectItem><SelectItem value="DELETED">{t("googleSheetsImportKindDELETED")}</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input value={importHistorySearch} onChange={(event) => setImportHistorySearch(event.target.value)} placeholder={t("googleSheetsImportHistorySearchPlaceholder")} />
            <Button type="button" variant="outline" disabled={importHistoryFiltering} onClick={() => void reloadImportHistory()}>
              {importHistoryFiltering ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <GitCompareArrows className="mr-2 h-4 w-4" />}
              {t("googleSheetsImportHistoryApplyFilters")}
            </Button>
          </div>
          {filteredImportHistory.length === 0 ? (
            <p className="mt-3 rounded-lg bg-white p-3 text-xs text-slate-500">{importHistorySearch || importHistoryKind !== "ALL" ? t("googleSheetsImportNoFilterResults") : t("googleSheetsImportHistoryEmpty")}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {filteredImportHistory.map((group) => (
                <div key={group.draftId} className="rounded-lg border border-violet-100 bg-white p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="text-xs font-black text-slate-900">{t("googleSheetsImportHistorySummary", { count: group.counts.total })}</p><p className="text-[11px] text-slate-500">{new Date(group.appliedAt).toLocaleString(language === "th" ? "th-TH" : "en-US")} · {group.actor.name ?? group.actor.email ?? t("googleSheetsImportHistoryUnknownActor")}</p></div>
                    <div className="flex gap-1 text-[10px] font-bold"><span className="rounded-full bg-emerald-100 px-2 py-1 text-emerald-800">+{group.counts.added}</span><span className="rounded-full bg-blue-100 px-2 py-1 text-blue-800">~{group.counts.changed}</span><span className="rounded-full bg-rose-100 px-2 py-1 text-rose-800">-{group.counts.deleted}</span></div>
                  </div>
                  <div className="mt-2 max-h-56 overflow-auto rounded-md border border-slate-100">
                    <div className="space-y-2 p-2 sm:hidden">
                      {group.changes.map((change) => <div key={change.id} className="rounded-lg border border-slate-100 p-3 text-xs">
                        <div className="flex justify-between gap-2 font-bold"><span className="truncate">{change.studentName}</span><span>{t(`googleSheetsImportKind${change.changeKind}`)}</span></div>
                        <p className="mt-1 truncate text-slate-600">{change.assignmentName}</p>
                        <p className="mt-1 text-slate-500">{change.previousScore ?? "-"} → {change.newScore ?? "-"}</p>
                      </div>)}
                    </div>
                    <table className="hidden w-full min-w-[560px] text-left text-xs sm:table">
                      <thead className="sticky top-0 bg-slate-100 text-slate-600"><tr><th className="px-3 py-2">{t("googleSheetsImportChangeType")}</th><th className="px-3 py-2">{t("studentName")}</th><th className="px-3 py-2">{t("googleSheetsImportAssignment")}</th><th className="px-3 py-2">{t("googleSheetsImportPreviousScore")}</th><th className="px-3 py-2">{t("googleSheetsImportHistoryNewScore")}</th></tr></thead>
                      <tbody>{group.changes.map((change) => <tr key={change.id} className="border-t border-slate-100"><td className="px-3 py-2 font-bold">{t(`googleSheetsImportKind${change.changeKind}`)}</td><td className="px-3 py-2">{change.studentName}</td><td className="px-3 py-2">{change.assignmentName}</td><td className="px-3 py-2">{change.previousScore ?? "-"}</td><td className="px-3 py-2">{change.newScore ?? "-"}</td></tr>)}</tbody>
                    </table>
                  </div>
                </div>
              ))}
              {importHistoryHasMore ? (
                <div className="flex justify-center">
                  <Button type="button" size="sm" variant="outline" disabled={importHistoryLoadingMore} onClick={() => void loadMoreImportHistory()}>
                    {importHistoryLoadingMore ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                    {t("googleSheetsImportHistoryLoadMore")}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>
        </details>
      ) : null}
    </section>
  );
}
