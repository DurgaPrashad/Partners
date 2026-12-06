import type { Metadata, Viewport } from "next";
import { Great_Vibes, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const greatVibes = Great_Vibes({ variable: "--font-great-vibes", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://partners.momar.si"),
  title: "Partner Agreement · MOMAR Exploration Technologies",
  description: "Sign the MOMAR Partner Collaboration Letter of Intent online. No account needed.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0A0F1C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${greatVibes.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
