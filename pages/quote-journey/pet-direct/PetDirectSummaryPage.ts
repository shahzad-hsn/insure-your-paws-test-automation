import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { UserScenario } from '@typings/testData';
import { escapeRegex, extractPrice, literalRegex } from '@utils/stringUtils';
import type { ISummaryPage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { PET_DIRECT_BASE_SELECTORS } from './PetDirectHomePage';

const PET_DIRECT_SUMMARY_LOCATORS = {
  firstNameInput: '#first_name',
  lastNameInput: '#last_name',
  mobileInput: '#mobile_number',
  emailInput: '#user_email',
  marketingYes: 'label[for="markeeting-yes"]',
  marketingNo: 'label[for="markeeting-no"]',
  autoRenewAgreeButton: 'button[name="auto_renew"]',
  assumptionsAgreeButton: '[data-id="assumptions_btn"]',
  nextButton: 'button.primary-next-btn[type="submit"]',
  totalSummaryValue: '.policy-summary-total-value',

  // Dynamic selector template
  dobField: (partIndex: 0 | 1 | 2) => `input[name="DOBInsurer-${partIndex}"]`,
} as const;

/** Pet Direct Ireland (v2) Step 3 — Summary of Cover & Policyholder Details. */
export class PetDirectSummaryPage extends QuoteJourneyBasePage implements ISummaryPage {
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
  private readonly totalSummaryValue: Locator;

  constructor(page: Page) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.pageHeading = this.heading('Summary of cover');
    this.firstNameInput = page.locator(PET_DIRECT_SUMMARY_LOCATORS.firstNameInput);
    this.lastNameInput = page.locator(PET_DIRECT_SUMMARY_LOCATORS.lastNameInput);
    this.mobileInput = page.locator(PET_DIRECT_SUMMARY_LOCATORS.mobileInput);
    this.emailInput = page.locator(PET_DIRECT_SUMMARY_LOCATORS.emailInput);
    this.marketingYesButton = page.locator(PET_DIRECT_SUMMARY_LOCATORS.marketingYes);
    this.marketingNoButton = page.locator(PET_DIRECT_SUMMARY_LOCATORS.marketingNo);
    this.autoRenewAgreeButton = page.locator(PET_DIRECT_SUMMARY_LOCATORS.autoRenewAgreeButton);
    this.agreeButton = page.locator(PET_DIRECT_SUMMARY_LOCATORS.assumptionsAgreeButton);
    this.nextButton = page.locator(PET_DIRECT_SUMMARY_LOCATORS.nextButton);
    this.totalSummaryValue = page.locator(PET_DIRECT_SUMMARY_LOCATORS.totalSummaryValue).first();
  }

  private dobField(partIndex: 0 | 1 | 2): Locator {
    return this.page.locator(PET_DIRECT_SUMMARY_LOCATORS.dobField(partIndex));
  }

  private petSummaryHeading(petName: string): Locator {
    return this.heading(new RegExp(`${escapeRegex(petName)}.*cover`, 'i'));
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Summary', /\/journey\/step3/);

    if (petNames.length > 0) {
      await this.verifyPetsInSummary(petNames);
    }
  }

  async verifyPetsInSummary(petNames: string[]): Promise<void> {
    if (petNames.length === 1) {
      await expect(this.page.getByText(literalRegex(petNames[0])).first()).toBeVisible();
      return;
    }

    for (const name of petNames) {
      await expect(this.petSummaryHeading(name).first()).toBeVisible();
    }
  }

  async getTotalMonthlyPriceText(): Promise<string> {
    await expect(this.totalSummaryValue).toBeVisible();
    const text = ((await this.totalSummaryValue.textContent()) ?? '').trim();
    const monthlyMatch = text.match(/([£€]\s?[\d,]+\.\d{2})\s*per month/i);
    if (monthlyMatch) {
      return monthlyMatch[1].replace(/\s+/g, '');
    }
    return extractPrice(text, '€') ?? text;
  }

  /** Strictly populates all required Step 3 owner fields, auto-renew toggle, and assumptions. */
  async fillOwnerDetails(user: UserScenario): Promise<void> {
    await expect(this.firstNameInput).toBeVisible({ timeout: TIMEOUTS.ui });
    await expect(this.lastNameInput).toBeVisible();
    await expect(this.mobileInput).toBeVisible();
    await expect(this.emailInput).toBeVisible();

    await this.firstNameInput.fill(user.firstName);
    await this.lastNameInput.fill(user.lastName);
    await this.mobileInput.fill(user.mobile);
    await this.emailInput.fill(user.email);

    await expect(this.dobField(0)).toBeVisible();
    await this.dobField(0).fill(user.dob.day);
    await this.dobField(1).fill(user.dob.month);
    await this.dobField(2).fill(user.dob.year);

    const marketingBtn = user.marketing ? this.marketingYesButton : this.marketingNoButton;
    await expect(marketingBtn).toBeVisible();
    await marketingBtn.click();

    await expect(this.autoRenewAgreeButton).toBeVisible();
    if ((await this.autoRenewAgreeButton.getAttribute('aria-pressed')) !== 'true') {
      await this.autoRenewAgreeButton.click();
    }

    await expect(this.agreeButton).toBeVisible();
    if ((await this.agreeButton.getAttribute('aria-pressed')) !== 'true') {
      await this.agreeButton.click();
    }
  }

  /** Pet Direct IE has no aggregator handoff; delegates to strict `fillOwnerDetails`. */
  async verifyAndCompletePrefilledOwnerDetails(user: UserScenario): Promise<void> {
    await this.fillOwnerDetails(user);
  }

  async proceedToPayment(): Promise<void> {
    await expect(this.nextButton).toBeEnabled();
    await this.nextButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
  }
}
