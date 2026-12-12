import type { ReactNode, SVGProps } from "react";

const ICON_SIZE_PX = 18;

function OutlineIcon({ children, ...rest }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      width={ICON_SIZE_PX}
      height={ICON_SIZE_PX}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** A speech bubble, for the chat section of the header and the back-to-chat link. */
export function ChatIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </OutlineIcon>
  );
}

/** A pen, for renaming a chat. */
export function PencilIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </OutlineIcon>
  );
}

/** A bin, for deleting a chat. */
export function TrashIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    </OutlineIcon>
  );
}

/** Two arrows chasing each other, for reloading a list. */
export function RefreshIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <path d="M3 21v-5h5" />
      <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
      <path d="M21 3v5h-5" />
    </OutlineIcon>
  );
}

/** A speech bubble with a question mark, for questions in the header name hover. */
export function QuestionIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 16h.01" />
    </OutlineIcon>
  );
}

/** A light bulb, for answers in the header name hover. */
export function AnswerIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />
    </OutlineIcon>
  );
}

/** A page with a folded corner, for the documents section of the header. */
export function DocumentIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <OutlineIcon {...props}>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M14 3v6h6M8 13h8M8 17h5" />
    </OutlineIcon>
  );
}
