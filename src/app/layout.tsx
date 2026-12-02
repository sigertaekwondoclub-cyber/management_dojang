import type { Metadata, Viewport } from "next";
import { Baloo_2, Inter, Pixelify_Sans } from "next/font/google";
import { FeedbackProvider } from "@/components/ui/FeedbackProvider";
import "./globals.css";

const baloo2 = Baloo_2({
  subsets: ["latin"],
  variable: "--font-baloo2",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const pixelify = Pixelify_Sans({
  subsets: ["latin"],
  variable: "--font-pixelify",
});

export const viewport: Viewport = {
  themeColor: '#22C55E',
};

export const metadata: Metadata = {
  title: 'Siger Taekwondo Club',
  description: 'Sistem Manajemen Klub Taekwondo Siger',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Siger TKD',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body
        className={`${inter.variable} ${baloo2.variable} ${pixelify.variable} font-sans bg-background text-dark antialiased min-h-screen`}
      >
        <FeedbackProvider>{children}</FeedbackProvider>
      </body>
    </html>
  );
}
