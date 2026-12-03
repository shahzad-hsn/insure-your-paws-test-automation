import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class HomePage extends BasePage {
  private readonly primaryQuoteCta: Locator;
  private readonly headerGetQuoteLink: Locator;
  private readonly petDetailsHeading: Locator;

  constructor(page: Page) {
    super(page);
    // Desktop header CTA & primary hero/section CTAs all navigate to /journey.
    // Pick whichever quote CTA is visible for the active viewport rather than
    // binding to a mobile-only element.
    this.headerGetQuoteLink = page.getByTestId('get_quote1_lnk');
    this.primaryQuoteCta = page
      .locator('a[href="/journey"]')
      .filter({ visible: true })
      .first();
    this.petDetailsHeading = this.heading('Tell us about your pet');
  }

  async goto(): Promise<void> {
    await this.navigate('/');
    await this.dismissCookieConsentIfPresent();
  }

  async clickStartQuote(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    const cta = (await this.headerGetQuoteLink.isVisible().catch(() => false))
      ? this.headerGetQuoteLink
      : this.primaryQuoteCta;

    await expect(cta).toBeVisible();
    await cta.click();
    await expect(this.page).toHaveURL(/\/journey(?:\?|$|\/)/);
    await this.waitForLoadersToSettle({ appearTimeout: 1500 });
    await expect(this.petDetailsHeading).toBeVisible({ timeout: 45000 });
  }
}
