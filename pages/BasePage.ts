import { expect, type Locator, type Page, type Response } from '@playwright/test';

export type JourneyStepName = 'Your pet' | 'Quote' | 'Summary' | 'Pay';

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
  /** Predicate or URL regex/substring matching the expected backend call. */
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

/**
 * Base page object providing:
 * - Parameterized dynamic locator factories
 * - Proper loader & progressbar synchronization (no blind 60s stalls or waitForTimeout)
 * - API-synchronized action helpers
 * - React-Select dynamic option selection
 * - Safe multi-tab lifecycle management
 */
export class BasePage {
  readonly page: Page;

  private readonly loaderGif: Locator;
  private readonly loaderDialog: Locator;
  private readonly progressBar: Locator;
  private readonly rejectCookiesButton: Locator;
  private readonly cookieOverlay: Locator;

  constructor(page: Page) {
    this.page = page;
    this.loaderGif = page.getByAltText('LoaderGif');
    this.loaderDialog = page.getByRole('dialog').filter({ has: this.loaderGif });
    this.progressBar = page.getByRole('progressbar');
    this.rejectCookiesButton = page.getByRole('button', { name: 'Reject All' });
    this.cookieOverlay = page.locator('#onetrust-consent-sdk, .onetrust-pc-dark-filter');
  }

  // ---------------------------------------------------------------------------
  // Dynamic locator factories
  // ---------------------------------------------------------------------------

  protected activeStepIndicator(stepName: JourneyStepName): Locator {
    return this.page.locator('button.activeNav').filter({ hasText: stepName });
  }

  protected heading(name: string | RegExp, exact = false): Locator {
    return this.page.getByRole('heading', { name, exact });
  }

  protected button(name: string | RegExp, exact = false): Locator {
    return this.page.getByRole('button', { name, exact });
  }

  protected reactSelectContainer(hiddenInputName: string): Locator {
    return this.page.locator('[class*="-container"]', {
      has: this.page.locator(`input[name="${hiddenInputName}"]`),
    });
  }

  protected reactSelectControl(hiddenInputName: string): Locator {
    return this.reactSelectContainer(hiddenInputName).locator('[class*="-control"]');
  }

  protected reactSelectListbox(): Locator {
    return this.page.getByRole('listbox').first();
  }

  protected reactSelectOption(option: string | RegExp | number): Locator {
    const options = this.page.getByRole('option');
    if (typeof option === 'number') {
      return options.nth(option);
    }
    return options.filter({ hasText: option }).first();
  }

  // ---------------------------------------------------------------------------
  // Navigation & Step Verification
  // ---------------------------------------------------------------------------

  async navigate(path: string): Promise<void> {
    await this.page.goto(path, { waitUntil: 'domcontentloaded' });
    await this.waitForLoadersToSettle();
  }

  async verifyActiveStep(stepName: JourneyStepName, urlPattern?: RegExp): Promise<void> {
    if (urlPattern) {
      await expect(this.page).toHaveURL(urlPattern);
    }
    await expect(this.activeStepIndicator(stepName)).toBeVisible();
  }

  async verifyNoApplicationError(): Promise<void> {
    await expect(this.page.locator('body')).not.toContainText('Unexpected Application Error');
  }

  // ---------------------------------------------------------------------------
  // Loader & API Synchronization (Zero fixed sleeps)
  // ---------------------------------------------------------------------------

  /**
   * Waits for any active blocking loader dialog (`LoaderGif`) or `progressbar`
   * to finish. If `appearTimeout > 0`, briefly watches for a loader triggered by
   * a preceding action without ever hanging when none appears.
   */
  async waitForLoadersToSettle(options: LoaderWaitOptions = {}): Promise<void> {
    const timeout = options.timeout ?? 90000;
    const appearTimeout = options.appearTimeout ?? 0;

    if (appearTimeout > 0) {
      await Promise.race([
        this.loaderDialog.first().waitFor({ state: 'visible', timeout: appearTimeout }),
        this.loaderGif.first().waitFor({ state: 'visible', timeout: appearTimeout }),
        this.progressBar.first().waitFor({ state: 'visible', timeout: appearTimeout }),
      ]).catch(() => undefined);
    }

    const activeLoaders = [this.loaderDialog, this.loaderGif, this.progressBar];
    for (const loader of activeLoaders) {
      const count = await loader.count();
      for (let i = 0; i < count; i++) {
        const instance = loader.nth(i);
        if (await instance.isVisible().catch(() => false)) {
          await expect(instance).toBeHidden({ timeout });
        }
      }
    }
  }

