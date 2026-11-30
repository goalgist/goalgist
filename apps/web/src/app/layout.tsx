import type { Metadata } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import "./pages.css";

const ui = Schibsted_Grotesk({ variable: "--font-ui-face", subsets: ["latin"] });
const gist = Newsreader({ variable: "--font-gist-face", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: { default: "GoalGist", template: "%s · GoalGist" },
  description: "Save videos and articles to a goal, get the gist, and know your next step.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${ui.variable} ${gist.variable}`}>
      <body>{children}</body>
    </html>
  );
}
