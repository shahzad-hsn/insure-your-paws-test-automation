import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../../config/timeouts';
import { CtmBasePage } from './CtmBasePage';

const CTM_RESULTS_LOCATORS = {
  quoteCardContainers: '[data-testid*="quote"], article, section, li, div',
} as const;

/**
 * Compare the Market (CTM) UAT Results Page.
 * Locates the "Insure Your Paws" quote card and hands off to the Quote Journey checkout page.
 */
export class CtmResultsPage extends CtmBasePage {
  private readonly quoteCardContainers: Locator;
  private readonly providerCtaLocator: Locator;

  constructor(page: Page) {
    super(page);
    this.quoteCardContainers = page.locator(CTM_RESULTS_LOCATORS.quoteCardContainers);
    this.providerCtaLocator = page
      .getByRole('link', { name: /Go to site|Buy now|Continue|More details/i })
      .or(page.getByRole('button', { name: /Go to site|Buy now|Continue|More details/i }));
  }

  private insureYourPawsCard(): Locator {
    return this.quoteCardContainers
      .filter({ hasText: /Insure Your Paws/i })
      .filter({ has: this.providerCtaLocator })
      .last();
  }

  /** Verifies CTM aggregator quote results have finished loading without a WAF block. */
  async verifyResultsLoaded(): Promise<void> {
    await this.assertNotBlockedByWaf('results page load');
    await expect(this.page).toHaveURL(/results|quotes/i, { timeout: TIMEOUTS.api });
    await this.waitForLoadersToSettle({
      appearTimeout: TIMEOUTS.loaderAppearLong,
      timeout: TIMEOUTS.loader,
    });
  }

  /**
   * Clicks the "Insure Your Paws" provider CTA on CTM results and returns whichever tab
   * (newly opened popup or same-tab redirect) completes the handoff onto `insureyourpaws.co.uk`.
   */
  async selectInsureYourPawsAndHandoff(): Promise<Page> {
    const card = this.insureYourPawsCard();
    await expect(card).toBeVisible({ timeout: TIMEOUTS.dropinReady });

    const cta = card
      .getByRole('link', { name: /Go to site|Buy now|Continue/i })
      .or(card.getByRole('button', { name: /Go to site|Buy now|Continue/i }))
      .first();
    await expect(cta).toBeVisible();

    const newTabPromise = this.page
      .context()
      .waitForEvent('page', { timeout: TIMEOUTS.ui })
      .catch(() => null);

    await cta.click();

    const newTab = await newTabPromise;
    const iypPage = newTab ?? this.page;
    await iypPage.waitForURL(/insureyourpaws\.co\.uk/i, { timeout: TIMEOUTS.dropinReady });
    await iypPage.waitForLoadState('domcontentloaded');
    return iypPage;
  }
}
