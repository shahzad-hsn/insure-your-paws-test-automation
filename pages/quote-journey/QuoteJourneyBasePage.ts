import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../BasePage';

export type QuoteJourneyStepName = 'Your pet' | 'Quote' | 'Cover' | 'Summary' | 'Pay';

export interface QuoteJourneyBaseSelectors {
  activeStep: string;
  reactSelectContainer: string;
  reactSelectControl: string;
}

const HIDDEN_INPUT_BY_NAME = (name: string) => `input[name="${name}"]`;

/**
 * Shared base page for React Quote Journey SPAs (`Iyp*Page` v1 and `PetDirect*Page` v2).
 * Encapsulates common loading indicators, active stepper assertions, and scoped React-Select
 * helpers without any brand conditionals (`isPetDirect` branching removed).
 */
export abstract class QuoteJourneyBasePage extends BasePage {
  private readonly baseSelectors: QuoteJourneyBaseSelectors;
  private readonly loaderGif: Locator;
  private readonly loaderDialog: Locator;
  private readonly statusLoader: Locator;

  constructor(page: Page, baseSelectors: QuoteJourneyBaseSelectors) {
    super(page);
    this.baseSelectors = baseSelectors;
    this.loaderGif = page.getByAltText('LoaderGif');
    this.loaderDialog = page.getByRole('dialog').filter({ has: this.loaderGif });
    this.statusLoader = page.getByRole('status').filter({ hasText: /Loading/i });
  }

  protected override getLoaderLocators(): Locator[] {
    return [this.loaderDialog, this.loaderGif, this.statusLoader, ...super.getLoaderLocators()];
  }

  protected activeStepIndicator(stepName: QuoteJourneyStepName | RegExp): Locator {
    return this.page.locator(this.baseSelectors.activeStep).filter({ hasText: stepName });
  }

  protected reactSelectContainer(hiddenInputName: string): Locator {
    return this.page
      .locator(this.baseSelectors.reactSelectContainer)
      .filter({ has: this.page.locator(HIDDEN_INPUT_BY_NAME(hiddenInputName)) })
      .first();
  }

  protected reactSelectControl(hiddenInputName: string): Locator {
    return this.reactSelectContainer(hiddenInputName)
      .locator(this.baseSelectors.reactSelectControl)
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
   * selects an option inside the open listbox, verifies the control displays the chosen label,
   * and returns the selected text.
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
