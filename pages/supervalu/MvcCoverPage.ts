import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../../config/timeouts';
import { extractPrice, literalRegex } from '../../utils/stringUtils';
import { MvcBasePage } from './MvcBasePage';

export type SuperValuVetFeeTier = '2000' | '4000' | '6000';

const MVC_COVER_LOCATORS = {
  addPetButton: 'button.policy-btn',
  nextButton: '#btnStep3',
  coverFormContainer: 'form[action*="Step4"], main, body',

  // Dynamic radio ID template
  vetFeeRadioId: (tier: SuperValuVetFeeTier) => `VetFee${tier}`,
} as const;

/**
 * SuperValu PetQuote MVC Step 3 — Your Cover (`/Quote/Step3`).
 * Presents €2,000 / €4,000 / €6,000 Lifetime Cover vet fee tiers and the `Add Pet` multi-pet loop.
 */
export class MvcCoverPage extends MvcBasePage {
  private readonly pageHeading: Locator;
  private readonly addPetButton: Locator;
  private readonly nextButton: Locator;
  private readonly coverFormContainer: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading(/Your Cover/i);
    this.addPetButton = page.locator(MVC_COVER_LOCATORS.addPetButton, { hasText: /Add Pet/i });
    this.nextButton = page.locator(MVC_COVER_LOCATORS.nextButton);
    this.coverFormContainer = page.locator(MVC_COVER_LOCATORS.coverFormContainer).first();
  }

  /** Verifies `/Quote/Step3` is rendered and optionally confirms the expected pet name appears. */
  async verifyLoaded(petName?: string): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
    await expect(this.page).toHaveURL(/\/Quote\/Step3/i);
    await expect(this.pageHeading).toBeVisible();
    await expect(this.nextButton).toBeVisible();

    if (petName) {
      await expect(this.page.getByText(literalRegex(petName)).first()).toBeVisible();
    }
  }

  /** Selects the requested vet-fee Lifetime Cover tier (`€2,000`, `€4,000`, or `€6,000`). */
  async selectVetFeeTier(tier: SuperValuVetFeeTier): Promise<void> {
    await this.clickStyledRadio(MVC_COVER_LOCATORS.vetFeeRadioId(tier));
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
  }

  /** Extracts the displayed monthly EUR quote price from the cover tier container. */
  async getDisplayedMonthlyPrice(): Promise<string> {
    const bodyText = await this.coverFormContainer.innerText();
    const monthlyMatch = bodyText.match(/(€\s?[\d,]+\.\d{2})\s*(?:a month|per month)/i);
    if (monthlyMatch) {
      return monthlyMatch[1].replace(/\s+/g, '');
    }
    return extractPrice(bodyText, '€') ?? '';
  }

  /** Clicks `Add Pet` on Step 3 and waits for the Pet 2..N Step 1 form (`petIndex=N`). */
  async clickAddPet(): Promise<void> {
    await this.addPetButton.scrollIntoViewIfNeeded();
    await expect(this.addPetButton).toBeVisible();
    await this.addPetButton.click();
    await this.settlePostNavigation(/\/Quote\/Step1.*petIndex=\d+/i);
  }

  /** Advances from Step 3 (Your Cover) to Step 4 (Combined Summary & Payment). */
  async proceedToSummary(): Promise<void> {
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.settlePostNavigation(/\/Quote\/Step4/i);
  }
}
