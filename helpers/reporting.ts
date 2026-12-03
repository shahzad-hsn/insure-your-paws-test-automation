import * as allure from 'allure-js-commons';
import { ContentType, Severity } from 'allure-js-commons';
import type { Page, TestInfo } from '@playwright/test';

export interface AllureTestMetadata {
  epic: string;
  feature: string;
  story: string;
  severity: Severity | `${Severity}`;
  parentSuite?: string;
  suite?: string;
  subSuite?: string;
  owner?: string;
  layer?: 'e2e' | 'integration' | 'functional' | 'ui';
  tags?: string[];
  tmsId?: string;
  issueId?: string;
  description?: string;
  parameters?: Record<string, string | number | boolean>;
}

/**
 * Applies structured Allure hierarchy, classification, and parameter metadata
 * in one place so specs stay clean and reports organize consistently.
 */
export async function applyAllureMetadata(meta: AllureTestMetadata): Promise<void> {
  await allure.epic(meta.epic);
  await allure.feature(meta.feature);
  await allure.story(meta.story);
  await allure.severity(meta.severity);

  if (meta.parentSuite) await allure.parentSuite(meta.parentSuite);
  if (meta.suite) await allure.suite(meta.suite);
  if (meta.subSuite) await allure.subSuite(meta.subSuite);
  if (meta.owner) await allure.owner(meta.owner);
  if (meta.layer) await allure.layer(meta.layer);
  if (meta.tags?.length) await allure.tags(...meta.tags);
  if (meta.tmsId) await allure.tms(meta.tmsId);
  if (meta.issueId) await allure.issue(meta.issueId);
  if (meta.description) await allure.description(meta.description);

  if (meta.parameters) {
    for (const [name, value] of Object.entries(meta.parameters)) {
      await allure.parameter(name, String(value));
    }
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
 * and a full-page screenshot if the page is still open) for Allure + Playwright reports.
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
