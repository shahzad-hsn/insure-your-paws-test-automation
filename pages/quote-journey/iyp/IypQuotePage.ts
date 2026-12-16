import { expect, type Locator, type Page } from '@playwright/test';
import type { CurrencySymbol } from '@config/brands';
import { TIMEOUTS } from '@config/timeouts';
import type { OptionalExtraName, QuoteScenario } from '@typings/testData';
import { escapeRegex, extractPrice } from '@utils/stringUtils';
import type { IQuotePage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { IYP_BASE_SELECTORS } from './IypHomePage';

type SliderTitle = 'Vet fees' | 'Excess' | 'Bill share';

const IYP_QUOTE_LOCATORS = {
  monthlyTotal: '.total-price',
  nextButton: '[data-id="next_btn"]',
  singlePetScope: '.step2-wrapper',
  petAccordion: '.accordian-wrapper',
  petAccordionHead: '.accordian-head',
  petAccordionBody: '.acc-body',
  sliderCard: '.custom-card',
  sliderTitle: 'h4.range-title',
  sliderRangeInput: 'input.range-slider__range',
  sliderCurrentValue: 'p.current-value',
  sliderActionButton: 'button.action-range',
  optionalExtraCard: '.optional-extras-card',
  optionalExtraTitle: '.extras-title',
  optionalExtraActionButton: 'button.extras-action',
} as const;

/** Insure Your Paws UK (v1) Step 2 — Quote Customisation (accordions + sliders + extras). */
export class IypQuotePage extends QuoteJourneyBasePage implements IQuotePage {
  private readonly singlePetHeading: Locator;
  private readonly monthlyTotal: Locator;
  private readonly nextButton: Locator;
  private readonly backButton: Locator;
  private readonly singlePetScope: Locator;
  private readonly accordions: Locator;

  constructor(
    page: Page,
    private readonly currencySymbol: CurrencySymbol,
  ) {
    super(page, IYP_BASE_SELECTORS);
    this.singlePetHeading = this.heading(/Customise.*Lifetime Cover/i);
    this.monthlyTotal = page.locator(IYP_QUOTE_LOCATORS.monthlyTotal).last();
    this.nextButton = page.locator(IYP_QUOTE_LOCATORS.nextButton);
    this.backButton = this.button('Back', true);
    this.singlePetScope = page.locator(IYP_QUOTE_LOCATORS.singlePetScope);
    this.accordions = page.locator(IYP_QUOTE_LOCATORS.petAccordion);
  }

  private petAccordionHeading(petName: string): Locator {
    return this.heading(new RegExp(`Cover for\\s+${escapeRegex(petName)}`, 'i'));
  }

  /** Resolves the pet's Step 2 container (single-pet wrapper or expanded multi-pet accordion). */
  private async resolvePetScope(petIndex: number, petName?: string): Promise<Locator> {
    const accordionCount = await this.accordions.count();
    if (accordionCount === 0) {
      return this.singlePetScope;
    }

    const accordion = petName
      ? this.accordions.filter({ has: this.petAccordionHeading(petName) }).first()
      : this.accordions.nth(petIndex);

    await expect(accordion).toBeVisible();
    const body = accordion.locator(IYP_QUOTE_LOCATORS.petAccordionBody);
    if (!(await body.isVisible().catch(() => false))) {
      await accordion.locator(IYP_QUOTE_LOCATORS.petAccordionHead).click();
      await expect(body).toBeVisible();
    }
    return body;
  }

  private sliderCard(scope: Locator, title: SliderTitle): Locator {
    return scope
      .locator(IYP_QUOTE_LOCATORS.sliderCard, {
        has: this.page.locator(IYP_QUOTE_LOCATORS.sliderTitle, { hasText: title }),
      })
      .first();
  }

  private optionalExtraCard(scope: Locator, extraName: OptionalExtraName): Locator {
    return scope
      .locator(IYP_QUOTE_LOCATORS.optionalExtraCard, {
        has: this.page.locator(IYP_QUOTE_LOCATORS.optionalExtraTitle, { hasText: extraName }),
      })
      .first();
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await this.verifyActiveStep('Quote', /\/journey\/step2/);

    if (petNames.length > 1) {
      for (const name of petNames) {
        await expect(this.petAccordionHeading(name)).toBeVisible();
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

  async customisePetQuote(quote: QuoteScenario, petIndex = 0, petName?: string): Promise<void> {
    const hasCustomisations =
      quote.vetFees !== undefined ||
      quote.excess !== undefined ||
      quote.billShare !== undefined ||
      Boolean(quote.optionalExtras?.length);

    if (!hasCustomisations) {
      return;
    }

    const scope = await this.resolvePetScope(petIndex, petName);

    if (quote.vetFees !== undefined) {
      await this.adjustSlider(scope, 'Vet fees', quote.vetFees);
    }
    if (quote.excess !== undefined) {
      await this.adjustSlider(scope, 'Excess', quote.excess);
    }
    if (quote.billShare !== undefined) {
      await this.adjustSlider(scope, 'Bill share', quote.billShare);
    }
    if (quote.optionalExtras?.length) {
      for (const extraName of quote.optionalExtras) {
        await this.selectOptionalExtra(scope, extraName);
      }
    }
  }

  private formatExpectedSliderDisplay(title: SliderTitle, numericValue: number): string {
    if (title === 'Bill share') {
      return `${numericValue}%`;
    }
    return `${this.currencySymbol}${numericValue.toLocaleString('en-GB')}`;
  }

  /**
   * Adjusts an IYP v1 slider via closed-loop `+` / `-` button clicks rather than `.fill()`,
   * because the React slider only triggers `POST /getnewquote` on stepper clicks and snaps
   * to discrete underwriting stops.
   */
  private async adjustSlider(scope: Locator, title: SliderTitle, rawTarget: string): Promise<void> {
    const card = this.sliderCard(scope, title);
    await expect(card).toBeVisible();

    const rangeInput = card.locator(IYP_QUOTE_LOCATORS.sliderRangeInput);
    const currentValueLabel = card.locator(IYP_QUOTE_LOCATORS.sliderCurrentValue);
    const minusBtn = card.locator(IYP_QUOTE_LOCATORS.sliderActionButton, {
      has: this.page.getByAltText('MinusIcon'),
    });
    const plusBtn = card.locator(IYP_QUOTE_LOCATORS.sliderActionButton, {
      has: this.page.getByAltText('PlusIcon'),
    });

    const min = Number((await rangeInput.getAttribute('min')) ?? '0');
    const max = Number((await rangeInput.getAttribute('max')) ?? '0');
    const targetNumeric = Number(String(rawTarget).replace(/[^0-9.]/g, ''));

    if (Number.isNaN(targetNumeric) || targetNumeric < min || targetNumeric > max) {
      throw new Error(`Invalid "${title}" target "${rawTarget}". Allowed bounds: ${min}..${max}.`);
    }

    const expectedDisplay = this.formatExpectedSliderDisplay(title, targetNumeric);

    for (let stepCount = 0; stepCount < 25; stepCount++) {
      const currentNumeric = Number(await rangeInput.inputValue());
      if (currentNumeric === targetNumeric) {
        break;
      }

      const direction = targetNumeric > currentNumeric ? 1 : -1;
      const buttonToClick = direction > 0 ? plusBtn : minusBtn;

      await buttonToClick.scrollIntoViewIfNeeded();
      await this.runWithApiAndLoader(
        async () => {
          await buttonToClick.click();
        },
        {
          urlPattern: /getnewquote/i,
          method: 'POST',
        },
      );

      const updatedNumeric = Number(await rangeInput.inputValue());
      if (
        updatedNumeric === currentNumeric ||
        (direction > 0 && updatedNumeric > targetNumeric) ||
        (direction < 0 && updatedNumeric < targetNumeric)
      ) {
        throw new Error(
          `Target "${rawTarget}" is not a selectable stop on "${title}" (moved from ${currentNumeric} to ${updatedNumeric}).`,
        );
      }
    }

    await expect(rangeInput).toHaveValue(String(targetNumeric));
    await expect(currentValueLabel).toHaveText(expectedDisplay);
  }

  private async selectOptionalExtra(scope: Locator, extraName: OptionalExtraName): Promise<void> {
    const card = this.optionalExtraCard(scope, extraName);
    await expect(card).toBeVisible();

    const actionBtn = card.locator(IYP_QUOTE_LOCATORS.optionalExtraActionButton);
    await expect(actionBtn).toBeVisible();

    const currentText = ((await actionBtn.textContent()) ?? '').trim();
    if (/^Selected$/i.test(currentText)) {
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

    await expect(actionBtn).toHaveText(/Selected/i);
  }

  /** Navigates back from Step 2 (Quote) to Step 1 (Your pet) to add or edit pets. */
  async goBackToPetDetails(): Promise<void> {
    await expect(this.backButton).toBeVisible({ timeout: TIMEOUTS.ui });
    await this.backButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await this.verifyActiveStep('Your pet', /\/journey(?:\/step1)?(?:\?|$)/);
  }

  async proceedToSummary(allowCombinedStep = false): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    if (allowCombinedStep) {
      await expect(this.page).toHaveURL(/\/journey\/step3/);
      await this.waitForAnyVisible(
        [
          { key: 'stepper', locator: this.activeStepIndicator('Summary').first() },
          { key: 'combined', locator: this.page.locator('[data-id="pay_monthly_btn"]') },
        ],
        TIMEOUTS.expect,
      );
      return;
    }
    await this.verifyActiveStep('Summary', /\/journey\/step3/);
  }
}
