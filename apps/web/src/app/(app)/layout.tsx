import { redirect } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "../../features/auth/SignOutButton";
import { QuotaStatus } from "../../features/usage/QuotaStatus";
import { ChatIcon, DocumentIcon, QuestionIcon } from "../../components/ui/AppIcons";
import { createServerSupabaseClient } from "../../lib/supabase/create-server-supabase-client";

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-2">
        <div className="brand-nav flex items-center gap-3">
          <span className="app-name-group">
            <span className="app-name font-semibold text-emerald-700">Ask Your Files</span>
            <span className="app-name-icons" aria-hidden="true">
              <QuestionIcon className="text-sky-700" />
              <DocumentIcon className="text-amber-700" />
              <ChatIcon className="text-sky-700" />
            </span>
          </span>
          <nav aria-label="Main" className="flex gap-3 text-sm font-medium">
            <Link
              href="/documents"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-amber-700 hover:bg-amber-50"
            >
              <DocumentIcon />
              <span className="tab-label">Documents</span>
            </Link>
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sky-700 hover:bg-sky-50"
            >
              <ChatIcon />
              <span className="tab-label">Chat</span>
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
