import Markdown from "react-markdown";

/** Renders model or stored text as Markdown. Raw HTML is skipped, so it can never reach the page. */
export function MarkdownText({ text }: { text: string }) {
  return (
    <div className="space-y-2 break-words [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
      <Markdown skipHtml>{text}</Markdown>
    </div>
  );
}
