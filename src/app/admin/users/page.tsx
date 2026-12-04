import { auth } from "@/auth";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { UserTable } from "./user-table";
import { isAppRole, type AppRole } from "@/lib/roles";
import { getRequestLanguage } from "@/lib/request-language";
import {
    buildAdminUsersWhere,
    clampAdminUsersPage,
    parseAdminUsersSearchParams,
} from "@/lib/admin-users-pagination";

type UserManagementPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function UserManagementPage({ searchParams }: UserManagementPageProps) {
    const session = await auth();
    const role = session?.user?.role;

    if (!session?.user || role !== "ADMIN") {
        redirect("/dashboard");
    }
    const language = await getRequestLanguage();

    const listParams = parseAdminUsersSearchParams(await searchParams);
    const where = buildAdminUsersWhere(listParams.q, listParams.role, listParams.verification);
    const total = await db.user.count({ where });
    const page = clampAdminUsersPage(listParams.page, total, listParams.pageSize);
    const skip = (page - 1) * listParams.pageSize;

    const [roleCounts, verificationCounts, users] = await Promise.all([
        Promise.all([
            db.user.count({ where: { role: "ADMIN" } }),
            db.user.count({ where: { role: "TEACHER" } }),
            db.user.count({ where: { role: "STUDENT" } }),
            db.user.count({ where: { role: "USER" } }),
        ]),
        Promise.all([
            db.user.count({ where: { emailVerified: { not: null } } }),
            db.user.count({ where: { emailVerified: null } }),
        ]),
        db.user.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take: listParams.pageSize,
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                createdAt: true,
                plan: true,
                planStatus: true,
                planExpiry: true,
                emailVerified: true,
                password: true,
                _count: {
                    select: {
                        classrooms: true,
                        studentProfiles: true,
                    },
                },
            },
        }),
    ]);

    const normalizedUsers = users.map(({ password, ...user }) => ({
        ...user,
        role: isAppRole(user.role) ? user.role : ("USER" satisfies AppRole),
        hasPassword: !!password,
    }));

    return (
        <main className="px-4 py-9 sm:px-8">
            <div className="mx-auto max-w-[1300px] space-y-6">
                <div><p className="text-xs font-black tracking-widest text-[#d72c73]">ACCOUNTS</p><h1 className="mt-2 text-3xl font-bold">{language === "th" ? "บัญชีและสิทธิ์" : "Accounts and access"}</h1><p className="mt-1 text-sm text-slate-600">{language === "th" ? "ค้นหา กรอง และจัดการบัญชีผู้ใช้" : "Search, filter, and manage user accounts"}</p></div>

                <UserTable
                    users={normalizedUsers}
                    total={total}
                    page={page}
                    pageSize={listParams.pageSize}
                    query={listParams.q}
                    roleFilter={listParams.role}
                    verificationFilter={listParams.verification}
                    counts={{
                        admins: roleCounts[0],
                        teachers: roleCounts[1],
                        students: roleCounts[2],
                        users: roleCounts[3],
                        verified: verificationCounts[0],
                        unverified: verificationCounts[1],
                    }}
                />
            </div>
        </main>
    );
}