  /**
   * Executes an action while concurrently awaiting the triggered backend API
   * response and waiting for any UI loader overlay to settle.
   */
  async runWithApiAndLoader(
    action: () => Promise<void>,
    sync: ApiSyncOptions,
  ): Promise<Response> {
    const apiTimeout = sync.apiTimeout ?? 90000;
    const assertOk = sync.assertOk ?? true;
    const methodUpper = sync.method?.toUpperCase();

    const responsePromise = this.page.waitForResponse(
      (res) => {
        const url = res.url();
        const urlMatches =
          typeof sync.urlPattern === 'string'
            ? url.toLowerCase().includes(sync.urlPattern.toLowerCase())
            : sync.urlPattern.test(url);
        const methodMatches = !methodUpper || res.request().method().toUpperCase() === methodUpper;
        return urlMatches && methodMatches;
      },
      { timeout: apiTimeout },
    );

    const [, response] = await Promise.all([action(), responsePromise]);

    if (assertOk && !response.ok()) {
      const bodyPreview = await response.text().catch(() => '');
      throw new Error(
        `API ${response.request().method()} ${response.url()} failed with HTTP ${response.status()}: ${bodyPreview.slice(0, 300)}`,
      );
    }

    await this.waitForLoadersToSettle({
      timeout: sync.timeout ?? 60000,
      appearTimeout: sync.appearTimeout ?? 1000,
    });

    return response;
  }

  // ---------------------------------------------------------------------------
  // Dynamic UI Controls
  // ---------------------------------------------------------------------------

  async selectReactSelectOption(
    hiddenInputName: string,
    option: string | RegExp | number = 0,
  ): Promise<string> {
    const control = this.reactSelectControl(hiddenInputName);
    await expect(control).toBeVisible();
    await control.click();

    await expect(this.reactSelectListbox()).toBeVisible();
    const targetOption = this.reactSelectOption(option);
    await expect(targetOption).toBeVisible();

    const selectedText = ((await targetOption.textContent()) ?? '').trim();
    await targetOption.click();

    if (selectedText) {
      await expect(control).toContainText(selectedText);
    }
    return selectedText;
  }

  async dismissCookieConsentIfPresent(): Promise<void> {
    const rejectVisible = await this.rejectCookiesButton.isVisible().catch(() => false);
    if (rejectVisible) {
      await this.rejectCookiesButton.click().catch(() => undefined);
    }

    const overlayCount = await this.cookieOverlay.count();
    if (overlayCount > 0) {
      await this.page.evaluate(() => {
        document.getElementById('onetrust-consent-sdk')?.remove();
        document.querySelector('.onetrust-pc-dark-filter')?.remove();
      });
      await expect(this.cookieOverlay).toHaveCount(0);
    }
  }

  // ---------------------------------------------------------------------------
  // Multi-Tab Lifecycle Handling
  // ---------------------------------------------------------------------------

  /**
   * Registers the browser context's `page` event BEFORE executing `triggerAction`,
   * waits for the newly opened tab to finish DOM load, validates optional URL,
   * and returns a managed tab handle with an explicit `close()` helper.
   */
  async openNewTab(
    triggerAction: () => Promise<void>,
    options: NewTabOptions = {},
  ): Promise<ManagedTab> {
    const timeout = options.timeout ?? 30000;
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
          await newTab.close().catch(() => undefined);
        }
        if (!this.page.isClosed()) {
          await this.page.bringToFront().catch(() => undefined);
        }
      },
    };
  }

  /**
   * Executes `handler` against a newly opened tab and guarantees cleanup back
   * to the parent tab even if an assertion inside the tab fails.
   */
  async withNewTab<T>(
    triggerAction: () => Promise<void>,
    handler: (tab: Page) => Promise<T>,
    options: NewTabOptions = {},
  ): Promise<T> {
    const managed = await this.openNewTab(triggerAction, options);
    try {
      return await handler(managed.page);
    } finally {
      await managed.close();
    }
  }

  // ---------------------------------------------------------------------------
  // Date Utility
  // ---------------------------------------------------------------------------

  getPastDate(yearsAgo: number, monthsAgo = 0, daysAgo = 0): { day: string; month: string; year: string } {
    const date = new Date();
    date.setFullYear(date.getFullYear() - yearsAgo);
    date.setMonth(date.getMonth() - monthsAgo);
    date.setDate(date.getDate() - daysAgo);
    return {
      day: String(date.getDate()).padStart(2, '0'),
      month: String(date.getMonth() + 1).padStart(2, '0'),
      year: String(date.getFullYear()),
    };
  }
}
