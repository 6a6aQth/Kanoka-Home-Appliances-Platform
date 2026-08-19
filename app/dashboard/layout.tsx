import DashboardSidebar from "@/components/dashboard/Sidebar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex bg-ivory">
      <DashboardSidebar />
      <div className="min-h-screen flex-1 overflow-x-hidden">{children}</div>
    </div>
  );
}
