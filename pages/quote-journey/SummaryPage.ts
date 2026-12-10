import { expect, type Locator, type Page } from '@playwright/test';
import type { BrandKey } from '../../config/brands';
import { TIMEOUTS } from '../../config/timeouts';
import type { UserScenario } from '../../types/testData';
import { escapeRegex, extractPrice, literalRegex } from '../../utils/stringUtils';
import { QuoteJourneyBasePage } from './QuoteJourneyBasePage';

/**
 * Single-source locator registry for Step 3 (Summary & Policyholder Details).
 * Plain strings are shared identically by UK (`iyp`) and Ireland (`pet-direct`).
 */
const SUMMARY_LOCATORS = {
  firstNameInput: {
    iyp: '[data-id="first_name_fld"]',
    'pet-direct': '#first_name',
  },
  lastNameInput: {
    iyp: '[data-id="surname_fld"]',
    'pet-direct': '#last_name',
  },
  mobileInput: {
    iyp: '[data-id="mobile_number_fld"]',
    'pet-direct': '#mobile_number',
  },
  emailInput: {
    iyp: '[data-id="email_address_fld"]',
    'pet-direct': '#user_email',
  },
  marketingYes: {
    iyp: '[data-id="marketing_yes_btn"]',
    'pet-direct': 'label[for="markeeting-yes"]',
  },
  marketingNo: {
    iyp: '[data-id="marketing_no_btn"]',
    'pet-direct': 'label[for="markeeting-no"]',
  },
  autoRenewAgreeButton: 'button[name="auto_renew"]',
  assumptionsAgreeButton: '[data-id="assumptions_btn"]',
  nextButton: {
    iyp: '[data-id="next1_btn"]',
    'pet-direct': 'button.primary-next-btn[type="submit"]',
  },
  totalMonthlyPriceValue: {
    iyp: '.info-desc',
    'pet-direct': '.policy-summary-total-value',
  },

  // Dynamic selector templates
  dobField: (partIndex: 0 | 1 | 2) => `input[name="DOBInsurer-${partIndex}"]`,
} as const;

/**
 * Quote Journey Step 3 — Summary of Cover & Policyholder Details.
 * Resolves UK v1 vs Ireland v2 selectors via `SUMMARY_LOCATORS`.
 */
export class SummaryPage extends QuoteJourneyBasePage {
  private readonly pageHeading: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly marketingYesButton: Locator;
  private readonly marketingNoButton: Locator;
  private readonly autoRenewAgreeButton: Locator;
  private readonly agreeButton: Locator;
  private readonly nextButton: Locator;
  private readonly v2TotalSummaryValue: Locator;

  constructor(page: Page, brandKey: BrandKey = 'iyp-direct') {
    super(page, brandKey);
    this.pageHeading = this.heading('Summary of cover');
    this.firstNameInput = this.byBrand(SUMMARY_LOCATORS.firstNameInput);
    this.lastNameInput = this.byBrand(SUMMARY_LOCATORS.lastNameInput);
    this.mobileInput = this.byBrand(SUMMARY_LOCATORS.mobileInput);
    this.emailInput = this.byBrand(SUMMARY_LOCATORS.emailInput);
    this.marketingYesButton = this.byBrand(SUMMARY_LOCATORS.marketingYes);
    this.marketingNoButton = this.byBrand(SUMMARY_LOCATORS.marketingNo);
    this.autoRenewAgreeButton = this.byBrand(SUMMARY_LOCATORS.autoRenewAgreeButton);
    this.agreeButton = this.byBrand(SUMMARY_LOCATORS.assumptionsAgreeButton);
    this.nextButton = this.byBrand(SUMMARY_LOCATORS.nextButton);
    this.v2TotalSummaryValue = this.byBrand(SUMMARY_LOCATORS.totalMonthlyPriceValue).first();
  }

  private dobField(partIndex: 0 | 1 | 2): Locator {
    return this.page.locator(SUMMARY_LOCATORS.dobField(partIndex));
  }

