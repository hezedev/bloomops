import type { Metadata } from "next";
import { Manrope } from "next/font/google";

import "./globals.css";

// Self-hosted at build time by next/font: no runtime request to a third party,
// and no font binary committed to the repository.
const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: {
    default: "Bloom Ops",
    template: "%s · Bloom Ops",
  },
  description: "Internal operations workspace for Bloom Living.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={manrope.variable}>
      <body>{children}</body>
    </html>
  );
}
