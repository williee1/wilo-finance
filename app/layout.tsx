import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WILO — Personal Finance",
  description: "Your little companion for managing money.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}