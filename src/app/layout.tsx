import type { Metadata, Viewport } from "next";
import { MobileShell } from "@/components/common/MobileShell";
import { ServiceWorkerRegister } from "@/components/common/ServiceWorkerRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "长期追踪宝 · Tracking Pal",
  description: "可全自定义的手机端个人长期追踪日历",
  applicationName: "长期追踪宝",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "长期追踪宝",
  },
  formatDetection: {
    telephone: false,
  },
  // Cache-bust so installed PWAs pick up the new coral calendar icon set.
  // Browser favicon / apple-touch come from src/app/{favicon.ico,icon.svg,apple-icon.png}.
  manifest: "/manifest.webmanifest?v=2",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {/* Explicit 180×180 asset with cache-bust for iOS home-screen installs */}
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=2" />
      </head>
      <body>
        <MobileShell>{children}</MobileShell>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
