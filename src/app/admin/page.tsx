import { db } from "@/lib/db";
import Link from "next/link";
import { getRequestLanguage } from "@/lib/request-language";

export default async function AdminDashboardPage() {
  const [language, users, teachers, students, needsRole, recentUsers] = await Promise.all([
    getRequestLanguage(),
    db.user.count(),
    db.user.count({ where: { role: "TEACHER" } }),
    db.user.count({ where: { role: "STUDENT" } }),
    db.user.count({ where: { role: "USER" } }),
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, name: true, email: true, role: true, plan: true, planStatus: true },
    }),
  ]);
  const copy = language === "th" ? {
    title: "ดูแลระบบได้ในที่เดียว", subtitle: "เริ่มจากบัญชีและสิทธิ์ แล้วตรวจงานสื่อสารกับสถานะระบบ",
    counts: "จำนวนบัญชี", users: "ผู้ใช้ทั้งหมด", teachers: "ครู", students: "นักเรียน",
    accounts: "บัญชีและสิทธิ์", all: "เปิดรายชื่อทั้งหมด ↗", accountDesc: "ค้นหาบัญชี ตรวจบทบาท และจัดการระดับสมาชิกครู",
    search: "ค้นหาชื่อหรืออีเมล", searchButton: "ค้นหา", needsRole: "บัญชีที่ยังไม่ได้กำหนดบทบาท · เปิดรายการ ↗",
    user: "ผู้ใช้", email: "อีเมล", role: "บทบาท", plan: "แผน", empty: "ยังไม่มีบัญชี", noName: "ไม่ระบุชื่อ",
    tools: "ตรวจระบบและสื่อสาร", memberships: "สมาชิกครู", membershipsDesc: "ดู FREE, PLUS, PRO และรอบบิลรายเดือน", membershipsLink: "ดูสมาชิกครู ↗",
    news: "ประกาศครู", newsDesc: "จัดการข่าวบน Teacher Dashboard", newsLink: "เปิดประกาศ ↗",
    audit: "บันทึกระบบ", auditDesc: "ตรวจเหตุการณ์และการเปลี่ยนแปลง", auditLink: "เปิด Audit ↗",
    line: "สถานะ LINE", lineDesc: "ตรวจ webhook และการแจ้งเตือน", lineLink: "ตรวจบริการ ↗",
  } : {
    title: "Manage the system in one place", subtitle: "Start with accounts and access, then check communication and service status",
    counts: "Account counts", users: "Total users", teachers: "Teachers", students: "Students",
    accounts: "Accounts and access", all: "View all accounts ↗", accountDesc: "Search accounts, review roles, and manage teacher plans",
    search: "Search name or email", searchButton: "Search", needsRole: "accounts need a role · View list ↗",
    user: "User", email: "Email", role: "Role", plan: "Plan", empty: "No accounts yet", noName: "Unnamed user",
    tools: "Operations and communications", memberships: "Teacher plans", membershipsDesc: "View FREE, PLUS, PRO and monthly billing", membershipsLink: "View teacher plans ↗",
    news: "Teacher news", newsDesc: "Manage news on the teacher dashboard", newsLink: "Open news ↗",
    audit: "Audit log", auditDesc: "Review events and changes", auditLink: "Open audit ↗",
    line: "LINE status", lineDesc: "Check webhooks and notifications", lineLink: "Check service ↗",
  };

  return (
    <main className="mx-auto max-w-[1300px] px-4 py-9 sm:px-8 sm:py-11">
      <p className="text-xs font-black tracking-[.17em] text-[#d72c73]">ADMIN WORKSPACE</p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{copy.title}</h1><p className="mt-2 text-sm text-slate-600">{copy.subtitle}</p></div>
      </div>
      <div aria-label={copy.counts} className="mt-8 flex flex-wrap gap-x-9 gap-y-3 border-b border-slate-300 pb-6 text-sm text-slate-600">
        <span><strong className="mr-2 text-2xl text-[#1c2442]">{users}</strong>{copy.users}</span>
        <span><strong className="mr-2 text-2xl text-[#1c2442]">{teachers}</strong>{copy.teachers}</span>
        <span><strong className="mr-2 text-2xl text-[#1c2442]">{students}</strong>{copy.students}</span>
      </div>
      <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_290px]">
        <section aria-labelledby="account-heading" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="account-heading" className="text-2xl font-bold">{copy.accounts}</h2><Link href="/admin/users" className="text-sm font-bold text-[#bd2868] hover:underline">{copy.all}</Link></div>
          <p className="mt-1 text-sm text-slate-600">{copy.accountDesc}</p>
          <form action="/admin/users" className="mt-5 flex flex-wrap gap-2">
            <label htmlFor="admin-search" className="sr-only">{copy.search}</label>
            <input id="admin-search" name="q" placeholder={copy.search} className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-[#ef3482]" />
            <button type="submit" className="rounded-lg bg-[#ef3482] px-5 py-3 text-sm font-bold text-white hover:bg-[#d52570] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ef3482]">{copy.searchButton}</button>
          </form>
          {needsRole > 0 && <Link href="/admin/users?role=USER" className="mt-4 block border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-900">{needsRole} {copy.needsRole}</Link>}
          <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="hidden grid-cols-[2fr_2fr_1fr_1fr] gap-3 bg-slate-100 px-5 py-3 text-xs font-bold text-slate-600 sm:grid"><span>{copy.user}</span><span>{copy.email}</span><span>{copy.role}</span><span>{copy.plan}</span></div>
            {recentUsers.length === 0 ? <p className="px-5 py-8 text-sm text-slate-500">{copy.empty}</p> : recentUsers.map((user) => <div key={user.id} className="grid gap-1 border-t border-slate-100 px-5 py-4 text-sm sm:grid-cols-[2fr_2fr_1fr_1fr] sm:gap-3"><span className="font-semibold">{user.name || copy.noName}</span><span className="truncate text-slate-600">{user.email || "—"}</span><span className="text-slate-600">{user.role}</span><span className="text-slate-600">{user.role === "TEACHER" ? `${user.plan || "FREE"} · ${user.planStatus || "INACTIVE"}` : "—"}</span></div>)}
          </div>
        </section>
        <aside aria-label={copy.tools} className="border-t border-slate-200 pt-6 lg:border-t-0 lg:pt-0">
          <p className="text-xs font-bold tracking-widest text-[#ad366d]">{copy.tools}</p>
          <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            <div className="py-5"><h3 className="font-bold">{copy.memberships}</h3><p className="mt-1 text-sm text-slate-600">{copy.membershipsDesc}</p><Link href="/admin/memberships" className="mt-2 inline-block text-sm font-semibold text-[#bd2868] hover:underline">{copy.membershipsLink}</Link></div>
            <div className="py-5"><h3 className="font-bold">{copy.news}</h3><p className="mt-1 text-sm text-slate-600">{copy.newsDesc}</p><Link href="/admin/teacher-news" className="mt-2 inline-block text-sm font-semibold text-[#bd2868] hover:underline">{copy.newsLink}</Link></div>
            <div className="py-5"><h3 className="font-bold">{copy.audit}</h3><p className="mt-1 text-sm text-slate-600">{copy.auditDesc}</p><Link href="/admin/audit" className="mt-2 inline-block text-sm font-semibold text-[#bd2868] hover:underline">{copy.auditLink}</Link></div>
            <div className="py-5"><h3 className="font-bold">{copy.line}</h3><p className="mt-1 text-sm text-slate-600">{copy.lineDesc}</p><Link href="/admin/line-health" className="mt-2 inline-block text-sm font-semibold text-[#bd2868] hover:underline">{copy.lineLink}</Link></div>
          </div>
        </aside>
      </div>
    </main>
  );
}
