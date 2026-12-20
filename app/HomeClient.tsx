"use client";
import { HomeNextActions, upcomingVisits } from "./HomeNextActions";
import styles from "./HomeNextActions.module.css";
import { openNotebook } from "@/lib/notebook-navigation";
import { ShareShinromii } from "@/components/ShareShinromii";
import { BetaFeedback } from "@/components/BetaFeedback";
import { summarizeReferenceGrades, formatReferenceAverage as formatAverage } from "@/lib/reference-grades";
import { GradeReferenceInfo, GradeReferenceNotice } from "@/components/GradeReferenceNotice";

import { isDemoMode } from "@/lib/shinromii-demo-mode";

import Image from "next/image";
import Link from "next/link";
import { APP_VERSION_LABEL, IS_BETA } from "@/lib/app-version";
import { useEffect, useMemo, useState } from "react";
import { BrandAccountLink } from "@/components/BrandAccountLink";
import { BrandMark } from "@/components/BrandMark";
import { ProgressionStageBadge } from "@/components/ProgressionStageBadge";
import { SettingsLink } from "@/components/SettingsLink";
import { UiIcon } from "@/components/UiIcon";
import { localDate } from "@/lib/local-date";
import { recentItems } from "@/data/mockData";
import { BackupFileActions } from "@/components/BackupFileActions";
import {
  formatAutosaveDateTime,
  type AutosaveHistoryEntry,
} from "@/lib/shinromii-autosave";
import { getLocalShinromiiStorageRepository } from "@/lib/shinromii-storage-local-repository";
import type { ShinromiiStorage } from "@/lib/shinromii-storage";
import { restoreHistory, reviewRows } from "@/lib/notebook-care";
import { parseBackupStorageData, STORAGE_UPDATED_EVENT } from "@/lib/shinromii-storage";

const noteLabel = {
  ai: "AIへの相談",
  school: "学校・先生への相談",
  family: "家族との相談",
  cram: "塾・予備校への相談",
  other: "その他の相談",
};

const HERO_IMAGE = "/images/shinromii-home-hero.png";
const HERO_IMAGE_WIDTH = 1024;
const HERO_IMAGE_HEIGHT = 661;
const HERO_IMAGE_SIZES = "(max-width: 639px) 100vw, 920px";

function formatMonthDay(isoDate: string) {
  const [, month, day] = isoDate.split("-");

  if (!month || !day) {
    return isoDate;
  }

  return `${Number(month)}/${Number(day)}`;
}

