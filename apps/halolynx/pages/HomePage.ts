import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';

/**
 * HaloLynx marketing homepage (shared by staging.insureyourpaws.co.uk and stg.petinsurance.ie).
 */
export class HaloLynxHomePage extends BasePage {
  private readonly headerGetQuoteLink: Locator;
  private readonly primaryQuoteCta: Locator;
  private readonly petDetailsHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.headerGetQuoteLink = page.getByTestId('get_quote1_lnk');
    // Matches both relative /journey links (IYP) and cross-host halolynx.com/journey links (Pet Direct IE)
    this.primaryQuoteCta = page
      .locator('a[href*="/journey"]')
      .filter({ visible: true })
      .first();
    this.petDetailsHeading = this.heading('Tell us about your pet');
  }

  async goto(entryPath = '/'): Promise<void> {
    await this.navigate(entryPath);
    await this.dismissCookieConsentIfPresent();
  }

  async clickStartQuote(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    const cta = (await this.headerGetQuoteLink.isVisible().catch(() => false))
      ? this.headerGetQuoteLink
      : this.primaryQuoteCta;

    await expect(cta).toBeVisible();
    await cta.click();
    await expect(this.page).toHaveURL(/\/journey(?:\?|$|\/)/, { timeout: 30000 });
    await this.dismissCookieConsentIfPresent();
    await this.waitForLoadersToSettle({ appearTimeout: 1500 });

    const errorAlert = this.page.getByRole('alert').filter({ hasText: /Something went wrong/i });
    const outcome = await Promise.race([
      this.petDetailsHeading
        .waitFor({ state: 'visible', timeout: 45000 })
        .then(() => 'loaded' as const),
      errorAlert
        .waitFor({ state: 'visible', timeout: 45000 })
        .then(() => 'error' as const),
    ]);

    if (outcome === 'error') {
      throw new Error(
        `HaloLynx journey failed to load on ${this.page.url()} ("Something went wrong."). Check VPN / backend API connectivity.`,
      );
    }
  }
}
