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
import { IYP_BASE_SELECTORS } from './IypHomePage';

const IYP_PAYMENT_LOCATORS = {
  payAnnuallyButton: '[data-id="pay_annually_btn"]',
  payMonthlyButton: '[data-id="pay_monthly_btn"]',
  frequencyCard: '.payment-select-btn',
  frequencyPrice: '.btn-price',
  mainContent: 'main',
} as const;

/** Insure Your Paws UK (v1) Step 4 — Payment & Policy Confirmation. */
export class IypPaymentPage extends QuoteJourneyBasePage implements IPaymentPage {
  readonly goCardless: GoCardlessDropin;
  readonly cardForm: BluePaymentsCardForm;
  readonly mentionMe: MentionMeModal;

  private readonly pageHeading: Locator;
  private readonly payAnnuallyButton: Locator;
  private readonly payMonthlyButton: Locator;
  private readonly editButton: Locator;
  private readonly setupDirectDebitButton: Locator;
  private readonly monthlyDateLabel: Locator;
  private readonly paymentScheduleText: Locator;
  private readonly payByBankInfoText: Locator;
  private readonly payByBankPayNowButton: Locator;
  private readonly successHeading: Locator;
  private readonly policySetupText: Locator;
  private readonly policyNumberText: Locator;
  private readonly emailDocsText: Locator;
  private readonly mainContainer: Locator;

  constructor(page: Page) {
    super(page, IYP_BASE_SELECTORS);
    this.goCardless = new GoCardlessDropin(page, this.getLoaderLocators());
    this.cardForm = new BluePaymentsCardForm(page);
    this.mentionMe = new MentionMeModal(page);

    this.pageHeading = this.heading('Make a payment');
    this.payAnnuallyButton = page.locator(IYP_PAYMENT_LOCATORS.payAnnuallyButton);
    this.payMonthlyButton = page.locator(IYP_PAYMENT_LOCATORS.payMonthlyButton);
    this.editButton = this.button('Edit', true);
    this.setupDirectDebitButton = this.button('Set Up Direct Debit');
    this.monthlyDateLabel = this.heading(/Monthly payment date/i).or(
      page.getByText(/Monthly payment date/i),
    );
    this.paymentScheduleText = page.getByText(/An initial payment of/i);
    this.payByBankInfoText = page.getByText(/taken to your bank app to authenticate/i);
    this.payByBankPayNowButton = this.button('Pay Now', true);

    this.successHeading = this.heading("You're good to go!");
    this.policySetupText = page.getByText(/polic(y|ies) (is|are) all set up/i);
    this.policyNumberText = page.getByText(/Your policy number/i);
    this.emailDocsText = page.getByText(/email you your policy documents/i);
    this.mainContainer = page.locator(IYP_PAYMENT_LOCATORS.mainContent);
  }

  private frequencyButton(frequency: PaymentFrequency): Locator {
    return frequency === 'annual' ? this.payAnnuallyButton : this.payMonthlyButton;
  }

  private frequencyCardPrice(frequency: PaymentFrequency): Locator {
    return this.page
      .locator(IYP_PAYMENT_LOCATORS.frequencyCard)
      .filter({ has: this.frequencyButton(frequency) })
      .locator(IYP_PAYMENT_LOCATORS.frequencyPrice)
      .first();
  }

  private annualMethodButton(method: AnnualPaymentMethod): Locator {
    return this.button(method, true);
  }

  async isCombinedStepLoaded(): Promise<boolean> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    return await this.payMonthlyButton
      .waitFor({ state: 'visible', timeout: TIMEOUTS.ui })
      .then(() => true)
      .catch(() => false);
  }

  /** Clicks the "Edit" button on the combined Step 3 CTM handoff screen to return to Step 2. */
  async clickEditToQuote(): Promise<void> {
    await expect(this.editButton).toBeVisible({ timeout: TIMEOUTS.ui });
    await this.editButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await this.verifyActiveStep('Quote', /\/journey\/step2/);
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

  async verifyMonthlyScheduleMatches(monthlyPrice: string): Promise<void> {
    await expect(this.paymentScheduleText).toBeVisible();
    await expect(this.paymentScheduleText).toContainText(monthlyPrice);
    await expect(this.paymentScheduleText).toContainText(`11 payments of ${monthlyPrice}`);
  }

  async selectAnnualMethod(method: AnnualPaymentMethod): Promise<void> {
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

    if (method === 'Direct Debit') {
      await expect(this.setupDirectDebitButton).toBeVisible();
      await expect(this.setupDirectDebitButton).toBeEnabled();
    } else if (method === 'Pay by bank') {
      await expect(this.payByBankInfoText).toBeVisible();
      await expect(this.payByBankPayNowButton).toBeVisible();
      await expect(this.payByBankPayNowButton).toBeEnabled();
    }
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
    const apiPattern =
      frequency === 'monthly' ? /\/payment\/process/i : /\/payment\/setup-direct-debit/i;

    await expect(this.setupDirectDebitButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.setupDirectDebitButton.click();
      },
      apiPattern,
      `IYP GoCardless Direct Debit Drop-in (${frequency})`,
    );
  }

  async launchPayByBankDropin(): Promise<GoCardlessLaunchResult> {
    await expect(this.payByBankPayNowButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.payByBankPayNowButton.click();
      },
      /\/payment\/process/i,
      'IYP GoCardless Pay by Bank Drop-in (annual)',
    );
  }

  async verifyPolicyIssuedSuccess(expectedPetCount = 1): Promise<string[]> {
    const outcome = await this.waitForAnyVisible<'success' | 'cardError'>(
      [
        { key: 'success', locator: this.successHeading },
        { key: 'cardError', locator: this.cardForm.errorBanner },
      ],
      TIMEOUTS.dropinReady,
    );

    if (outcome === 'cardError') {
      const errorText = ((await this.cardForm.errorBanner.textContent()) ?? '').trim();
      throw new Error(
        `Card payment failed on Step 4 with BluePayments error: ${errorText || '(empty error banner)'}`,
      );
    }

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
      `Expected ${expectedPetCount} issued policy number(s) on IYP confirmation screen, found ${policyNumbers.length}.`,
    ).toHaveLength(expectedPetCount);

    return policyNumbers;
  }
}
