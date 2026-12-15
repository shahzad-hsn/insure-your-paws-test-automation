import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { GoCardlessDropin, type GoCardlessLaunchResult } from '@components';
import type { PaymentFrequency } from '@typings/domain';
import { escapeRegex, extractPolicyNumbers, extractPrice, literalRegex } from '@utils/stringUtils';
import { MvcBasePage } from './MvcBasePage';

const MVC_SUMMARY_PAYMENT_LOCATORS = {
  form: '#SummaryForm',
  renewalAgreeRadio: '#renewalagreeBtn',
  assumptionsAgreeRadio: '#agreeBtn',
  monthlyPriceValue: '#monthly_box .option-price',
  annualPriceValue: '#annual_box .option-price',
  annualPaymentSection: '#annual_payment',
  monthlyPaymentDaySelect: '#MonthlyPaymentDate',
  monthlyNextButton: '#realex-pay-monthly-btn',
  annualDirectDebitPayButton: '#realex-pay-annually-dd-btn',
  // Scoped to the confirmation content container (excludes <footer> underwriter address)
  confirmationContainer: '#container-table .grid-container-internal',
} as const;

/**
 * SuperValu PetQuote MVC Step 4 — Combined Summary of Cover & Payment Options (`/Quote/Step4`).
 * Composes the shared `GoCardlessDropin` component for Monthly & Annual SEPA Direct Debit.
 */
export class MvcSummaryPaymentPage extends MvcBasePage {
  readonly goCardless: GoCardlessDropin;

  private readonly form: Locator;
  private readonly renewalAgreeRadio: Locator;
  private readonly assumptionsAgreeRadio: Locator;
  private readonly monthlyPriceValue: Locator;
  private readonly annualPriceValue: Locator;
  private readonly annualPaymentSection: Locator;
  private readonly monthlyPaymentDaySelect: Locator;
  private readonly monthlyNextButton: Locator;
  private readonly annualDirectDebitPayButton: Locator;
  private readonly confirmationHeading: Locator;
  private readonly confirmationContainer: Locator;
  private readonly policySetUpText: Locator;
  private readonly emailDocsText: Locator;

