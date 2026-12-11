import { expect, type Locator, type Page } from '@playwright/test';
import type { CurrencySymbol } from '@config/brands';
import { TIMEOUTS } from '@config/timeouts';
import type { OptionalExtraName, QuoteScenario } from '@typings/testData';
import { extractPrice, literalRegex } from '@utils/stringUtils';
import type { IQuotePage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { PET_DIRECT_BASE_SELECTORS } from './PetDirectHomePage';

const PET_DIRECT_QUOTE_LOCATORS = {
  monthlyTotal: '.step2-policybar-price',
  nextButton: 'button.primary-next-btn',
  pageScope: '.step2-page',
  petTabButton: 'button.step2-pet-tab',
  optionalExtraCard: '.step2-addon-card',
  optionalExtraTitle: 'h3, h4, .step2-addon-title',
  optionalExtraActionButton: 'button.step2-addon-btn',
} as const;

/** Pet Direct Ireland (v2) Step 2 — Cover Customisation (pet tabs + EUR policy bar). */
export class PetDirectQuotePage extends QuoteJourneyBasePage implements IQuotePage {
  private readonly singlePetHeading: Locator;
  private readonly monthlyTotal: Locator;
  private readonly nextButton: Locator;
  private readonly pageScope: Locator;

  constructor(
    page: Page,
    private readonly currencySymbol: CurrencySymbol,
  ) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.singlePetHeading = this.heading(/Customise Your Cover/i);
    this.monthlyTotal = page.locator(PET_DIRECT_QUOTE_LOCATORS.monthlyTotal).last();
    this.nextButton = page.locator(PET_DIRECT_QUOTE_LOCATORS.nextButton);
    this.pageScope = page.locator(PET_DIRECT_QUOTE_LOCATORS.pageScope);
  }

  private petTabButton(petName: string): Locator {
    return this.page
      .locator(PET_DIRECT_QUOTE_LOCATORS.petTabButton)
      .filter({ hasText: literalRegex(petName) })
      .first();
  }

  private optionalExtraCard(extraName: OptionalExtraName): Locator {
    return this.pageScope
      .locator(PET_DIRECT_QUOTE_LOCATORS.optionalExtraCard, {
        has: this.page.locator(PET_DIRECT_QUOTE_LOCATORS.optionalExtraTitle, {
          hasText: extraName,
        }),
      })
      .first();
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await this.verifyActiveStep(/Quote|Cover/i, /\/journey\/step2/);

    if (petNames.length > 1) {
      for (const name of petNames) {
        await expect(this.petTabButton(name)).toBeVisible();
      }
    } else {
      await expect(this.singlePetHeading).toBeVisible();
    }

    await expect(this.monthlyTotal).toBeVisible();
    await expect(this.nextButton).toBeVisible();
  }

  async getMonthlyTotalText(): Promise<string> {
    await expect(this.monthlyTotal).toBeVisible();
    const raw = ((await this.monthlyTotal.textContent()) ?? '').trim();
    return extractPrice(raw, this.currencySymbol) ?? raw;
  }

  async customisePetQuote(quote: QuoteScenario, _petIndex = 0, petName?: string): Promise<void> {
    if (
      quote.vetFees !== undefined ||
      quote.excess !== undefined ||
      quote.billShare !== undefined
    ) {
      throw new Error(
        'Pet Direct IE (v2) Step 2 slider/tier customisation is not yet implemented; keep data/pet-direct/quoteDetails.json overrides empty until v2 tier controls are automated.',
      );
    }

    if (!quote.optionalExtras?.length) {
      return;
    }

    if (petName) {
      const tab = this.petTabButton(petName);
      if (await tab.isVisible().catch(() => false)) {
        await tab.click();
      }
    }

    for (const extraName of quote.optionalExtras) {
      await this.selectOptionalExtra(extraName);
    }
  }

  private async selectOptionalExtra(extraName: OptionalExtraName): Promise<void> {
    const card = this.optionalExtraCard(extraName);
    await expect(card).toBeVisible();

    const actionBtn = card.locator(PET_DIRECT_QUOTE_LOCATORS.optionalExtraActionButton);
    await expect(actionBtn).toBeVisible();

    const currentText = ((await actionBtn.textContent()) ?? '').trim();
    if (/^Selected$/i.test(currentText)) {
      return;
    }

    await actionBtn.scrollIntoViewIfNeeded();
    await actionBtn.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(actionBtn).toHaveText(/Selected/i);
  }

  async proceedToSummary(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    await this.verifyActiveStep('Summary', /\/journey\/step3/);
  }
}
