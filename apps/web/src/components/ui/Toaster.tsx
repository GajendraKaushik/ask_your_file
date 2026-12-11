import type { Toast } from "./use-toasts";

const TONE_CLASSES: Record<Toast["tone"], string> = {
  success: "border-emerald-200 bg-white text-emerald-800",
  error: "border-red-200 bg-white text-red-800",
};

export function Toaster({ toasts }: { toasts: Toast[] }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto max-w-md rounded-lg border px-4 py-2 text-sm shadow-md ${TONE_CLASSES[toast.tone]}`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
