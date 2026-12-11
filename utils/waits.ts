import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';

export interface LoaderWaitOptions {
  /** Maximum time to wait for a loader to finish disappearing once visible. */
  timeout?: number;
  /**
   * Brief window (ms) to watch for a loader to appear after triggering an async
   * action. Keep 0 when checking whether a loader is currently active.
   */
  appearTimeout?: number;
}

export interface ApiSyncOptions extends LoaderWaitOptions {
  /** URL regex or substring matching the expected backend call. */
  urlPattern: string | RegExp;
  /** HTTP method filter (defaults to any). */
  method?: string;
  /** Timeout for the backend API response (ms). */
  apiTimeout?: number;
  /** Whether a non-2xx response should throw immediately (defaults to true). */
  assertOk?: boolean;
}

export interface NewTabOptions {
  timeout?: number;
  expectedUrl?: RegExp;
}

export interface ManagedTab {
  page: Page;
  close: () => Promise<void>;
}

export interface LocatorCandidate<K extends string> {
  key: K;
  locator: Locator;
}

/**
 * Waits for any one of the provided candidate locators to become visible using
 * Playwright's native `.or()` union — avoiding orphaned `Promise.race()` timers
 * and false failures when a non-matching branch is absent or detached.
 */
export async function waitForAnyVisible<K extends string>(
  candidates: ReadonlyArray<LocatorCandidate<K>>,
  timeout: number = TIMEOUTS.ui,
): Promise<K> {
  if (candidates.length === 0) {
    throw new Error('waitForAnyVisible requires at least one locator candidate.');
  }

  const combined = candidates
    .map((candidate) => candidate.locator)
    .reduce((acc, next) => acc.or(next));

  await combined.first().waitFor({ state: 'visible', timeout });

  for (const candidate of candidates) {
    if (
      await candidate.locator
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return candidate.key;
    }
  }

  return candidates[0].key;
}

/**
 * Waits for all provided loader locators to finish disappearing.
 * When `appearTimeout > 0`, gives async spinners a brief window to appear first
 * via a single combined `.or()` wait so callers don't race past a just-triggered loader.
 */
export async function waitForLoadersToSettle(
  loaders: ReadonlyArray<Locator>,
  options: LoaderWaitOptions = {},
): Promise<void> {
  const timeout = options.timeout ?? TIMEOUTS.loader;
  const appearTimeout = options.appearTimeout ?? 0;

  if (appearTimeout > 0 && loaders.length > 0) {
    const anyLoader = loaders.reduce((acc, next) => acc.or(next));
    await anyLoader
      .first()
      .waitFor({ state: 'visible', timeout: appearTimeout })
      .catch(() => undefined);
  }

  for (const loader of loaders) {
    const count = await loader.count();
    for (let i = 0; i < count; i++) {
      const instance = loader.nth(i);
      if (await instance.isVisible().catch(() => false)) {
        await instance.waitFor({ state: 'hidden', timeout });
      }
    }
  }
}

/**
 * Arms a Playwright response listener before running `action`, asserts the backend
 * returned HTTP `< 400` (unless `assertOk: false`), and settles any provided loaders.
 */
export async function runWithApiAndLoader(
  page: Page,
  action: () => Promise<void>,
  options: ApiSyncOptions,
  loaders: ReadonlyArray<Locator> = [],
): Promise<Response> {
  const apiTimeout = options.apiTimeout ?? TIMEOUTS.api;
  const assertOk = options.assertOk ?? true;
  const expectedMethod = options.method?.toUpperCase();

  const responsePromise = page.waitForResponse(
    (res) => {
      const url = res.url();
      const urlMatches =
        typeof options.urlPattern === 'string'
          ? url.includes(options.urlPattern)
          : options.urlPattern.test(url);
      const methodMatches = expectedMethod ? res.request().method() === expectedMethod : true;
      return urlMatches && methodMatches;
    },
    { timeout: apiTimeout },
  );

  await action();
  const response = await responsePromise;

  if (assertOk && response.status() >= 400) {
    const bodyPreview = (await response.text().catch(() => '')).slice(0, 500);
    throw new Error(
      `API request failed: ${response.request().method()} ${response.url()} -> HTTP ${response.status()}\n${bodyPreview}`,
    );
  }

  if (loaders.length > 0) {
    await waitForLoadersToSettle(loaders, {
      appearTimeout: options.appearTimeout ?? TIMEOUTS.loaderAppearShort,
      timeout: options.timeout ?? TIMEOUTS.loader,
    });
  }

  return response;
}

/**
 * Triggers an action that opens a browser popup/tab (e.g. GoCardless Open Banking auth),
 * waits for `domcontentloaded`, optionally verifies its URL, and returns a handle that
 * closes the tab and refocuses the parent page.
 */
export async function openNewTab(
  page: Page,
  triggerAction: () => Promise<void>,
  options: NewTabOptions = {},
): Promise<ManagedTab> {
  const timeout = options.timeout ?? TIMEOUTS.paymentUi;
  const context = page.context();
  const newPagePromise = context.waitForEvent('page', { timeout });

  await triggerAction();

  const newTab = await newPagePromise;
  await newTab.waitForLoadState('domcontentloaded', { timeout });
  await newTab.bringToFront().catch(() => undefined);

  if (options.expectedUrl) {
    await expect(newTab).toHaveURL(options.expectedUrl, { timeout });
  }

  return {
    page: newTab,
    close: async () => {
      if (!newTab.isClosed()) {
        await newTab.close();
      }
      if (!page.isClosed()) {
        await page.bringToFront().catch(() => undefined);
      }
    },
  };
}

/**
 * Opens a new tab, executes `callback` against it, and guarantees the tab is closed
 * and focus returns to the parent page even if an assertion throws.
 */
export async function withNewTab<T>(
  page: Page,
  triggerAction: () => Promise<void>,
  callback: (newTab: Page) => Promise<T>,
  options: NewTabOptions = {},
): Promise<T> {
  const tab = await openNewTab(page, triggerAction, options);
  try {
    return await callback(tab.page);
  } finally {
    await tab.close();
  }
}
