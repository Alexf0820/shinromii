import type { OpenCampusEvent, VisitQuestion } from "@/data/mockData";
import { localDate } from "@/lib/local-date";
import { assertUnchanged, writeNotebook } from "@/lib/notebook-writes";
import { saveShinromiiStorage } from "@/lib/shinromii-storage";

export function writeVisitQuestions(previous: OpenCampusEvent, rows: VisitQuestion[]) {
  return writeNotebook(current => {
    const event = current.openCampusEvents.find(item => item.id === previous.id);
    assertUnchanged(previous, event);
    const next = { ...previous, updatedAt: localDate(), visitQuestions: rows };
    saveShinromiiStorage({
      ...current,
      openCampusEvents: current.openCampusEvents.map(item => item === event ? next : item),
    });
    return next;
  });
}
