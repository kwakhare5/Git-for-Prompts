import { dark } from "@clerk/themes";

export const clerkAppearance = {
  baseTheme: dark,
  variables: {
    fontFamily: "var(--font-plus-jakarta), system-ui, sans-serif",
    fontSize: "0.875rem",
    colorPrimary: "#284370",
    colorBackground: "#111216",
    colorInputBackground: "#18181b",
    colorInputText: "#f4f4f5",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    card: "bg-bg-card border border-white/10 shadow-none rounded-xl p-6 font-sans text-zinc-100 w-full",
    headerTitle: "text-zinc-100 font-semibold tracking-tight !text-lg font-sans",
    headerSubtitle: "text-zinc-400 !text-sm font-sans",
    formButtonPrimary:
      "bg-primary text-primary-foreground hover:bg-[#325287] font-semibold transition-colors !text-sm py-2 px-4 rounded-lg font-sans !h-11 min-h-11 cursor-pointer",
    formFieldInput:
      "bg-bg-panel border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:border-blue-400/50 rounded-lg !text-base font-sans !h-11 min-h-11 px-3",
    formFieldLabel: "text-zinc-200 !text-sm font-medium font-sans",
    footerActionLink: "text-blue-300 hover:text-blue-200 hover:underline font-medium transition-colors font-sans !text-sm",
    identityPreviewText: "text-zinc-100 !text-sm font-sans",
    identityPreviewEditButton: "text-zinc-400 hover:text-zinc-100 !text-sm font-sans",
    dividerLine: "bg-white/10",
    dividerText: "text-zinc-400 !text-xs font-sans",
    socialButtonsBlockButton:
      "border border-white/10 bg-bg-panel text-zinc-100 hover:border-white/20 hover:bg-zinc-800/80 transition-colors rounded-lg !text-sm font-medium font-sans !h-11 min-h-11 px-4 cursor-pointer",
    socialButtonsBlockButtonText: "text-zinc-100 font-medium !text-sm font-sans",
    alternativeMethodsBlockButton:
      "border border-white/10 bg-bg-panel text-zinc-100 hover:border-white/20 rounded-lg !text-sm font-sans !h-11 min-h-11 cursor-pointer",
  },
} as const;
