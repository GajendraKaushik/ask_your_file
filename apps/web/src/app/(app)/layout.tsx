import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SignOutButton } from "../../features/auth/SignOutButton";
import { createServerSupabaseClient } from "../../lib/supabase/create-server-supabase-client";

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
        <span className="font-semibold text-slate-900">Chat with your documents</span>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-600 sm:inline">{data.user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
