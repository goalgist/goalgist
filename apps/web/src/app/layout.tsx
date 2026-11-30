import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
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
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
