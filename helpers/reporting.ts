import * as allure from 'allure-js-commons';
import { ContentType, Severity } from 'allure-js-commons';
import type { Page, TestInfo } from '@playwright/test';

/**
 * Automatically populates Allure Suites, Behaviors (`feature`, `story`),
 * `severity`, and `layer` from Playwright's `testInfo` (`describe` hierarchy,
 * native `{ tag }`, and optional `{ annotation }`), keeping `.spec.ts` files
 * completely free of Allure boilerplate.
 */
export async function applyAutoAllureMetadata(testInfo: TestInfo): Promise<void> {
  // titlePath: [projectName, fileName, ...describeTitles, testTitle]
  const describes = testInfo.titlePath.slice(2, -1);
  const parentSuite = describes[0] ?? 'Test Suite';
  const suite = describes[1] ?? parentSuite;
  const subSuite = describes[2];

  await allure.parentSuite(parentSuite);
  await allure.suite(suite);
  if (subSuite) {
    await allure.subSuite(subSuite);
  }

  await allure.feature(suite);
  await allure.story(testInfo.title);

  const severityAnnotation = testInfo.annotations.find((a) => a.type === 'severity')?.description;
  const severity =
    (severityAnnotation as Severity | undefined) ??
    (testInfo.tags.includes('@smoke') || testInfo.tags.includes('@e2e')
      ? Severity.BLOCKER
      : Severity.NORMAL);
  await allure.severity(severity);

  const layer = testInfo.tags.includes('@e2e')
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
 * and console errors) for Allure + Playwright reports.
 */
export async function attachFailureDiagnostics(
  page: Page,
  testInfo: TestInfo,
  consoleErrors: string[] = [],
): Promise<void> {
  if (testInfo.status === testInfo.expectedStatus) {
    return;
  }

  const openTabs = page.context().pages().map((tab, index) => ({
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
  });
}
