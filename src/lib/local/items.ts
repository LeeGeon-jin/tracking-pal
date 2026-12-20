"use client";

import { v4 as uuidv4 } from "uuid";
import { getLocalDb } from "./dexie";
import { ensureLocalAccount } from "./account";
import type { LocalTrackerEntry, LocalTrackerItem } from "@/lib/types";
import {
  getStarterTemplates,
  REMOVED_STARTER_TEMPLATE_IDS,
  type StarterTemplate,
} from "@/lib/templates/starters";
import { sanitizeFieldSchema } from "@/lib/utils/item-schedule";

export async function listItems(includeArchived = false): Promise<LocalTrackerItem[]> {
  const account = await ensureLocalAccount();
  await cleanupUntouchedRemovedStarters();
  const all = await getLocalDb().items.where("accountId").equals(account.id).toArray();
  return all
    .filter((i) => includeArchived || !i.isArchived)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh"));
}

export async function getItem(id: string): Promise<LocalTrackerItem | undefined> {
  return getLocalDb().items.get(id);
}

export async function upsertItem(
  input: Partial<LocalTrackerItem> &
    Pick<LocalTrackerItem, "name" | "fieldType" | "cadence" | "displayZone">,
): Promise<LocalTrackerItem> {
  const account = await ensureLocalAccount();
  const now = new Date().toISOString();
  const existing = input.id ? await getLocalDb().items.get(input.id) : undefined;
  const item: LocalTrackerItem = {
    id: existing?.id || input.id || uuidv4(),
    accountId: account.id,
    name: input.name,
    icon: input.icon ?? existing?.icon ?? "📌",
    color: input.color ?? existing?.color ?? "#0A84FF",
    cadence: input.cadence,
    displayZone: input.displayZone,
    fieldType: input.fieldType,
    fieldSchema: sanitizeFieldSchema(
      input.fieldSchema ?? existing?.fieldSchema ?? {},
    ),
    defaultTime: input.defaultTime ?? existing?.defaultTime ?? null,
    isRecurring: input.isRecurring ?? existing?.isRecurring ?? false,
    sortOrder: input.sortOrder ?? existing?.sortOrder ?? Date.now(),
    isArchived: input.isArchived ?? existing?.isArchived ?? false,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await getLocalDb().items.put(item);
  return item;
}

export async function archiveItem(id: string, archived = true) {
  const item = await getItem(id);
  if (!item) return;
  await upsertItem({ ...item, isArchived: archived });
}

/** Match an active item to a starter by sourceTemplate id, then by localized name. */
export function itemMatchesTemplate(
  item: LocalTrackerItem,
  template: StarterTemplate,
): boolean {
  if (item.isArchived) return false;
  const source = item.fieldSchema?.sourceTemplate;
  if (typeof source === "string" && source === template.id) return true;
  return item.name === template.name;
}

export function findItemForTemplate(
  items: LocalTrackerItem[],
  template: StarterTemplate,
): LocalTrackerItem | undefined {
  return items.find((i) => itemMatchesTemplate(i, template));
}

export function isTemplateEnabled(
  template: StarterTemplate,
  items: LocalTrackerItem[],
): boolean {
  return Boolean(findItemForTemplate(items, template));
}

function itemMatchesTemplateAny(
  item: LocalTrackerItem,
  template: StarterTemplate,
): boolean {
  const source = item.fieldSchema?.sourceTemplate;
  if (typeof source === "string" && source === template.id) return true;
  return item.name === template.name;
}

export async function enableTemplate(template: StarterTemplate): Promise<LocalTrackerItem> {
  const account = await ensureLocalAccount();
  const items = await getLocalDb().items.where("accountId").equals(account.id).toArray();
  const existed = items.find((i) => itemMatchesTemplateAny(i, template) && !i.isArchived);
  if (existed) return existed;
  const archived = items.find((i) => itemMatchesTemplateAny(i, template) && i.isArchived);
  if (archived) {
    return upsertItem({ ...archived, isArchived: false });
  }
  // Starter/example items intentionally omit startDate so they work across dates.
  return upsertItem({
    name: template.name,
    icon: template.icon,
    color: template.color,
    cadence: template.cadence,
    displayZone: template.displayZone,
    fieldType: template.fieldType,
    fieldSchema: template.fieldSchema,
    defaultTime: template.defaultTime,
    isRecurring: template.isRecurring,
  });
}

/**
 * Ensure current starter templates exist as active items. Creates missing ones;
 * does not revive deliberately archived starters. Omits startDate on starters.
 */
export async function ensureDefaultStartersEnabled(): Promise<void> {
  const account = await ensureLocalAccount();
  const templates = getStarterTemplates(account.locale);
  const items = await getLocalDb().items.where("accountId").equals(account.id).toArray();
  for (const tpl of templates) {
    const already = items.some((i) => itemMatchesTemplateAny(i, tpl));
    if (already) continue;
    await enableTemplate(tpl);
  }
}

/**
 * Delete untouched copies of removed starter templates (e.g. medication/💊)
 * that have zero tracker_entries rows. Never touches user-created items or
 * items that already have logged entries.
 */
export async function cleanupUntouchedRemovedStarters(): Promise<number> {
  const account = await ensureLocalAccount();
  const db = getLocalDb();
  const items = await db.items.where("accountId").equals(account.id).toArray();
  const removed = new Set<string>(REMOVED_STARTER_TEMPLATE_IDS);
  let deleted = 0;
  for (const item of items) {
    const source = item.fieldSchema?.sourceTemplate;
    if (typeof source !== "string" || !removed.has(source)) continue;
    const entryCount = await db.entries.where("itemId").equals(item.id).count();
    if (entryCount !== 0) continue;
    await db.items.delete(item.id);
    deleted += 1;
  }
  return deleted;
}

export async function listEntriesForDate(date: string): Promise<LocalTrackerEntry[]> {
  const account = await ensureLocalAccount();
  const rows = await getLocalDb()
    .entries.where("[accountId+entryDate]")
    .equals([account.id, date])
    .toArray();
  return rows.filter((e) => !e.deletedAt);
}

export async function listEntriesForItem(itemId: string): Promise<LocalTrackerEntry[]> {
  const rows = await getLocalDb().entries.where("itemId").equals(itemId).toArray();
  return rows
    .filter((e) => !e.deletedAt)
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
}

export async function listEntriesInRange(
  start: string,
  end: string,
  itemIds?: string[],
): Promise<LocalTrackerEntry[]> {
  const account = await ensureLocalAccount();
  const all = await getLocalDb().entries.where("accountId").equals(account.id).toArray();
  return all
    .filter(
      (e) =>
        !e.deletedAt &&
        e.entryDate >= start &&
        e.entryDate <= end &&
        (!itemIds || itemIds.includes(e.itemId)),
    )
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
}

export async function upsertEntry(
  input: Partial<LocalTrackerEntry> &
    Pick<LocalTrackerEntry, "itemId" | "entryDate" | "valueJson">,
): Promise<LocalTrackerEntry> {
  const account = await ensureLocalAccount();
  const now = new Date().toISOString();
  const db = getLocalDb();

  let existing = input.id ? await db.entries.get(input.id) : undefined;
  if (!existing) {
    const same = await db.entries
      .where("[accountId+itemId+entryDate]")
      .equals([account.id, input.itemId, input.entryDate])
      .first();
    if (same && !same.deletedAt) existing = same;
  }

  const entry: LocalTrackerEntry = {
    id: existing?.id || input.id || uuidv4(),
    accountId: account.id,
    itemId: input.itemId,
    entryDate: input.entryDate,
    valueJson: input.valueJson,
    note: input.note ?? existing?.note ?? null,
    inputMethod: input.inputMethod ?? existing?.inputMethod ?? "text",
    deletedAt: null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.entries.put(entry);
  return entry;
}

export async function softDeleteEntry(id: string) {
  const entry = await getLocalDb().entries.get(id);
  if (!entry) return;
  await getLocalDb().entries.put({
    ...entry,
    deletedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
}

export async function toggleBooleanCheck(
  item: LocalTrackerItem,
  date: string,
  checked?: boolean,
): Promise<LocalTrackerEntry> {
  const entries = await listEntriesForDate(date);
  const existing = entries.find((e) => e.itemId === item.id);
  const prev = Boolean(existing?.valueJson?.checked);
  const nextChecked = checked ?? !prev;
  const time =
    (existing?.valueJson?.time as string | undefined) ||
    item.defaultTime ||
    new Date().toTimeString().slice(0, 5);
  return upsertEntry({
    id: existing?.id,
    itemId: item.id,
    entryDate: date,
    valueJson: { checked: nextChecked, time },
    inputMethod: "text",
  });
}
