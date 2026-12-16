import { UniversityCandidatesClient } from "@/app/universities/UniversityCandidatesClient";

export const metadata = {
  title: "志望校2校の比較メモ｜SHINROMii",
  description: "気になる2校の見学で何を聞く？ 通学時間や学びたい内容、学校への質問を親子で書き分けて、見学用に印刷できます。",
};

export default function UniversitiesPage() {
  return <UniversityCandidatesClient />;
}
