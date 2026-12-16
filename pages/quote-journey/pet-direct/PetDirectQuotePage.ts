import { expect, type Locator, type Page } from '@playwright/test';
import type { CurrencySymbol } from '@config/brands';
import { TIMEOUTS } from '@config/timeouts';
import type { OptionalExtraName, QuoteScenario } from '@typings/testData';
import { escapeRegex, extractPrice, literalRegex, parsePriceAmount } from '@utils/stringUtils';
import type { IQuotePage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { PET_DIRECT_BASE_SELECTORS } from './PetDirectHomePage';

const PET_DIRECT_QUOTE_LOCATORS = {
  monthlyTotal: '.step2-policybar-price',
  nextButton: 'button.primary-next-btn',
  pageScope: '.step2-page',
  petTabButton: 'button.step2-pet-tab',
  vetFeeOption: '.step2-vet-fee-fieldset label.step2-toggle-btn',
  excessValue: '.step2-excess-value',
  excessRangeInput: '#step2-annual-excess-range',
  excessRangeLabel: '.step2-range-labels .step2-range-label',
  decreaseExcessButton: 'button.step2-plus-minus[aria-label="Decrease excess"]',
  increaseExcessButton: 'button.step2-plus-minus[aria-label="Increase excess"]',
  billShareCard: '.step2-bill-share-card',
  optionalExtraCard: '.step2-addon-card',
  optionalExtraTitle: 'h3, h4, .step2-addon-title',
  optionalExtraActionButton: 'button.step2-addon-btn',
} as const;

/** Pet Direct Ireland (v2) Step 2 — Cover Customisation (pet tabs, vet fees, excess & extras). */
export class PetDirectQuotePage extends QuoteJourneyBasePage implements IQuotePage {
  private readonly singlePetHeading: Locator;
  private readonly monthlyTotal: Locator;
  private readonly nextButton: Locator;
  private readonly pageScope: Locator;
  private readonly vetFeeOptions: Locator;
  private readonly excessValue: Locator;
  private readonly excessRangeInput: Locator;
  private readonly excessRangeLabels: Locator;
  private readonly decreaseExcessButton: Locator;
  private readonly increaseExcessButton: Locator;
  private readonly billShareCard: Locator;

  constructor(
    page: Page,
    private readonly currencySymbol: CurrencySymbol,
  ) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.singlePetHeading = this.heading(/Customise Your Cover/i);
    this.monthlyTotal = page.locator(PET_DIRECT_QUOTE_LOCATORS.monthlyTotal).last();
    this.nextButton = page.locator(PET_DIRECT_QUOTE_LOCATORS.nextButton);
    this.pageScope = page.locator(PET_DIRECT_QUOTE_LOCATORS.pageScope);
    this.vetFeeOptions = page.locator(PET_DIRECT_QUOTE_LOCATORS.vetFeeOption);
    this.excessValue = page.locator(PET_DIRECT_QUOTE_LOCATORS.excessValue);
    this.excessRangeInput = page.locator(PET_DIRECT_QUOTE_LOCATORS.excessRangeInput);
    this.excessRangeLabels = page.locator(PET_DIRECT_QUOTE_LOCATORS.excessRangeLabel);
    this.decreaseExcessButton = page.locator(PET_DIRECT_QUOTE_LOCATORS.decreaseExcessButton);
    this.increaseExcessButton = page.locator(PET_DIRECT_QUOTE_LOCATORS.increaseExcessButton);
    this.billShareCard = page.locator(PET_DIRECT_QUOTE_LOCATORS.billShareCard);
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
    const hasCustomisations =
      quote.vetFees !== undefined ||
      quote.excess !== undefined ||
      quote.billShare !== undefined ||
      Boolean(quote.optionalExtras?.length);

    if (!hasCustomisations) {
      return;
    }

    if (petName) {
      const tab = this.petTabButton(petName);
      if (await tab.isVisible().catch(() => false)) {
        await tab.click();
        await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
      }
    }

    if (quote.vetFees !== undefined) {
      await this.selectVetFeeTier(quote.vetFees);
    }

    if (quote.excess !== undefined) {
      await this.adjustExcess(quote.excess);
    }

    if (quote.billShare !== undefined) {
      await expect(this.billShareCard).toContainText(
        new RegExp(`\\b${escapeRegex(String(quote.billShare).replace(/%/g, ''))}%`),
      );
    }

    if (quote.optionalExtras?.length) {
      for (const extraName of quote.optionalExtras) {
        await this.selectOptionalExtra(extraName);
      }
    }
  }

  /** Selects a discrete vet fee limit button (e.g. `€5,000` from `"5000"`). */
  private async selectVetFeeTier(rawTarget: string): Promise<void> {
    const targetNumeric = parsePriceAmount(rawTarget);
    const formattedLabel = `${this.currencySymbol}${targetNumeric.toLocaleString('en-IE')}`;
    const targetButton = this.vetFeeOptions
      .filter({ hasText: literalRegex(formattedLabel) })
      .first();

    if (!(await targetButton.isVisible().catch(() => false))) {
      const available = await this.vetFeeOptions.allInnerTexts();
      throw new Error(
        `Vet fee limit "${formattedLabel}" is not available on Pet Direct Step 2. Available options: ${available.join(', ')}.`,
      );
    }

    const alreadyActive = await targetButton
      .evaluate((el) => el.classList.contains('active'))
      .catch(() => false);
    if (!alreadyActive) {
      await targetButton.scrollIntoViewIfNeeded();
      await this.runWithApiAndLoader(
        async () => {
          await targetButton.click();
        },
        {
          urlPattern: /getnewquote/i,
          method: 'POST',
        },
      );
    }

    await expect(targetButton).toHaveClass(/\bactive\b/);
  }

  /** Steps the Pet Direct v2 Annual Excess slider via `+` / `-` buttons to the requested amount. */
  private async adjustExcess(rawTarget: string): Promise<void> {
    const targetNumeric = parsePriceAmount(rawTarget);
    const expectedDisplay = `${this.currencySymbol}${targetNumeric.toLocaleString('en-IE')}`;

    const availableLabels = (await this.excessRangeLabels.allInnerTexts()).map((label) =>
      label.trim(),
    );
    const targetIndex = availableLabels.findIndex(
      (label) => parsePriceAmount(label) === targetNumeric,
    );
    if (targetIndex < 0) {
      throw new Error(
        `Excess "${expectedDisplay}" is not a valid Pet Direct Step 2 stop. Available stops: ${availableLabels.join(', ')}.`,
      );
    }

    for (let stepCount = 0; stepCount < availableLabels.length + 2; stepCount++) {
      const currentIndex = Number(await this.excessRangeInput.inputValue());
      if (currentIndex === targetIndex) {
        break;
      }

      const direction = targetIndex > currentIndex ? 1 : -1;
      const stepButton = direction > 0 ? this.increaseExcessButton : this.decreaseExcessButton;

      await stepButton.scrollIntoViewIfNeeded();
      await this.runWithApiAndLoader(
        async () => {
          await stepButton.click();
        },
        {
          urlPattern: /getnewquote/i,
          method: 'POST',
        },
      );

      const updatedIndex = Number(await this.excessRangeInput.inputValue());
      if (updatedIndex === currentIndex) {
        throw new Error(
          `Pet Direct excess slider stalled at index ${currentIndex} while moving toward "${expectedDisplay}".`,
        );
      }
    }

    await expect(this.excessRangeInput).toHaveValue(String(targetIndex));
    await expect(this.excessValue).toHaveText(expectedDisplay);
  }

  private async selectOptionalExtra(extraName: OptionalExtraName): Promise<void> {
    const card = this.optionalExtraCard(extraName);
    await expect(card).toBeVisible();

    const actionBtn = card.locator(PET_DIRECT_QUOTE_LOCATORS.optionalExtraActionButton);
    await expect(actionBtn).toBeVisible();

    const currentText = ((await actionBtn.textContent()) ?? '').trim();
    const isPressed = (await actionBtn.getAttribute('aria-pressed')) === 'true';
    if (isPressed || /\b(?:Included|Selected)\b/i.test(currentText)) {
      return;
    }

    await actionBtn.scrollIntoViewIfNeeded();
    await this.runWithApiAndLoader(
      async () => {
        await actionBtn.click();
      },
      {
        urlPattern: /getnewquote/i,
        method: 'POST',
      },
    );
    await expect(actionBtn).toHaveAttribute('aria-pressed', 'true');
  }

  async proceedToSummary(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    await this.verifyActiveStep('Summary', /\/journey\/step3/);
  }
}
