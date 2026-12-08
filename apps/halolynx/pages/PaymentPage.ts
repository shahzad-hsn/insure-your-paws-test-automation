import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../../../core/BasePage';
import { GoCardlessDropin, type GoCardlessLaunchResult } from '../../../core/components/GoCardlessDropin';
import type { CardPaymentDetails } from '../../../types/testData';

export type PaymentFrequency = 'annual' | 'monthly';
export type AnnualPaymentMethod = 'Card' | 'Direct Debit' | 'Pay by bank';

/**
 * HaloLynx Step 4 Payment Page (shared across IYP Direct, IYP via CTM, and Pet Direct IE).
 * Delegates all GoCardless iframe interactions to the shared `GoCardlessDropin` component.
 */
export class HaloLynxPaymentPage extends BasePage {
  readonly goCardless: GoCardlessDropin;

  private readonly pageHeading: Locator;
  private readonly setupDirectDebitButton: Locator;
  private readonly monthlyDateHeading: Locator;
  private readonly paymentScheduleText: Locator;

  // Annual Card Payment (BluePayments / Global Payments)
  private readonly cardTakenTodayText: Locator;
  private readonly cardNumberInput: Locator;
  private readonly cardExpiryInput: Locator;
  private readonly cardSecurityCodeInput: Locator;
  private readonly cardholderNameInput: Locator;
  private readonly cardPayNowButton: Locator;
  private readonly cardErrorMessage: Locator;

  // Annual Pay by Bank
  private readonly payByBankInfoText: Locator;
  private readonly payByBankPayNowButton: Locator;

  // Post-payment Mention Me referral overlay + App Success Page
  private readonly referralModal: Locator;
  private readonly referralFrame: FrameLocator;
  private readonly referralCloseButton: Locator;
  private readonly referralMask: Locator;
  private readonly successHeading: Locator;
  private readonly policySetupText: Locator;
  private readonly policyNumberText: Locator;
  private readonly emailDocsText: Locator;

  constructor(page: Page) {
    super(page);
    this.goCardless = new GoCardlessDropin(page);

    this.pageHeading = this.heading('Make a payment');
    this.setupDirectDebitButton = this.button('Set Up Direct Debit');
    this.monthlyDateHeading = this.heading(/Monthly payment date/i).or(
      page.getByText(/Monthly payment date/i),
    );
    this.paymentScheduleText = page.getByText(/An initial payment of/i);

    this.cardTakenTodayText = page.getByText(/taken from your card today/i);
    this.cardNumberInput = page.locator('#CardNumber');
    this.cardExpiryInput = page.locator('#ExpiryDate');
    this.cardSecurityCodeInput = page.locator('#CVV');
    this.cardholderNameInput = page.locator('#CardHolderName');
    this.cardPayNowButton = page.locator('#btnPayNow');
    this.cardErrorMessage = page.locator('#bluePaymentsErrorMessage');

    this.payByBankInfoText = page.getByText(/taken to your bank app to authenticate/i);
    this.payByBankPayNowButton = this.button('Pay Now', true);

    this.referralModal = page.locator('#mmModalReferrerStage1');
    this.referralFrame = page.frameLocator('iframe#mmContentReferrerStage1');
    this.referralCloseButton = this.referralFrame.getByRole('button', { name: 'Close' });
    this.referralMask = page.locator('#mmMaskReferrerStage1');

    this.successHeading = this.heading("You're good to go!");
    this.policySetupText = page.getByText(/polic(y|ies) (is|are) all set up/i);
    this.policyNumberText = page.getByText(/Your policy number/i);
    this.emailDocsText = page.getByText(/email you your policy documents/i);
  }

  private frequencyButton(frequency: PaymentFrequency): Locator {
    return this.page.getByTestId(frequency === 'annual' ? 'pay_annually_btn' : 'pay_monthly_btn');
  }

  private frequencyCardPrice(frequency: PaymentFrequency): Locator {
    const btn = this.frequencyButton(frequency);
    return this.page
      .locator('.payment-select-btn, .step4-payment-select-btn', { has: btn })
      .locator('.btn-price, .step4-btn-price')
      .first();
  }

  private annualMethodButton(method: AnnualPaymentMethod): Locator {
    return this.button(method, true);
  }

