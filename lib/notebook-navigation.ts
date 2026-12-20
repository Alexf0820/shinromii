"use client";

import { useEffect, useState } from "react";
import type { VisitQuestion } from "@/data/mockData";
import { useRouter } from "next/navigation";

type IntentMap = {
  schools: { kind: "candidate"; candidateId: string } | { kind: "compare"; leftId: string; rightId: string; role?: VisitQuestion["role"] };
  visits: { kind: "visit-new"; candidateId: string }
    | { kind: "visit-review" | "visit-day" | "visit-detail"; eventId: string; role?: VisitQuestion["role"] };
  notes: { kind: "note-new"; candidateId: string } | { kind: "note-detail"; noteId: string };
};
type Target = keyof IntentMap;
type Intent = IntentMap[Target];
const paths = { schools: "/universities", visits: "/open-campus", notes: "/ai-notes" };
const targets: Record<Intent["kind"], Target> = {
  candidate: "schools", compare: "schools",
  "visit-new": "visits", "visit-review": "visits", "visit-detail": "visits", "visit-day": "visits",
  "note-new": "notes", "note-detail": "notes",
};

// One-shot, in this tab's memory only. Neither IDs nor user input go into a URL or history.
let pending: Intent | null = null;
let navigate: ReturnType<typeof useRouter> | null = null;

export function useNotebookNavigation() {
  const router = useRouter();
  useEffect(() => {
    navigate = router;
    return () => { navigate = null; };
  }, [router]);
}

export function openNotebook(intent: Intent) {
  if (!navigate) return;
  pending = intent;
  navigate.push(paths[targets[intent.kind]]);
}

export function useNotebookIntent<T extends Target>(target: T): IntentMap[T] | null {
  const [intent] = useState(() => pending && targets[pending.kind] === target ? pending as IntentMap[T] : null);
  useEffect(() => {
    if (intent && pending === intent) pending = null;
  }, [intent]);
  return intent;
}
