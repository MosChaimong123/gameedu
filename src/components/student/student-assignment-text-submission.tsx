"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Send } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { MAX_SUBMISSION_FILES, type AssignmentSubmissionFile } from "@/lib/assignment-submission-files";

type Props = {
  assignment: { id: string; name: string; description: string | null; maxScore: number; deadline: string | null; gradingRubric: { version: number; criteria: Array<{ title: string; description: string; points: number }> } | null };
  previousSubmission: { id: string; text: string; submittedAt: string | null; revision: number; files: AssignmentSubmissionFile[]; reviewedResult?: { score: number; feedback: string | null; reviewedAt: string } | null } | null;
};

export function StudentAssignmentTextSubmission({ assignment, previousSubmission }: Props) {
  const [answer, setAnswer] = useState(previousSubmission?.text ?? "");
  const [revision, setRevision] = useState(previousSubmission?.revision ?? 0);
  const [submittedAt, setSubmittedAt] = useState(previousSubmission?.submittedAt ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submissionId, setSubmissionId] = useState(previousSubmission?.id ?? null);
  const [files, setFiles] = useState<AssignmentSubmissionFile[]>(previousSubmission?.files ?? []);
  const [fileError, setFileError] = useState<string | null>(null);
  const pendingRequest = useRef<{ requestId: string; payload: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const isDeadlinePast = assignment.deadline ? new Date(assignment.deadline).getTime() <= now : false;

  async function uploadFiles(fileList: FileList | null) {
    if (assignment.deadline && new Date(assignment.deadline).getTime() <= Date.now()) { setNow(Date.now()); return; }
    if (!fileList?.length) return;
    const incoming = Array.from(fileList);
    if (files.length + incoming.length > MAX_SUBMISSION_FILES) {
      setFileError("แนบได้ไม่เกิน 5 ไฟล์ต่อครั้ง");
      return;
    }
    setUploading(true);
    setFileError(null);
    try {
      const uploaded: AssignmentSubmissionFile[] = [];
      for (const file of incoming) {
        const form = new FormData();
        form.set("file", file);
        const response = await fetch(`/api/student/access/assignments/${assignment.id}/submission-files`, { method: "POST", body: form });
        const result = await response.json().catch(() => null) as (AssignmentSubmissionFile & { error?: { message?: string } }) | null;
        if (!response.ok || !result) throw new Error(result?.error?.message ?? `แนบไฟล์ ${file.name} ไม่สำเร็จ`);
        uploaded.push({ id: result.id, name: result.name, contentType: result.contentType, size: result.size });
      }
      setFiles((current) => [...current, ...uploaded]);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "แนบไฟล์ไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (assignment.deadline && new Date(assignment.deadline).getTime() <= Date.now()) { setNow(Date.now()); setError("เลยกำหนดส่งแล้ว"); return; }
    setSaving(true);
    setError(null);
    try {
      const payload = JSON.stringify({ content: answer, files });
      if (!pendingRequest.current || pendingRequest.current.payload !== payload) {
        pendingRequest.current = { requestId: crypto.randomUUID(), payload };
      }
      const response = await fetch(`/api/student/access/assignments/${assignment.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: answer, files, requestId: pendingRequest.current.requestId }),
      });
      const result = await response.json().catch(() => null) as { success?: boolean; submissionId?: string; revision?: number; submittedAt?: string; error?: { message?: string } } | null;
      if (!response.ok || !result?.success) {
        setError(result?.error?.message ?? "ส่งงานไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
        return;
      }
      setRevision(result.revision ?? revision + 1);
      setSubmittedAt(result.submittedAt ?? new Date().toISOString());
      setSubmissionId(result.submissionId ?? submissionId);
      pendingRequest.current = null;
    } catch {
      setError("เชื่อมต่อไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-3xl space-y-5 bg-slate-50 p-4 text-slate-900 sm:p-8">
      <Button asChild variant="ghost" className="-ml-3 min-h-11">
        <Link href="/student/access"><ArrowLeft className="mr-2 h-4 w-4" />กลับหน้ารายการงาน</Link>
      </Button>
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
        <p className="text-sm font-bold text-indigo-700">ส่งงาน</p>
        <h1 className="mt-1 text-2xl font-black">{assignment.name}</h1>
        <p className="mt-2 text-sm text-slate-600">คะแนนเต็ม {assignment.maxScore}</p>
        {assignment.deadline ? <p className="mt-1 text-sm text-slate-600">กำหนดส่ง {new Date(assignment.deadline).toLocaleString("th-TH")}</p> : null}
        {assignment.description ? <div className="mt-5 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-6">{assignment.description}</div> : null}
        {assignment.gradingRubric?.criteria.length ? <section className="mt-4 space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-4"><h2 className="font-bold">เกณฑ์การให้คะแนน</h2>{assignment.gradingRubric.criteria.map((item, index) => <div key={`${item.title}-${index}`} className="rounded-lg bg-white p-3 text-sm"><div className="flex justify-between gap-3 font-semibold"><span>{item.title}</span><span>{item.points} คะแนน</span></div>{item.description ? <p className="mt-1 text-slate-600">{item.description}</p> : null}</div>)}</section> : null}
      </section>

      {submittedAt ? (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          <span>ส่งงานแล้ว รอบที่ {revision}{submittedAt ? ` · ${new Date(submittedAt).toLocaleString("th-TH")}` : ""} แก้คำตอบแล้วส่งใหม่ได้ก่อนกำหนดส่ง</span>
        </div>
      ) : null}

      {previousSubmission?.reviewedResult ? (
        <section aria-labelledby="assignment-result-title" className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950 shadow-sm sm:p-7">
          <h2 id="assignment-result-title" className="font-bold">ผลตรวจจากครู</h2>
          <p className="text-2xl font-black">{previousSubmission.reviewedResult.score} / {assignment.maxScore} คะแนน</p>
          {previousSubmission.reviewedResult.feedback ? <p className="whitespace-pre-wrap text-sm leading-6">ข้อเสนอแนะ: {previousSubmission.reviewedResult.feedback}</p> : null}
          <p className="text-xs text-emerald-800">ตรวจเมื่อ {new Date(previousSubmission.reviewedResult.reviewedAt).toLocaleString("th-TH")}</p>
        </section>
      ) : null}

      <section className="space-y-3 rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
        <label htmlFor="assignment-answer" className="text-base font-bold">คำตอบของฉัน</label>
        <Textarea id="assignment-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={5000} rows={9} disabled={saving || isDeadlinePast} placeholder="พิมพ์คำตอบที่นี่" className="min-h-52 resize-y text-base" />
        <p className="text-right text-xs text-slate-500">{answer.length}/5000</p>
        <div className="space-y-2 rounded-xl border border-slate-200 p-4">
          <label htmlFor="assignment-files" className="block text-sm font-bold">ไฟล์แนบ (JPG, PNG, WebP, PDF · สูงสุด 5 ไฟล์)</label>
          <Input id="assignment-files" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple disabled={saving || uploading || isDeadlinePast || files.length >= MAX_SUBMISSION_FILES} onChange={(event) => { void uploadFiles(event.target.files); event.currentTarget.value = ""; }} />
          {uploading ? <p role="status" className="text-sm text-sky-700">กำลังอัปโหลดไฟล์…</p> : null}
          {files.length ? <ul className="space-y-1 text-sm">{files.map((file) => <li key={file.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
            {submissionId ? <a className="truncate text-sky-700 underline" href={`/api/assignment-submissions/${submissionId}/files/${file.id}`}>{file.name}</a> : <span className="truncate">{file.name}</span>}
            <span className="shrink-0 text-xs text-slate-500">{(file.size / (1024 * 1024)).toFixed(1)} MB</span>
            <Button type="button" variant="ghost" size="sm" disabled={saving || uploading} onClick={() => setFiles((current) => current.filter((item) => item.id !== file.id))}>เอาออก</Button>
          </li>)}</ul> : null}
          {fileError ? <p role="alert" className="text-sm font-semibold text-red-700">{fileError}</p> : null}
        </div>
        {error ? <p role="alert" className="text-sm font-semibold text-red-700">{error}</p> : null}
        {isDeadlinePast ? <p className="text-sm font-semibold text-red-700">เลยกำหนดส่งแล้ว</p> : (
          <Button type="button" onClick={() => void submit()} disabled={saving || uploading || (!answer.trim() && files.length === 0)} className="min-h-11 w-full font-bold sm:w-auto">
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {revision > 0 ? "ส่งคำตอบอีกครั้ง" : "ส่งงาน"}
          </Button>
        )}
      </section>
    </main>
  );
}
