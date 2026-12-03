import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import type { OptionalExtraName, QuoteScenario } from '../types/testData';

type SliderTitle = 'Vet fees' | 'Excess' | 'Bill share';

export class QuotePage extends BasePage {
  private readonly singlePetHeading: Locator;
  private readonly monthlyTotal: Locator;
  private readonly nextButton: Locator;
  private readonly accordions: Locator;

  constructor(page: Page) {
    super(page);
    this.singlePetHeading = this.heading(/Customise.*Lifetime Cover/i);
    this.monthlyTotal = page.locator('.total-price').last();
    this.nextButton = page.getByTestId('next_btn');
    this.accordions = page.locator('.accordian-wrapper');
  }

  // ---------------------------------------------------------------------------
  // Dynamic Locators (Single-Pet & Multi-Pet Unified Scope)
  // ---------------------------------------------------------------------------

  private petAccordionHeading(petName: string): Locator {
    return this.heading(new RegExp(`Cover for\\s+${petName}`, 'i'));
  }

  /**
   * Resolves the container holding sliders and optional extras for `petIndex`:
   * - Multi-Pet: `.accordian-wrapper` matching `Cover for <petName>` (expanding if collapsed)
   * - Single-Pet: `.step2-wrapper`
   */
  private async resolvePetScope(petIndex: number, petName?: string): Promise<Locator> {
    const accordionCount = await this.accordions.count();
    if (accordionCount === 0) {
      return this.page.locator('.step2-wrapper');
    }

    const accordion = petName
      ? this.accordions.filter({ has: this.petAccordionHeading(petName) }).first()
      : this.accordions.nth(petIndex);

    await expect(accordion).toBeVisible();
    const body = accordion.locator('.acc-body');
    if (!(await body.isVisible().catch(() => false))) {
      await accordion.locator('.accordian-head').click();
      await expect(body).toBeVisible();
    }
    return body;
  }

  private sliderCard(scope: Locator, title: SliderTitle): Locator {
    return scope
      .locator('.custom-card', {
        has: this.page.locator('h4.range-title', { hasText: title }),
      })
      .first();
  }

  private optionalExtraCard(scope: Locator, extraName: OptionalExtraName): Locator {
    return scope
      .locator('.optional-extras-card', {
        has: this.page.locator('.extras-title', { hasText: extraName }),
      })
      .first();
  }

  // ---------------------------------------------------------------------------
  // Verification & Readback
  // ---------------------------------------------------------------------------

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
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
    return ((await this.monthlyTotal.textContent()) ?? '').trim();
  }

  // ---------------------------------------------------------------------------
  // Dynamic Cover & Optional Extras Customisation (API + Loader Synchronized)
  // ---------------------------------------------------------------------------

  /**
   * Customises quote options for a single pet (`petIndex` / `petName`), firing
   * real `+`/`-` range interactions and optional extra toggles synchronized with
   * `POST /v2/api/quote/getnewquote` and `LoaderGif`.
   */
  async customisePetQuote(
    quote: QuoteScenario,
    petIndex = 0,
    petName?: string,
  ): Promise<void> {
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
    return `£${numericValue.toLocaleString('en-GB')}`;
  }

  private async adjustSlider(
    scope: Locator,
    title: SliderTitle,
    rawTarget: string,
  ): Promise<void> {
    const card = this.sliderCard(scope, title);
    await expect(card).toBeVisible();

    const rangeInput = card.locator('input.range-slider__range');
    const currentValueLabel = card.locator('p.current-value');
    const minusBtn = card.locator('button.action-range', {
      has: this.page.getByAltText('MinusIcon'),
    });
    const plusBtn = card.locator('button.action-range', {
      has: this.page.getByAltText('PlusIcon'),
    });

    const min = Number((await rangeInput.getAttribute('min')) ?? '0');
    const max = Number((await rangeInput.getAttribute('max')) ?? '0');
    const targetNumeric = Number(String(rawTarget).replace(/[^0-9.]/g, ''));

    if (Number.isNaN(targetNumeric) || targetNumeric < min || targetNumeric > max) {
      throw new Error(
        `Invalid "${title}" target "${rawTarget}". Allowed bounds: ${min}..${max}.`,
      );
    }

    const expectedDisplay = this.formatExpectedSliderDisplay(title, targetNumeric);
    const maxIterations = 25;

    for (let stepCount = 0; stepCount < maxIterations; stepCount++) {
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

  private async selectOptionalExtra(
    scope: Locator,
    extraName: OptionalExtraName,
  ): Promise<void> {
    const card = this.optionalExtraCard(scope, extraName);
    await expect(card).toBeVisible();

    const actionBtn = card.locator('button.extras-action');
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

  async proceedToSummary(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: 1500 });
    await this.verifyActiveStep('Summary', /\/journey\/step3/);
  }
}
