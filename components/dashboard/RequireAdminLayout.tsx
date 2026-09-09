import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/admin-session";

export default async function RequireAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (!session) redirect("/dashboard");
  return <>{children}</>;
}
