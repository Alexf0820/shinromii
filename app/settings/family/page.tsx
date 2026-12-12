import Link from "next/link";
import { FamilySummary } from "@/components/settings/FamilySummary";

export default function SettingsFamilyPage() {
  return (
    <div className="page-stack compact settings-stack">
      <FamilySummary />
      <section className="panel settings-card-block">
        <h2 className="settings-card-title">自分の別の端末に移すとき</h2>
        <p className="settings-copy">バックアップには相談メモの全文や成績も含まれます。復元すると、移行先のノート全体が置き換わります。写真やPDFは別に保管してください。</p>
        <Link href="/settings/backup" className="action-button">バックアップと復元</Link>
      </section>

      <section className="panel settings-family-benefit-card">
        <p className="settings-mini-label">Cloud版で使うと（予定）</p>
        <p className="settings-card-title">家族で見やすくする準備を進めています</p>
        <ul className="settings-bullet-list">
          <li>家族が最新の進路情報を見やすくなる予定です</li>
          <li>別の端末からも同じ内容を確認できるようにする予定です</li>
          <li>必要な人だけが確認できる形を目指しています</li>
        </ul>
      </section>

      <section className="panel settings-cloud-card">
        <p className="settings-cloud-eyebrow">Cloud版のご案内</p>
        <p className="settings-cloud-title">Cloud版なら、もっと手間なく共有へ（予定）</p>
        <p className="settings-cloud-text">
          家族が自動で最新の情報を見られるようにし、別の端末からも同じ内容を使えるようにする予定です。
        </p>
        <Link href="/settings/plans" className="action-button primary">
          Cloud版の案内を見る
        </Link>
      </section>

      <div className="settings-soft-note">
        <p>お子さまと保護者で、進路を一緒に考えやすくするための形を整えています。</p>
      </div>
    </div>
  );
}
