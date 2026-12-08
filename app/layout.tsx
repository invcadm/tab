import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Tab · Split the bill, settle in any token",
    template: "%s · Tab",
  },
  description:
    "Split any bill and settle in whatever token you hold. The organizer gets USDC; everyone else pays with the exact fiat value and a plain-English safety check.",
  applicationName: "Tab",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  ),
  openGraph: {
    title: "Tab · Split the bill, settle in any token",
    description:
      "One link. Everyone pays their share from the wallet they already have. The organizer gets USDC on Solana.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tab · Split the bill, settle in any token",
    description:
      "One link. Everyone pays their share from the wallet they already have. The organizer gets USDC on Solana.",
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
