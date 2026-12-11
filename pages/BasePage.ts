import type { Locator, Page, Response } from '@playwright/test';
import { CookieBanner } from '@components/CookieBanner';
import {
  runWithApiAndLoader,
  waitForAnyVisible,
  waitForLoadersToSettle,
  type ApiSyncOptions,
  type LoaderWaitOptions,
  type LocatorCandidate,
} from '@utils/waits';

export type { ApiSyncOptions, LoaderWaitOptions, LocatorCandidate };

/**
 * Pure engine-agnostic Base Page Object shared across all platforms
 * (IYP UK, Pet Direct IE, SuperValu MVC, Compare the Market).
 *
 * Subclasses override `getLoaderLocators()` to register platform-specific spinners.
 * Components (e.g. GoCardless Drop-in) compose `utils/waits.ts` directly instead of extending `BasePage`.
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

  /** Waits for any candidate locator to become visible using `utils/waits.ts`. */
  protected async waitForAnyVisible<K extends string>(
    candidates: ReadonlyArray<LocatorCandidate<K>>,
    timeout?: number,
  ): Promise<K> {
    return await waitForAnyVisible(candidates, timeout);
  }

  /** Waits for all registered platform loaders/spinners to disappear. */
  async waitForLoadersToSettle(options: LoaderWaitOptions = {}): Promise<void> {
    await waitForLoadersToSettle(this.getLoaderLocators(), options);
  }

  /** Runs `action` while asserting the matching backend API response `< 400` and settling loaders. */
  async runWithApiAndLoader(
    action: () => Promise<void>,
    options: ApiSyncOptions,
  ): Promise<Response> {
    return await runWithApiAndLoader(this.page, action, options, this.getLoaderLocators());
  }
}
