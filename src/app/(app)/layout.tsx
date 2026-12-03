import Link from "next/link";
import { redirect } from "next/navigation";
import { requireViewer, signOut } from "@/lib/auth";

async function logout() {
  "use server";
  await signOut();
  redirect("/login");
}

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user, workspace } = await requireViewer();
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex h-14 max-w-[1100px] items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-6">
            <span className="text-[16px] font-semibold tracking-[-0.01em] text-accent">Ledgerly</span>
            <nav className="flex gap-4 text-[13px] text-muted">
              <Link href="/invoices" className="hover:text-ink">
                Invoices
              </Link>
              <Link href="/sandboxes" className="hover:text-ink">
                Recounts
              </Link>
              <Link href="/oldbooks" className="hover:text-ink">
                OldBooks (demo)
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-[13px] text-muted">
            <span>
              {user.name} · {workspace.name}
            </span>
            <form action={logout}>
              <button className="hover:text-ink">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1100px] flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
