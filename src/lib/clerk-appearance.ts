import { dark } from "@clerk/themes";

/**
 * Single source of truth for Clerk component appearance.
 * Aligned with Git for Prompts design tokens (#0a0a0a, #141414, #1e1e1e, #f4f4f5).
 *
 * Sizing utilities carry `!` because Clerk's unlayered internal stylesheet
 * outranks Tailwind's layered utilities; without it Clerk forces 13px text.
 */
export const clerkAppearance = {
  baseTheme: dark,
  variables: {
    fontFamily: "var(--font-plus-jakarta), system-ui, sans-serif",
    fontSize: "0.875rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    card: "bg-bg-card border border-zinc-800/90 shadow-sm rounded-xl p-6 font-sans text-zinc-100 w-full",
    headerTitle: "text-zinc-100 font-semibold tracking-tight !text-lg font-sans",
    headerSubtitle: "text-zinc-400 !text-sm font-sans",
    formButtonPrimary:
      "bg-zinc-100 text-zinc-900 hover:bg-white font-medium transition-colors !text-sm py-2 px-4 rounded-md font-sans !h-11 min-h-11 cursor-pointer",
    formFieldInput:
      "bg-bg-panel border border-zinc-800 text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 rounded-md !text-base font-sans !h-11 min-h-11 px-3",
    formFieldLabel: "text-zinc-100 !text-sm font-medium font-sans",
    footerActionLink: "text-zinc-100 hover:underline font-medium transition-colors font-sans !text-sm",
    identityPreviewText: "text-zinc-100 !text-sm font-sans",
    identityPreviewEditButton: "text-zinc-400 hover:text-zinc-100 !text-sm font-sans",
    dividerLine: "bg-zinc-800",
    dividerText: "text-zinc-500 !text-xs font-sans uppercase font-medium tracking-wider",
    socialButtonsBlockButton:
      "border border-zinc-800 bg-bg-page text-zinc-100 hover:bg-bg-panel transition-colors rounded-md !text-sm font-medium font-sans !h-11 min-h-11 px-4 cursor-pointer",
    socialButtonsBlockButtonText: "text-zinc-100 font-medium !text-sm font-sans",
    alternativeMethodsBlockButton:
      "border border-zinc-800 bg-bg-page text-zinc-100 hover:bg-bg-panel rounded-md !text-sm font-sans !h-11 min-h-11 cursor-pointer",
  },
} as const;
