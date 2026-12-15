import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { SuperValuVetFeeTier } from '@typings/domain';
import { extractPrice, literalRegex } from '@utils/stringUtils';
import { MvcBasePage } from './MvcBasePage';

export type { SuperValuVetFeeTier };

const MVC_COVER_LOCATORS = {
  addPetButton: 'button.policy-btn',
  nextButton: '#btnStep3',
  selectedTierBox: '#selected.panel-cover-requirement',
  selectedTierMonthlyPrice: '#selected.panel-cover-requirement .panel-cover-requirement-title',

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
  private readonly selectedTierBox: Locator;
  private readonly selectedTierMonthlyPrice: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = this.heading(/Your Cover/i);
    this.addPetButton = page.locator(MVC_COVER_LOCATORS.addPetButton, { hasText: /Add Pet/i });
    this.nextButton = page.locator(MVC_COVER_LOCATORS.nextButton);
    this.selectedTierBox = page.locator(MVC_COVER_LOCATORS.selectedTierBox).first();
    this.selectedTierMonthlyPrice = page
      .locator(MVC_COVER_LOCATORS.selectedTierMonthlyPrice)
      .first();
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

  /** Reads and asserts the selected tier's displayed monthly EUR price (e.g. `€17.57`). */
  async getDisplayedMonthlyPrice(): Promise<string> {
    await expect(this.selectedTierMonthlyPrice).toBeVisible();
    const raw = (await this.selectedTierMonthlyPrice.innerText()).trim();
    const price = extractPrice(raw, '€');
    expect(price, `Expected a monthly EUR price in "${raw}" on Step 3.`).toBeTruthy();
    return price!;
  }

  /** Reads and asserts the selected tier's displayed annual EUR price (e.g. `€210.78`). */
  async getDisplayedAnnualPrice(): Promise<string> {
    await expect(this.selectedTierBox).toBeVisible();
    const raw = (await this.selectedTierBox.innerText()).trim();
    const annualMatch = raw.match(/Annual Price\s*(€\s?[\d,]+\.\d{2})/i);
    const price = annualMatch ? annualMatch[1].replace(/\s+/g, '') : undefined;
    expect(price, `Expected an annual EUR price in "${raw}" on Step 3.`).toBeTruthy();
    return price!;
  }

  /** Clicks `Add Pet` on Step 3 and waits for the Pet 2..N Step 1 form (`petIndex=N`). */
  async clickAddPet(): Promise<void> {
    await this.addPetButton.scrollIntoViewIfNeeded();
    await expect(this.addPetButton).toBeVisible();
    await this.addPetButton.click({ timeout: TIMEOUTS.navigation });
    await this.settlePostNavigation(/\/Quote\/Step1.*petIndex=\d+/i);
  }

  /** Advances from Step 3 (Your Cover) to Step 4 (Combined Summary & Payment). */
  async proceedToSummary(): Promise<void> {
    await this.nextButton.scrollIntoViewIfNeeded();
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click({ timeout: TIMEOUTS.navigation });
    await this.settlePostNavigation(/\/Quote\/Step4/i);
  }
}
