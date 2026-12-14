import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Instrument_Serif, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Navbar } from "@/components/website/Navbar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { isClerkConfigured } from "@/lib/auth";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { PROJECT_DESCRIPTION, PROJECT_TITLE, PROJECT_URL } from "@/lib/project-info";
import { cn } from "cn";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
  preload: true,
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
  preload: true,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  preload: true,
});

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(PROJECT_URL),
  title: {
    default: PROJECT_TITLE,
    template: "%s · Git for Prompts",
  },
  description: PROJECT_DESCRIPTION,
  keywords: [
    "Git for Prompts",
    "Prompt Engineering",
    "Prompt Version Control",
    "Prompt Evaluation",
    "Regression Bisecting",
    "LLM Evals",
  ],
  authors: [{ name: "Karan Wakhare" }],
  creator: "Karan Wakhare",
  publisher: "Git for Prompts",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: ["/icon.svg"],
    apple: [{ url: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: PROJECT_URL,
    siteName: "Git for Prompts",
    title: PROJECT_TITLE,
    description: PROJECT_DESCRIPTION,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: PROJECT_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PROJECT_TITLE,
    description: PROJECT_DESCRIPTION,
    images: ["/opengraph-image"],
    creator: "@kwakhare5",
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const clerkConfigured = isClerkConfigured();

  const app = (
    <html
      lang="en"
      className={cn(
        "dark",
        instrumentSerif.variable,
        plusJakartaSans.variable,
        jetbrainsMono.variable,
      )}
    >
      <body className="min-h-screen bg-bg-page text-zinc-100 font-sans selection:bg-zinc-100/20 selection:text-zinc-100">
        <TooltipProvider>
          <Navbar clerkConfigured={clerkConfigured} />
          {children}
          <Analytics />
          <SpeedInsights />
        </TooltipProvider>
      </body>
    </html>
  );

  return clerkConfigured ? (
    <ClerkProvider appearance={clerkAppearance}>{app}</ClerkProvider>
  ) : (
    app
  );
}
