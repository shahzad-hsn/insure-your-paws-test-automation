import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../../config/timeouts';
import { BasePage } from '../BasePage';

const MVC_BASE_LOCATORS = {
  loaderImage: 'img[src*="loadingcat"], img[src*="loader."]',

  // Dynamic Foundation styled-radio selector templates.
  // PetQuote's Foundation theme hides native <input type="radio"> controls behind
  // styled <label for="..."><span class="radiotitle"> elements, so role="radio"
  // locators cannot interact with them directly.
  radioInput: (inputId: string) => `#${inputId}`,
  radioTitle: (inputId: string) => `label[for="${inputId}"] .radiotitle`,
  radioLabel: (inputId: string) => `label[for="${inputId}"]`,
} as const;

/**
 * Shared base page for ASP.NET MVC PetQuote apps (`stagingsupervalu.petquote.ie`).
 * Registers PetQuote's `loadingcat.gif` spinner and encapsulates Foundation hidden styled radios.
 */
export abstract class MvcBasePage extends BasePage {
  private readonly mvcLoaderImg: Locator;

  constructor(page: Page) {
    super(page);
    this.mvcLoaderImg = page.locator(MVC_BASE_LOCATORS.loaderImage);
  }

  protected override getLoaderLocators(): Locator[] {
    return [this.mvcLoaderImg, ...super.getLoaderLocators()];
  }

  /**
   * Selects a Foundation-styled radio control by clicking its visible `.radiotitle`
   * or `<label for="inputId">` wrapper, then verifies the underlying `<input type="radio">`
   * is checked (falling back to a forced `.check()` if Foundation swallowed the label event).
   */
  protected async clickStyledRadio(inputId: string): Promise<void> {
    const radioInput = this.page.locator(MVC_BASE_LOCATORS.radioInput(inputId));
    const radioTitle = this.page.locator(MVC_BASE_LOCATORS.radioTitle(inputId)).first();
    const labelFor = this.page.locator(MVC_BASE_LOCATORS.radioLabel(inputId)).last();

    if (await radioTitle.isVisible().catch(() => false)) {
      await radioTitle.scrollIntoViewIfNeeded();
      await radioTitle.click();
    } else if (await labelFor.isVisible().catch(() => false)) {
      await labelFor.scrollIntoViewIfNeeded();
      await labelFor.click();
    } else {
      await radioInput.click({ force: true });
    }

    const isInputRadio = await radioInput
      .evaluate((el) => el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'radio')
      .catch(() => false);

    if (isInputRadio && !(await radioInput.isChecked().catch(() => false))) {
      await radioInput.check({ force: true });
    }
  }

  /** Clicks an interactive ARIA radio button (`role="radio"` / custom toggle button). */
  protected async clickAriaRadio(locator: Locator): Promise<void> {
    await expect(locator).toBeVisible();
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
  }

  /** Formats `{ day, month, year }` parts as `DD/MM/YYYY` for MVC date text inputs. */
  protected formatSlashDate(day: string, month: string, year: string): string {
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
  }

  /** Waits for an MVC form POST redirect to reach `urlPattern` and for loaders to settle. */
  protected async settlePostNavigation(urlPattern: RegExp): Promise<void> {
    await expect(this.page).toHaveURL(urlPattern, { timeout: TIMEOUTS.navigation });
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
  }
}
