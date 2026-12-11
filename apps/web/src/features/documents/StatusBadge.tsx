import type { DocumentVersion } from "@cwyd/shared";
import { describeVersionStatus } from "./document-status";

const TONE_BY_STATUS: Record<DocumentVersion["status"], string> = {
  queued: "bg-slate-100 text-slate-700",
  processing: "bg-amber-100 text-amber-800",
  ready: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
  cancelled: "bg-slate-100 text-slate-600",
  superseded: "bg-slate-100 text-slate-600",
};

export function StatusBadge({ version }: { version: DocumentVersion }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TONE_BY_STATUS[version.status]}`}
    >
      {describeVersionStatus(version)}
    </span>
  );
}
