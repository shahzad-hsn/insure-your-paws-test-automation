import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import {
  hoverElementsNaturally,
  naturalScroll,
  randomDelay,
  simulateHumanBehavior,
} from '@utils/ctmStealth';
import { CtmBasePage } from './CtmBasePage';

const CTM_RESULTS_LOCATORS = {
  quoteCardContainers: 'main li',
} as const;

const DIRECT_CTA_PATTERN = /Go to provider(?! instead)|Go to site|Buy now|Continue/i;
const MORE_DETAILS_PATTERN = /More details/i;
const ANY_CTA_PATTERN = /Go to provider|Go to site|Buy now|Continue|More details/i;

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
      .getByRole('link', { name: ANY_CTA_PATTERN })
      .or(page.getByRole('button', { name: ANY_CTA_PATTERN }));
  }

  private insureYourPawsCard(): Locator {
    return this.quoteCardContainers
      .filter({ hasText: /Insure Your Paws/i })
      .filter({ has: this.providerCtaLocator })
      .first();
  }

  /** Verifies CTM aggregator quote results have finished loading without a WAF block. */
  async verifyResultsLoaded(): Promise<void> {
    await this.assertNotBlockedByWaf('results page load');
    await expect(this.page).toHaveURL(/results|quotes/i, { timeout: TIMEOUTS.api });
    try {
      await this.waitForLoadersToSettle({
        appearTimeout: TIMEOUTS.loaderAppearLong,
        timeout: TIMEOUTS.dropinAppear,
      });
    } catch {
      await this.assertNotBlockedByWaf('results interstitial reload');
      await this.page.reload({ waitUntil: 'domcontentloaded' });
      await this.assertNotBlockedByWaf('results page reload');
      await this.waitForLoadersToSettle({
        appearTimeout: TIMEOUTS.loaderAppearLong,
        timeout: TIMEOUTS.loader,
      });
    }
  }

  /**
   * Clicks the "Insure Your Paws" provider CTA on CTM results and returns whichever tab
   * (newly opened popup or same-tab redirect) completes the handoff onto `insureyourpaws.co.uk`.
   */
  async selectInsureYourPawsAndHandoff(): Promise<Page> {
    await naturalScroll(this.page);
    await simulateHumanBehavior(this.page);
    await randomDelay(2000, 4000);
    await hoverElementsNaturally(this.page, this.providerCtaLocator);

    const card = this.insureYourPawsCard();
    const cardVisible = await card
      .waitFor({ state: 'visible', timeout: TIMEOUTS.ui })
      .then(() => true)
      .catch(() => false);

    if (!cardVisible) {
      await this.requoteFromSummary();
    }

    await expect(card).toBeVisible({ timeout: TIMEOUTS.dropinReady });

    const directCardCta = card
      .getByRole('link', { name: DIRECT_CTA_PATTERN })
      .or(card.getByRole('button', { name: DIRECT_CTA_PATTERN }))
      .first();

    if (!(await directCardCta.isVisible().catch(() => false))) {
      const moreDetailsButton = this.page
        .getByRole('button', { name: /More details about Insure Your Paws/i })
        .or(card.getByRole('button', { name: MORE_DETAILS_PATTERN }))
        .or(card.getByRole('link', { name: MORE_DETAILS_PATTERN }))
        .first();
      await expect(moreDetailsButton).toBeVisible({ timeout: TIMEOUTS.ui });
      await simulateHumanBehavior(this.page);
      await moreDetailsButton.hover();
      await randomDelay(500, 1500);
      await moreDetailsButton.click();
    }

    const dialogCta = this.page
      .getByRole('dialog')
      .filter({ hasText: /Insure Your Paws/i })
      .getByRole('link', { name: DIRECT_CTA_PATTERN })
      .first();
    const cta = dialogCta.or(directCardCta).first();

    await expect(cta).toBeVisible({ timeout: TIMEOUTS.ui });
    await simulateHumanBehavior(this.page);
    await cta.hover();
    await randomDelay(500, 1500);

    const newTabPromise = this.page
      .context()
      .waitForEvent('page', { timeout: TIMEOUTS.ui })
      .catch(() => null);

    await cta.click();

    const newTab = await newTabPromise;
    const iypPage = newTab ?? this.page;
    await iypPage.waitForURL(/insureyourpaws\.co\.uk/i, {
      timeout: TIMEOUTS.dropinReady,
      waitUntil: 'domcontentloaded',
    });
    await iypPage.waitForLoadState('domcontentloaded');
    return iypPage;
  }

  /** Re-submits CTM Summary once if Insure Your Paws was omitted from the initial panel response. */
  private async requoteFromSummary(): Promise<void> {
    const checkAnswersLink = this.page.getByRole('link', { name: /Check your answers/i }).first();
    if (!(await checkAnswersLink.isVisible().catch(() => false))) {
      return;
    }

    const href = await checkAnswersLink.getAttribute('href').catch(() => null);
    if (href) {
      await this.page.goto(href, { waitUntil: 'domcontentloaded' });
    } else {
      await checkAnswersLink.click();
    }
    await this.page.waitForURL(/summary/i, { timeout: TIMEOUTS.navigation });
    await this.assertNotBlockedByWaf('requote summary load');

    const mainScope = this.page.locator('main');
    const agreeCheckbox = mainScope.getByRole('checkbox').last();
    if (await agreeCheckbox.isVisible({ timeout: TIMEOUTS.shortUi }).catch(() => false)) {
      if (!(await agreeCheckbox.isChecked())) {
        await agreeCheckbox.check();
      }
    }

    const getQuotesButton = mainScope.getByRole('button', { name: /Get quotes/i }).first();
    await expect(getQuotesButton).toBeVisible({ timeout: TIMEOUTS.ui });
    await getQuotesButton.click();
    await this.verifyResultsLoaded();
  }
}
