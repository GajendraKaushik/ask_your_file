import type { VerifiedClaim } from "@cwyd/shared";

interface QuoteOnlyViewerProps {
  claim: VerifiedClaim;
}

/** For formats the app cannot draw (Word, text): the verified passage itself is the evidence. */
export function QuoteOnlyViewer({ claim }: QuoteOnlyViewerProps) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-slate-600">
        This file can&apos;t be shown page by page here. The verified passage is below.
      </p>
      <blockquote className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-3 py-2 whitespace-pre-wrap text-slate-900">
        {claim.quote}
      </blockquote>
    </div>
  );
}
