import { describe, it, expect } from "vitest";
import { senderForClerkUser } from "./senderForClerkUser";

function fakeSupabase(row: unknown, error: unknown = null) {
  const calls: Array<[string, string]> = [];
  const supabase: any = {
    from: (table: string) => ({
      select: () => ({
        eq: (col: string, val: string) => {
          calls.push([col, val]);
          return { maybeSingle: () => Promise.resolve({ data: row, error }) };
        },
      }),
    }),
  };
  return { supabase, calls };
}

describe("senderForClerkUser", () => {
  it("returns the signed-in user's full name and email", async () => {
    const { supabase, calls } = fakeSupabase({
      first_name: "Pat",
      last_name: "Lee",
      email: "pat@bleacherrentals.com",
    });
    expect(await senderForClerkUser(supabase, "user_1")).toEqual({
      name: "Pat Lee",
      email: "pat@bleacherrentals.com",
    });
    expect(calls).toEqual([["clerk_user_id", "user_1"]]);
  });

  it("copes with a missing last name and a blank email", async () => {
    const { supabase } = fakeSupabase({ first_name: "Pat", last_name: null, email: "  " });
    expect(await senderForClerkUser(supabase, "user_1")).toEqual({ name: "Pat", email: null });
  });

  it("returns undefined when there is no such user, so the account manager stays the sender", async () => {
    const { supabase } = fakeSupabase(null);
    expect(await senderForClerkUser(supabase, "user_1")).toBeUndefined();
  });

  it("returns undefined when the lookup fails", async () => {
    const { supabase } = fakeSupabase(null, { message: "boom" });
    expect(await senderForClerkUser(supabase, "user_1")).toBeUndefined();
  });

  it("returns undefined when the user has neither a name nor an email", async () => {
    const { supabase } = fakeSupabase({ first_name: null, last_name: null, email: null });
    expect(await senderForClerkUser(supabase, "user_1")).toBeUndefined();
  });
});
