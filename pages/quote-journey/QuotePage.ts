import { expect, type Locator, type Page } from '@playwright/test';
import type { BrandKey, CurrencySymbol } from '../../config/brands';
import { TIMEOUTS } from '../../config/timeouts';
import type { OptionalExtraName, QuoteScenario } from '../../types/testData';
import { escapeRegex, extractPrice, literalRegex } from '../../utils/stringUtils';
import { QuoteJourneyBasePage } from './QuoteJourneyBasePage';

type SliderTitle = 'Vet fees' | 'Excess' | 'Bill share';

/**
 * Single-source locator registry for Step 2 (Quote / Cover Customisation).
 * Plain strings are shared by UK and Ireland; `{ iyp, 'pet-direct' }` entries mark differences.
 */
const QUOTE_LOCATORS = {
  monthlyTotal: {
    iyp: '.total-price',
    'pet-direct': '.step2-policybar-price',
  },
  nextButton: {
    iyp: '[data-id="next_btn"]',
    'pet-direct': 'button.primary-next-btn',
  },
  singlePetScope: {
    iyp: '.step2-wrapper',
    'pet-direct': '.step2-page',
  },
  petAccordion: {
    iyp: '.accordian-wrapper',
    'pet-direct': '.step2-card',
  },
  petAccordionHead: {
    iyp: '.accordian-head',
    'pet-direct': '.step2-card',
  },
  petAccordionBody: {
    iyp: '.acc-body',
    'pet-direct': '.step2-card',
  },
  petTabButton: {
    iyp: '.accordian-head',
    'pet-direct': 'button.step2-pet-tab',
  },
  sliderCard: {
    iyp: '.custom-card',
    'pet-direct': '.step2-card',
  },
  sliderTitle: 'h4.range-title',
  sliderRangeInput: {
    iyp: 'input.range-slider__range',
    'pet-direct': 'input[type="range"]',
  },
  sliderCurrentValue: {
    iyp: 'p.current-value',
    'pet-direct': 'h1.step2-excess-value',
  },
  sliderActionButton: {
    iyp: 'button.action-range',
    'pet-direct': 'button.step2-plus-minus',
  },
  optionalExtraCard: {
    iyp: '.optional-extras-card',
    'pet-direct': '.step2-addon-card',
  },
  optionalExtraTitle: {
    iyp: '.extras-title',
    'pet-direct': 'h3, h4, .step2-addon-title',
  },
  optionalExtraActionButton: {
    iyp: 'button.extras-action',
    'pet-direct': 'button.step2-addon-btn',
  },
} as const;

/**
 * Quote Journey Step 2 — Cover Customisation.
 * Handles UK v1 accordions + sliders (`£`) and Ireland v2 pet tabs (`€`).
 */
export class QuotePage extends QuoteJourneyBasePage {
  private readonly singlePetHeading: Locator;
  private readonly monthlyTotal: Locator;
  private readonly nextButton: Locator;
  private readonly singlePetScope: Locator;
  private readonly accordions: Locator;

  constructor(
    page: Page,
    brandKey: BrandKey = 'iyp-direct',
    private readonly currencySymbol: CurrencySymbol = '£',
  ) {
    super(page, brandKey);
    this.singlePetHeading = this.heading(
      this.isPetDirect ? /Customise Your Cover/i : /Customise.*Lifetime Cover/i,
    );
    this.monthlyTotal = this.byBrand(QUOTE_LOCATORS.monthlyTotal).last();
    this.nextButton = this.byBrand(QUOTE_LOCATORS.nextButton);
    this.singlePetScope = this.byBrand(QUOTE_LOCATORS.singlePetScope);
    this.accordions = this.byBrand(QUOTE_LOCATORS.petAccordion);
  }

  private petAccordionHeading(petName: string): Locator {
    return this.heading(new RegExp(`Cover for\\s+${escapeRegex(petName)}`, 'i'));
  }

  private petTabButton(petName: string): Locator {
    return this.byBrand(QUOTE_LOCATORS.petTabButton)
      .filter({ hasText: literalRegex(petName) })
      .first();
  }

  /**
   * Resolves the DOM container scoped to a specific pet on Step 2:
   * - Ireland v2 (`pet-direct`): activates the pet's tab button and returns `.step2-page`.
   * - UK v1 (`iyp`): returns `.step2-wrapper` on single-pet quotes, or locates and expands
   *   the pet's accordion panel on multi-pet quotes.
   */
  private async resolvePetScope(petIndex: number, petName?: string): Promise<Locator> {
    if (this.isPetDirect) {
      if (petName) {
        const tab = this.petTabButton(petName);
        if (await tab.isVisible().catch(() => false)) {
          await tab.click();
        }
      }
      return this.singlePetScope;
    }

    const accordionCount = await this.accordions.count();
    if (accordionCount === 0) {
      return this.singlePetScope;
    }

    const accordion = petName
      ? this.accordions.filter({ has: this.petAccordionHeading(petName) }).first()
      : this.accordions.nth(petIndex);

    await expect(accordion).toBeVisible();
    const body = accordion.locator(this.selector(QUOTE_LOCATORS.petAccordionBody));
    if (!(await body.isVisible().catch(() => false))) {
      await accordion.locator(this.selector(QUOTE_LOCATORS.petAccordionHead)).click();
      await expect(body).toBeVisible();
    }
    return body;
  }

