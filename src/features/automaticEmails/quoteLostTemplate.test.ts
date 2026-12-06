import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { QUOTE_LOST_CLIENT, getTrigger } from "./triggers";
import { validateTemplateVariables } from "./util/validateTemplateVariables";

// The "Quote lost" template is seeded twice: by its migration (production) and at the end of
// supabase/seed.sql (local, whose rows load after migrations). The two blocks must stay equal.
const ROOT = path.resolve(__dirname, "../../..");
const MIGRATION = readFileSync(
  path.join(ROOT, "supabase/migrations/20261206120000_quote_lost_email_template.sql"),
  "utf8",
);
const SEED = readFileSync(path.join(ROOT, "supabase/seed.sql"), "utf8");

const block = (sql: string) => sql.slice(sql.lastIndexOf("-- Gives every sales office")).trim();

describe("Quote lost email template", () => {
  it("is seeded locally with the same SQL as the migration", () => {
    expect(block(SEED)).toBe(block(MIGRATION));
  });

  it("binds the quote_lost_client trigger", () => {
    expect(MIGRATION).toContain(`'${QUOTE_LOST_CLIENT}'`);
    expect(getTrigger(QUOTE_LOST_CLIENT)?.wired).toBe(true);
  });

  it("uses no variable the trigger does not offer", () => {
    const html = MIGRATION.slice(MIGRATION.indexOf("$html$") + 6, MIGRATION.lastIndexOf("$html$"));
    expect(html).toContain("We hope to work with you in the future.");
    const errors = validateTemplateVariables("", html, getTrigger(QUOTE_LOST_CLIENT)!.variables);
    expect(errors).toEqual([]);
  });
});
