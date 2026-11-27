import type { Metadata, Viewport } from "next";
import TabBar from "@/components/TabBar";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/outfit";
import "./globals.css";

export const metadata: Metadata = {
  title: "Coy · Discover",
  description: "Swipe-based Discover tab for Coy",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="brand-bar">
            <span className="logo">
              coy<span className="logo-dot" aria-hidden="true" />
            </span>
          </header>
          <main className="app-main">{children}</main>
          <TabBar />
        </div>
      </body>
    </html>
  );
}
