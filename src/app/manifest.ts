import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DearDiary",
    short_name: "DearDiary",
    description: "My diary",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f1e7",
    theme_color: "#f6f1e7",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New photo", short_name: "Photo", url: "/?do=photo", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "New video", short_name: "Video", url: "/?do=video", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Voice recording", short_name: "Voice", url: "/?do=voice", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Diary", short_name: "Diary", url: "/diary", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    // Android: "Share → DearDiary" from Google Photos, the gallery, or any app
    share_target: {
      action: "/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "title", text: "text", url: "url", files: [{ name: "media", accept: ["image/*", "video/*", "audio/*"] }] },
    },
  } as MetadataRoute.Manifest;
}
