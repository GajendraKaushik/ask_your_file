import type { Metadata } from "next";

export const metadata: Metadata = { title: "Your documents" };

export default function ChatPage() {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
      <h1 className="text-xl font-semibold text-slate-900">You&apos;re signed in</h1>
      <p className="text-sm text-slate-600">
        Uploading documents and asking questions arrive in the next steps of the build.
      </p>
    </section>
  );
}
