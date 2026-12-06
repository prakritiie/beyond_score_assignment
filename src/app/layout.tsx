import type { Metadata, Viewport } from "next";
import { Archivo, Big_Shoulders } from "next/font/google";
import "./globals.css";

const body = Archivo({ variable: "--font-body", subsets: ["latin"] });
// Next has no fallback metrics for this face, so don't ask for them.
const heading = Big_Shoulders({ variable: "--font-heading", subsets: ["latin"], adjustFontFallback: false });

export const metadata: Metadata = {
  title: "BeyondScore · There's More to Every Match",
  description: "What changed in the match, why it matters and what to watch next.",
};

export const viewport: Viewport = {
  themeColor: "#0b0b0f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
