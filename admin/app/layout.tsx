import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Smart Contact Admin",
  description: "Quản lý user và model AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
