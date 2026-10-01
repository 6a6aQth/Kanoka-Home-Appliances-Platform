import DashboardFrame from "@/components/dashboard/DashboardFrame";
import { getAdminSession } from "@/lib/auth/admin-session";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) {
    return <>{children}</>;
  }

  return <DashboardFrame>{children}</DashboardFrame>;
}
