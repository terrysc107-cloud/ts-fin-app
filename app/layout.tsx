import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "North Star Finance",
  description: "Personal money, business health, and the next decision in one place",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
