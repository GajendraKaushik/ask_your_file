import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "../../features/auth/SignOutButton";
import { QuotaStatus } from "../../features/usage/QuotaStatus";
import { createServerSupabaseClient } from "../../lib/supabase/create-server-supabase-client";

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-slate-900">Chat with your documents</span>
          <nav aria-label="Main" className="flex gap-3 text-sm text-slate-700">
            <Link href="/chat" className="hover:underline">
              Chat
            </Link>
            <Link href="/documents" className="hover:underline">
              Documents
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <QuotaStatus />
          <span className="hidden text-sm text-slate-600 sm:inline">{data.user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}
