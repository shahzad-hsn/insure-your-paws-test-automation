import * as allure from 'allure-js-commons';
import { ContentType, Severity } from 'allure-js-commons';
import type { Page, TestInfo } from '@playwright/test';
import type { BrandConfig } from '@config/brands';

/**
 * Automatically populates Allure Suites, Behaviors (`epic`, `feature`, `story`),
 * `severity`, `layer`, and Jira story label from Playwright's `testInfo` +
 * active `BrandConfig`, keeping `.spec.ts` files 100% free of Allure imports.
 */
export async function applyAutoAllureMetadata(
  testInfo: TestInfo,
  brand?: BrandConfig,
): Promise<void> {
  // titlePath: [projectName, fileName, ...describeTitles, testTitle]
  const describes = testInfo.titlePath.slice(2, -1);
  const parentSuite = brand
    ? `${brand.jiraStory} — ${brand.displayName}`
    : (describes[0] ?? 'Test Suite');
  const suite = describes[0] ?? parentSuite;
  const subSuite = describes[1];

  await allure.parentSuite(parentSuite);
  await allure.suite(suite);
  if (subSuite) {
    await allure.subSuite(subSuite);
  }

  await allure.feature(suite);
  await allure.story(testInfo.title);

  if (brand) {
    await allure.label('brand', brand.key);
    await allure.label('currency', brand.currency);
    await allure.tms(brand.jiraStory, brand.jiraStory);
  }

  const severityAnnotation = testInfo.annotations.find((a) => a.type === 'severity')?.description;
  const severity =
    (severityAnnotation as Severity | undefined) ??
    (testInfo.tags.includes('@smoke') ? Severity.BLOCKER : Severity.CRITICAL);
  await allure.severity(severity);

  const layer =
    testInfo.tags.includes('@smoke') || testInfo.tags.includes('@regression')
      ? 'e2e'
      : testInfo.tags.includes('@integration')
        ? 'integration'
        : 'functional';
  await allure.layer(layer);
}

/** Logs key/value test parameters to Allure from flow helpers or page objects. */
export async function recordParameters(
  params: Record<string, string | number | boolean>,
): Promise<void> {
  for (const [name, value] of Object.entries(params)) {
    await allure.parameter(name, String(value));
  }
}

/** Business-level Allure step wrapper. */
export async function step<T>(name: string, body: () => Promise<T> | T): Promise<T> {
  return await allure.step(name, body);
}

/** Attaches structured JSON payload/state to the current Allure test or step. */
export async function attachJson(name: string, payload: unknown): Promise<void> {
  await allure.attachment(name, JSON.stringify(payload, null, 2), ContentType.JSON);
}

/** Attaches plain text diagnostics to the current Allure test or step. */
export async function attachText(name: string, text: string): Promise<void> {
  await allure.attachment(name, text, ContentType.TEXT);
}

/**
 * Captures contextual failure diagnostics (active page URL, all open tab URLs,
 * console errors, and failed/4xx/5xx HTTP requests) for Allure + Playwright reports.
 */
export async function attachFailureDiagnostics(
  page: Page,
  testInfo: TestInfo,
  consoleErrors: string[] = [],
  failedRequests: string[] = [],
): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) {
    return;
  }

  const openTabs = page
    .context()
    .pages()
    .map((tab, index) => ({
      index,
      url: tab.url(),
      closed: tab.isClosed(),
    }));

  await attachJson('Failure Context', {
    title: testInfo.title,
    status: testInfo.status,
    activeUrl: page.isClosed() ? '(closed)' : page.url(),
    openTabs,
    consoleErrors,
    failedRequests,
  });
}