  private sliderCard(scope: Locator, title: SliderTitle): Locator {
    return scope
      .locator(this.selector(QUOTE_LOCATORS.sliderCard), {
        has: this.page.locator(this.selector(QUOTE_LOCATORS.sliderTitle), { hasText: title }),
      })
      .first();
  }

  private optionalExtraCard(scope: Locator, extraName: OptionalExtraName): Locator {
    return scope
      .locator(this.selector(QUOTE_LOCATORS.optionalExtraCard), {
        has: this.page.locator(this.selector(QUOTE_LOCATORS.optionalExtraTitle), {
          hasText: extraName,
        }),
      })
      .first();
  }

  /** Verifies Step 2 is loaded with expected pet tabs/accordions, price summary, and Next CTA. */
  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await this.verifyActiveStep(/Quote|Cover/i, /\/journey\/step2/);

    if (petNames.length > 1) {
      for (const name of petNames) {
        const petMarker = this.isPetDirect
          ? this.petTabButton(name)
          : this.petAccordionHeading(name);
        await expect(petMarker).toBeVisible();
      }
    } else {
      await expect(this.singlePetHeading).toBeVisible();
    }

    await expect(this.monthlyTotal).toBeVisible();
    await expect(this.nextButton).toBeVisible();
  }

  /** Reads and normalizes the displayed total monthly quote price (e.g. `£43.59` or `€32.10`). */
  async getMonthlyTotalText(): Promise<string> {
    await expect(this.monthlyTotal).toBeVisible();
    const raw = ((await this.monthlyTotal.textContent()) ?? '').trim();
    return extractPrice(raw, this.currencySymbol) ?? raw;
  }

  /**
   * Applies any requested vet fee, excess, bill share, or optional-extra overrides
   * for a given pet. No-ops cleanly when `quote` contains no customisations.
   */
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
   * Adjusts a UK v1 cover slider via closed-loop `+` / `-` button clicks rather than `.fill()`,
   * because the React slider only recalculates quotes via `POST /getnewquote` on stepper clicks
   * and snaps to discrete policy tiers. Guards explicitly against Ireland v2 slider differences.
   */
  private async adjustSlider(scope: Locator, title: SliderTitle, rawTarget: string): Promise<void> {
    if (this.isPetDirect) {
      throw new Error(
        `Step 2 slider customisation ("${title}" = "${rawTarget}") is not yet implemented for Ireland v2 (pet-direct), which uses client-side tier selectors instead of UK v1 MinusIcon/PlusIcon sliders.`,
      );
    }

    const card = this.sliderCard(scope, title);
    await expect(card).toBeVisible();

    const rangeInput = card.locator(this.selector(QUOTE_LOCATORS.sliderRangeInput));
    const currentValueLabel = card.locator(this.selector(QUOTE_LOCATORS.sliderCurrentValue));
    const minusBtn = card.locator(this.selector(QUOTE_LOCATORS.sliderActionButton), {
      has: this.page.getByAltText('MinusIcon'),
    });
    const plusBtn = card.locator(this.selector(QUOTE_LOCATORS.sliderActionButton), {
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

  /**
   * Selects an optional add-on card if not already selected, waiting for the
   * backend quote recalculation API (`POST /getnewquote`) on UK v1 or immediate UI state on v2.
   */
  private async selectOptionalExtra(scope: Locator, extraName: OptionalExtraName): Promise<void> {
    const card = this.optionalExtraCard(scope, extraName);
    await expect(card).toBeVisible();

    const actionBtn = card.locator(this.selector(QUOTE_LOCATORS.optionalExtraActionButton));
    await expect(actionBtn).toBeVisible();

    const currentText = ((await actionBtn.textContent()) ?? '').trim();
    if (/^Selected$/i.test(currentText)) {
      return;
    }

    await actionBtn.scrollIntoViewIfNeeded();
    if (this.isPetDirect) {
      await actionBtn.click();
      await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    } else {
      await this.runWithApiAndLoader(
        async () => {
          await actionBtn.click();
        },
        {
          urlPattern: /getnewquote/i,
          method: 'POST',
        },
      );
    }

    await expect(actionBtn).toHaveText(/Selected/i);
  }

  /** Clicks Next on Step 2 and waits for Step 3 (`/journey/step3`) to activate. */
  async proceedToSummary(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    await this.verifyActiveStep('Summary', /\/journey\/step3/);
  }
}
