import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { ToastProvider } from "@/components/Toasts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sanvivo Support",
  description: "Support-Plattform der Sanvivo Versandapotheke",
};

// System fonts on purpose: next/font/google needs network access at dev/build time.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="flex h-full flex-col bg-zinc-50 text-zinc-900">
        <ToastProvider>
          <Header />
          <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        </ToastProvider>
      </body>
    </html>
  );
}