function formatTodayLabel(date: Date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function createFallbackSummary(): ShinromiiStorage | null {
  return null;
}

const featureItems = [
  {
    href: "/universities",
    title: "大学・学部候補",
    description: ["気になる大学を", "比較・整理する"],
    icon: "university-fill" as const,
    tone: "university",
  },
  {
    href: "/open-campus",
    title: "学校見学・OC",
    description: ["オープンキャンパスの", "予定や感想を残す"],
    icon: "campus" as const,
    tone: "campus",
  },
  {
    href: "/ai-notes",
    title: "相談メモ",
    description: ["進路について話したことを", "記録・整理する"],
    icon: "ai-fill" as const,
    tone: "ai",
  },
  {
    href: "/grades",
    title: "成績・資格",
    description: ["評定や資格を", "記録・管理する"],
    icon: "grades-fill" as const,
    tone: "grades",
  },
];

const storageRepository = getLocalShinromiiStorageRepository();

export function HomeClient() {
  const [storage, setStorage] = useState<ShinromiiStorage | null>(createFallbackSummary());
  const [today, setToday] = useState<Date | null>(null);
  const [dataManagementMessage, setDataManagementMessage] = useState<string | null>(null);
  const [autosaveHistory, setAutosaveHistory] = useState<AutosaveHistoryEntry[]>([]);

  useEffect(() => {
    let cancelled = false;

    const loadSummary = async (readonly = false) => {
      const [stored, history] = await Promise.all([
        storageRepository.loadStorage(readonly ? { mode: "readonly" } : undefined),
        storageRepository.loadAutosaveHistory(),
      ]);

      if (cancelled) {
        return;
      }

      setStorage(stored);
      setAutosaveHistory(history);
      setToday(new Date());
    };

    const refresh = () => {
      if (!document.hidden) void loadSummary(true);
    };
    void loadSummary();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(STORAGE_UPDATED_EVENT, refresh);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(STORAGE_UPDATED_EVENT, refresh);
    };
  }, []);

  const reference = useMemo(() => summarizeReferenceGrades(storage?.gradeRecords ?? [], storage?.gradePeriodSystem), [storage]);
  const latestGrade = reference.latest;

  const latestQualification = useMemo(() => {
    if (!storage || storage.qualifications.length === 0) {
      return null;
    }

    return [...storage.qualifications].sort((a, b) => b.examDate.localeCompare(a.examDate))[0];
  }, [storage]);

  const day = today ? localDate(today) : "";
  const visits = useMemo(() => storage ? upcomingVisits(storage.openCampusEvents, day) : [], [storage, day]);

  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    return () => window.clearTimeout(timer);
  }, [day]);

  const recentNotes = useMemo(() => {
    if (!storage) {
      return [];
    }

    return [...storage.aiNotes]
      .sort((a, b) => b.consultedAt.localeCompare(a.consultedAt))
      .slice(0, 2);
  }, [storage]);

  const isHighSchool = storage?.profile.progressionStage === "high-school";
  const summaryItems = [
    {
      href: "/grades#grades",
      label: "参考評定平均",
      value: formatAverage(latestGrade?.average ?? null),
      unit: "",
      note: latestGrade ? <><span>{latestGrade.schoolYear}・{latestGrade.label}</span>{" "}<span>{latestGrade.count}科目</span></> : "未登録",
    },
    {
      href: "/grades#qualifications",
      label: "資格・検定",
      value: latestQualification
        ? `${latestQualification.name}${latestQualification.scoreOrLevel}`
        : storage
          ? "0"
          : "-",
      unit: latestQualification ? "" : storage ? "件" : "",
      note: latestQualification ? latestQualification.status : "未登録",
      compactValue: Boolean(latestQualification),
    },
    {
      href: "/universities",
      label: isHighSchool ? "高校候補" : "大学候補",
      value: storage ? `${storage.universityCandidates.filter(c => (c.schoolKind === "high-school") === isHighSchool).length}` : "-",
      unit: storage ? "件" : "",
      note: "登録済み",
    },
    {
      href: "/open-campus",
      label: "見学予定",
      value: storage ? `${visits.length}` : "-",
      unit: storage ? "件" : "",
      note: "今後の予定",
    },
  ];

  async function refreshAutosaveHistory() {
    setAutosaveHistory(await storageRepository.loadAutosaveHistory());
  }

  async function handleAutosaveRestore(entry: AutosaveHistoryEntry) {
    const label = formatAutosaveDateTime(entry.savedAt);
    const confirmed = window.confirm(
      `${label} の状態に戻しますか？\n現在のデータは置き換わります。削除した添付ファイル本体は戻りません。`,
    );

    if (!confirmed) {
      setDataManagementMessage("自動保存の履歴からの復元をキャンセルしました。");
      return;
    }

    const restored = parseBackupStorageData(entry.data);

    if (!restored) {
      const message = "この履歴は読み込めなかったため、現在のデータはそのままです。";
      window.alert(message);
      setDataManagementMessage(message);
      return;
    }

    try {
      await restoreHistory(entry, restored);
    } catch {
      setDataManagementMessage("復元できませんでした。最新の履歴と空き容量を確認してからもう一度お試しください。");
      return;
    }
    setStorage(restored);
    setAutosaveHistory(await storageRepository.loadAutosaveHistory());
    setDataManagementMessage("自動保存の履歴から復元しました。");
  }


  return (
    <div className="home-page">
      <section className="home-hero">
        <Image
          className="home-hero-fill"
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          width={HERO_IMAGE_WIDTH}
          height={HERO_IMAGE_HEIGHT}
          sizes={HERO_IMAGE_SIZES}
          priority
        />
        <div className="home-hero-frame">
          <Image
            className="home-hero-photo"
            src={HERO_IMAGE}
            alt="未来の自分に、今の自分ができることを。"
            width={HERO_IMAGE_WIDTH}
            height={HERO_IMAGE_HEIGHT}
            sizes={HERO_IMAGE_SIZES}
            priority
          />
        </div>
        <div className="home-hero-inner">
          <div className="home-hero-head">
            <div className="home-hero-brand">
              <div className="brand-lockup">
                <BrandMark className="brand-mark" decorative />
                <div className="brand-wordmark">
                  <p className="home-brand">SHINROMii</p>
                  <p className="home-brand-sub">わたしの進路ノート</p>
                </div>
              </div>
            </div>
            <div className="home-hero-meta">
              <div className="home-hero-actions">
                <BrandAccountLink />
                <SettingsLink />
              </div>
              <ProgressionStageBadge
                stage={storage?.profile.progressionStage ?? "university"}
                className="home-stage-badge"
              />
              <span className="home-version app-version"><span>{APP_VERSION_LABEL}</span>{IS_BETA && <span className="app-version-beta">ベータ版</span>}</span>
            </div>
          </div>
        </div>
      </section>

      {storage && today && <HomeNextActions storage={storage} next={visits[0]} today={day} />}

      {storage && !isDemoMode() && reviewRows(storage).length > 0 &&
        <Link prefetch={false} className="info-strip" href="/settings/backup#review">以前の見本かもしれない記録があります。内容を確認する</Link>}
      <section className="home-now-card">
        <div className="home-now-head">
          <h2>現在のわたし</h2>
          {today ? <span className="home-now-date">（{formatTodayLabel(today)} 現在）</span> : null}
        </div>
        <div className="home-now-grid">
          {summaryItems.map((item) => item.label === "参考評定平均" ? (
            <div key={item.label} className="home-stat-tile home-grade-tile">
              <Link prefetch={false} href={item.href} className="home-grade-navigation" aria-label="参考評定平均：成績・資格画面へ" />
              <span className="home-stat-label">{item.label}</span>
              <span className="home-grade-value"><span className="home-stat-value">{item.value}</span><GradeReferenceInfo isolateClicks /></span>
              <span className="home-stat-note">{item.note}</span>
            </div>
          ) : (
            <Link prefetch={false} key={item.label} href={item.href} className="home-stat-tile">
              <span className="home-stat-label">{item.label}</span>
              <span className={`home-stat-value ${item.compactValue ? "compact" : ""}`}>
                {item.value}
                {item.unit ? <small>{item.unit}</small> : null}
              </span>
              <span className="home-stat-note">{item.note}</span>
            </Link>
          ))}
        </div>
        <GradeReferenceNotice />
        {reference.invalidRecords > 0 && <p className="grade-reference-notice">無効な評定{reference.invalidRecords}件は平均に含めていません。</p>}
        {reference.excluded > 0 && <p className="grade-reference-notice">重複などにより{reference.excluded}科目を集計から除外しています。</p>}
      </section>

      <section className="home-feature-grid">
        {featureItems.map((item) => (
          <Link prefetch={false} key={item.href} href={item.href} className={`home-feature-card tone-${item.tone}`}>
            <span className="home-feature-icon" aria-hidden="true">
              <UiIcon name={item.icon} className="home-feature-glyph" />
            </span>
            <span className="home-feature-body">
              <strong>{isHighSchool && item.href === "/universities" ? "高校・学科候補" : item.title}</strong>
              <span className="home-feature-desc">
                {(isHighSchool && item.href === "/universities" ? ["気になる高校を", "比較・整理する"] : item.description).map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            </span>
            <UiIcon name="chevron-right" className="home-feature-arrow" aria-hidden="true" />
          </Link>
        ))}
      </section>

      {recentNotes.length > 0 && (
        <section className="home-section">
          <h2 className="home-section-title">最近のメモ</h2>
          <div className="home-memo-card">
            {recentNotes.map(note => (
              <button
                type="button"
                key={note.id}
                className={`home-memo-row ${styles.recent}`}
                onClick={() => openNotebook({ kind: "note-detail", noteId: note.id })}
              >
                <span className="home-memo-icon" aria-hidden="true">
                  <UiIcon name="ai" className="home-memo-glyph" />
                </span>
                <span className="home-memo-body">
                  <span className="home-memo-topline">
                    <span className="home-memo-title">{noteLabel[note.sourceKind ?? "ai"]}</span>
                    <span className="home-memo-date">{formatMonthDay(note.consultedAt)}</span>
                  </span>
                </span>
                <UiIcon name="chevron-right" className="home-memo-more-icon" aria-hidden="true" />
              </button>
            ))}
            <Link prefetch={false} href="/ai-notes" className="home-memo-more">
              <span>すべての相談メモをみる</span>
              <UiIcon name="chevron-right" className="home-memo-more-icon" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <section className="home-section home-section-sub">
        <details className="home-fold">
          <summary className="home-fold-summary">
            <span>最近更新した情報</span>
            <UiIcon name="chevron-right" className="home-fold-icon" aria-hidden="true" />
          </summary>
          <div className="home-fold-body">
            {(isDemoMode() ? [] : recentItems).map((item) => (
              <article key={item.title} className="home-update-row">
                <p className="home-update-date">{item.date}</p>
                <p className="home-update-title">{item.title}</p>
                <p className="home-update-text">{item.description}</p>
              </article>
            ))}
          </div>
        </details>

        <details
          className="home-fold"
          onToggle={(event) => {
            if (event.currentTarget.open) {
              refreshAutosaveHistory();
            }
          }}
        >
          <summary className="home-fold-summary">
            <span>大切なデータをバックアップ</span>
            <UiIcon name="chevron-right" className="home-fold-icon" aria-hidden="true" />
          </summary>
          <div className="home-fold-body">
            <p className="item-title small">自動保存の履歴</p>
            <p className="home-fold-text">
              最近の状態を、この端末に1件だけ自動で保存しています。
            </p>
            <p className="home-fold-text">
              誤って消したときや、少し前の内容に戻したいときに、この端末の中だけで使えます。
            </p>

            {autosaveHistory.length === 0 ? (
              <p className="home-fold-text">まだ自動保存の履歴はありません。データを保存すると、ここに残ります。</p>
            ) : (
              <div className="autosave-list">
                {autosaveHistory.map((entry, index) => (
                  <div key={entry.id} className="autosave-row">
                    <div className="autosave-row-copy">
                      <p className="autosave-row-time">
                        {formatAutosaveDateTime(entry.savedAt)}
                        {index === 0 ? <span className="term-latest-badge">最新</span> : null}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="action-button autosave-restore-button"
                      onClick={() => handleAutosaveRestore(entry)}
                    >
                      この状態に戻す
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="item-title small">バックアップ</p>
            <p className="home-fold-text">
              機種変更の前にノート全体を保存できます。家族には<Link prefetch={false} href="/settings/family" className="family-link">見せる項目だけを選んで共有</Link>できます。
            </p>
            <p className="home-fold-text">
              バックアップは選んだ保存先に保管します。SHINROMiiのサーバーには保存されません。
            </p>

            <BackupFileActions onRestored={async restored => {
              setStorage(restored);
              await refreshAutosaveHistory();
            }} />

            <p className="home-fold-text">
              復元すると、今の内容はバックアップの内容に置き換わります。今のデータを残したい場合は、先にバックアップを保存してください。添付ファイル本体はバックアップに含まれません。
            </p>

            {dataManagementMessage ? (
              <div className="info-strip">
                <p className="item-title small">データの状況</p>
                <p>{dataManagementMessage}</p>
              </div>
            ) : null}
          </div>
        </details>
      </section>
      <BetaFeedback />
      <ShareShinromii />
    </div>
  );
}
