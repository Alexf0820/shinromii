import { scopedStorageKey } from "@/lib/shinromii-demo-mode";
import {
  checkNotebookReadable, readShinromiiStorageSnapshot, STORAGE_KEY, type ShinromiiStorage,
} from "@/lib/shinromii-storage";

export class NotebookConflict extends Error {}

export const changedElsewhere = "別のタブで同じ記録が変更されました。入力を控えてから読み込み直し、最新の内容を確認してください。";
const full = "保存できませんでした。入力はこの画面に残っています。空き容量と保存設定を確認し、入力を控えてからもう一度お試しください。";

export function saveProblem(error: unknown) {
  return error instanceof NotebookConflict ? error.message : full;
}

export function assertUnchanged(previous: unknown, current: unknown) {
  if (JSON.stringify(previous) !== JSON.stringify(current)) throw new NotebookConflict(changedElsewhere);
}

/** Read inside the lock, never await a dialog or file operation in the critical section.
 * Older browsers use the same synchronous re-read and conflict checks. */
export async function writeNotebook<T>(change: (current: ShinromiiStorage) => T): Promise<T> {
  const run = () => {
    checkNotebookReadable();
    return change(readShinromiiStorageSnapshot());
  };
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(scopedStorageKey(STORAGE_KEY), run);
  }
  return run();
}

/** UI callers only change the screen after a successful write. */
export async function tryWrite(change: (current: ShinromiiStorage) => void) {
  try {
    await writeNotebook(change);
    return true;
  } catch (error) {
    window.alert(saveProblem(error));
    return false;
  }
}

/** Apply only the changed rows. Unchanged rows from an old tab must not
 * resurrect deletions, revert edits, or replace unrelated new records. */
export function mergeRows<T extends { id: string }>(base: T[], edited: T[], current: T[]): T[] {
  const before = new Map(base.map(row => [row.id, row]));
  const after = new Map(edited.map(row => [row.id, row]));
  const latest = new Map(current.map(row => [row.id, row]));
  const additions: T[] = [];
  for (const row of edited) {
    const original = before.get(row.id);
    if (original === row || JSON.stringify(original) === JSON.stringify(row)) continue;
    assertUnchanged(original, latest.get(row.id));
    if (!original) additions.push(row);
    else latest.set(row.id, row);
  }
  for (const original of base) {
    if (after.has(original.id)) continue;
    assertUnchanged(original, latest.get(original.id));
    latest.delete(original.id);
  }
  return [...additions, ...latest.values()];
}
