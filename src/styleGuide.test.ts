import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * The rules of docs/STYLE_GUIDE.md that a machine can check. Older files break some of them:
 * styleGuide.baseline.json says how often, file by file. A file may improve but never get worse, and
 * a new file starts at zero.
 *
 * A rule failing here means: use the shared component it names. If a file only moved, or the guide
 * itself changed, rewrite the baseline and check its diff:
 *
 *   UPDATE_STYLE_BASELINE=1 npx vitest run src/styleGuide.test.ts
 */
const RULES = {
  nativeTitle: "Hover text: use AppTooltip, not the title attribute",
  nativeDialog: "Use ui/alert-dialog or a toast, not confirm(), alert() or prompt()",
  hexColor: "Use a named color (darkBlue, gray-500...), not a hex value in a class",
  ownVideo: "Use media/MediaViewer or media/AudioCard, not your own <video> or <audio>",
  ownLightbox: "Open images with media/MediaViewer, not your own lightbox",
} as const;
type Rule = keyof typeof RULES;
type Counts = Partial<Record<Rule, number>>;

const SRC = resolve(__dirname);
const BASELINE = join(SRC, "styleGuide.baseline.json");
/** `title` names the content of these for screen readers; it is not a tooltip. */
const TITLE_IS_NAME = new Set(["iframe", "abbr"]);

function check(fileName: string, text: string): Counts {
  const counts: Counts = {};
  const add = (rule: Rule, n = 1) => {
    if (n > 0) counts[rule] = (counts[rule] ?? 0) + n;
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const native = /^[a-z]/.test(tag);
      const hasTitle = node.attributes.properties.some(
        (p) => ts.isJsxAttribute(p) && p.name.getText() === "title",
      );
      if (native && hasTitle && !TITLE_IS_NAME.has(tag)) add("nativeTitle");
      if ((tag === "video" || tag === "audio") && !fileName.startsWith("components/media/"))
        add("ownVideo");
    }
    if (ts.isCallExpression(node)) {
      if (/^(window\.)?(confirm|alert|prompt)$/.test(node.expression.getText())) {
        add("nativeDialog");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));

  add("hexColor", (text.match(/-\[#[0-9a-fA-F]{3,8}\]/g) ?? []).length);
  add("ownLightbox", (text.match(/\bset\w*Lightbox\w*\(/g) ?? []).length);
  return counts;
}

function checkAll(): Record<string, Counts> {
  const result: Record<string, Counts> = {};
  for (const entry of readdirSync(SRC, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".tsx") || entry.name.includes(".test.")) continue;
    const path = join(entry.parentPath, entry.name);
    const name = relative(SRC, path).replaceAll("\\", "/");
    const counts = check(name, readFileSync(path, "utf8"));
    if (Object.keys(counts).length > 0) result[name] = counts;
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : 1)));
}

describe("docs/STYLE_GUIDE.md", () => {
  it("no file breaks a rule more often than before", () => {
    const now = checkAll();
    if (process.env.UPDATE_STYLE_BASELINE) {
      writeFileSync(BASELINE, `${JSON.stringify(now, null, 2)}\n`);
    }
    const before: Record<string, Counts> = JSON.parse(readFileSync(BASELINE, "utf8"));

    const worse = Object.entries(now).flatMap(([file, counts]) =>
      (Object.keys(counts) as Rule[]).flatMap((rule) => {
        const allowed = before[file]?.[rule] ?? 0;
        const found = counts[rule] ?? 0;
        return found > allowed ? [`src/${file}: ${RULES[rule]} (${found}, was ${allowed})`] : [];
      }),
    );
    expect(worse, "See docs/STYLE_GUIDE.md").toEqual([]);
  }, 30_000);

  it("sees each rule broken, and leaves shared components' own props alone", () => {
    expect(
      check(
        "features/x/X.tsx",
        `<div title="a" className="text-[#10365a]" onClick={() => a > b && window.confirm("?")}>
           <video src="x" /><button onClick={() => setLightboxUrl(u)} />
         </div>`,
      ),
    ).toEqual({ nativeTitle: 1, hexColor: 1, nativeDialog: 1, ownVideo: 1, ownLightbox: 1 });
    expect(
      check("components/media/X.tsx", `<><PageHeader title="a" /><iframe title="b" /><video /></>`),
    ).toEqual({});
  });
});
