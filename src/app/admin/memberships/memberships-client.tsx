"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { updateUserSubscription } from "../admin-actions";
import type { TeacherBillingView } from "@/lib/billing/teacher-billing-view";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLanguage } from "@/components/providers/language-provider";

type Teacher = { id: string; name: string; email: string; plan: string; planStatus: string; planExpiry: string | null; billing: TeacherBillingView };

function billingLabel(billing: TeacherBillingView, en: boolean) {
  if (!billing.interval) return en ? "Unknown / admin grant" : "ไม่ทราบรอบบิล / มอบสิทธิ์";
  const interval = billing.interval === "month" ? (en ? "Monthly" : "รายเดือน") : (en ? "Yearly" : "รายปี");
  return `${interval} · ${billing.mode === "subscription" ? (en ? "Auto renew" : "ต่ออายุอัตโนมัติ") : (en ? "One time" : "จ่ายครั้งเดียว")}`;
}

export function MembershipsClient({ teachers }: { teachers: Teacher[] }) {
  const { language } = useLanguage();
  const en = language === "en";
  const label = (th: string, english: string) => en ? english : th;
  const router = useRouter();
  const [q, setQ] = useState("");
  const [planFilter, setPlanFilter] = useState("ALL");
  const [monthly, setMonthly] = useState(false);
  const [target, setTarget] = useState<Teacher | null>(null);
  const [plan, setPlan] = useState<"FREE" | "PLUS" | "PRO">("FREE");
  const [status, setStatus] = useState<"ACTIVE" | "EXPIRED" | "INACTIVE">("INACTIVE");
  const [expiry, setExpiry] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const filtered = useMemo(() => teachers.filter((teacher) =>
    (teacher.name.toLocaleLowerCase().includes(q.toLocaleLowerCase()) || teacher.email.toLocaleLowerCase().includes(q.toLocaleLowerCase())) &&
    (planFilter === "ALL" || teacher.plan === planFilter) &&
    (!monthly || (teacher.billing.interval === "month" && teacher.planStatus === "ACTIVE"))
  ), [teachers, q, planFilter, monthly]);

  function open(teacher: Teacher) {
    setTarget(teacher);
    setPlan(teacher.plan === "PLUS" || teacher.plan === "PRO" ? teacher.plan : "FREE");
    setStatus(teacher.planStatus === "ACTIVE" || teacher.planStatus === "EXPIRED" ? teacher.planStatus : "INACTIVE");
    setExpiry(teacher.planExpiry?.slice(0, 10) || "");
    setReason(""); setError("");
  }

  async function save() {
    if (!target || !reason.trim()) return;
    setSaving(true); setError("");
    const result = await updateUserSubscription(target.id, { plan, planStatus: status, planExpiry: expiry || null, reason: reason.trim() });
    setSaving(false);
    if (!result.success) { setError(result.errorKey); return; }
    setTarget(null); router.refresh();
  }

  return <main className="mx-auto max-w-[1300px] px-4 py-9 sm:px-8">
    <p className="text-xs font-black tracking-widest text-[#d72c73]">TEACHER MEMBERSHIPS</p>
    <h1 className="mt-2 text-3xl font-bold">{label("สมาชิกครู", "Teacher memberships")}</h1>
    <p className="mt-2 text-sm text-slate-600">{label("ตรวจระดับสมาชิกและรอบบิลจากข้อมูลชำระเงินจริง ก่อนปรับสิทธิ์ของครู", "Review teacher plans and verified billing cycles before changing access.")}</p>
    <div className="mt-7 flex flex-wrap gap-2">
      <input aria-label={label("ค้นหาครู", "Search teachers")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={label("ค้นหาชื่อหรืออีเมลครู", "Search teacher name or email")} className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-pink-500" />
      <select aria-label={label("ระดับสมาชิก", "Membership tier")} value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"><option value="ALL">{label("ทุกระดับ", "All tiers")}</option><option value="FREE">FREE</option><option value="PLUS">PLUS</option><option value="PRO">PRO</option></select>
      <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"><input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} />{label("ครูรายเดือน", "Monthly teachers")}</label>
    </div>
    <p className="mt-3 text-xs text-slate-500">{label("รายเดือนรวมทั้งแบบต่ออายุอัตโนมัติและแพ็กจ่ายครั้งเดียว; แผนที่ Admin มอบให้จะแสดงว่าไม่ทราบรอบบิล", "Monthly includes recurring and one-time passes. Admin grants show an unknown billing cycle.")}</p>
    <div className="mt-5 hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-100 text-xs text-slate-600"><tr><th className="px-4 py-3">{label("ครู", "Teacher")}</th><th className="px-4 py-3">{label("ระดับ", "Tier")}</th><th className="px-4 py-3">{label("สถานะ", "Status")}</th><th className="px-4 py-3">{label("รอบบิล", "Billing cycle")}</th><th className="px-4 py-3">{label("วันสิ้นสุด", "Expires")}</th><th className="px-4 py-3">{label("จัดการ", "Manage")}</th></tr></thead><tbody className="divide-y divide-slate-100">{filtered.map((teacher) => <tr key={teacher.id}><td className="px-4 py-4"><strong>{teacher.name}</strong><span className="block text-xs text-slate-500">{teacher.email}</span></td><td className="px-4 py-4 font-bold">{teacher.plan}</td><td className="px-4 py-4">{teacher.planStatus}</td><td className="px-4 py-4">{billingLabel(teacher.billing, en)}</td><td className="px-4 py-4">{teacher.planExpiry ? new Date(teacher.planExpiry).toLocaleDateString("th-TH") : "—"}</td><td className="px-4 py-4"><button onClick={() => open(teacher)} className="font-bold text-[#bd2868] hover:underline">{label("ปรับระดับ", "Change tier")}</button></td></tr>)}</tbody></table></div>
    <div className="mt-5 space-y-3 sm:hidden">{filtered.map((teacher) => <article key={teacher.id} className="rounded-xl border border-slate-200 bg-white p-4 text-sm"><div className="flex items-start justify-between gap-2"><div><h2 className="font-bold">{teacher.name}</h2><p className="break-all text-xs text-slate-500">{teacher.email}</p></div><strong className="text-[#bd2868]">{teacher.plan}</strong></div><p className="mt-3 text-slate-600">{teacher.planStatus} · {billingLabel(teacher.billing, en)}</p><p className="mt-1 text-slate-600">{label("สิ้นสุด", "Expires")}: {teacher.planExpiry ? new Date(teacher.planExpiry).toLocaleDateString("th-TH") : "—"}</p><button onClick={() => open(teacher)} className="mt-3 font-bold text-[#bd2868]">{label("ปรับระดับ ↗", "Change tier ↗")}</button></article>)}</div>
    {filtered.length === 0 && <p className="mt-5 text-sm text-slate-500">{label("ไม่พบครูตามตัวกรอง", "No teachers match the filters")}</p>}
    <Dialog open={!!target} onOpenChange={(open) => { if (!open && !saving) setTarget(null); }}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>{label("ปรับระดับ", "Change tier")} · {target?.name}</DialogTitle></DialogHeader><p className="text-sm text-slate-600">{target ? billingLabel(target.billing, en) : ""}</p>{target?.billing.mode === "subscription" && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{label("การปรับระดับที่นี่ไม่ยกเลิกการเรียกเก็บเงินใน Stripe และ webhook อาจอัปเดตแผน PLUS อีกครั้ง", "Changing the tier here does not cancel Stripe billing. A webhook may set the plan back to PLUS.")}</p>}<div className="grid gap-3 text-sm"><label>{label("ระดับ", "Tier")}<select value={plan} onChange={(e) => setPlan(e.target.value as typeof plan)} className="mt-1 block w-full rounded-lg border p-2"><option>FREE</option><option>PLUS</option><option>PRO</option></select></label><label>{label("สถานะ", "Status")}<select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="mt-1 block w-full rounded-lg border p-2"><option>ACTIVE</option><option>EXPIRED</option><option>INACTIVE</option></select></label><label>{label("วันสิ้นสุด", "Expires")}<input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="mt-1 block w-full rounded-lg border p-2" /></label><label>{label("เหตุผลการเปลี่ยนแปลง", "Reason for change")}<input required value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 block w-full rounded-lg border p-2" /></label></div>{error && <p role="alert" className="text-sm text-red-700">{label("บันทึกไม่สำเร็จ", "Could not save")}: {error}</p>}<div className="flex justify-end gap-2"><button onClick={() => setTarget(null)} disabled={saving} className="rounded-lg border px-4 py-2">{label("ยกเลิก", "Cancel")}</button><button onClick={() => void save()} disabled={saving || !reason.trim()} className="rounded-lg bg-[#ef3482] px-4 py-2 font-bold text-white disabled:opacity-50">{saving ? label("กำลังบันทึก", "Saving…") : label("บันทึก", "Save")}</button></div></DialogContent></Dialog>
  </main>;
}
