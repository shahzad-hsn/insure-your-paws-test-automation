import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { TIMEOUTS } from '../config/timeouts';
import { CookieBanner } from '../components/CookieBanner';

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
 * Pure engine-agnostic Base Page Object shared across all platforms
 * (Quote Journey SPA, PetQuote ASP.NET MVC, Compare the Market).
 *
 * Subclasses override `getLoaderLocators()` to register platform-specific spinners.
 */
export class BasePage {
  readonly page: Page;
  readonly cookieBanner: CookieBanner;

  private readonly genericProgressBar: Locator;

  constructor(page: Page) {
    this.page = page;
    this.cookieBanner = new CookieBanner(page);
    this.genericProgressBar = page.getByRole('progressbar');
  }

  /** Subclasses override this to declare their platform-specific loading indicators. */
  protected getLoaderLocators(): Locator[] {
    return [this.genericProgressBar];
  }

  /** Convenience helper for accessible heading locators. */
  protected heading(name: string | RegExp, exact = false): Locator {
    return this.page.getByRole('heading', { name, exact });
  }

  /** Convenience helper for accessible button locators. */
  protected button(name: string | RegExp, exact = false): Locator {
    return this.page.getByRole('button', { name, exact });
  }

  // ---------------------------------------------------------------------------
  // Navigation & Cookie Consent
  // ---------------------------------------------------------------------------

  /**
   * Navigates to a relative or absolute URL using `domcontentloaded` and retries once
   * if a transient staging navigation timeout occurs, then waits for loaders to settle.
   */
  async navigate(path: string): Promise<void> {
    try {
      await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    } catch (error) {
      if (error instanceof Error && /Timeout/i.test(error.message)) {
        await this.page.goto(path, { waitUntil: 'domcontentloaded' });
      } else {
        throw error;
      }
    }
    await this.waitForLoadersToSettle();
  }

  /** Explicitly dismisses OneTrust cookie overlays when needed prior to non-click reads. */
  async dismissCookieConsentIfPresent(): Promise<void> {
    await this.cookieBanner.dismissIfPresent();
  }

  // ---------------------------------------------------------------------------
  // Safe Multi-State Waiting & Form Helpers
  // ---------------------------------------------------------------------------

  /**
   * Waits for any one of the provided candidate locators to become visible using
   * Playwright's native `.or()` union — avoiding orphaned `Promise.race()` timers
   * and false failures when a non-matching branch is absent or detached.
   *
   * Candidates are evaluated in order once at least one is visible, so place higher-priority
   * or error-detection states first when two locators could appear simultaneously.
   */
  protected async waitForAnyVisible<K extends string>(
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

    // Fallback if a transient DOM re-render briefly hid the matched element
    return candidates[0].key;
  }

  /**
   * Fills a text input only when it is visible and currently empty.
   * Used on pages that may already be pre-populated (e.g. CTM aggregator handoff to Step 3).
   */
  protected async fillIfEmpty(locator: Locator, value: string): Promise<void> {
    if (!(await locator.isVisible().catch(() => false))) {
      return;
    }
    const existing = ((await locator.inputValue().catch(() => '')) ?? '').trim();
    if (!existing) {
      await locator.fill(value);
    }
  }

  // ---------------------------------------------------------------------------
  // Loader & API Synchronization (Zero fixed sleeps)
  // ---------------------------------------------------------------------------

  /**
   * Waits for all registered platform loaders/spinners to disappear.
   * When `appearTimeout > 0`, first gives async spinners a brief window to appear
   * via a single combined `.or()` wait so callers don't race past a just-triggered loader.
   */
  async waitForLoadersToSettle(options: LoaderWaitOptions = {}): Promise<void> {
    const timeout = options.timeout ?? TIMEOUTS.loader;
    const appearTimeout = options.appearTimeout ?? 0;
    const loaders = this.getLoaderLocators();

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
   * Arms a response listener before running `action`, asserts the backend returned `< 400`
   * (unless `assertOk: false`), and waits for any triggered loading spinners to settle.
   */
  async runWithApiAndLoader(
    action: () => Promise<void>,
    options: ApiSyncOptions,
  ): Promise<Response> {
    const apiTimeout = options.apiTimeout ?? TIMEOUTS.api;
    const assertOk = options.assertOk ?? true;
    const expectedMethod = options.method?.toUpperCase();

    const responsePromise = this.page.waitForResponse(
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

    await this.waitForLoadersToSettle({
      appearTimeout: options.appearTimeout ?? TIMEOUTS.loaderAppearShort,
      timeout: options.timeout ?? TIMEOUTS.loader,
    });

    return response;
  }

  // ---------------------------------------------------------------------------
  // Multi-Tab Lifecycle Handling
  // ---------------------------------------------------------------------------

  /**
   * Triggers an action that opens a browser popup/tab (e.g. GoCardless sandbox bank auth),
   * waits for `domcontentloaded`, optionally verifies its URL, and returns a handle that
   * closes the tab and refocuses the parent page.
   */
  async openNewTab(
    triggerAction: () => Promise<void>,
    options: NewTabOptions = {},
  ): Promise<ManagedTab> {
    const timeout = options.timeout ?? TIMEOUTS.paymentUi;
    const context = this.page.context();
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
        if (!this.page.isClosed()) {
          await this.page.bringToFront().catch(() => undefined);
        }
      },
    };
  }

  /**
   * Opens a new tab, executes `callback` against it, and guarantees the tab is closed
   * and focus returns to the parent tab even if an assertion throws.
   */
  async withNewTab<T>(
    triggerAction: () => Promise<void>,
    callback: (newTab: Page) => Promise<T>,
    options: NewTabOptions = {},
  ): Promise<T> {
    const tab = await this.openNewTab(triggerAction, options);
    try {
      return await callback(tab.page);
    } finally {
      await tab.close();
    }
  }

  // ---------------------------------------------------------------------------
  // Date Utilities
  // ---------------------------------------------------------------------------

  /** Returns a zero-padded `{ day, month, year }` object `yearsAgo` years before today. */
  getPastDate(yearsAgo: number): { day: string; month: string; year: string } {
    const date = new Date();
    date.setFullYear(date.getFullYear() - yearsAgo);
    return {
      day: String(date.getDate()).padStart(2, '0'),
      month: String(date.getMonth() + 1).padStart(2, '0'),
      year: String(date.getFullYear()),
    };
  }

  /** Returns a `DD/MM/YYYY` date string `daysAhead` days in the future. */
  getFutureDateFormatted(daysAhead: number): string {
    const date = new Date();
    date.setDate(date.getDate() + daysAhead);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}/${date.getFullYear()}`;
  }
}
