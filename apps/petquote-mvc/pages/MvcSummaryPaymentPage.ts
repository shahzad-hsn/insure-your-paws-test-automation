import { expect, type Locator, type Page } from '@playwright/test';
import { MvcBasePage } from './MvcBasePage';
import {
  GoCardlessDropin,
  type GoCardlessLaunchResult,
} from '../../../core/components/GoCardlessDropin';

export type MvcPaymentFrequency = 'monthly' | 'annual';

/**
 * PetQuote MVC Step 4 — Combined Summary of Cover & Payment Options (`/Quote/Step4`, `#SummaryForm`).
 * Reuses the shared `GoCardlessDropin` component for Monthly & Annual Direct Debit.
 */
export class MvcSummaryPaymentPage extends MvcBasePage {
  readonly goCardless: GoCardlessDropin;

  private readonly form: Locator;
  private readonly renewalAgreeRadio: Locator;
  private readonly assumptionsAgreeRadio: Locator;
  private readonly monthlyPaymentDaySelect: Locator;
  private readonly monthlyNextButton: Locator;
  private readonly annualDirectDebitPayButton: Locator;

  constructor(page: Page) {
    super(page);
    this.goCardless = new GoCardlessDropin(page);

    this.form = page.locator('#SummaryForm');
    this.renewalAgreeRadio = page.locator('#renewalagreeBtn');
    this.assumptionsAgreeRadio = page.locator('#agreeBtn');
    this.monthlyPaymentDaySelect = page.locator('#MonthlyPaymentDate');
    this.monthlyNextButton = page.locator('#realex-pay-monthly-btn');
    this.annualDirectDebitPayButton = page.locator('#realex-pay-annually-dd-btn');
  }

  async verifyLoaded(petNames: string[] = []): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 500 });
    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/Quote\/Step4/i);
    await expect(this.form).toBeVisible();

    for (const name of petNames) {
      await expect(this.page.getByText(new RegExp(name, 'i')).first()).toBeVisible();
    }
  }

  async acceptDeclarations(): Promise<void> {
    await this.clickAriaRadio(this.renewalAgreeRadio);
    await this.clickAriaRadio(this.assumptionsAgreeRadio);
  }

  async getFrequencyDisplayedPrice(frequency: MvcPaymentFrequency): Promise<string> {
    const labelText = await this.page
      .locator(frequency === 'monthly' ? 'label[for="select_Monthly"]' : 'label[for="select_Annual"]')
      .first()
      .innerText()
      .catch(() => '');
    const match = labelText.match(/€\s?[\d,]+\.\d{2}/);
    return match ? match[0].replace(/\s+/g, '') : '';
  }

  async selectMonthlyDirectDebit(paymentDay: string): Promise<string> {
    await this.clickStyledRadio('select_Monthly');
    await expect(this.monthlyPaymentDaySelect).toBeVisible({ timeout: 15000 });

    const optionMatch = await this.monthlyPaymentDaySelect
      .locator('option')
      .allTextContents()
      .then((opts) => opts.find((o) => new RegExp(`^\\s*${paymentDay}`, 'i').test(o.trim())));

    if (optionMatch) {
      await this.monthlyPaymentDaySelect.selectOption({ label: optionMatch.trim() });
    } else {
      await this.monthlyPaymentDaySelect.selectOption({ label: paymentDay });
    }

    await expect(this.monthlyNextButton).toBeVisible();
    await expect(this.monthlyNextButton).toBeEnabled();
    return (await this.monthlyPaymentDaySelect.locator('option:checked').innerText()).trim();
  }

  async selectAnnualDirectDebit(): Promise<void> {
    await this.clickStyledRadio('select_Annual');
    await expect(this.page.locator('#annual_payment')).toBeVisible({ timeout: 15000 });
    await this.clickStyledRadio('select_AnnualDirectDebit');
    await expect(this.annualDirectDebitPayButton).toBeVisible({ timeout: 15000 });
    await expect(this.annualDirectDebitPayButton).toBeEnabled();
  }

  async launchDirectDebitDropin(frequency: MvcPaymentFrequency): Promise<GoCardlessLaunchResult> {
    const triggerButton =
      frequency === 'monthly' ? this.monthlyNextButton : this.annualDirectDebitPayButton;

    await this.dismissCookieConsentIfPresent();
    await triggerButton.scrollIntoViewIfNeeded();
    await expect(triggerButton).toBeEnabled();

    return await this.goCardless.launchViaTrigger(
      async () => {
        await triggerButton.click();
      },
      /\/DirectDebit\/Index|\/DirectDebit|\/Payment/i,
      `SuperValu GoCardless Drop-in (${frequency})`,
    );
  }

  async verifyPolicyIssuedSuccess(): Promise<string[]> {
    await this.waitForLoadersToSettle({ appearTimeout: 1500, timeout: 90000 });
    await this.dismissCookieConsentIfPresent();

    const confirmationText = this.page
      .getByText(/Thank you|Policy.*confirmed|Policy Number|all set up|confirmation/i)
      .first();
    await expect(confirmationText).toBeVisible({ timeout: 60000 });

    const bodyText = await this.page.locator('body').innerText().catch(() => '');
    const matches = bodyText.match(/[A-Z]{2,}[0-9A-Z/-]{5,}/g) ?? [];
    return [...new Set(matches)].slice(0, 5);
  }
}
