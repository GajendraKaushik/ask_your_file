import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-8 px-4 py-12">
      <div className="text-center">
        <p className="app-name text-lg font-semibold text-emerald-700">Ask Your Files</p>
        <p className="mt-1 text-sm text-slate-600">
          Answers from your own files, with the exact passage they came from.
        </p>
      </div>
      {children}
    </main>
  );
}
