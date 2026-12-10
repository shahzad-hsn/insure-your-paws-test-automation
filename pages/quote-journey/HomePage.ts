import { expect, type Locator, type Page } from '@playwright/test';
import type { BrandKey } from '../../config/brands';
import { TIMEOUTS } from '../../config/timeouts';
import { QuoteJourneyBasePage } from './QuoteJourneyBasePage';

const HOME_LOCATORS = {
  startQuoteCta: {
    iyp: '[data-id="get_quote1_lnk"]',
    'pet-direct': 'a[href*="/journey"]',
  },
  fallbackQuoteCta: 'a[href*="/journey"]',
} as const;

/**
 * Brand marketing homepage shared by `staging.insureyourpaws.co.uk` (UK)
 * and `stg.petinsurance.ie` (Ireland).
 */
export class HomePage extends QuoteJourneyBasePage {
  private readonly startQuoteCta: Locator;
  private readonly fallbackQuoteCta: Locator;
  private readonly petDetailsHeading: Locator;
  private readonly errorAlert: Locator;

  constructor(page: Page, brandKey: BrandKey = 'iyp-direct') {
    super(page, brandKey);
    this.startQuoteCta = this.byBrand(HOME_LOCATORS.startQuoteCta)
      .filter({ visible: true })
      .first();
    this.fallbackQuoteCta = this.byBrand(HOME_LOCATORS.fallbackQuoteCta)
      .filter({ visible: true })
      .first();
    this.petDetailsHeading = this.heading('Tell us about your pet');
    this.errorAlert = page.getByRole('alert').filter({ hasText: /Something went wrong/i });
  }

  /** Navigates to the brand homepage and dismisses any initial OneTrust cookie banner. */
  async goto(entryPath = '/'): Promise<void> {
    await this.navigate(entryPath);
    await this.dismissCookieConsentIfPresent();
  }

  /**
   * Clicks the primary "Get a quote" CTA, waits for navigation into `/journey`,
   * and fails fast if the backend returns an error banner (e.g. missing VPN on Ireland staging).
   */
  async clickStartQuote(): Promise<void> {
    const cta = (await this.startQuoteCta.isVisible().catch(() => false))
      ? this.startQuoteCta
      : this.fallbackQuoteCta;

    await expect(cta).toBeVisible();
    await cta.click();
    await expect(this.page).toHaveURL(/\/journey(?:\?|$|\/)/, { timeout: TIMEOUTS.paymentUi });
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });

    const outcome = await this.waitForAnyVisible(
      [
        { key: 'error', locator: this.errorAlert },
        { key: 'loaded', locator: this.petDetailsHeading },
      ],
      TIMEOUTS.dropinAppear,
    );

    if (outcome === 'error') {
      throw new Error(
        `Quote journey failed to load on ${this.page.url()} ("Something went wrong."). Check VPN / backend API connectivity.`,
      );
    }
  }
}
