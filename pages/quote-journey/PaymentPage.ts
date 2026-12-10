import { expect, type Locator, type Page } from '@playwright/test';
import type { BrandKey } from '../../config/brands';
import { TIMEOUTS } from '../../config/timeouts';
import {
  BluePaymentsCardForm,
  GoCardlessDropin,
  MentionMeModal,
  type GoCardlessLaunchResult,
} from '../../components';
import type { CardPaymentDetails } from '../../types/testData';
import { extractPolicyNumbers } from '../../utils/stringUtils';
import { QuoteJourneyBasePage } from './QuoteJourneyBasePage';

export type PaymentFrequency = 'annual' | 'monthly';
export type AnnualPaymentMethod = 'Card' | 'Direct Debit' | 'Pay by bank';

/**
 * Single-source locator registry for Step 4 (Payment & Policy Confirmation).
 * Plain strings are shared by UK and Ireland; `{ iyp, 'pet-direct' }` entries mark differences.
 */
const PAYMENT_LOCATORS = {
  payAnnuallyButton: '[data-id="pay_annually_btn"]',
  payMonthlyButton: '[data-id="pay_monthly_btn"]',
  frequencyCard: {
    iyp: '.payment-select-btn',
    'pet-direct': '.step4-payment-select-btn',
  },
  frequencyPrice: {
    iyp: '.btn-price',
    'pet-direct': '.step4-btn-price',
  },
  mainContent: 'main',
} as const;

/**
 * Quote Journey Step 4 — Payment Page.
 * Pure POM composition of page frequency controls + reusable `GoCardlessDropin`,
 * `BluePaymentsCardForm`, and `MentionMeModal` components.
 */
export class PaymentPage extends QuoteJourneyBasePage {
  readonly goCardless: GoCardlessDropin;
  readonly cardForm: BluePaymentsCardForm;
  readonly mentionMe: MentionMeModal;

  private readonly pageHeading: Locator;
  private readonly payAnnuallyButton: Locator;
  private readonly payMonthlyButton: Locator;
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

  constructor(page: Page, brandKey: BrandKey = 'iyp-direct') {
    super(page, brandKey);
    this.goCardless = new GoCardlessDropin(page);
    this.cardForm = new BluePaymentsCardForm(page);
    this.mentionMe = new MentionMeModal(page);

    this.pageHeading = this.heading('Make a payment');
    this.payAnnuallyButton = this.byBrand(PAYMENT_LOCATORS.payAnnuallyButton);
    this.payMonthlyButton = this.byBrand(PAYMENT_LOCATORS.payMonthlyButton);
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
    this.mainContainer = this.byBrand(PAYMENT_LOCATORS.mainContent);
  }

  private frequencyButton(frequency: PaymentFrequency): Locator {
    return frequency === 'annual' ? this.payAnnuallyButton : this.payMonthlyButton;
  }

  private frequencyCardPrice(frequency: PaymentFrequency): Locator {
    return this.byBrand(PAYMENT_LOCATORS.frequencyCard)
      .filter({ has: this.frequencyButton(frequency) })
      .locator(this.selector(PAYMENT_LOCATORS.frequencyPrice))
      .first();
  }

  private annualMethodButton(method: AnnualPaymentMethod): Locator {
    return this.button(method, true);
  }

  /** Verifies Step 4 is loaded with both Annual and Monthly frequency cards visible. */
  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearShort });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
    await expect(this.payAnnuallyButton).toBeVisible();
    await expect(this.payMonthlyButton).toBeVisible();
  }

  /** Returns the formatted price shown inside either the Annual or Monthly frequency card. */
  async getFrequencyPriceText(frequency: PaymentFrequency): Promise<string> {
    const price = this.frequencyCardPrice(frequency);
    await expect(price).toBeVisible();
    return ((await price.textContent()) ?? '').trim();
  }

  /** Selects Monthly or Annual payment frequency and asserts its corresponding controls appear. */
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

  /** Selects a preferred monthly Direct Debit collection day from the React-Select dropdown. */
  async selectMonthlyPaymentDate(option: string | RegExp | number = 0): Promise<string> {
    const selected = await this.selectReactSelectOption('monthlyPaymentDate', option);
    await expect(this.setupDirectDebitButton).toBeEnabled();
    return selected;
  }

  /** On UK v1 Monthly flows, checks the "initial payment + 11 payments" schedule matches Step 3. */
  async verifyMonthlyScheduleMatches(monthlyPrice: string): Promise<void> {
    if (!this.isPetDirect && (await this.paymentScheduleText.isVisible().catch(() => false))) {
      await expect(this.paymentScheduleText).toContainText(monthlyPrice);
      await expect(this.paymentScheduleText).toContainText(`11 payments of ${monthlyPrice}`);
    }
  }

  /** Selects an Annual payment method (Card, Direct Debit, or Pay by bank) and waits for its UI. */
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

  // ---------------------------------------------------------------------------
  // Payment Execution Delegated to Shared Components
  // ---------------------------------------------------------------------------

  /** Populates and submits the BluePayments inline card form and returns the resolved expiry. */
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

  /**
   * Clicks "Set Up Direct Debit" and waits for the specific payment creation POST API
   * (`/payment/process` on monthly & IE, `/payment/setup-direct-debit` on UK annual)
   * plus the GoCardless Drop-in iframe readiness.
   */
  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<GoCardlessLaunchResult> {
    const apiPattern =
      frequency === 'monthly'
        ? /\/payment\/process/i
        : /\/payment\/(?:setup-direct-debit|process)/i;

    await expect(this.setupDirectDebitButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.setupDirectDebitButton.click();
      },
      apiPattern,
      `GoCardless Direct Debit Drop-in (${frequency})`,
    );
  }

  /** Clicks "Pay Now" for Annual Pay by Bank and waits for `/payment/process` + GoCardless Drop-in. */
  async launchPayByBankDropin(): Promise<GoCardlessLaunchResult> {
    await expect(this.payByBankPayNowButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.payByBankPayNowButton.click();
      },
      /\/payment\/process/i,
      'GoCardless Pay by Bank Drop-in (annual)',
    );
  }

  // ---------------------------------------------------------------------------
  // Post-Payment Confirmation
  // ---------------------------------------------------------------------------

  /**
   * Verifies the policy confirmation screen ("You're good to go!"), dismisses any Mention Me
   * referral popup, asserts policy issuance messaging, and extracts issued policy numbers.
   */
  async verifyPolicyIssuedSuccess(): Promise<string[]> {
    await expect(this.successHeading).toBeVisible({ timeout: TIMEOUTS.dropinReady });
    await this.mentionMe.dismissIfShown();
    await this.waitForLoadersToSettle({ appearTimeout: TIMEOUTS.loaderAppearBrief });

    await expect(this.emailDocsText).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.policyNumberText.or(this.policySetupText).first()).toBeVisible({
      timeout: TIMEOUTS.paymentUi,
    });

    const mainText = (await this.mainContainer.innerText().catch(() => '')) ?? '';
    return extractPolicyNumbers(mainText);
  }
}
