import { ReopenWelcome } from "@/components/WelcomeGuide";
import { InfoArticle } from "@/components/InfoArticle";
import { InfoCallout, InfoStepList } from "@/components/InfoBlocks";

export default function GuidePage() {
  return (
    <InfoArticle>
      <ReopenWelcome />
      <p>SHINROMiiは、次のような流れで使えます。</p>
      <InfoStepList
        items={[
          {
            icon: "person",
            title: "今の情報を登録",
            text: "今の自分について、分かる範囲だけ登録します。",
          },
          {
            icon: "grades-fill",
            title: "成績・資格を記録",
            text: "中学・高校の評定や資格を記録できます。学年を確認して入力しましょう。",
          },
          {
            icon: "university-fill",
            title: "気になる学校を追加",
            text: "高校・学科や大学・学部の候補を整理します。募集情報が未確認のときは学校の最新要項を確認してください。",
          },
          {
            icon: "campus",
            title: "学校見学・オープンキャンパス（OC）を記録",
            text: "予定や参加後の感想を残して、見学の記録をまとめます。",
          },
          {
            icon: "ai-fill",
            title: "AIへの相談内容を記録",
            text: "AIに相談した内容をメモして、あとから見返せるようにします。",
          },
          {
            icon: "download",
            title: "ときどきバックアップ",
            text: "大切なデータは、ときどきファイルとして保存しておきましょう。",
          },
        ]}
      />
      <section className="home-screen-guide">
        <h2>2校の見学で何を聞く？</h2>
        <p>たとえば、青葉大学は電車で35分、港大学はバスで50分（架空の例）。本人は「朝の実習は何時から？」、保護者は「実習後にも帰りのバスがある？」と書いておくと、通える時間かどうかを一緒に確認できます。</p>
        <p>候補の詳細で「もう1校と比べる」を押すと、同じ学校種の2校を選べます。本人と保護者のメモは一緒に保存・印刷できます。</p>
        <a className="action-button" href="/universities">2校を比べる</a>
      </section>
      <section id="home-screen" className="home-screen-guide" aria-labelledby="home-screen-title">
        <h2 id="home-screen-title">ホーム画面に追加する</h2>
        <p>SHINROMiiをホーム画面に追加すると、SHINROMiiアイコンからアプリのように起動できます。</p>
        <h3>iPhone（Safari）</h3>
        <ol>
          <li>SafariでSHINROMiiを開く</li>
          <li>共有ボタン「□↑」をタップ</li>
          <li>「ホーム画面に追加」を選ぶ</li>
          <li>「追加」をタップ</li>
        </ol>
        <p>「Webアプリとして開く」が表示された場合はオンにします。共有ボタンが見つからない場合は、Safariの「その他」メニューも確認してください。</p>
        <h3>Android</h3>
        <p>ブラウザのメニューに「ホーム画面に追加」や「アプリをインストール」が表示される場合は、画面の案内に従って追加できます。表示や操作は端末・ブラウザによって異なります。</p>
      </section>
      <section id="backup-restore" className="home-screen-guide">
        <h2>バックアップと復元</h2>
        <p>バックアップは、入力した進路情報の控えです。大切な情報を追加したときや、機種変更・端末の初期化の前に保存しましょう。添付ファイル本体は含まれないため、必要な添付は別に保管してください。</p>
        <ol>
          <li>ホームの「大切なデータをバックアップ」、または設定のバックアップ画面で「バックアップを保存」を押します。</li>
          <li>復元用の控えには成績や相談メモの全文も含まれます。保護は任意です。保護する場合は、推測されにくい長めの言葉を1回入力し、「表示」で確かめてから「暗号化する」を押します。続いて「バックアップを保存する」を押します。iPhoneでは共有画面の「ファイルに保存」から保存先を選びます。ファイルの内容が表示された場合は「共有」→「ファイルに保存」を選んでください。</li>
          <li>「ファイル」アプリで、選んだ保存先に日時入りのバックアップがあるか確認します。ダウンロード方式では、ブラウザのダウンロード一覧や「ダウンロード」フォルダも確認してください。アプリの「前回の書き出し」は保存完了を保証する表示ではありません。</li>
        </ol>
        <p>iCloud Driveへ保存すれば、ご自身の同じApple Accountの新しい端末からも選べます。端末内だけに保存した場合は、機種変更前に自分の新しい端末へファイルを移してください。SHINROMiiが自動で外部送信することはありません。</p>
        <p>新しい端末でSHINROMiiを開き「バックアップから復元」でファイルを選択し、保護している場合はパスワードを入力します。日時と件数を確認して「復元する」を押します。現在のデータはバックアップの内容に置き換わります。残したい内容がある場合は先に保存してください。「キャンセル」では現在のデータは変わりません。</p>
        <p>ホーム画面から起動して保存できない場合はSafariでお試しください。特別なファイル管理アプリは不要です。</p>
      </section>
      <InfoCallout icon="bulb" title="少しずつで大丈夫です">
        <p>
          全部を一度にやらなくても大丈夫です。できるところから、少しずつ進めていきましょう。
        </p>
      </InfoCallout>
      <p>
        機種変更や別の端末で使うときのために、ホームの「大切なデータをバックアップ」から、いまの内容をファイルとして保存できます。家族に見せるときは「設定 → 家族との共有」で項目を選び、内容を確認してから渡してください。
      </p>
    </InfoArticle>
  );
}
