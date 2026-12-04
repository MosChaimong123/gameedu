import { auth } from "@/auth";
import { PasswordUpgradeNotice } from "@/components/auth/password-upgrade-notice";
import { AdminShell } from "@/components/admin/admin-shell";
import { redirect } from "next/navigation";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") redirect("/dashboard");
  return (
    <AdminShell name={session.user.name || "Admin"}>
      <PasswordUpgradeNotice required={session?.user?.passwordUpgradeRequired} />
      {children}
    </AdminShell>
  );
}
