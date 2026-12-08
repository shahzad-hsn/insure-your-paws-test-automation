import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';

/**
 * Compare the Market (CTM) UAT Results Page.
 * Locates the "Insure Your Paws" quote card and hands off to the HaloLynx checkout page
 * (whether CTM navigates in the same tab or opens Insure Your Paws in a new tab).
 */
export class CtmResultsPage extends BasePage {
  private readonly wafBlockedHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.wafBlockedHeading = page.getByRole('heading', { name: /Sorry, you have been blocked/i });
  }

  private insureYourPawsCard(): Locator {
    return this.page
      .locator('[data-testid*="quote"], article, section, li, div')
      .filter({ hasText: /Insure Your Paws/i })
      .filter({ has: this.page.getByRole('link', { name: /Go to site|Buy now|Continue|More details/i }).or(this.page.getByRole('button', { name: /Go to site|Buy now|Continue|More details/i })) })
      .last();
  }

  async verifyResultsLoaded(): Promise<void> {
    if (await this.wafBlockedHeading.isVisible().catch(() => false)) {
      throw new Error(
        'CTM UAT Cloudflare WAF blocked access to the Results page. Connect to the UK/corporate VPN.',
      );
    }
    await expect(this.page).toHaveURL(/results|quotes/i, { timeout: 90000 });
    await this.waitForLoadersToSettle({ appearTimeout: 2000, timeout: 90000 });
  }

  /**
   * Clicks through the Insure Your Paws result card and returns the `Page` instance
   * that landed on `insureyourpaws.co.uk`.
   */
  async selectInsureYourPawsAndHandoff(): Promise<Page> {
    const card = this.insureYourPawsCard();
    await expect(card).toBeVisible({ timeout: 60000 });

    const cta = card
      .getByRole('link', { name: /Go to site|Buy now|Continue/i })
      .or(card.getByRole('button', { name: /Go to site|Buy now|Continue/i }))
      .first();
    await expect(cta).toBeVisible();

    const newTabPromise = this.page
      .context()
      .waitForEvent('page', { timeout: 15000 })
      .catch(() => null);

    await cta.click();

    const newTab = await newTabPromise;
    const iypPage = newTab ?? this.page;
    await iypPage.waitForURL(/insureyourpaws\.co\.uk/i, { timeout: 60000 });
    await iypPage.waitForLoadState('domcontentloaded');
    return iypPage;
  }
}
