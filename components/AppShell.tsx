"use client";

import type { ComponentProps, ReactNode } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useNotebookNavigation } from "@/lib/notebook-navigation";
import { BrandAccountLink } from "@/components/BrandAccountLink";
import { BrandMark } from "@/components/BrandMark";
import { FirstSetup } from "@/components/FirstSetup";
import { MobileNav } from "@/components/MobileNav";
import { PwaUpdateNotice } from "@/components/PwaUpdateNotice";
import { ProgressionStageBadge } from "@/components/ProgressionStageBadge";
import { SettingsLink } from "@/components/SettingsLink";
import { SiteFooter } from "@/components/SiteFooter";
import { UiIcon } from "@/components/UiIcon";
import { WelcomeGuide } from "@/components/WelcomeGuide";
import { WelcomeStart } from "@/components/WelcomeStart";
import { isDemoMode, switchDemoMode } from "@/lib/shinromii-demo-mode";
import { APP_VERSION_LABEL } from "@/lib/app-version";
import {
  STORAGE_UPDATED_EVENT,
  clearResumeSetup,
  checkNotebookReadable,
  loadShinromiiStorage,
  shouldResumeSetup,
  shouldShowFirstSetup,
} from "@/lib/shinromii-storage";
import { type ProgressionStageId } from "@/lib/user-profile";

type OnboardingStep = "none" | "welcome" | "profile";

type PageMeta = {
  title: string;
  subtitle: string;
  /** Same glyph and tone as the matching feature card on the home screen. */
  icon?: ComponentProps<typeof UiIcon>["name"];
  tone?: "university" | "campus" | "ai" | "grades" | "profile";
};

const pageMeta: Record<string, PageMeta> = {
  "/": {
    title: "わたしの進路ノート",
    subtitle: "今日の進路状況を整理する",
  },
  "/grades": {
    title: "成績・評定",
    subtitle: "参考評定平均と資格を整えて記録",
    icon: "grades-fill",
    tone: "grades",
  },
  "/universities": {
    title: "大学・学部候補",
    subtitle: "候補を比べて、気持ちを言語化する",
    icon: "university-fill",
    tone: "university",
  },
  "/open-campus": {
    title: "学校見学・OC",
    subtitle: "予定や当日の質問、見学後の感想をまとめる",
    icon: "campus",
    tone: "campus",
  },
  "/ai-notes": {
    title: "相談メモ",
    subtitle: "家族や先生、AIなどと相談した内容をあとから見返せます",
    icon: "ai-fill",
    tone: "ai",
  },
  "/profile": {
    title: "マイ情報",
    subtitle: "今のわたしについて",
    icon: "person-fill",
    tone: "profile",
  },
  "/admin/access": { title: "管理プレビューの入口", subtitle: "" },
  "/admin/preview/setup": { title: "初期設定のプレビュー", subtitle: "" },
  "/admin/preview/welcome": { title: "開始画面のプレビュー", subtitle: "" },
  "/school-template": { title: "科目設定", subtitle: "" },
  "/admin": {
    title: "管理・確認",
    subtitle: "開発・確認用ページ",
  },
  "/about": {
    title: "SHINROMiiについて",
    subtitle: "",
  },
  "/settings": {
    title: "設定",
    subtitle: "今の使い方やデータの扱いを確認する",
  },
  "/settings/app-update": {
    title: "バージョン・更新",
    subtitle: "今のバージョンと更新の確認",
  },
  "/settings/plans": {
    title: "プラン・機能比較",
    subtitle: "使い方に合わせて選べるようにします",
  },
  "/settings/data-protection": {
    title: "データの守り方",
    subtitle: "どこに保存されるかを、わかりやすく確認",
  },
  "/settings/backup": {
    title: "バックアップ・データ管理",
    subtitle: "この端末のデータを守るための準備",
  },
  "/settings/family": {
    title: "家族との共有",
    subtitle: "渡す情報を自分で選んで確認できます",
  },
  "/settings/account": {
    title: "アカウント",
    subtitle: "この端末だけで使う場合の状態を確認",
  },
  "/guide": {
    title: "使い方",
    subtitle: "できるところから、少しずつ。",
  },
  "/privacy": {
    title: "プライバシーについて",
    subtitle: "この端末の中に保存されます。",
  },
  "/terms": {
    title: "利用規約",
    subtitle: "β版のご利用にあたって",
  },
  "/contact": {
    title: "お問い合わせ",
    subtitle: "SHINROMiiについてのご質問・ご意見・不具合のご連絡はこちら。",
  },
  "/support": {
    title: "SHINROMiiを応援する",
    subtitle: "中高生と家族が気軽に使える進路ノートを育てていく",
  },
};

