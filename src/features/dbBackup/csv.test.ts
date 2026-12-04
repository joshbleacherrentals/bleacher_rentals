import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { columnsFromSql, rowsFromQueryJson, rowsToCsv } from "./csv";

describe("rowsFromQueryJson", () => {
  it("reads the bare array --linked returns", () => {
    expect(rowsFromQueryJson('[{"a":1}]')).toEqual([{ a: 1 }]);
  });

  it("reads the { rows } object --local returns", () => {
    expect(rowsFromQueryJson('{"boundary":"x","rows":[{"a":1}],"warning":"w"}')).toEqual([
      { a: 1 },
    ]);
  });

  it("throws when there are no rows at all", () => {
    expect(() => rowsFromQueryJson('{"error":"x"}')).toThrow("no rows");
  });
});

describe("rowsToCsv", () => {
  it("writes a header from the first row's keys, in order, then one line per row", () => {
    const csv = rowsToCsv([
      { Event: "Fair", "Total seats": 300, PO: null },
      { Event: "Game", "Total seats": "150", PO: "A-1" },
    ]);
    expect(csv).toBe("Event,Total seats,PO\r\nFair,300,\r\nGame,150,A-1\r\n");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(rowsToCsv([{ a: 'say "hi", ok', b: "two\nlines" }])).toBe(
      'a,b\r\n"say ""hi"", ok","two\nlines"\r\n',
    );
  });

  it("keeps text that looks like a formula from running in Sheets", () => {
    const csv = rowsToCsv([{ a: "=HYPERLINK(1)", b: "+1 555", c: "@me", d: "-5", e: "-x" }]);
    expect(csv).toBe("a,b,c,d,e\r\n'=HYPERLINK(1),'+1 555,'@me,-5,'-x\r\n");
  });

  it("refuses an empty result", () => {
    expect(() => rowsToCsv([])).toThrow("No rows");
  });
});

describe("columnsFromSql", () => {
  it("lists the quoted aliases in order, ignoring comments and unquoted aliases", () => {
    const sql = `with t as (select 1 as x)
      -- as "Not me"
      select a as "Event", b::text AS "Event start", c as "Balance due" from t`;
    expect(columnsFromSql(sql)).toEqual(["Event", "Event start", "Balance due"]);
  });

  it("gives the signed-events sheet its 40 columns, Event first and Event ID last", () => {
    const columns = columnsFromSql(readFileSync("scripts/dbBackup/signedEvents.sql", "utf8"));
    expect(columns).toHaveLength(40);
    expect(new Set(columns).size).toBe(40);
    expect(columns[0]).toBe("Event");
    expect(columns.at(-1)).toBe("Event ID");
  });
});

describe("rowsToCsv with a column order", () => {
  it("writes the columns in the given order, not the rows' key order", () => {
    expect(rowsToCsv([{ b: 2, a: 1 }], ["a", "b"])).toBe("a,b\r\n1,2\r\n");
  });

  it("fails when the rows and the columns disagree", () => {
    expect(() => rowsToCsv([{ a: 1, extra: 2 }], ["a"])).toThrow("do not match");
  });
});
