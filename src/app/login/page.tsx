import { redirect } from "next/navigation";
import { getViewer, signIn } from "@/lib/auth";

async function login(formData: FormData) {
  "use server";
  const ok = await signIn(String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  redirect(ok ? "/invoices" : "/login?error=1");
}

export default async function Login({ searchParams }: PageProps<"/login">) {
  if (await getViewer()) redirect("/invoices");
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-[380px]">
        <p className="text-[18px] font-semibold tracking-[-0.01em] text-accent">Ledgerly</p>
        <div className="mt-6 rounded-[10px] border border-line bg-panel p-6">
          <h1 className="text-[17px] font-semibold">Sign in</h1>
          {error && <p className="mt-3 text-[13px] text-bad">Wrong email or password.</p>}
          <form action={login} className="mt-5 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-[13px] text-muted">
              Email
              <input name="email" type="email" required className="field" defaultValue="demo@ledgerly.test" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">
              Password
              <input name="password" type="password" required className="field" defaultValue="demo" />
            </label>
            <button className="btn btn-primary mt-2 h-9">Sign in</button>
          </form>
        </div>
        <p className="mt-5 text-[12px] leading-5 text-faint">
          Demo account: <span className="font-mono">demo@ledgerly.test</span>, password <span className="font-mono">demo</span>.
        </p>
      </div>
    </main>
  );
}