const INFO_PATHS = new Set(["/about", "/guide", "/privacy", "/terms", "/contact", "/support"]);

const fallbackMeta: PageMeta = {
  title: "SHINROMii",
  subtitle: "進路の記録をやさしく整理",
};

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const [modeReady, setModeReady] = useState(false);
  const [demo, setDemo] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [modeError, setModeError] = useState("");

  useEffect(() => {
    try {
      setDemo(isDemoMode());
      setModeReady(true);
    } catch {
      setModeError("保存領域にアクセスできません。ブラウザの設定を確認してください。");
    }
    // 戻る操作で切替前の個人データ画面が復活しないようにする。
    const hide = () => { document.documentElement.style.visibility = "hidden"; };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  function toggleDemo() {
    setSwitching(true);
    setModeError("");
    try { switchDemoMode(!demo); } catch {
      setSwitching(false);
      setModeError("切り替えできませんでした。端末の空き容量とブラウザの保存設定を確認してください。");
    }
  }
  const router = useRouter();
  useNotebookNavigation();
  const [onboarding, setOnboarding] = useState<OnboardingStep>("none");
  const [resumeSetup, setResumeSetup] = useState(false);
  const [progressionStage, setProgressionStage] = useState<ProgressionStageId | "">("university");
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isAdminPreview = pathname.startsWith("/admin/preview");
  const isOnboarding = onboarding !== "none";
  const isWelcomeView = onboarding === "welcome" || pathname === "/admin/preview/welcome";
  const hideUserChrome = isOnboarding || isAdminPreview;
  const isHome = (pathname === "/" && !isOnboarding) || isWelcomeView;
  const isInfoPage = INFO_PATHS.has(pathname);
  const meta = pageMeta[pathname] ?? fallbackMeta;
  const pageTitle = pathname === "/universities" && progressionStage === "high-school" ? "高校・学科候補" : meta.title;
  const [readWarning, setReadWarning] = useState(false);
  useEffect(() => {
    document.title = (isOnboarding ? (isWelcomeView ? "はじめる" : "初期設定") : pageTitle) + "｜SHINROMii " + APP_VERSION_LABEL;
  }, [pageTitle, isOnboarding, isWelcomeView]);

  useEffect(() => {
    function syncProgressionStage() {
      if (isAdminPath) {
        return;
      }

      try {
        checkNotebookReadable();
        setProgressionStage(loadShinromiiStorage().profile.progressionStage || "university");
        setReadWarning(false);
      } catch { setReadWarning(true); }
    }

    syncProgressionStage();
    window.addEventListener(STORAGE_UPDATED_EVENT, syncProgressionStage);

    return () => {
      window.removeEventListener(STORAGE_UPDATED_EVENT, syncProgressionStage);
    };
  }, [isAdminPath]);

  useEffect(() => {
    if (isAdminPath || readWarning || !modeReady || pathname === "/school-template") {
      setOnboarding("none");
      setResumeSetup(false);
      return;
    }

    if (shouldResumeSetup()) {
      setResumeSetup(true);
      setOnboarding("profile");
      return;
    }

    setResumeSetup(false);

    if (!shouldShowFirstSetup()) {
      setOnboarding("none");
      return;
    }

    if (pathname === "/") {
      setOnboarding((current) => (current === "profile" ? "profile" : "welcome"));
      return;
    }

    setOnboarding("none");
  }, [isAdminPath, pathname, readWarning, modeReady]);

  if (!modeReady || switching) {
    return <main className="mobile-frame"><p role="status">{modeError || "読み込み中…"}</p></main>;
  }

  return (
    <div
      className={`app-shell ${isHome ? "home-shell" : ""} ${hideUserChrome ? "setup-shell" : ""} ${isAdminPath ? "admin-shell" : ""} ${isInfoPage ? "info-shell" : ""}`}
      data-progression-stage={progressionStage}
    >
      <div className="app-backdrop" />
      <main className="mobile-frame">
        <div className={`demo-mode-bar${demo ? " is-demo" : ""}`}>
          <span>{demo ? "デモ表示中" : "通常モード"}</span>
          <button type="button" onClick={toggleDemo}>{demo ? "通常モードに戻る" : "デモに切替"}</button>
        </div>
        {modeError ? <p role="alert">{modeError}</p> : null}
        {isHome ? null : (
          <header className="topbar">
            <div className="brand-header">
              <div className="brand-header-copy">
                <Link prefetch={false} href="/" className="brand-home-link" aria-label="SHINROMii ホームへ">
                  <span className="brand-lockup">
                    <BrandMark className="brand-mark" decorative />
                    <span className="brand-wordmark">
                      <span className="home-brand">SHINROMii</span>
                    </span>
                  </span>
                </Link>
                <p className="home-brand-sub">わたしの進路ノート</p>
                {hideUserChrome ? null : (
                  <ProgressionStageBadge stage={progressionStage} className="topbar-stage-badge" />
                )}
              </div>
              <div className="home-hero-meta">
                <div className="home-hero-actions">
                  {hideUserChrome ? null : <BrandAccountLink />}
                  {hideUserChrome ? null : <SettingsLink />}
                </div>
                <span className="home-version app-version"><span>{APP_VERSION_LABEL}</span><span className="app-version-beta">ベータ版</span></span>
              </div>
            </div>
            {hideUserChrome ? null : (
              <div className="topbar-page">
                <div className="topbar-heading">
                  {meta.icon ? (
                    <span className={`topbar-icon tone-${meta.tone}`} aria-hidden="true">
                      <UiIcon name={meta.icon} className="topbar-glyph" />
                    </span>
                  ) : null}
                  <h1 className="topbar-title">{pageTitle}</h1>
                </div>
                {meta.subtitle ? (
                  <p className={`topbar-subtitle${isInfoPage ? " info-page-lead" : ""}`}>{meta.subtitle}</p>
                ) : null}
              </div>
            )}
          </header>
        )}
        <div className="content-area">
          {readWarning && !isAdminPath ? (
            <div role="alert" className="panel save-error">
              <h1>保存済みのノートを読み取れません</h1>
              <p>上書きを止めました。サイトデータを消さず、保存設定とアプリのバージョンを確認してから読み込み直してください。</p>
              <button type="button" className="action-button" onClick={() => window.location.reload()}>読み込み直す</button>
            </div>
          ) : demo && isAdminPath ? (
            <p>デモ表示中は管理画面を利用できません。</p>
          ) : onboarding === "welcome" ? (
            <WelcomeStart
              onStartFresh={() => setOnboarding("profile")}
              onRestored={() => setOnboarding("none")}
            />
          ) : onboarding === "profile" ? (
            <FirstSetup
              resume={resumeSetup}
              onFinished={() => {
                clearResumeSetup();
                setResumeSetup(false);
                setOnboarding("none");
                if (pathname !== "/") {
                  router.push("/");
                }
              }}
            />
          ) : (
            <>
              {isAdminPath ? null : <PwaUpdateNotice />}
              {children}
              {isAdminPath ? null : <SiteFooter currentPath={pathname} />}
            </>
          )}
        </div>
        {isOnboarding || isAdminPath ? null : <MobileNav highSchool={progressionStage === "high-school"} />}
        {!readWarning && <WelcomeGuide
          allowAutomatic={!demo && pathname === "/"}
          onStart={!demo && onboarding === "welcome" ? () => setOnboarding("profile") : undefined}
        />}
      </main>
    </div>
  );
}
