import { Sidebar } from "@/components/Sidebar";
import { requireSession } from "@/lib/session";
import { logout } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  return (
    <div className="flex min-h-screen">
      <Sidebar name={session.name} logout={logout} />
      <main className="flex-1 overflow-x-auto p-8">{children}</main>
    </div>
  );
}
