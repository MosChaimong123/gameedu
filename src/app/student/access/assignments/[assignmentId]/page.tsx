import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getStudentAccessSession } from "@/lib/auth/student-access-session";
import { parseStudentTextSubmissionContent } from "@/lib/line-bot/submission-content";
import { StudentAssignmentTextSubmission } from "@/components/student/student-assignment-text-submission";

export const metadata = {
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function StudentAssignmentSubmissionPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;
  const nextPath = `/student/access/assignments/${assignmentId}`;
  const accessSession = await getStudentAccessSession("student:read");
  if (!accessSession) redirect(`/student?next=${encodeURIComponent(nextPath)}`);

  const assignment = await db.assignment.findFirst({
    where: { id: assignmentId, classId: accessSession.classId, visible: true },
      select: { id: true, name: true, description: true, type: true, maxScore: true, deadline: true, gradingRubric: true },
  });
  if (!assignment) notFound();
  if (assignment.type === "quiz") redirect(`/student/access/quiz/${assignment.id}`);
  if (assignment.type === "worksheet") redirect(`/student/access/worksheet/${assignment.id}`);
  if (assignment.type === "checklist" || assignment.type === "score") redirect("/student/access");

  const submission = await db.assignmentSubmission.findUnique({
    where: { studentId_assignmentId: { studentId: accessSession.studentId, assignmentId } },
    select: { id: true, content: true, score: true, submittedAt: true },
  });
  const parsedSubmission = parseStudentTextSubmissionContent(submission?.content);

  return (
    <StudentAssignmentTextSubmission
      assignment={{
        id: assignment.id,
        name: assignment.name,
        description: assignment.description,
        maxScore: assignment.maxScore,
        deadline: assignment.deadline?.toISOString() ?? null,
        gradingRubric: assignment.gradingRubric as { version: number; criteria: Array<{ title: string; description: string; points: number }> } | null,
      }}
      previousSubmission={parsedSubmission ? {
        id: submission!.id,
        text: parsedSubmission.text,
        submittedAt: submission?.submittedAt.toISOString() ?? null,
        revision: parsedSubmission.revisions?.at(-1)?.revision ?? 1,
        files: parsedSubmission.files ?? [],
        reviewedResult: parsedSubmission.teacherReview ? {
          score: submission!.score,
          feedback: parsedSubmission.teacherReview.feedback
            || ((assignment.gradingRubric as { aiSettings?: { showFeedbackToStudent?: boolean } } | null)?.aiSettings?.showFeedbackToStudent
              && parsedSubmission.aiPreliminaryReview && parsedSubmission.aiPreliminaryReview.status !== "rejected"
              && parsedSubmission.aiPreliminaryGrading.status === "graded" ? parsedSubmission.aiPreliminaryGrading.feedback : null),
          reviewedAt: parsedSubmission.teacherReview.reviewedAt,
        } : null,
      } : submission?.content ? {
        id: submission.id,
        text: submission.content,
        submittedAt: submission.submittedAt.toISOString(),
        revision: 1,
      files: [],
      reviewedResult: null,
      } : null}
    />
  );
}
