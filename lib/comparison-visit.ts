import { scopedStorageKey } from "@/lib/shinromii-demo-mode";

type Action = "start" | "save" | "reopen" | "edit";

// Tab-local flags only. No identifiers, notes, URLs or network transport.
export function markComparisonVisit(action: Action) {
  try {
    const key = scopedStorageKey("SHINROMII::comparison-visit::v1");
    const visit = JSON.parse(window.sessionStorage.getItem(key) ?? "{}");
    if (visit[action] || (action !== "start" && !visit.start)) return;
    visit[action] = true;
    window.sessionStorage.setItem(key, JSON.stringify(visit));
  } catch {
    // An unavailable visit counter must never interrupt a notebook operation.
  }
}
