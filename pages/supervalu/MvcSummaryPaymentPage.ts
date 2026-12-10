import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../../config/timeouts';
import { GoCardlessDropin, type GoCardlessLaunchResult } from '../../components';
import {
  escapeRegex,
  extractPolicyNumbers,
  extractPrice,
  literalRegex,
} from '../../utils/stringUtils';
import { MvcBasePage } from './MvcBasePage';

export type MvcPaymentFrequency = 'monthly' | 'annual';

const MVC_SUMMARY_PAYMENT_LOCATORS = {
  form: '#SummaryForm',
  renewalAgreeRadio: '#renewalagreeBtn',
  assumptionsAgreeRadio: '#agreeBtn',
  monthlyLabel: 'label[for="select_Monthly"]',
  annualLabel: 'label[for="select_Annual"]',
  annualPaymentSection: '#annual_payment',
  monthlyPaymentDaySelect: '#MonthlyPaymentDate',
  monthlyNextButton: '#realex-pay-monthly-btn',
  annualDirectDebitPayButton: '#realex-pay-annually-dd-btn',
  confirmationContainer: 'main, #main, .main-content, body',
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
  private readonly monthlyLabel: Locator;
  private readonly annualLabel: Locator;
  private readonly annualPaymentSection: Locator;
  private readonly monthlyPaymentDaySelect: Locator;
  private readonly monthlyNextButton: Locator;
  private readonly annualDirectDebitPayButton: Locator;
  private readonly confirmationText: Locator;
  private readonly confirmationContainer: Locator;

  constructor(page: Page) {
    super(page);
    this.goCardless = new GoCardlessDropin(page);

    this.form = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.form);
    this.renewalAgreeRadio = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.renewalAgreeRadio);
    this.assumptionsAgreeRadio = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.assumptionsAgreeRadio);
    this.monthlyLabel = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.monthlyLabel).first();
    this.annualLabel = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.annualLabel).first();
    this.annualPaymentSection = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.annualPaymentSection);
    this.monthlyPaymentDaySelect = page.locator(
      MVC_SUMMARY_PAYMENT_LOCATORS.monthlyPaymentDaySelect,
    );
    this.monthlyNextButton = page.locator(MVC_SUMMARY_PAYMENT_LOCATORS.monthlyNextButton);
    this.annualDirectDebitPayButton = page.locator(
      MVC_SUMMARY_PAYMENT_LOCATORS.annualDirectDebitPayButton,
    );
    this.confirmationText = page
      .getByText(/Thank you|Policy.*confirmed|Policy Number|all set up|confirmation/i)
      .first();
    this.confirmationContainer = page
      .locator(MVC_SUMMARY_PAYMENT_LOCATORS.confirmationContainer)
      .first();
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

  /** Extracts the displayed EUR price from either the Monthly or Annual payment option label. */
  async getFrequencyDisplayedPrice(frequency: MvcPaymentFrequency): Promise<string> {
    const label = frequency === 'monthly' ? this.monthlyLabel : this.annualLabel;
    const labelText = await label.innerText().catch(() => '');
    return extractPrice(labelText, '€') ?? '';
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
  async launchDirectDebitDropin(frequency: MvcPaymentFrequency): Promise<GoCardlessLaunchResult> {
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
   * Waits for post-mandate confirmation and extracts valid slash-delimited Cover-More policy
   * numbers (e.g. `BIPETI2025JM/2026271/1`) while excluding footer codes like `SI-2000`.
   */
  async verifyPolicyIssuedSuccess(): Promise<string[]> {
    await this.waitForLoadersToSettle({
      appearTimeout: TIMEOUTS.loaderAppearMedium,
      timeout: TIMEOUTS.loader,
    });
    await this.dismissCookieConsentIfPresent();
    await expect(this.confirmationText).toBeVisible({ timeout: TIMEOUTS.dropinReady });

    const containerText = await this.confirmationContainer.innerText().catch(() => '');
    return extractPolicyNumbers(containerText);
  }
}
