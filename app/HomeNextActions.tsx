import Link from "next/link";
import { UiIcon } from "@/components/UiIcon";
import { ReopenWelcome } from "@/components/WelcomeGuide";
import type { OpenCampusEvent } from "@/data/mockData";
import { openNotebook } from "@/lib/notebook-navigation";
import { canCompare } from "@/lib/school-comparison";
import { questionCountForVisit } from "@/lib/school-links";
import type { ShinromiiStorage } from "@/lib/shinromii-storage";
import styles from "./HomeNextActions.module.css";

export function upcomingVisits(events: OpenCampusEvent[], today: string) {
  return events
    .filter(item => (item.status === "検討中" || item.status === "予約済み") && (!item.eventDate || item.eventDate >= today))
    .sort((a, b) =>
      (a.eventDate || "9999-12-31").localeCompare(b.eventDate || "9999-12-31")
      || (a.startTime || "24:00").localeCompare(b.startTime || "24:00"));
}

function visitDate(event: OpenCampusEvent, today: string) {
  // Use civil dates for the countdown, including days where the UTC offset changes.
  const day = new Date(event.eventDate + "T00:00:00Z");
  if (!Number.isFinite(day.getTime())) return { when: "日程未定", countdown: "" };
  const days = (day.getTime() - Date.parse(today + "T00:00:00Z")) / 86400000;
  const date = `${day.getUTCMonth() + 1}月${day.getUTCDate()}日（${"日月火水木金土"[day.getUTCDay()]}）`;
  return { when: date + (event.startTime || ""), countdown: days === 0 ? "今日" : `あと${days}日` };
}

type Action = {
  tone: "campus" | "comparison";
  label: string;
  title: string;
  detail?: string;
  questions?: number;
  badge?: string;
  cta: string;
  onClick: () => void;
};

function nextActions(storage: ShinromiiStorage, next: OpenCampusEvent | undefined, today: string) {
  const actions: Action[] = [];
  if (next) {
    const { when, countdown } = visitDate(next, today);
    const questions = questionCountForVisit(next, storage);
    actions.push({
      tone: "campus",
      label: `次の見学・${next.status}`,
      title: next.university,
      detail: when,
      questions,
      badge: countdown,
      cta: "当日モードを開く",
      onClick: () => openNotebook({ kind: "visit-day", eventId: next.id }),
    });
  }

  const attended = storage.openCampusEvents
    .filter(item => item.status === "参加済み" && !storage.campusEvaluations[item.id]?.length)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || b.startTime.localeCompare(a.startTime))[0];
  if (attended) {
    actions.push({
      tone: "campus",
      label: "参加した見学を振り返る",
      title: attended.university,
      cta: "30秒で評価",
      onClick: () => openNotebook({ kind: "visit-review", eventId: attended.id }),
    });
  }

  const high = storage.profile.progressionStage === "high-school";
  const candidates = new Map(storage.universityCandidates
    .filter(item => (item.schoolKind === "high-school") === high)
    .map(item => [item.id, item]));
  // Saving a comparison moves that pair to the front of the notebook.
  for (const pair of storage.schoolComparisons ?? []) {
    const left = candidates.get(pair.left.candidateId);
    const right = candidates.get(pair.right.candidateId);
    if (!left || !right || !canCompare(left, right)) continue;
    actions.push({
      tone: "comparison",
      label: "保存した2校",
      title: `${left.university} と ${right.university}`,
      cta: "比較メモの続きへ",
      onClick: () => openNotebook({ kind: "compare", leftId: left.id, rightId: right.id }),
    });
    break;
  }
  return { actions, high, hasCandidates: candidates.size > 0 };
}