  private iypSummaryRowValue(label: string | RegExp): Locator {
    return this.page
      .locator('div')
      .filter({ has: this.heading(label) })
      .last()
      .locator(this.selector(SUMMARY_LOCATORS.totalMonthlyPriceValue))
      .first();
  }

  private petSummaryHeading(petName: string): Locator {
    const escaped = escapeRegex(petName);
    const pattern = this.isPetDirect
      ? new RegExp(`${escaped}.*cover`, 'i')
      : new RegExp(`Cover for\\s+${escaped}`, 'i');
    return this.heading(pattern);
  }

  /** Verifies Step 3 is loaded and displays all pets included in the quote. */
  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Summary', /\/journey\/step3/);

    if (petNames.length > 0) {
      await this.verifyPetsInSummary(petNames);
    }
  }

  /** Confirms every pet name from Step 1 is carried into the cover summary. */
  async verifyPetsInSummary(petNames: string[]): Promise<void> {
    if (petNames.length === 1) {
      await expect(this.page.getByText(literalRegex(petNames[0])).first()).toBeVisible();
      return;
    }

    for (const name of petNames) {
      await expect(this.petSummaryHeading(name).first()).toBeVisible();
    }
  }

  /**
   * Reads the summary total monthly price across both UI engines:
   * - Ireland v2 renders a combined string (e.g. `€32.10 per month`) in `.policy-summary-total-value`.
   * - UK v1 renders a dedicated "Total Monthly Price" row inside `.info-desc`.
   */
  async getTotalMonthlyPriceText(): Promise<string> {
    if (this.isPetDirect) {
      await expect(this.v2TotalSummaryValue).toBeVisible();
      const text = ((await this.v2TotalSummaryValue.textContent()) ?? '').trim();
      const monthlyMatch = text.match(/([£€]\s?[\d,]+\.\d{2})\s*per month/i);
      if (monthlyMatch) {
        return monthlyMatch[1].replace(/\s+/g, '');
      }
      return extractPrice(text) ?? text;
    }

    const priceLocator = this.iypSummaryRowValue('Total Monthly Price');
    await expect(priceLocator).toBeVisible();
    return ((await priceLocator.textContent()) ?? '').trim();
  }

  /**
   * Populates policyholder personal details, marketing preference, and required declarations.
   * Uses `fillIfEmpty()` so fields already pre-populated by a Compare the Market aggregator
   * handoff are preserved rather than overwritten, while first asserting the owner form loaded.
   */
  async fillOwnerDetails(user: UserScenario): Promise<void> {
    await expect(this.firstNameInput.or(this.emailInput).first()).toBeVisible({
      timeout: TIMEOUTS.ui,
    });

    await this.fillIfEmpty(this.firstNameInput, user.firstName);
    await this.fillIfEmpty(this.lastNameInput, user.lastName);
    await this.fillIfEmpty(this.mobileInput, user.mobile);
    await this.fillIfEmpty(this.emailInput, user.email);

    await this.fillIfEmpty(this.dobField(0), user.dob.day);
    await this.fillIfEmpty(this.dobField(1), user.dob.month);
    await this.fillIfEmpty(this.dobField(2), user.dob.year);

    const marketingBtn = user.marketing ? this.marketingYesButton : this.marketingNoButton;
    await marketingBtn.click();

    if (this.isPetDirect && (await this.autoRenewAgreeButton.isVisible().catch(() => false))) {
      const alreadyPressed =
        (await this.autoRenewAgreeButton.getAttribute('aria-pressed')) === 'true';
      if (!alreadyPressed) {
        await this.autoRenewAgreeButton.click();
      }
    }

    await expect(this.agreeButton).toBeVisible();
    const agreeAlreadyPressed = (await this.agreeButton.getAttribute('aria-pressed')) === 'true';
    if (!agreeAlreadyPressed) {
      await this.agreeButton.click();
    }
  }

  /** Submits Step 3 and waits for Step 4 (`/journey/step4`) to activate. */
  async proceedToPayment(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
  }
}
