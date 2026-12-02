import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { notFound, redirect } from "next/navigation";
import { ClassroomSettingsPage } from "@/components/classroom/classroom-settings-page";

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  if (!isTeacherOrAdmin(session.user.role)) redirect("/dashboard");
  const classroom = await db.classroom.findFirst({
    where: { id, teacherId: session.user.id },
    select: {
      id: true, name: true, grade: true, customGradeName: true, roomNumber: true,
      subjectId: true, customSubjectName: true, theme: true,
      gradebookSheet: { select: { status: true, connection: { select: { status: true } } } },
      _count: { select: { lineBotGroups: true } },
    },
  });
  if (!classroom) notFound();
  return <ClassroomSettingsPage classroom={classroom} />;
}
