import DashboardSidebar from "@/components/dashboard/Sidebar";
import { getAdminSession } from "@/lib/auth/admin-session";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) {
    return <>{children}</>;
  }

  return (
    <div className="flex bg-ivory">
      <DashboardSidebar />
      <div className="min-h-screen flex-1 overflow-x-hidden">{children}</div>
    </div>
  );
}
