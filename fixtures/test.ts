import { expect, mergeTests } from '@playwright/test';
import { quoteJourneyTest } from './quote-journey.fixtures';
import { supervaluTest } from './supervalu.fixtures';
import { ctmTest } from './ctm.fixtures';
import { portalTest } from './portal.fixtures';

export { type BrandProjectOptions } from './base.fixtures';

/**
 * Unified Playwright test fixture composing all brand engines cleanly.
 * Spec files always import `{ test, expect }` from `@fixtures/test`.
 */
export const test = mergeTests(quoteJourneyTest, supervaluTest, ctmTest, portalTest);
export { expect };
