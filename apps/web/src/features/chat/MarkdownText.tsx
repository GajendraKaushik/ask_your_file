import Markdown from "react-markdown";

/**
 * Renders model or stored text as Markdown. Raw HTML is skipped, and images are shown as their alt text:
 * an image would make the browser request an address the model chose, which could carry question text
 * to another host.
 */
export function MarkdownText({ text }: { text: string }) {
  return (
    <div className="space-y-2 break-words [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
      <Markdown skipHtml components={{ img: ({ alt }) => (alt ? <span>{alt}</span> : null) }}>
        {text}
      </Markdown>
    </div>
  );
}
