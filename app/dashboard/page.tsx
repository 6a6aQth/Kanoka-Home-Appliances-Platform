import AdminAuthScreen from "@/components/dashboard/AdminAuthScreen";
import DashboardOverview from "@/components/dashboard/Overview";
import { getAdminSession } from "@/lib/auth/admin-session";
import { adminExists } from "@/lib/auth/admin-user";
import { listProducts } from "@/lib/catalogue";
import { listAllOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getAdminSession();
  if (!session) {
    const exists = await adminExists();
    return <AdminAuthScreen mode={exists ? "login" : "setup"} />;
  }
  const [products, orders] = await Promise.all([listProducts(), listAllOrders()]);
  return <DashboardOverview products={products} orders={orders} />;
}
