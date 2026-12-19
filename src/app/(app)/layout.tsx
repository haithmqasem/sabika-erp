import { Sidebar } from "@/components/Sidebar";
import { requirePage } from "@/server/auth";
import { logout } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePage();
  return (
    <div className="flex min-h-screen">
      <Sidebar
        name={actor.name}
        roleName={actor.roleName}
        isSuperAdmin={actor.isSuperAdmin}
        permissions={[...actor.permissions]}
        logout={logout}
      />
      <main className="flex-1 overflow-x-auto p-8">{children}</main>
    </div>
  );
}
