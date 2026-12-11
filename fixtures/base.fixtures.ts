import { test as base, type ConsoleMessage, type Request, type Response } from '@playwright/test';
import { getBrandConfig, type BrandConfig, type BrandKey } from '@config/brands';
import { CookieBanner } from '@components';
import { applyAutoAllureMetadata, attachFailureDiagnostics } from '@utils/reporting';
import { createTestRunTag } from '@utils/testDataFactory';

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
      const failedRequests: string[] = [];
      const onConsole = (msg: ConsoleMessage) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      };
      const onResponse = (res: Response) => {
        if (res.status() >= 400 && failedRequests.length < 25) {
          failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
        }
      };
      const onRequestFailed = (req: Request) => {
        if (failedRequests.length < 25) {
          failedRequests.push(
            `FAILED ${req.method()} ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`,
          );
        }
      };
      page.on('console', onConsole);
      page.on('response', onResponse);
      page.on('requestfailed', onRequestFailed);

      await use();

      page.off('console', onConsole);
      page.off('response', onResponse);
      page.off('requestfailed', onRequestFailed);
      await attachFailureDiagnostics(page, testInfo, consoleErrors, failedRequests);
    },
    { auto: true },
  ],
});
