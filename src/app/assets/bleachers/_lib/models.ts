"use client";

import { useMemo } from "react";
import { sql } from "kysely";
import { db } from "@/components/providers/SystemProvider";
import { expect, typedExecute, typedGetAll, useTypedQuery } from "@/lib/powersync/typedQuery";

// The list of bleacher models (TSP15-450, BR7-108): manufacturer model codes, shared by all
// bleachers. docs/specs/bleacher-models-and-asset-value.md §3.1, §3.2 and §6. Nothing here renames
// or removes a model: only adding exists (D3).

export type BleacherModelOption = { id: string; name: string };

/** A row as the local database types it: every text column may be null. */
type ModelRow = { id: string; name: string | null };

/** The rows as options; a row with no name (the database does not allow one) is left out. */
function optionsFromRows(rows: ModelRow[]): BleacherModelOption[] {
  return rows.flatMap((row) => (row.name == null ? [] : [{ id: row.id, name: row.name }]));
}

/**
 * The key of a name (D4): lower case, with every space (U+0020) and every hyphen-minus (U+002D)
 * removed. Two names with the same key are the same model. The database holds the same rule in
 * the unique index of `BleacherModels`.
 */
export function modelKey(name: string): string {
  return name.toLowerCase().replace(/ /g, "").replace(/-/g, "");
}

/** The model of the list whose key equals the key of `name`, with its stored name, or null. */
export function findModelByKey(
  models: BleacherModelOption[],
  name: string,
): BleacherModelOption | null {
  const key = modelKey(name);
  return models.find((model) => modelKey(model.name) === key) ?? null;
}

/** The name is already in the list, possibly written differently. Carries the stored name. */
export class ModelAlreadyExistsError extends Error {
  readonly existingName: string;

  constructor(existingName: string) {
    super(`Model already in the list as "${existingName}"`);
    this.name = "ModelAlreadyExistsError";
    this.existingName = existingName;
  }
}

/** The name is empty, or only spaces. */
export class EmptyModelNameError extends Error {
  constructor() {
    super("Enter a model name");
    this.name = "EmptyModelNameError";
  }
}

/** The line the add row shows for an error of `addBleacherModel`. */
export function addModelMessage(error: unknown): string {
  if (error instanceof ModelAlreadyExistsError) {
    return `Already in the list as "${error.existingName}"`;
  }
  if (error instanceof EmptyModelNameError) return "Enter a model name";
  return "Could not add the model. Try again.";
}

/** Every model, from A to Z with case ignored. */
export function buildBleacherModelsQuery() {
  return db
    .selectFrom("BleacherModels")
    .select(["id", "name"])
    .orderBy(sql`lower("name")`)
    .compile();
}

/** Reactive list of the models for the select. */
export function useBleacherModels(): BleacherModelOption[] {
  const compiled = useMemo(() => buildBleacherModelsQuery(), []);
  const { data } = useTypedQuery(compiled, expect<ModelRow>());
  return useMemo(() => optionsFromRows(data ?? []), [data]);
}

/**
 * Adds a model to the list (a local PowerSync write, uploaded when the connection allows). The
 * name is trimmed. An empty name, and a name whose key is already in the list, are refused and
 * nothing is written; the list is read at this moment, not taken from a screen that may be stale.
 */
export async function addBleacherModel(name: string): Promise<BleacherModelOption> {
  const trimmed = name.trim();
  if (trimmed === "") throw new EmptyModelNameError();

  const current = optionsFromRows(
    await typedGetAll(buildBleacherModelsQuery(), expect<ModelRow>()),
  );
  const existing = findModelByKey(current, trimmed);
  if (existing) throw new ModelAlreadyExistsError(existing.name);

  const id = crypto.randomUUID();
  await typedExecute(
    db
      .insertInto("BleacherModels")
      .values({ id, name: trimmed, created_at: new Date().toISOString() })
      .compile(),
  );
  return { id, name: trimmed };
}
