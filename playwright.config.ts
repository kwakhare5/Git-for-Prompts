import { createPlaywrightConfig } from './playwright.shared';

/**
 * Local-only E2E harness (dev server on :3100 against local PostgreSQL).
 */
export default createPlaywrightConfig('pnpm exec next dev -p 3100');
