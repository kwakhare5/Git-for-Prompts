import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Instrument_Serif, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Navbar } from "@/components/website/Navbar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { clerkAppearance } from "@/lib/clerk-appearance";
import { cn } from "@/lib/utils";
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
  metadataBase: new URL("https://gitforprompts.vercel.app"),
  title: {
    default: "Git for Prompts · Prompt Version Control & Honest Evals",
    template: "%s · Git for Prompts",
  },
  description: "Version AI prompts, run repeat evaluations, verify AI judge agreement, and bisect regressions across CLI and web.",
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
  alternates: {
    canonical: "https://gitforprompts.vercel.app",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://gitforprompts.vercel.app",
    siteName: "Git for Prompts",
    title: "Git for Prompts · Prompt Version Control & Honest Evals",
    description: "Version AI prompts, run repeat evaluations, verify AI judge agreement, and bisect regressions across CLI and web.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Git for Prompts · Prompt Version Control & Honest Evals",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Git for Prompts · Prompt Version Control & Honest Evals",
    description: "Version AI prompts, run repeat evaluations, verify AI judge agreement, and bisect regressions across CLI and web.",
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
          <Navbar />
          {children}
          <Toaster position="bottom-right" />
          <Analytics />
          <SpeedInsights />
        </TooltipProvider>
      </body>
    </html>
  );

  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <ClerkProvider appearance={clerkAppearance}>{app}</ClerkProvider>
  ) : (
    app
  );
}
