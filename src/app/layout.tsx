import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sanvivo Support",
  description: "Support-Plattform der Sanvivo Versandapotheke",
};

// System fonts on purpose: next/font/google needs network access at dev/build time.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
