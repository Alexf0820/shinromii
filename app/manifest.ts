import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SHINROMii",
    short_name: "SHINROMii",
    description: "中高生と家族のための進路ノート。成績や学校候補、見学、相談メモを登録なしでこのブラウザに記録できます。",
    start_url: "/",
    display: "standalone",
    background_color: "#f7fafe",
    theme_color: "#2563eb",
    lang: "ja",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
