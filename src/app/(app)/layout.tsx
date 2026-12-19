import { Suspense } from "react";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { requirePage } from "@/server/auth";
import { logout } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePage();
  return (
    <div className="flex min-h-screen bg-stone-100/70">
      <Suspense>
        <Sidebar isSuperAdmin={actor.isSuperAdmin} permissions={[...actor.permissions]} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense>
          <Topbar name={actor.name} roleName={actor.roleName} logout={logout} />
        </Suspense>
        <main className="flex-1 overflow-x-auto p-8">{children}</main>
      </div>
    </div>
  );
}
