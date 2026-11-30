import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import Script from "next/script";
import { themeScript } from "@/components/theme-toggle";
import "./globals.css";
import "./pages.css";

const sans = Instrument_Sans({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "GoalGist: turn what you save into what you do next", template: "%s · GoalGist" },
  description:
    "Save YouTube videos and articles to a goal. GoalGist pulls out what matters, answers from your sources and tells you the next step.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script may set data-theme before React loads, so the attribute can differ from the server's HTML.
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <body>
        {/* Applies a saved Light or Dark choice from the initial HTML, before the page is shown. */}
        <Script id="theme" strategy="beforeInteractive">
          {themeScript}
        </Script>
        {children}
      </body>
    </html>
  );
}