  constructor(page: Page) {
    super(page);
    this.goCardless = new GoCardlessDropin(page, this.getLoaderLocators());

    this.form = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.form);
    this.renewalAgreeRadio = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.renewalAgreeRadio);
    this.assumptionsAgreeRadio = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.assumptionsAgreeRadio);
    this.monthlyPriceValue = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.monthlyPriceValue).first();
    this.annualPriceValue = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.annualPriceValue).first();
    this.annualPaymentSection = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.annualPaymentSection);
    this.monthlyPaymentDaySelect = page.locator(
      MVC_SUMMARY_PAYMENT_LOCATORS.monthlyPaymentDaySelect,
    );
    this.monthlyNextButton = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.monthlyNextButton);
    this.annualDirectDebitPayButton = page.locator(
      MVC_SUMMARY_PAYMENT_LOCATORS.annualDirectDebitPayButton,
    );

    this.confirmationContainer = page
      .locator(MVC_SUMMARY_PAYMENT_LOCATORS.confirmationContainer)
      .first();
    this.confirmationHeading = this.heading("You're good to go!");
    // Multi-pet confirmation renders one paragraph per pet ("Whiskers's policy... Your policy number is ...")
    this.policySetUpText = this.confirmationContainer.getByText(/Your policy number is/i).first();
    this.emailDocsText = this.confirmationContainer.getByText(/email you your policy documents/i);
  }

  /** Verifies `/Quote/Step4` (`#SummaryForm`) is loaded and lists every pet in the quote. */
  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });
    await expect(this.page).toHaveURL(/\/Quote\/Step4/i);
    await expect(this.form).toBeVisible();

    for (const name of petNames) {
      await expect(this.page.getByText(literalRegex(name)).first()).toBeVisible();
    }
  }

  /** Accepts both required Step 4 policy renewal and assumptions declarations. */
  async acceptDeclarations(): Promise<void> {
    await this.clickAriaRadio(this.renewalAgreeRadio);
    await this.clickAriaRadio(this.assumptionsAgreeRadio);
  }

  /**
   * Reads and asserts the displayed EUR price from `#monthly_box .option-price`
   * or `#annual_box .option-price` on Step 4 (never silently returns an empty string).
   */
  async getFrequencyDisplayedPrice(frequency: PaymentFrequency): Promise<string> {
    const priceLocator = frequency === 'monthly' ? this.monthlyPriceValue : this.annualPriceValue;
    await expect(priceLocator).toBeVisible();
    const raw = (await priceLocator.innerText()).trim();
    const extracted = extractPrice(raw, '€');
    expect(
      extracted,
      `Expected a valid EUR ${frequency} price in "${raw}" on SuperValu Step 4.`,
    ).toBeTruthy();
    return extracted!;
  }

  /** Selects Monthly Direct Debit, picks the requested collection day, and returns the label. */
  async selectMonthlyDirectDebit(paymentDay: string): Promise<string> {
    await this.clickStyledRadio('select_Monthly');
    await expect(this.monthlyPaymentDaySelect).toBeVisible({ timeout: TIMEOUTS.ui });

    const dayPattern = new RegExp(`^\\s*${escapeRegex(paymentDay)}`, 'i');
    const optionMatch = await this.monthlyPaymentDaySelect
      .locator('option')
      .allTextContents()
      .then((opts) => opts.find((o) => dayPattern.test(o.trim())));

    if (optionMatch) {
      await this.monthlyPaymentDaySelect.selectOption({ label: optionMatch.trim() });
    } else {
      await this.monthlyPaymentDaySelect.selectOption({ label: paymentDay });
    }

    await expect(this.monthlyNextButton).toBeVisible();
    await expect(this.monthlyNextButton).toBeEnabled();
    return (await this.monthlyPaymentDaySelect.locator('option:checked').innerText()).trim();
  }

  /** Selects Annual payment frequency and chooses the Annual Direct Debit sub-option. */
  async selectAnnualDirectDebit(): Promise<void> {
    await this.clickStyledRadio('select_Annual');
    await expect(this.annualPaymentSection).toBeVisible({ timeout: TIMEOUTS.ui });
    await this.clickStyledRadio('select_AnnualDirectDebit');
    await expect(this.annualDirectDebitPayButton).toBeVisible({ timeout: TIMEOUTS.ui });
    await expect(this.annualDirectDebitPayButton).toBeEnabled();
  }

  /**
   * Clicks the Monthly or Annual Direct Debit CTA and waits for PetQuote's
   * `POST /DirectDebit/Index` endpoint and GoCardless Drop-in iframe readiness.
   */
  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<GoCardlessLaunchResult> {
    const triggerButton =
      frequency === 'monthly' ? this.monthlyNextButton : this.annualDirectDebitPayButton;

    await triggerButton.scrollIntoViewIfNeeded();
    await expect(triggerButton).toBeEnabled();

    return await this.goCardless.launchViaTrigger(
      async () => {
        await triggerButton.click();
      },
      /\/DirectDebit\/Index/i,
      `SuperValu GoCardless Drop-in (${frequency})`,
    );
  }

  /**
   * Verifies SuperValu redirected to `/DirectDebit/Confirmation`, asserts the
   * `"You're good to go!"` heading and policy confirmation copy inside
   * `#container-table .grid-container-internal`, extracts issued policy numbers,
   * and asserts exactly `expectedPetCount` policy numbers were issued (1 per pet).
   */
  async verifyPolicyIssuedSuccess(expectedPetCount = 1): Promise<string[]> {
    await expect(this.page).toHaveURL(/\/DirectDebit\/Confirmation/i, {
      timeout: TIMEOUTS.dropinReady,
    });
    await this.waitForLoadersToSettle({
      appearTimeout: TIMEOUTS.loaderAppearMedium,
      timeout: TIMEOUTS.loader,
    });
    await this.dismissCookieConsentIfPresent();

    await expect(this.confirmationHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.policySetUpText).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.emailDocsText).toBeVisible({ timeout: TIMEOUTS.paymentUi });

    const containerText = await this.confirmationContainer.innerText();
    const policyNumbers = extractPolicyNumbers(containerText);
    expect(
      policyNumbers,
      `Expected ${expectedPetCount} issued policy number(s) on SuperValu confirmation page, found ${policyNumbers.length}.`,
    ).toHaveLength(expectedPetCount);

    return policyNumbers;
  }
}
