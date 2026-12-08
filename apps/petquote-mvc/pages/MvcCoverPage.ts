import { expect, type Locator, type Page } from '@playwright/test';
import { MvcBasePage } from './MvcBasePage';

export type SuperValuVetFeeTier = '2000' | '4000' | '6000';

/**
 * PetQuote MVC Step 3 — Your Cover (`/Quote/Step3`).
 * Presents €2,000 / €4,000 / €6,000 Lifetime Cover vet fee tiers and the `Add Pet` multi-pet loop.
 */
export class MvcCoverPage extends MvcBasePage {
  private readonly pageHeading: Locator;
  private readonly addPetButton: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading(/Your Cover/i);
    this.addPetButton = page.locator('button.policy-btn', { hasText: /Add Pet/i });
    this.nextButton = page.locator('#btnStep3');
  }

  async verifyLoaded(petName?: string): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 500 });
    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/Quote\/Step3/i);
    await expect(this.pageHeading).toBeVisible();
    await expect(this.nextButton).toBeVisible();

    if (petName) {
      await expect(this.page.getByText(new RegExp(petName, 'i')).first()).toBeVisible();
    }
  }

  async selectVetFeeTier(tier: SuperValuVetFeeTier): Promise<void> {
    await this.clickStyledRadio(`VetFee${tier}`);
    await this.waitForLoadersToSettle({ appearTimeout: 500 });
  }

  async getDisplayedMonthlyPrice(): Promise<string> {
    const bodyText = await this.page.locator('form[action*="Step4"], main, body').first().innerText();
    const match = bodyText.match(/(€\s?[\d,]+\.\d{2})\s*(?:a month|per month)/i);
    return match ? match[1].replace(/\s+/g, '') : '';
  }

  async clickAddPet(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await this.addPetButton.scrollIntoViewIfNeeded();
    await expect(this.addPetButton).toBeVisible();
    await this.addPetButton.click();
    await this.settlePostNavigation(/\/Quote\/Step1.*petIndex=\d+/i);
  }

  async proceedToSummary(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.settlePostNavigation(/\/Quote\/Step4/i);
  }
}
