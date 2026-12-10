import { test as base } from '@playwright/test';
import { getBrandConfig, type BrandConfig, type BrandKey } from '../config/brands';
import { CookieBanner } from '../components';
import { applyAutoAllureMetadata, attachFailureDiagnostics } from '../utils/reporting';
import { createTestRunTag } from '../utils/testDataFactory';

export type BrandProjectOptions = {
  brandKey: BrandKey;
};

export type BaseTestFixtures = BrandProjectOptions & {
  brand: BrandConfig;
  testRunTag: string;
  _diagnosticsHook: void;
};

/**
 * Shared foundation fixture providing active `brand` config, per-test `testRunTag`
 * for data isolation, automatic Allure Jira/brand metadata, automatic OneTrust cookie
 * dismissal, and failure diagnostics.
 */
export const baseTest = base.extend<BaseTestFixtures>({
  brandKey: ['iyp-direct', { option: true }],

  brand: async ({ brandKey }, use) => {
    await use(getBrandConfig(brandKey));
  },

  testRunTag: async ({}, use) => {
    await use(createTestRunTag());
  },

  _diagnosticsHook: [
    async ({ page, brand }, use, testInfo) => {
      await applyAutoAllureMetadata(testInfo, brand);

      const cookieBanner = new CookieBanner(page);
      await cookieBanner.registerAutoDismissHandler();

      const consoleErrors: string[] = [];
      const onConsole = (msg: { type: () => string; text: () => string }) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      };
      page.on('console', onConsole);

      await use();

      page.off('console', onConsole);
      await attachFailureDiagnostics(page, testInfo, consoleErrors);
    },
    { auto: true },
  ],
});
