import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { IHomePage } from '../contracts';
import { QuoteJourneyBasePage, type QuoteJourneyBaseSelectors } from '../QuoteJourneyBasePage';

export const PET_DIRECT_BASE_SELECTORS: QuoteJourneyBaseSelectors = {
  activeStep: 'li[aria-current="step"], .journey-step-link.is-active',
  reactSelectContainer: '[class*="react-select"], [class*="-container"]',
  reactSelectControl: '[class*="__control"], [class*="-control"]',
};

const PET_DIRECT_HOME_LOCATORS = {
  startQuoteCta: 'a[href*="/journey"]',
} as const;

/** Pet Direct Ireland (`stg.petinsurance.ie` -> `petie.ppr.halolynx.com`) marketing homepage. */
export class PetDirectHomePage extends QuoteJourneyBasePage implements IHomePage {
  private readonly startQuoteCta: Locator;
  private readonly petDetailsHeading: Locator;
  private readonly errorAlert: Locator;

  constructor(page: Page) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.startQuoteCta = page
      .locator(PET_DIRECT_HOME_LOCATORS.startQuoteCta)
      .filter({ visible: true })
      .first();
    this.petDetailsHeading = this.heading('Tell us about your pet');
    this.errorAlert = page.getByRole('alert').filter({ hasText: /Something went wrong/i });
  }

  async goto(entryPath = '/'): Promise<void> {
    await this.navigate(entryPath);
    await this.dismissCookieConsentIfPresent();
  }

  /**
   * Clicks "Get a quote", waits for `/journey`, and fails fast if VPN/backend returns an error.
   * Reloads `/journey` once if the initial cross-origin handoff stalls before rendering either
   * Step 1 or an error alert (safe because no form data or quote exists yet).
   */
  async clickStartQuote(): Promise<void> {
    await expect(this.startQuoteCta).toBeVisible();
    await this.startQuoteCta.click({ timeout: TIMEOUTS.navigation });
    await expect(this.page).toHaveURL(/\/journey(?:\?|$|\/)/, { timeout: TIMEOUTS.paymentUi });

    let outcome: 'error' | 'loaded' | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });

      try {
        outcome = await this.waitForAnyVisible<'error' | 'loaded'>(
          [
            { key: 'error', locator: this.errorAlert },
            { key: 'loaded', locator: this.petDetailsHeading },
          ],
          attempt === 0 ? TIMEOUTS.uiSlow : TIMEOUTS.dropinAppear,
        );
        break;
      } catch (error) {
        if (attempt === 1) {
          throw error;
        }
        await this.page.goto(this.page.url(), { waitUntil: 'domcontentloaded' });
      }
    }

    if (outcome === 'error') {
      throw new Error(
        `Pet Direct IE quote journey failed to load on ${this.page.url()} ("Something went wrong."). Check VPN / backend API connectivity.`,
      );
    }
  }
}
