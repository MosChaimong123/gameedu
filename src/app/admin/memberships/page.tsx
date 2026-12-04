import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getTeacherBillingView, type TeacherBillingView } from "@/lib/billing/teacher-billing-view";
import { redirect } from "next/navigation";
import { MembershipsClient } from "./memberships-client";

export default async function AdminMembershipsPage() {
  const session = await auth();
  if (session?.user?.role !== "ADMIN") redirect("/dashboard");
  const teachers = await db.user.findMany({
    where: { role: "TEACHER" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, plan: true, planStatus: true, planExpiry: true, customerId: true, billingProvider: true },
  });
  const billing: TeacherBillingView[] = [];
  for (let i = 0; i < teachers.length; i += 5) {
    billing.push(...await Promise.all(teachers.slice(i, i + 5).map((teacher) => getTeacherBillingView(teacher.customerId, teacher.plan, teacher.billingProvider))));
  }
  return <MembershipsClient teachers={teachers.map((teacher, index) => ({
    id: teacher.id,
    name: teacher.name || "ไม่ระบุชื่อ",
    email: teacher.email || "—",
    plan: teacher.plan || "FREE",
    planStatus: teacher.planStatus || "INACTIVE",
    planExpiry: teacher.planExpiry?.toISOString() || null,
    billing: billing[index],
  }))} />;
}
