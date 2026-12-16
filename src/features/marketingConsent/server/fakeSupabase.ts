// Test helper: a tiny Supabase fake. Each table answers from a handler; every write is recorded.
export type Write = { table: string; op: "insert" | "update"; payload: unknown };

type Handler = (state: { op: string; cols?: string; filters: Record<string, unknown> }) => {
  data: unknown;
  error: unknown;
};

export function makeFakeSupabase(handlers: Record<string, Handler>) {
  const writes: Write[] = [];
  const from = (table: string) => {
    const state = {
      op: "select",
      cols: undefined as string | undefined,
      filters: {} as Record<string, unknown>,
    };
    const result = () => (handlers[table] ?? (() => ({ data: null, error: null })))(state);
    const b: Record<string, unknown> = {
      select: (cols: string) => {
        state.cols = cols;
        return b;
      },
      insert: (payload: unknown) => {
        state.op = "insert";
        writes.push({ table, op: "insert", payload });
        return b;
      },
      update: (payload: unknown) => {
        state.op = "update";
        writes.push({ table, op: "update", payload });
        return b;
      },
      eq: (col: string, val: unknown) => {
        state.filters[col] = val;
        return b;
      },
      maybeSingle: () => Promise.resolve(result()),
      single: () => Promise.resolve(result()),
      then: (onF: (v: unknown) => unknown, onR: (e: unknown) => unknown) =>
        Promise.resolve(result()).then(onF, onR),
    };
    return b;
  };
  return { client: { from } as never, writes };
}
