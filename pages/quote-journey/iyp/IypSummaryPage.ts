import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { UserScenario } from '@typings/testData';
import { escapeRegex, literalRegex } from '@utils/stringUtils';
import type { ISummaryPage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { IYP_BASE_SELECTORS } from './IypHomePage';

const IYP_SUMMARY_LOCATORS = {
  firstNameInput: '[data-id="first_name_fld"]',
  lastNameInput: '[data-id="surname_fld"]',
  mobileInput: '[data-id="mobile_number_fld"]',
  emailInput: '[data-id="email_address_fld"]',
  marketingYes: '[data-id="marketing_yes_btn"]',
  marketingNo: '[data-id="marketing_no_btn"]',
  assumptionsAgreeButton: '[data-id="assumptions_btn"]',
  nextButton: '[data-id="next1_btn"]',
  summaryRowValue: '.info-desc',

  // Dynamic selector template
  dobField: (partIndex: 0 | 1 | 2) => `input[name="DOBInsurer-${partIndex}"]`,
} as const;

/** Insure Your Paws UK (v1) Step 3 — Summary of Cover & Policyholder Details. */
export class IypSummaryPage extends QuoteJourneyBasePage implements ISummaryPage {
  private readonly pageHeading: Locator;
  private readonly firstNameInput: Locator;
  private readonly lastNameInput: Locator;
  private readonly mobileInput: Locator;
  private readonly emailInput: Locator;
  private readonly marketingYesButton: Locator;
  private readonly marketingNoButton: Locator;
  private readonly agreeButton: Locator;
  private readonly nextButton: Locator;

  constructor(page: Page) {
    super(page, IYP_BASE_SELECTORS);
    this.pageHeading = this.heading('Summary of cover');
    this.firstNameInput = page.locator(IYP_SUMMARY_LOCATORS.firstNameInput);
    this.lastNameInput = page.locator(IYP_SUMMARY_LOCATORS.lastNameInput);
    this.mobileInput = page.locator(IYP_SUMMARY_LOCATORS.mobileInput);
    this.emailInput = page.locator(IYP_SUMMARY_LOCATORS.emailInput);
    this.marketingYesButton = page.locator(IYP_SUMMARY_LOCATORS.marketingYes);
    this.marketingNoButton = page.locator(IYP_SUMMARY_LOCATORS.marketingNo);
    this.agreeButton = page.locator(IYP_SUMMARY_LOCATORS.assumptionsAgreeButton);
    this.nextButton = page.locator(IYP_SUMMARY_LOCATORS.nextButton);
  }

  private dobField(partIndex: 0 | 1 | 2): Locator {
    return this.page.locator(IYP_SUMMARY_LOCATORS.dobField(partIndex));
  }

  private summaryRowValue(label: string | RegExp): Locator {
    return this.page
      .locator('div')
      .filter({ has: this.heading(label) })
      .last()
      .locator(IYP_SUMMARY_LOCATORS.summaryRowValue)
      .first();
  }

  private petSummaryHeading(petName: string): Locator {
    return this.heading(new RegExp(`Cover for\\s+${escapeRegex(petName)}`, 'i'));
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
    const priceLocator = this.summaryRowValue('Total Monthly Price');
    await expect(priceLocator).toBeVisible();
    return ((await priceLocator.textContent()) ?? '').trim();
  }

  /** Strictly populates all required Step 3 owner fields on direct IYP journeys. */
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

    await this.confirmMarketingAndDeclarations(user.marketing);
  }

  /** Returns true if CTM or prior steps pre-populated any policyholder identity field. */
  async hasPrefilledOwnerDetails(): Promise<boolean> {
    await expect(this.firstNameInput).toBeVisible({ timeout: TIMEOUTS.ui });
    const first = (await this.firstNameInput.inputValue()).trim();
    const last = (await this.lastNameInput.inputValue()).trim();
    const email = (await this.emailInput.inputValue()).trim();
    return Boolean(first || last || email);
  }

  /**
   * Used after Compare the Market (CTM) handoff: verifies CTM pre-populated customer
   * identity data, fills only genuinely omitted fields, and asserts all required fields are set.
   */
  async verifyAndCompletePrefilledOwnerDetails(user: UserScenario): Promise<void> {
    await expect(this.firstNameInput).toBeVisible({ timeout: TIMEOUTS.ui });
    await expect(this.lastNameInput).toBeVisible();
    await expect(this.mobileInput).toBeVisible();
    await expect(this.emailInput).toBeVisible();

    const prefilledFirstName = (await this.firstNameInput.inputValue()).trim();
    const prefilledLastName = (await this.lastNameInput.inputValue()).trim();
    const prefilledEmail = (await this.emailInput.inputValue()).trim();
    const prefilledMobile = (await this.mobileInput.inputValue()).trim();

    expect(
      Boolean(prefilledFirstName || prefilledLastName || prefilledEmail),
      'Expected Compare the Market handoff to pre-populate customer identity fields on Step 3.',
    ).toBe(true);

    if (this.isMissingOrPlaceholder(prefilledFirstName))
      await this.firstNameInput.fill(user.firstName);
    if (this.isMissingOrPlaceholder(prefilledLastName))
      await this.lastNameInput.fill(user.lastName);
    if (
      this.isMissingOrPlaceholder(prefilledMobile) ||
      prefilledMobile.replace(/\D/g, '').length < 7
    ) {
      await this.mobileInput.fill(user.mobile);
    }
    if (this.isMissingOrPlaceholder(prefilledEmail)) await this.emailInput.fill(user.email);

    await expect(this.dobField(0)).toBeVisible();
    if (!(await this.dobField(0).inputValue()).trim()) await this.dobField(0).fill(user.dob.day);
    if (!(await this.dobField(1).inputValue()).trim()) await this.dobField(1).fill(user.dob.month);
    if (!(await this.dobField(2).inputValue()).trim()) await this.dobField(2).fill(user.dob.year);

    await expect(this.firstNameInput).not.toHaveValue('');
    await expect(this.lastNameInput).not.toHaveValue('');
    await expect(this.mobileInput).not.toHaveValue('');
    await expect(this.emailInput).not.toHaveValue('');

    await this.confirmMarketingAndDeclarations(user.marketing);
  }

  private isMissingOrPlaceholder(value: string): boolean {
    const trimmed = value.trim();
    return !trimmed || /^not provided$/i.test(trimmed);
  }

  private async confirmMarketingAndDeclarations(marketing?: boolean): Promise<void> {
    const marketingBtn = marketing ? this.marketingYesButton : this.marketingNoButton;
    await expect(marketingBtn).toBeVisible();
    await marketingBtn.click();

    await expect(this.agreeButton).toBeVisible();
    const agreeAlreadyPressed = (await this.agreeButton.getAttribute('aria-pressed')) === 'true';
    if (!agreeAlreadyPressed) {
      await this.agreeButton.click();
    }
  }

  /**
   * Submits Step 3 and advances to Step 4 (`/journey/step4`).
   * Retries once if IYP staging transiently fails the Step 3 `getnewquote` call (either
   * showing "experiencing a technical issue" or staying silently on Step 3 after a 502/CORS
   * hiccup). Safe because no payment or policy is created on Step 3.
   */
  async proceedToPayment(): Promise<void> {
    const technicalIssueBanner = this.page.getByText(/experiencing a technical issue/i);

    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(this.nextButton).toBeEnabled();
      await this.nextButton.click();
      await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearMedium });

      const reachedStep4 = await this.page
        .waitForURL(/\/journey\/step4/i, { timeout: TIMEOUTS.shortUi })
        .then(() => true)
        .catch(() => false);

      if (reachedStep4) {
        break;
      }

      if (attempt === 1) {
        if (await technicalIssueBanner.isVisible().catch(() => false)) {
          throw new Error(
            'IYP staging returned "Sorry, we are currently experiencing a technical issue" on Step 3 after retry.',
          );
        }
        break;
      }
    }

    await this.verifyActiveStep('Pay', /\/journey\/step4/);
  }
}