function SchoolIllustration() {
  return (
    <svg className={styles.school} viewBox="0 0 132 112" aria-hidden="true" focusable="false">
      <circle cx="69" cy="59" r="49" fill="white" opacity=".55"/>
      <circle cx="99" cy="25" r="12" fill="#ffc665"/>
      <path d="M8 39a7 7 0 0 1 7-7 12 12 0 0 1 23 0 8 8 0 0 1 8 7Z" fill="white"/>
      <ellipse cx="67" cy="97" rx="60" ry="7" fill="currentColor" opacity=".14"/>
      <path d="M22 59h89v37H22z" fill="#ffedc8"/>
      <path d="M20 55h93v7H20z" fill="#5381aa"/>
      <path d="M30 68h7v9h-7zm12 0h7v9h-7zm43 0h7v9h-7zm12 0h7v9h-7zM30 82h7v9h-7zm12 0h7v9h-7zm43 0h7v9h-7zm12 0h7v9h-7z" fill="#88b7cf"/>
      <path d="M66 38V12" fill="none" stroke="#435b80" strokeWidth="2.5" strokeLinecap="round"/>
      <path d="M67 12l19 6-19 6Z" fill="#f17552"/>
      <path d="M50 48l16-14 16 14v48H50Z" fill="#fff9ee"/>
      <path d="M46 49l20-17 20 17" fill="none" stroke="#385c88" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round"/>
      <circle cx="66" cy="56" r="9" fill="white" stroke="#5381aa" strokeWidth="3"/>
      <path d="M66 51v5l4 2" fill="none" stroke="#385c88" strokeWidth="2" strokeLinecap="round"/>
      <path d="M58 96V81a8 8 0 0 1 16 0v15Z" fill="#385c88"/>
      <path d="M4 84c0-9 6-21 12-21s12 12 12 21a12 10 0 0 1-24 0M101 79c0-12 7-27 14-27s14 15 14 27a14 13 0 0 1-28 0" fill="#66b997"/>
      <path d="M16 97V81m99 16V71m0 14 6-7" fill="none" stroke="#367861" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  );
}

export function HomeNextActions({ storage, next, today }: {
  storage: ShinromiiStorage;
  next?: OpenCampusEvent;
  today: string;
}) {
  const { actions: [first, ...rest], high, hasCandidates } = nextActions(storage, next, today);
  const school = high ? "高校" : "大学";
  return (
    <section className={styles.section} aria-labelledby="home-next-title">
      <div className={styles.heading}>
        <h2 id="home-next-title">次にやること</h2>
        <ReopenWelcome />
      </div>
      <div className={styles.panel}>
        {first ? (
          <button type="button" className={`${styles.primary} ${styles[first.tone]}`} onClick={first.onClick}>
            <span className={styles.copy}>
              <span className={styles.label}>{first.label}{first.badge && <b>{first.badge}</b>}</span>
              <strong>{first.title}</strong>
              {first.detail && (
                <span className={styles.detail}>
                  <span>{first.detail}</span>
                  {first.questions ? <span>質問{first.questions}件</span> : null}
                </span>
              )}
              <span className={styles.cta}>{first.cta}<UiIcon name="chevron-right" aria-hidden="true" /></span>
            </span>
            <SchoolIllustration />
          </button>
        ) : (
          <Link prefetch={false} className={`${styles.primary} ${styles.comparison}`} href="/universities">
            <span className={styles.copy}>
              <strong>{hasCandidates ? "候補を見返そう" : `気になる${school}を探そう`}</strong>
              <span className={styles.detail}>親子で2校を比べて、見学で聞くことをメモできます。</span>
              <span className={styles.cta}>{hasCandidates ? "候補を見る" : `${school}を探す`}<UiIcon name="chevron-right" aria-hidden="true" /></span>
            </span>
            <SchoolIllustration />
          </Link>
        )}
        {rest.map(item => (
          <button key={item.cta} type="button" className={`${styles.row} ${styles[item.tone]}`} onClick={item.onClick}>
            <span className={styles.icon} aria-hidden="true"><UiIcon name={item.tone === "campus" ? "star" : "university"} /></span>
            <span className={styles.copy}>
              <strong>{item.cta}</strong>
              <span className={styles.detail}>{item.title}</span>
            </span>
            <UiIcon name="chevron-right" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
