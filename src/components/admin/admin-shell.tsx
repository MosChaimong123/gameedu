"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/providers/language-provider";

const navigation = [
  { href: "/admin", th: "ภาพรวม", en: "Overview" },
  { href: "/admin/users", th: "บัญชี", en: "Accounts" },
  { href: "/admin/memberships", th: "สมาชิกครู", en: "Teacher plans" },
  { href: "/admin/teacher-news", th: "ประกาศครู", en: "Teacher news" },
  { href: "/admin/audit", th: "บันทึกระบบ", en: "Audit log" },
  { href: "/admin/line-health", th: "สถานะ LINE", en: "LINE status" },
  { href: "/dashboard/classrooms", th: "หน้าครู (ทดสอบ)", en: "Teacher view (test)" },
] as const;

export function AdminShell({ children, name }: { children: React.ReactNode; name: string }) {
  const pathname = usePathname();
  const { language } = useLanguage();
  return (
    <div className="min-h-screen bg-[#faf9f7] text-[#1c2442]">
      <header className="bg-[#141b35] text-white">
        <div className="mx-auto max-w-[1300px] px-4 pt-5 sm:px-8">
          <div className="flex items-center justify-between gap-4">
            <Link href="/admin" className="flex items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pink-400">
              <Image src="/brand/teach-play-edu-logo.png" alt="TeachPlayEdu" width={48} height={48} className="h-12 w-12 object-contain" />
              <span><strong className="block text-lg">{language === "th" ? "ศูนย์จัดการ" : "Admin workspace"}</strong><small className="block text-xs text-slate-300">TeachPlayEdu · {language === "th" ? "สำหรับผู้ดูแลระบบ" : "System administration"}</small></span>
            </Link>
            <span className="hidden text-sm text-slate-300 sm:block">{name}</span>
          </div>
          <nav aria-label={language === "th" ? "เมนูผู้ดูแล" : "Admin navigation"} className="mt-7 flex gap-6 overflow-x-auto whitespace-nowrap text-sm [scrollbar-width:none]">
            {navigation.map((item) => {
              const active = item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href);
              return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`border-b-[3px] pb-4 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-pink-400 ${active ? "border-[#ef3482] font-bold text-white" : "border-transparent text-slate-300 hover:text-white"}`}>{item[language]}</Link>;
            })}
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
