import type { RetrievalTrace as Trace } from "@cwyd/shared";

const ROWS: Array<{ key: keyof Trace; label: string }> = [
  { key: "documentsSearched", label: "Documents searched" },
  { key: "passagesFound", label: "Passages found" },
  { key: "passagesReranked", label: "Passages ranked" },
  { key: "passagesKept", label: "Passages kept" },
  { key: "quotesVerified", label: "Quotes verified" },
  { key: "quotesRejected", label: "Quotes rejected" },
];

/** How the answer was found. Collapsed by default so the answer stays the focus. */
export function RetrievalTrace({ trace }: { trace: Trace }) {
  return (
    <details className="text-xs text-slate-600">
      <summary className="cursor-pointer select-none font-medium text-slate-700">
        How this was found
      </summary>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
        {ROWS.map((row) => (
          <div key={row.key} className="contents">
            <dt>{row.label}</dt>
            <dd className="text-right tabular-nums text-slate-900">{trace[row.key]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
