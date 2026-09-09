import AdminAuthScreen from "@/components/dashboard/AdminAuthScreen";
import DashboardOverview from "@/components/dashboard/Overview";
import { getAdminSession } from "@/lib/auth/admin-session";
import { adminExists } from "@/lib/auth/admin-user";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getAdminSession();
  if (!session) {
    const exists = await adminExists();
    return <AdminAuthScreen mode={exists ? "login" : "setup"} />;
  }
  return <DashboardOverview />;
}
