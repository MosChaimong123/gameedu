"use client";

import { useId, useState } from "react";
import { Check, Eye, Loader2, MessageSquareText, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ParsedStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";

export type LineSubmissionReviewAction = "accepted" | "edited" | "rejected" | "teacher_review";
type ReviewedCriterion = { title: string; score: number; maxScore: number };

type LineSubmissionReviewHintProps = {
    content: ParsedStudentTextSubmissionContent;
    currentScore: number;
    maxScore: number;
    submissionId?: string;
    rubric?: { version?: number; criteria?: Array<{ title: string; description: string; points: number }>; aiSettings?: { allowDecimal?: boolean } } | null;
    onReviewAction?: (
        action: LineSubmissionReviewAction,
        score: number,
        feedback: string,
        criteria?: ReviewedCriterion[]
    ) => Promise<boolean>;
    onRetryAi?: () => Promise<boolean>;
    onSaveRubric?: (criteria: Array<{ title: string; description: string; points: number }>) => Promise<boolean>;
    applying?: boolean;
    compact?: boolean;
};

const REVIEW_STATUS_LABEL: Record<string, string> = {
    accepted: "ใช้คะแนน AI",
    edited: "แก้คะแนน AI แล้ว",
    rejected: "ไม่ใช้คะแนน AI",
};

export function LineSubmissionReviewHint({
    content,
    currentScore,
    maxScore,
    submissionId,
    rubric,
    onReviewAction,
    onRetryAi,
    onSaveRubric,
    applying = false,
    compact = false,
}: LineSubmissionReviewHintProps) {
    const [open, setOpen] = useState(false);
    const controlId = useId();
    const [score, setScore] = useState(String(currentScore));
    const [feedback, setFeedback] = useState(content.teacherReview?.feedback ?? "");
    const [retryingAi, setRetryingAi] = useState(false);
    const [retryError, setRetryError] = useState(false);
    const [editingRubric, setEditingRubric] = useState(false);
    const [savingRubric, setSavingRubric] = useState(false);
    const [rubricError, setRubricError] = useState(false);
    const [rubricDraft, setRubricDraft] = useState<Array<{ title: string; description: string; points: number }>>(rubric?.criteria ?? []);
    const [currentRubric, setCurrentRubric] = useState(rubric);
    const graded = content.aiPreliminaryGrading.status === "graded" ? content.aiPreliminaryGrading : null;
    const review = content.aiPreliminaryReview ?? null;
    const scoreValue = score.trim() === "" ? Number.NaN : Number(score);
    const scoreIsValid = Number.isFinite(scoreValue) && scoreValue >= 0 && scoreValue <= maxScore;
    const preview = content.text.length > 64 ? `${content.text.slice(0, 64)}...` : content.text;

    async function submit(action: LineSubmissionReviewAction, nextScore: number, criteria?: ReviewedCriterion[]) {
        if (!onReviewAction || !Number.isFinite(nextScore) || nextScore < 0 || nextScore > maxScore) return;
        const saved = await onReviewAction(action, nextScore, feedback.trim(), criteria);
        if (saved) setOpen(false);
    }

    return (
        <>
            <div className={cn("rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-left text-[10px] leading-snug text-sky-900", compact ? "max-w-[7.5rem]" : "max-w-sm")}>
                <div className="font-black">{content.submittedVia === "line" ? "LINE" : "เว็บ"} {graded ? `AI ${graded.suggestedScore}/${graded.maxScore}` : "รอตรวจ"}</div>
                {review ? <div className="font-bold text-emerald-700">{REVIEW_STATUS_LABEL[review.status] ?? review.status}</div> : null}
                <div className="line-clamp-2 text-sky-700">{preview}</div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-1 h-7 border-sky-300 bg-white px-2 text-[10px] font-black text-sky-800 hover:bg-sky-100"
                    onClick={() => {
                        setScore(String(currentScore));
                        setFeedback(content.teacherReview?.feedback ?? "");
                        setRubricDraft(currentRubric?.criteria ?? []);
                        setOpen(true);
                    }}
                >
                    <Eye className="mr-1 h-3 w-3" /> ตรวจคำตอบ
                </Button>
            </div>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent size="standard" className="max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl p-5 sm:p-6">
                    <DialogHeader className="pr-7 text-left">
                        <DialogTitle>ตรวจคำตอบที่ส่งผ่าน{content.submittedVia === "line" ? " LINE" : "เว็บ"}</DialogTitle>
                        <DialogDescription>คะแนน AI เป็นเพียงข้อเสนอแนะ คะแนนจริงจะเปลี่ยนเมื่อครูกดบันทึก</DialogDescription>
                    </DialogHeader>

                    <section className="space-y-2">
                        <h3 className="text-sm font-bold text-slate-800">คำตอบของนักเรียน</h3>
                        <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border bg-slate-50 p-4 text-sm leading-6 text-slate-800">
                            {content.text}
                        </div>
                        <p className="text-xs text-slate-500">
                            Revision {content.revisions?.at(-1)?.revision ?? 1}
                            {content.submissionState ? ` · ${content.submissionState === "needs_review" ? "ส่งใหม่ รอตรวจ" : content.submissionState === "resubmitted" ? "ส่งใหม่" : "ส่งแล้ว"}` : ""}
                        </p>
                        {content.revisions && content.revisions.length > 0 ? (
                            <ol className="space-y-1 border-l-2 border-slate-200 pl-3 text-xs text-slate-600">
                                {content.revisions.map((revision) => (
                                    <li key={`${revision.revision}-${revision.submittedAt}`}>
                                        รอบ {revision.revision} · {revision.state === "needs_review" ? "ส่งใหม่ รอตรวจ" : revision.state === "resubmitted" ? "ส่งใหม่" : "ส่งแล้ว"} · {new Date(revision.submittedAt).toLocaleString("th-TH")}
                                    </li>
                                ))}
                            </ol>
                        ) : null}
                    </section>

                    {content.files?.length ? <section className="space-y-2 rounded-xl border border-slate-200 p-4">
                        <h3 className="text-sm font-bold text-slate-800">ไฟล์แนบ ({content.files.length})</h3>
                        <ul className="space-y-2">{content.files.map((file) => <li key={file.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                            {submissionId ? <a className="font-semibold text-sky-700 underline" href={`/api/assignment-submissions/${submissionId}/files/${file.id}`} target="_blank" rel="noreferrer">{file.name}</a> : <span>{file.name}</span>}
                            <span className="ml-2 text-xs text-slate-500">{(file.size / (1024 * 1024)).toFixed(1)} MB · {file.contentType}</span>
                        </li>)}</ul>
                    </section> : null}

                    {onSaveRubric && <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-violet-950">เกณฑ์ที่ใช้ให้ AI ตรวจ</p>
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditingRubric((value) => !value)}>ปรับเกณฑ์ AI</Button>
                    </div>}
                    {editingRubric && onSaveRubric && <section className="space-y-3 rounded-xl border border-violet-200 bg-violet-50 p-4">
                        <p className="text-xs text-violet-800">ใส่ระดับคะแนนในคำอธิบาย เช่น 3: ดี · 2: ผ่าน · 1: ต้องปรับปรุง · 0: ไม่มีงาน คะแนนรวมต้องเท่าคะแนนเต็ม {maxScore}</p>
                        {rubricDraft.map((item, index) => <div key={index} className="space-y-2 rounded-lg bg-white p-3">
                            <div className="flex gap-2">
                                <Input aria-label={`ชื่อเกณฑ์ ${index + 1}`} maxLength={120} placeholder="ชื่อเกณฑ์" value={item.title} onChange={(event) => setRubricDraft((items) => items.map((entry, i) => i === index ? { ...entry, title: event.target.value } : entry))} />
                                <Input aria-label={`คะแนนเกณฑ์ ${index + 1}`} type="number" min={1} step={1} className="w-20" value={item.points} onChange={(event) => setRubricDraft((items) => items.map((entry, i) => i === index ? { ...entry, points: Number(event.target.value) } : entry))} />
                                <Button type="button" variant="ghost" aria-label={`ลบเกณฑ์ ${index + 1}`} onClick={() => setRubricDraft((items) => items.filter((_, i) => i !== index))}><X className="h-4 w-4" /></Button>
                            </div>
                            <Textarea aria-label={`คำอธิบายระดับคะแนน ${index + 1}`} maxLength={500} rows={4} placeholder="3: ตรงประเด็น ครบถ้วน&#10;2: ตรงประเด็นบางส่วน&#10;1: ต้องปรับปรุง&#10;0: ไม่มีงาน" value={item.description} onChange={(event) => setRubricDraft((items) => items.map((entry, i) => i === index ? { ...entry, description: event.target.value } : entry))} />
                        </div>)}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button type="button" size="sm" variant="outline" disabled={rubricDraft.length >= 20} onClick={() => setRubricDraft((items) => [...items, { title: "", description: "", points: 1 }])}>เพิ่มเกณฑ์</Button>
                            <span className="text-xs">รวม {rubricDraft.reduce((sum, item) => sum + item.points, 0)}/{maxScore}</span>
                        </div>
                        {rubricError && <p role="alert" className="text-xs text-red-700">บันทึกเกณฑ์ไม่สำเร็จ กรุณาตรวจคะแนนรวมแล้วลองใหม่</p>}
                        <Button type="button" disabled={savingRubric || !rubricDraft.length || rubricDraft.some((item) => !item.title.trim() || !Number.isInteger(item.points) || item.points < 1) || rubricDraft.reduce((sum, item) => sum + item.points, 0) !== maxScore} onClick={async () => {
                            setSavingRubric(true); setRubricError(false);
                            const criteria = rubricDraft.map((item) => ({ ...item, title: item.title.trim(), description: item.description.trim() }));
                            try {
                                if (await onSaveRubric(criteria)) { setCurrentRubric({ version: 1, criteria }); setEditingRubric(false); }
                                else setRubricError(true);
                            } catch { setRubricError(true); }
                            finally { setSavingRubric(false); }
                        }}>{savingRubric ? "กำลังบันทึก..." : "บันทึกเกณฑ์"}</Button>
                    </section>}
                    {currentRubric?.criteria?.length ? <section className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-4">
                        <h3 className="text-sm font-bold text-violet-950">เกณฑ์ตรวจงาน · {currentRubric.criteria.reduce((sum, item) => sum + item.points, 0)} คะแนน</h3>
                        {currentRubric.criteria.map((item, index) => <div key={`${item.title}-${index}`} className="rounded-lg bg-white p-3 text-sm">
                            <div className="flex justify-between gap-3 font-semibold"><span>{item.title}</span><span>{item.points} คะแนน</span></div>
                            {item.description ? <p className="mt-1 whitespace-pre-wrap text-slate-600">{item.description}</p> : null}
                        </div>)}
                        {onRetryAi && <Button type="button" size="sm" variant="outline" disabled={retryingAi} onClick={async () => { setRetryingAi(true); setRetryError(false); try { if (!await onRetryAi()) setRetryError(true); } catch { setRetryError(true); } finally { setRetryingAi(false); } }}>{retryingAi ? "กำลังตรวจ..." : "ตรวจ AI ใหม่ตามเกณฑ์"}</Button>}
                        {retryError && <p role="alert" className="text-xs text-red-700">AI ตรวจไม่สำเร็จ กรุณาลองใหม่</p>}
                    </section> : null}

                    {graded ? (
                        <section className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-bold text-slate-900">ข้อเสนอแนะจาก AI</h3>
                                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-sky-800">
                                    {graded.suggestedScore}/{graded.maxScore} · ความมั่นใจ {graded.confidence === "high" ? "สูง" : graded.confidence === "medium" ? "ปานกลาง" : "ต่ำ"}
                                </span>
                            </div>
                            <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{graded.feedback}</p>
                            <p className="text-[11px] text-slate-500">ประเมิน {graded.gradedAt ? new Date(graded.gradedAt).toLocaleString("th-TH") : ""} · {graded.model}{graded.rubricVersion ? ` · Rubric v${graded.rubricVersion}` : ""}</p>
                            {graded.criteria?.length ? <div className="space-y-2 border-t border-sky-200 pt-3">
                                <h4 className="text-xs font-bold text-slate-800">คะแนนแนะนำและหลักฐานรายเกณฑ์</h4>
                                {graded.criteria.map((criterion, index) => <div key={`${criterion.title}-${index}`} className="rounded-lg border border-sky-100 bg-white p-3 text-sm">
                                    <div className="flex items-center justify-between gap-3 font-semibold"><span>{criterion.title}</span><span className="shrink-0 text-sky-800">AI แนะนำ {criterion.suggestedScore}/{criterion.maxScore}</span></div>
                                    <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">หลักฐานจากคำตอบ: {criterion.evidence}</p>
                                </div>)}
                            </div> : null}
                            {review ? <p className="text-xs font-semibold text-emerald-800">ครู: {REVIEW_STATUS_LABEL[review.status]}{review.score !== null ? ` · ${review.score} คะแนน` : ""}</p> : null}
                        </section>
                    ) : (
                        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            {content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason === "plan_limit"
                                ? onRetryAi ? "ผลตรวจเดิมติดเงื่อนไขแพ็กเกจ กดลองตรวจด้วย AI อีกครั้งได้" : "แพ็กเกจห้องนี้ยังไม่เปิด AI ตรวจงาน"
                                : content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason === "missing_api_key"
                                    ? "AI ยังไม่พร้อมใช้งานในระบบ ครูตรวจและให้คะแนนเองได้"
                                    : content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason !== "not_requested"
                                        ? "AI ประเมินไม่สำเร็จ คำตอบยังบันทึกแล้วและครูตรวจให้คะแนนเองได้"
                                        : "ยังไม่มีคะแนน AI สำหรับคำตอบนี้ ครูตรวจและให้คะแนนเองได้"}
                            {onRetryAi && <div>
                                <Button type="button" size="sm" variant="outline" disabled={retryingAi || applying} onClick={async () => {
                                    setRetryingAi(true);
                                    setRetryError(false);
                                    try { if (!await onRetryAi()) setRetryError(true); }
                                    catch { setRetryError(true); }
                                    finally { setRetryingAi(false); }
                                }}>
                                    {retryingAi ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1 h-4 w-4" />}
                                    {retryingAi ? "กำลังตรวจด้วย AI..." : "ลองตรวจด้วย AI อีกครั้ง"}
                                </Button>
                                {retryError && <p role="alert" className="mt-2 text-xs">ตรวจด้วย AI ยังไม่สำเร็จ กรุณาลองใหม่ภายหลังหรือให้คะแนนเอง</p>}
                            </div>}
                        </div>
                    )}

                    <section className="space-y-2">
                        <label htmlFor={`${controlId}-score`} className="text-sm font-bold text-slate-800">คะแนนที่ครูยืนยัน (เต็ม {maxScore})</label>
                        <Input
                            id={`${controlId}-score`}
                            type="number"
                            min={0}
                            max={maxScore}
                            step={0.01}
                            inputMode="decimal"
                            value={score}
                            onChange={(event) => setScore(event.target.value)}
                            disabled={applying}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <label htmlFor={`${controlId}-feedback`} className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                                <MessageSquareText className="h-4 w-4" /> Feedback ที่ส่งให้นักเรียน (ไม่บังคับ)
                            </label>
                            {graded && <Button type="button" size="sm" variant="outline" disabled={applying} onClick={() => setFeedback(graded.feedback.slice(0, 600))}>
                                ใช้ Feedback AI
                            </Button>}
                        </div>
                        <Textarea
                            id={`${controlId}-feedback`}
                            maxLength={600}
                            value={feedback}
                            onChange={(event) => setFeedback(event.target.value)}
                            placeholder="เขียนข้อเสนอแนะให้นักเรียนได้ไม่เกิน 600 ตัวอักษร"
                            className="min-h-24"
                            disabled={applying}
                        />
                        <p className="text-right text-xs text-slate-500">{feedback.length}/600</p>
                        {graded && <p className="text-xs text-slate-500">กดใช้ Feedback AI แล้วอ่านและแก้ข้อความก่อนบันทึก คะแนน AI จะไม่ถูกนำมาใช้จากปุ่มนี้</p>}
                    </section>

                    <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-between">
                        {graded ? (
                            <Button type="button" variant="outline" disabled={applying} onClick={() => void submit("rejected", currentScore)}>
                                <X className="mr-1 h-4 w-4" /> ไม่ใช้คะแนน AI
                            </Button>
                        ) : <span />}
                        <div className="flex flex-col-reverse gap-2 sm:flex-row">
                            <Button type="button" variant="outline" disabled={applying || !scoreIsValid} onClick={() => void submit(graded ? "edited" : "teacher_review", scoreValue)}>
                                {applying ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <MessageSquareText className="mr-1 h-4 w-4" />}
                                บันทึกคะแนน/feedback
                            </Button>
                            {graded ? (
                                <Button type="button" disabled={applying} onClick={() => void submit("accepted", graded.suggestedScore)}>
                                    {applying ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
                                    ใช้คะแนน AI
                                </Button>
                            ) : null}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
