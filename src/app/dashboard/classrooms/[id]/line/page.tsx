import Link from "next/link";
import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";
import { getClassroomDashboardForTeacher } from "@/lib/services/classroom-dashboard/get-classroom-dashboard";
import { ClassroomLineManagerPage } from "@/components/classroom/classroom-line-manager-page";

export default async function LinePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await auth();
    if (!session?.user?.id) redirect("/login");
    const result = await getClassroomDashboardForTeacher(id, session.user.id);
    if (result.status !== "ok") notFound();
    return <main className="mx-auto w-full max-w-[1280px] space-y-4 px-4 py-6">
        <Link href={`/dashboard/classrooms/${id}?tab=students`} className="inline-flex min-h-11 items-center text-sm font-bold text-indigo-700 hover:underline">← กลับไปห้องเรียน</Link>
        <div><h1 className="text-2xl font-black text-slate-950">จัดการ LINE</h1><p className="text-sm text-slate-600">สถานะการเชื่อม LINE ของห้องและนักเรียน</p></div>
        <ClassroomLineManagerPage classroom={result.classroom} />
    </main>;
}
