import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://designs.aadityadave.com"),
  title: "Designs – Aditya Dave",
  description: "Animated landing pages, footers and sections by Aditya Dave.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
