import { expect, type Locator, type Page } from '@playwright/test';
import type { BrandKey } from '../../config/brands';
import { BasePage } from '../BasePage';

export type QuoteJourneyVariant = 'iyp' | 'pet-direct';

/**
 * Hybrid multi-brand locator entry:
 * - Plain `string` when UK (`iyp`) and Ireland (`pet-direct`) share the exact same selector.
 * - `{ iyp, 'pet-direct' }` map only when the two websites use different selectors.
 */
export type BrandLocator = string | Record<QuoteJourneyVariant, string>;
export type QuoteJourneyStepName = 'Your pet' | 'Quote' | 'Cover' | 'Summary' | 'Pay';

/** Resolves which Quote Journey UI variant applies to the active Playwright project. */
export function resolveQuoteJourneyVariant(brandKey: BrandKey): QuoteJourneyVariant {
  return brandKey === 'pet-direct' ? 'pet-direct' : 'iyp';
}

const QUOTE_JOURNEY_BASE_LOCATORS = {
  activeStep: {
    iyp: 'button.activeNav, .activeNav',
    'pet-direct': 'li[aria-current="step"], .journey-step-link.is-active',
  },
  reactSelectContainer: {
    iyp: '[class*="-container"]',
    'pet-direct': '[class*="react-select"], [class*="-container"]',
  },
  reactSelectControl: {
    iyp: '[class*="-control"]',
    'pet-direct': '[class*="__control"], [class*="-control"]',
  },
  hiddenInputByName: (name: string) => `input[name="${name}"]`,
} as const;

/**
 * Shared base page for the 4-step React Quote Journey platform powering:
 * - `iyp` (`staging.insureyourpaws.co.uk` — used by `iyp-direct` and `iyp-ctm` post-handoff)
 * - `pet-direct` (`petie.ppr.halolynx.com` — Ireland v2 journey)
 *
 * Provides `byBrand()` / `selector()` so every page declares one unified locator table
 * at the top of the file and automatically resolves the active website's selector.
 */
export abstract class QuoteJourneyBasePage extends BasePage {
  readonly variant: QuoteJourneyVariant;

  private readonly loaderGif: Locator;
  private readonly loaderDialog: Locator;
  private readonly v2StatusLoader: Locator;

  constructor(page: Page, brandKey: BrandKey = 'iyp-direct') {
    super(page);
    this.variant = resolveQuoteJourneyVariant(brandKey);
    this.loaderGif = page.getByAltText('LoaderGif');
    this.loaderDialog = page.getByRole('dialog').filter({ has: this.loaderGif });
    this.v2StatusLoader = page.getByRole('status').filter({ hasText: /Loading/i });
  }

  /** Convenience flag for Ireland v2 UI / flow branches. */
  protected get isPetDirect(): boolean {
    return this.variant === 'pet-direct';
  }

  /**
   * Resolves a hybrid `BrandLocator` entry to a raw CSS selector string for the active website.
   * Returns shared string selectors directly and picks `entry[this.variant]` for brand maps.
   */
  protected selector(entry: BrandLocator): string {
    return typeof entry === 'string' ? entry : entry[this.variant];
  }

  /**
   * Resolves a hybrid `BrandLocator` entry directly to a Playwright `Locator`
   * scoped to the current page for the active website.
   */
  protected byBrand(entry: BrandLocator): Locator {
    return this.page.locator(this.selector(entry));
  }

  protected override getLoaderLocators(): Locator[] {
    return [this.loaderDialog, this.loaderGif, this.v2StatusLoader, ...super.getLoaderLocators()];
  }

  protected activeStepIndicator(stepName: QuoteJourneyStepName | RegExp): Locator {
    return this.byBrand(QUOTE_JOURNEY_BASE_LOCATORS.activeStep).filter({ hasText: stepName });
  }

  protected reactSelectContainer(hiddenInputName: string): Locator {
    return this.byBrand(QUOTE_JOURNEY_BASE_LOCATORS.reactSelectContainer)
      .filter({
        has: this.page.locator(QUOTE_JOURNEY_BASE_LOCATORS.hiddenInputByName(hiddenInputName)),
      })
      .first();
  }

  protected reactSelectControl(hiddenInputName: string): Locator {
    return this.reactSelectContainer(hiddenInputName)
      .locator(this.selector(QUOTE_JOURNEY_BASE_LOCATORS.reactSelectControl))
      .first();
  }

  protected reactSelectListbox(): Locator {
    return this.page.getByRole('listbox').first();
  }

  /**
   * Resolves an option scoped strictly inside the currently open React-Select listbox,
   * preventing cross-dropdown collisions on multi-pet forms.
   */
  protected reactSelectOption(option: string | RegExp | number): Locator {
    const options = this.reactSelectListbox().getByRole('option');
    return typeof option === 'number'
      ? options.nth(option)
      : options.filter({ hasText: option }).first();
  }

  /**
   * Asserts that the quote stepper highlights the expected step (and optionally that
   * the browser URL matches the expected step path).
   */
  async verifyActiveStep(
    stepName: QuoteJourneyStepName | RegExp,
    urlPattern?: RegExp,
  ): Promise<void> {
    if (urlPattern) {
      await expect(this.page).toHaveURL(urlPattern);
    }
    await expect(this.activeStepIndicator(stepName).first()).toBeVisible();
  }

  /**
   * Opens a React-Select dropdown identified by its hidden `<input name="...">`,
   * selects an option by index, substring, or RegExp inside the open listbox,
   * verifies the control displays the chosen label, and returns the selected text.
   */
  async selectReactSelectOption(
    hiddenInputName: string,
    option: string | RegExp | number = 0,
  ): Promise<string> {
    const control = this.reactSelectControl(hiddenInputName);
    await expect(control).toBeVisible();
    await control.click();

    await expect(this.reactSelectListbox()).toBeVisible();
    const targetOption = this.reactSelectOption(option);
    await expect(targetOption).toBeVisible();

    const selectedText = ((await targetOption.textContent()) ?? '').trim();
    await targetOption.click();

    if (selectedText) {
      await expect(control).toContainText(selectedText);
    }
    return selectedText;
  }
}
