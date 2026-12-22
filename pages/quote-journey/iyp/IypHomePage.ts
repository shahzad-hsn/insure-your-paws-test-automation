import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { IHomePage } from '../contracts';
import { QuoteJourneyBasePage, type QuoteJourneyBaseSelectors } from '../QuoteJourneyBasePage';

export const IYP_BASE_SELECTORS: QuoteJourneyBaseSelectors = {
  activeStep: 'button.activeNav, .activeNav',
  reactSelectContainer: '[class*="-container"]',
  reactSelectControl: '[class*="-control"]',
};

const IYP_HOME_LOCATORS = {
  startQuoteCta: '[data-id="get_quote1_lnk"]',
  fallbackQuoteCta: 'a[href*="/journey"]',
  loginLink: 'a[data-id="log_in_lnk"]',
} as const;

/** Insure Your Paws UK (`staging.insureyourpaws.co.uk`) marketing homepage. */
export class IypHomePage extends QuoteJourneyBasePage implements IHomePage {
  private readonly startQuoteCta: Locator;
  private readonly fallbackQuoteCta: Locator;
  private readonly loginLink: Locator;
  private readonly petDetailsHeading: Locator;
  private readonly errorAlert: Locator;

  constructor(page: Page) {
    super(page, IYP_BASE_SELECTORS);
    this.startQuoteCta = page
      .locator(IYP_HOME_LOCATORS.startQuoteCta)
      .filter({ visible: true })
      .first();
    this.fallbackQuoteCta = page
      .locator(IYP_HOME_LOCATORS.fallbackQuoteCta)
      .filter({ visible: true })
      .first();
    this.loginLink = page.locator(IYP_HOME_LOCATORS.loginLink).filter({ visible: true }).first();
    this.petDetailsHeading = this.heading('Tell us about your pet');
    this.errorAlert = page.getByRole('alert').filter({ hasText: /Something went wrong/i });
  }

  async goto(entryPath = '/'): Promise<void> {
    await this.navigate(entryPath);
    await this.dismissCookieConsentIfPresent();
  }

  /** Clicks "Get a quote", waits for `/journey`, and fails fast on backend error banners. */
  async clickStartQuote(): Promise<void> {
    const cta = (await this.startQuoteCta.isVisible().catch(() => false))
      ? this.startQuoteCta
      : this.fallbackQuoteCta;

    await expect(cta).toBeVisible();
    await cta.click({ timeout: TIMEOUTS.navigation });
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
        `IYP quote journey failed to load on ${this.page.url()} ("Something went wrong."). Check backend connectivity.`,
      );
    }
  }

  /** Clicks the header "Log in" link (`a[data-id="log_in_lnk"]`) to open the Customer Portal login page. */
  async clickLogin(): Promise<void> {
    await expect(this.loginLink).toBeVisible();
    await this.loginLink.click({ timeout: TIMEOUTS.navigation });
    await expect(this.page).toHaveURL(/\/YourPolicy\/?$/i, { timeout: TIMEOUTS.navigation });
  }
}
