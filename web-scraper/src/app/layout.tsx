import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agentic Web Scraper",
  description: "Composable scraping agent with configurable selectors and extraction pipelines."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-transparent text-slate-900">
        {children}
      </body>
    </html>
  );
}
