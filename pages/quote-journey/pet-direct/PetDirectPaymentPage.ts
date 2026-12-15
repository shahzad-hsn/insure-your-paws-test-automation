import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import {
  BluePaymentsCardForm,
  GoCardlessDropin,
  MentionMeModal,
  type GoCardlessLaunchResult,
} from '@components';
import type { AnnualPaymentMethod, PaymentFrequency } from '@typings/domain';
import type { CardPaymentDetails } from '@typings/testData';
import { extractPolicyNumbers } from '@utils/stringUtils';
import type { IPaymentPage } from '../contracts';
import { QuoteJourneyBasePage } from '../QuoteJourneyBasePage';
import { PET_DIRECT_BASE_SELECTORS } from './PetDirectHomePage';

const PET_DIRECT_PAYMENT_LOCATORS = {
  payAnnuallyButton: '[data-id="pay_annually_btn"]',
  payMonthlyButton: '[data-id="pay_monthly_btn"]',
  frequencyCard: '.step4-payment-select-btn',
  frequencyPrice: '.step4-btn-price',
  mainContent: 'main',
} as const;

/** Pet Direct Ireland (v2) Step 4 — Payment & Policy Confirmation. */
export class PetDirectPaymentPage extends QuoteJourneyBasePage implements IPaymentPage {
  readonly goCardless: GoCardlessDropin;
  readonly cardForm: BluePaymentsCardForm;
  readonly mentionMe: MentionMeModal;

  private readonly pageHeading: Locator;
  private readonly payAnnuallyButton: Locator;
  private readonly payMonthlyButton: Locator;
  private readonly setupDirectDebitButton: Locator;
  private readonly monthlyDateLabel: Locator;
  private readonly successHeading: Locator;
  private readonly policySetupText: Locator;
  private readonly policyNumberText: Locator;
  private readonly emailDocsText: Locator;
  private readonly mainContainer: Locator;

  constructor(page: Page) {
    super(page, PET_DIRECT_BASE_SELECTORS);
    this.goCardless = new GoCardlessDropin(page, this.getLoaderLocators());
    this.cardForm = new BluePaymentsCardForm(page);
    this.mentionMe = new MentionMeModal(page);

    this.pageHeading = this.heading('Make a payment');
    this.payAnnuallyButton = page.locator(PET_DIRECT_PAYMENT_LOCATORS.payAnnuallyButton);
    this.payMonthlyButton = page.locator(PET_DIRECT_PAYMENT_LOCATORS.payMonthlyButton);
    this.setupDirectDebitButton = this.button('Set Up Direct Debit');
    this.monthlyDateLabel = this.heading(/Monthly payment date/i).or(
      page.getByText(/Monthly payment date/i),
    );

    this.successHeading = this.heading("You're good to go!");
    this.policySetupText = page.getByText(/polic(y|ies) (is|are) all set up/i);
    this.policyNumberText = page.getByText(/Your policy number/i);
    this.emailDocsText = page.getByText(/email you your policy documents/i);
    this.mainContainer = page.locator(PET_DIRECT_PAYMENT_LOCATORS.mainContent);
  }

  private frequencyButton(frequency: PaymentFrequency): Locator {
    return frequency === 'annual' ? this.payAnnuallyButton : this.payMonthlyButton;
  }

  private frequencyCardPrice(frequency: PaymentFrequency): Locator {
    return this.page
      .locator(PET_DIRECT_PAYMENT_LOCATORS.frequencyCard)
      .filter({ has: this.frequencyButton(frequency) })
      .locator(PET_DIRECT_PAYMENT_LOCATORS.frequencyPrice)
      .first();
  }

  private annualMethodButton(method: AnnualPaymentMethod): Locator {
    return this.button(method, true);
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
    await expect(this.payAnnuallyButton).toBeVisible();
    await expect(this.payMonthlyButton).toBeVisible();
  }

  async getFrequencyPriceText(frequency: PaymentFrequency): Promise<string> {
    const price = this.frequencyCardPrice(frequency);
    await expect(price).toBeVisible();
    return ((await price.textContent()) ?? '').trim();
  }

  async selectFrequency(frequency: PaymentFrequency): Promise<void> {
    const btn = this.frequencyButton(frequency);
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(btn).toHaveText(/Selected/i);

    if (frequency === 'monthly') {
      await expect(this.monthlyDateLabel.first()).toBeVisible();
      await expect(this.reactSelectControl('monthlyPaymentDate')).toBeVisible();
    } else {
      await expect(this.annualMethodButton('Card')).toBeVisible();
      await expect(this.annualMethodButton('Direct Debit')).toBeVisible();
    }
  }

  async selectMonthlyPaymentDate(option: string | RegExp | number = 0): Promise<string> {
    const selected = await this.selectReactSelectOption('monthlyPaymentDate', option);
    await expect(this.setupDirectDebitButton).toBeEnabled();
    return selected;
  }

  /** Ireland v2 Monthly Direct Debit does not render UK's "11 payments of..." schedule notice. */
  async verifyMonthlyScheduleMatches(_monthlyPrice: string): Promise<void> {
    // Intentionally a no-op on Ireland v2
  }

  async selectAnnualMethod(method: AnnualPaymentMethod): Promise<void> {
    if (method === 'Pay by bank') {
      throw new Error('Pet Direct Ireland does not offer Pay by bank.');
    }

    const methodBtn = this.annualMethodButton(method);
    await expect(methodBtn).toBeVisible();

    if (method === 'Card') {
      await this.runWithApiAndLoader(
        async () => {
          await methodBtn.click();
        },
        {
          urlPattern: /\/card\/payment\/initialize/i,
          method: 'POST',
          appearTimeout: TIMEOUTS.loaderAppearMedium,
        },
      );
      await this.cardForm.verifyVisible();
      return;
    }

    await methodBtn.click();
    await expect(this.setupDirectDebitButton).toBeVisible();
    await expect(this.setupDirectDebitButton).toBeEnabled();
  }

  async fillAndSubmitCardPayment(card: CardPaymentDetails): Promise<string> {
    const expiry = await this.cardForm.fillDetails(card);
    await this.cardForm.submit(async () => {
      await this.waitForLoadersToSettle({
        appearTimeout: TIMEOUTS.loaderAppearLong,
        timeout: TIMEOUTS.loader,
      });
    });
    return expiry;
  }

  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<GoCardlessLaunchResult> {
    await expect(this.setupDirectDebitButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.setupDirectDebitButton.click();
      },
      /\/payment\/(?:process|setup-direct-debit)/i,
      `Pet Direct IE GoCardless Direct Debit Drop-in (${frequency})`,
    );
  }

  async launchPayByBankDropin(): Promise<GoCardlessLaunchResult> {
    throw new Error('Pet Direct Ireland does not offer Pay by bank.');
  }

  async verifyPolicyIssuedSuccess(expectedPetCount = 1): Promise<string[]> {
    await expect(this.successHeading).toBeVisible({ timeout: TIMEOUTS.dropinReady });
    await this.mentionMe.dismissIfShown();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });

    await expect(this.emailDocsText).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.policyNumberText.or(this.policySetupText).first()).toBeVisible({
      timeout: TIMEOUTS.paymentUi,
    });

    const mainText = (await this.mainContainer.innerText().catch(() => '')) ?? '';
    const policyNumbers = extractPolicyNumbers(mainText);
    expect(
      policyNumbers,
      `Expected ${expectedPetCount} issued policy number(s) on Pet Direct IE confirmation screen, found ${policyNumbers.length}.`,
    ).toHaveLength(expectedPetCount);

    return policyNumbers;
  }
}
