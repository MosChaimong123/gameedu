import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isTeacherOrAdmin } from "@/lib/role-guards";
import { notFound, redirect } from "next/navigation";

export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  if (!isTeacherOrAdmin(session.user.role)) redirect("/dashboard");
  const classroom = await db.classroom.findFirst({
    where: { id, teacherId: session.user.id },
    select: { id: true },
  });
  if (!classroom) notFound();
  redirect(`/dashboard/classrooms/${id}`);
}
