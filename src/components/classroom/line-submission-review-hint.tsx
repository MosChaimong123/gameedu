"use client";

import { useId, useState } from "react";
import { Check, Eye, Loader2, MessageSquareText, X } from "lucide-react";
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
    rubric?: { version?: number; criteria?: Array<{ title: string; description: string; points: number }> } | null;
    onReviewAction?: (
        action: LineSubmissionReviewAction,
        score: number,
        feedback: string,
        criteria?: ReviewedCriterion[]
    ) => Promise<boolean>;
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
    applying = false,
    compact = false,
}: LineSubmissionReviewHintProps) {
    const [open, setOpen] = useState(false);
    const controlId = useId();
    const [score, setScore] = useState(String(currentScore));
    const [feedback, setFeedback] = useState(content.teacherReview?.feedback ?? "");
    const [criteriaScores, setCriteriaScores] = useState<ReviewedCriterion[] | null>(null);
    const graded = content.aiPreliminaryGrading.status === "graded" ? content.aiPreliminaryGrading : null;
    const review = content.aiPreliminaryReview ?? null;
    const scoreValue = score.trim() === "" ? Number.NaN : Number(score);
    const criteriaTotal = criteriaScores?.reduce((sum, item) => sum + item.score, 0);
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
                        setCriteriaScores(graded?.criteria?.map((item) => ({ title: item.title, score: item.suggestedScore, maxScore: item.maxScore })) ?? null);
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

                    {rubric?.criteria?.length ? <section className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-4">
                        <h3 className="text-sm font-bold text-violet-950">เกณฑ์ตรวจงาน · {rubric.criteria.reduce((sum, item) => sum + item.points, 0)} คะแนน</h3>
                        {rubric.criteria.map((item, index) => <div key={`${item.title}-${index}`} className="rounded-lg bg-white p-3 text-sm">
                            <div className="flex justify-between gap-3 font-semibold"><span>{item.title}</span><span>{item.points} คะแนน</span></div>
                            {item.description ? <p className="mt-1 text-slate-600">{item.description}</p> : null}
                        </div>)}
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
                                    <div className="flex items-center justify-between gap-3 font-semibold"><span>{criterion.title}</span>
                                        <label className="flex items-center gap-1"><Input aria-label={`คะแนนเกณฑ์ ${criterion.title}`} type="number" min={0} max={criterion.maxScore} step={1} className="h-8 w-20" disabled={applying} value={criteriaScores?.[index]?.score ?? criterion.suggestedScore} onChange={(event) => {
                                            const next = criteriaScores ?? graded.criteria!.map((item) => ({ title: item.title, score: item.suggestedScore, maxScore: item.maxScore }));
                                            const value = event.target.value === "" ? 0 : Number(event.target.value);
                                            const updated = next.map((item, itemIndex) => itemIndex === index ? { ...item, score: Math.max(0, Math.min(item.maxScore, Number.isFinite(value) ? value : 0)) } : item);
                                            setCriteriaScores(updated);
                                            setScore(String(updated.reduce((sum, item) => sum + item.score, 0)));
                                        }} /> / {criterion.maxScore}</label>
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600">หลักฐานจากคำตอบ: {criterion.evidence}</p>
                                </div>)}
                            </div> : null}
                            {review ? <p className="text-xs font-semibold text-emerald-800">ครู: {REVIEW_STATUS_LABEL[review.status]}{review.score !== null ? ` · ${review.score} คะแนน` : ""}</p> : null}
                        </section>
                    ) : (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            {content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason === "plan_limit"
                                ? "แพ็กเกจห้องนี้ยังไม่เปิด AI ตรวจงาน"
                                : content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason === "missing_api_key"
                                    ? "AI ยังไม่พร้อมใช้งานในระบบ ครูตรวจและให้คะแนนเองได้"
                                    : content.aiPreliminaryGrading.status === "unavailable" && content.aiPreliminaryGrading.reason !== "not_requested"
                                        ? "AI ประเมินไม่สำเร็จ คำตอบยังบันทึกแล้วและครูตรวจให้คะแนนเองได้"
                                        : "ยังไม่มีคะแนน AI สำหรับคำตอบนี้ ครูตรวจและให้คะแนนเองได้"}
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
                            onChange={(event) => { setCriteriaScores(null); setScore(event.target.value); }}
                            disabled={applying}
                        />
                        <label htmlFor={`${controlId}-feedback`} className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                            <MessageSquareText className="h-4 w-4" /> Feedback จากครู (ไม่บังคับ)
                        </label>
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
                    </section>

                    <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-between">
                        {graded ? (
                            <Button type="button" variant="outline" disabled={applying} onClick={() => void submit("rejected", currentScore)}>
                                <X className="mr-1 h-4 w-4" /> ไม่ใช้คะแนน AI
                            </Button>
                        ) : <span />}
                        <div className="flex flex-col-reverse gap-2 sm:flex-row">
                            <Button type="button" variant="outline" disabled={applying || !scoreIsValid || (criteriaScores !== null && criteriaTotal !== scoreValue)} onClick={() => void submit(graded ? "edited" : "teacher_review", scoreValue, criteriaScores ?? undefined)}>
                                {applying ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <MessageSquareText className="mr-1 h-4 w-4" />}
                                บันทึกคะแนน/feedback
                            </Button>
                            {graded ? (
                                <Button type="button" disabled={applying} onClick={() => void submit("accepted", criteriaTotal ?? graded.suggestedScore, criteriaScores ?? undefined)}>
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
