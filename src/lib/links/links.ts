export type TextPart =
  | { type: "text"; value: string }
  | { type: "link"; value: string; href: string };

const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;

/** "(see https://a.com/b)." → the link without the ")" and "." that belong to the sentence. */
function withoutSentenceEnd(link: string): string {
  let end = link.length;
  while (end > 0) {
    const last = link[end - 1];
    if (/[.,!?;:'*_]/.test(last)) end--;
    else if (last === ")" || last === "]") {
      const open = last === ")" ? "(" : "[";
      const part = link.slice(0, end);
      if (part.split(last).length <= part.split(open).length) break;
      end--;
    } else break;
  }
  return link.slice(0, end);
}

/** Splits text at its web links. Only http(s) ever becomes a link. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(LINK)) {
    const value = withoutSentenceEnd(match[0]);
    const href = /^www\./i.test(value) ? `https://${value}` : value;
    if (!URL.canParse(href)) continue;
    if (match.index > from) parts.push({ type: "text", value: text.slice(from, match.index) });
    parts.push({ type: "link", value, href });
    from = match.index + value.length;
  }
  if (from < text.length) parts.push({ type: "text", value: text.slice(from) });
  return parts;
}
