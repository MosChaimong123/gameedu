import { auth } from "@/auth";
import { getOptionalDbModel } from "@/lib/db";
import { redirect } from "next/navigation";
import { TeacherNewsAdminClient } from "@/components/admin/teacher-news-admin-client";
import { getRequestLanguage } from "@/lib/request-language";

export default async function AdminTeacherNewsPage() {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
        redirect("/dashboard");
    }
    const language = await getRequestLanguage();

    const teacherNewsItem = getOptionalDbModel<{
        findMany: (args: unknown) => Promise<Array<{
            id: string;
            title: string;
            body: string;
            tag: string | null;
            tagColor: string | null;
            mascot: string | null;
            sortOrder: number;
            isActive: boolean;
            audiencePlans: string[];
            publishedAt: Date;
        }>>
    }>("teacherNewsItem");
    const items = teacherNewsItem
        ? await teacherNewsItem.findMany({
              orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
          })
        : [];

    const serialized = items.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        tag: row.tag,
        tagColor: row.tagColor,
        mascot: row.mascot,
        sortOrder: row.sortOrder,
        isActive: row.isActive,
        audiencePlans: row.audiencePlans,
        publishedAt: row.publishedAt.toISOString(),
    }));

    return (
        <main className="px-4 py-9 sm:px-8">
            <div className="mx-auto max-w-[1300px] space-y-6">
                <div><p className="text-xs font-black tracking-widest text-[#d72c73]">TEACHER NEWS</p><h1 className="mt-2 text-3xl font-bold">{language === "th" ? "ประกาศครู" : "Teacher news"}</h1><p className="mt-1 text-sm text-slate-600">{language === "th" ? "จัดการข่าวที่แสดงบน Teacher Dashboard" : "Manage news shown on the teacher dashboard"}</p></div>
                <TeacherNewsAdminClient initialItems={serialized} />
            </div>
        </main>
    );
}
