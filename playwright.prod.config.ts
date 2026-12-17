import { createPlaywrightConfig } from './playwright.shared';

/**
 * Production-build E2E harness.
 *
 * REQUIRES `pnpm build` FIRST: this config runs `next start -p 3100` and has no
 * compiler behind it.
 */
export default createPlaywrightConfig('pnpm exec next start -p 3100');
