import type { Locator, Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { BasePage } from '@pages/BasePage';

const CTM_BASE_LOCATORS = {
  acceptCookiesButton: '#cmgr-accept-all-cookies',
} as const;

/**
 * Shared base page for Compare the Market (CTM) UAT aggregator pages.
 * Centralizes CTM cookie banner dismissal and fail-fast Cloudflare WAF detection.
 */
export abstract class CtmBasePage extends BasePage {
  private readonly ctmAcceptCookiesButton: Locator;
  private readonly wafBlockedHeading: Locator;
  private readonly quotesProgressDialog: Locator;
  private readonly quotesProgressBar: Locator;

  constructor(page: Page) {
    super(page);
    this.ctmAcceptCookiesButton = page.locator(CTM_BASE_LOCATORS.acceptCookiesButton);
    this.wafBlockedHeading = this.heading(/Sorry, you have been blocked/i);
    this.quotesProgressDialog = page.getByRole('dialog', { name: /Getting your quotes now/i });
    this.quotesProgressBar = page.getByRole('progressbar', { name: /Getting your quotes now/i });
  }

  protected override getLoaderLocators(): Locator[] {
    return [...super.getLoaderLocators(), this.quotesProgressDialog, this.quotesProgressBar];
  }

  /** Dismisses Compare the Market's cookie consent banner if shown within `TIMEOUTS.shortUi`. */
  async dismissCtmCookieBanner(): Promise<void> {
    const visible = await this.ctmAcceptCookiesButton
      .waitFor({ state: 'visible', timeout: TIMEOUTS.shortUi })
      .then(() => true)
      .catch(() => false);
    if (visible) {
      await this.ctmAcceptCookiesButton.click();
    }
  }

  /**
   * Checks immediately whether Compare the Market's Cloudflare WAF blocked the request
   * and throws a clear actionable error rather than letting downstream assertions time out.
   */
  async assertNotBlockedByWaf(stage: string): Promise<void> {
    if (await this.wafBlockedHeading.isVisible().catch(() => false)) {
      throw new Error(
        `CTM UAT Cloudflare WAF blocked the request during "${stage}" ("Sorry, you have been blocked"). ` +
          'Configure a sanctioned CTM QA automation allowlist header or run against a whitelisted endpoint.',
      );
    }
  }
}