  async verifyLoaded(): Promise<void> {
    await this.waitForLoadersToSettle({ appearTimeout: 1000 });
    await expect(this.pageHeading).toBeVisible();
    await this.verifyActiveStep('Pay', /\/journey\/step4/);
    await expect(this.frequencyButton('annual')).toBeVisible();
    await expect(this.frequencyButton('monthly')).toBeVisible();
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
      await expect(this.monthlyDateHeading.first()).toBeVisible();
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
    if (await this.paymentScheduleText.isVisible().catch(() => false)) {
      await expect(this.paymentScheduleText).toContainText(monthlyPrice);
      await expect(this.paymentScheduleText).toContainText(`11 payments of ${monthlyPrice}`);
    }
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
          appearTimeout: 1500,
        },
      );
      await this.verifyCardFormVisible();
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
  // Annual Card Payment
  // ---------------------------------------------------------------------------

  async verifyCardFormVisible(): Promise<void> {
    await expect(this.cardTakenTodayText).toBeVisible();
    await expect(this.cardNumberInput).toBeVisible();
    await expect(this.cardExpiryInput).toBeVisible();
    await expect(this.cardSecurityCodeInput).toBeVisible();
    await expect(this.cardholderNameInput).toBeVisible();
    await expect(this.cardPayNowButton).toBeVisible();
  }

  getFutureCardExpiry(monthsAhead = 6): string {
    const date = new Date();
    date.setMonth(date.getMonth() + monthsAhead);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${mm}/${yy}`;
  }

  async fillCardDetails(card: CardPaymentDetails): Promise<string> {
    const expiry = card.expiry ?? this.getFutureCardExpiry(card.expiryMonthsAhead ?? 6);
    await this.cardNumberInput.fill(card.cardNumber);
    await this.cardExpiryInput.fill(expiry);
    await this.cardSecurityCodeInput.fill(card.securityCode);
    await this.cardholderNameInput.fill(card.cardholderName);
    return expiry;
  }

  async submitCardPayment(): Promise<void> {
    await expect(this.cardPayNowButton).toBeEnabled();
    await this.cardPayNowButton.click();
    await this.waitForLoadersToSettle({ appearTimeout: 2000, timeout: 90000 });

    if (await this.cardErrorMessage.isVisible().catch(() => false)) {
      const errorText = ((await this.cardErrorMessage.textContent()) ?? '').trim();
      if (errorText) {
        throw new Error(`Card payment declined with gateway error: ${errorText}`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // GoCardless Drop-in Triggers (Direct Debit & Pay by Bank)
  // ---------------------------------------------------------------------------

  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<GoCardlessLaunchResult> {
    const apiPattern =
      frequency === 'monthly'
        ? /\/payment\/process|\/direct-?debit|\/billing|\/payment/i
        : /\/payment\/setup-direct-debit|\/direct-?debit|\/billing|\/payment/i;

    await expect(this.setupDirectDebitButton).toBeEnabled();
    return await this.goCardless.launchViaTrigger(
      async () => {
        await this.setupDirectDebitButton.click();
      },
      apiPattern,
      `GoCardless Direct Debit Drop-in (${frequency})`,
    );
  }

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

  async dismissReferralPopupIfShown(): Promise<void> {
    const referralDialog = this.referralModal.or(
      this.page.getByRole('dialog', { name: /Mention Me/i }),
    );
    const appeared = await referralDialog
      .first()
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);

    if (!appeared) return;

    const dialogCloseBtn = this.referralCloseButton.or(
      this.page
        .getByRole('dialog', { name: /Mention Me/i })
        .frameLocator('iframe')
        .getByRole('button', { name: /Close/i }),
    );

    const closeBtnReady = await dialogCloseBtn
      .first()
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);

    if (closeBtnReady) {
      await dialogCloseBtn.first().click().catch(() => undefined);
    } else if (await this.referralMask.isVisible().catch(() => false)) {
      await this.referralMask.click({ position: { x: 5, y: 5 } }).catch(() => undefined);
    } else {
      await this.page.keyboard.press('Escape').catch(() => undefined);
    }

    await referralDialog
      .first()
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => undefined);
  }

  async verifyPolicyIssuedSuccess(): Promise<string[]> {
    await expect(this.successHeading).toBeVisible({ timeout: 60000 });
    await this.dismissReferralPopupIfShown();
    await this.waitForLoadersToSettle({ appearTimeout: 500 });

    await expect(this.emailDocsText).toBeVisible({ timeout: 30000 });

    const policyNumbers: string[] = [];
    if (await this.policyNumberText.isVisible().catch(() => false)) {
      await expect(this.policyNumberText).toBeVisible();
    } else {
      await expect(this.policySetupText).toBeVisible();
    }

    const mainText = (await this.page.locator('main').innerText().catch(() => '')) ?? '';
    const matches = mainText.match(/\b[A-Z]{3,}[0-9A-Z]+(?:\/[0-9A-Z]+)+\b/g);
    if (matches) {
      policyNumbers.push(...new Set(matches));
    }

    return policyNumbers;
  }
}
