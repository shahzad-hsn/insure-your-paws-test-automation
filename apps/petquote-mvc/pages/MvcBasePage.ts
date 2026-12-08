import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';

/**
 * Shared base page for ASP.NET MVC PetQuote apps (e.g. SuperValu Pet Insurance IE).
 * Handles Zurb Foundation hidden styled radios, persistent OneTrust re-appearance across POST
 * navigations, and `/Content/images/loadingcat.gif` loaders.
 */
export abstract class MvcBasePage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * Clicks a Foundation/PetQuote styled radio control whose underlying `<input id="...">`
   * is visually hidden beneath a `<label>` / `<span class="radiotitle">`.
   */
  protected async clickStyledRadio(inputId: string): Promise<void> {
    await this.dismissCookieConsentIfPresent();

    const radioInput = this.page.locator(`#${inputId}`);
    const radioTitle = this.page.locator(`label[for="${inputId}"] .radiotitle`).first();
    const labelFor = this.page.locator(`label[for="${inputId}"]`).last();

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

  /** Clicks an ARIA role="radio" toggle div (e.g. `#renewalagreeBtn`, `#agreeBtn`). */
  protected async clickAriaRadio(locator: Locator): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await expect(locator).toBeVisible();
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
  }

  /** Formats a DD/MM/YYYY date string suitable for jQuery UI / a11y-datepicker inputs. */
  protected formatSlashDate(day: string, month: string, year: string): string {
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
  }

  protected async settlePostNavigation(urlPattern: RegExp): Promise<void> {
    await expect(this.page).toHaveURL(urlPattern, { timeout: 60000 });
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await this.dismissCookieConsentIfPresent();
  }
}
