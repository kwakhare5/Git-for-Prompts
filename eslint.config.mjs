import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".vercel/**",
    ".agents/**",
    ".qoder/**",
    "launch-video/**",
    "coverage/**",
    "out/**",
    "build/**",
    "packages/*/dist/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
