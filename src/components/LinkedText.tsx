import { splitLinks } from "@/lib/links/links";

/** Text people wrote, with its web links clickable. They open in a new tab. */
export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((part, index) =>
    part.type === "text" ? (
      <span key={index}>{part.value}</span>
    ) : (
      <a
        key={index}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-xs break-all text-lightBlue underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
      >
        {part.value}
      </a>
    ),
  );
}
