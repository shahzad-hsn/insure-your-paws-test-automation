import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { attachJson } from '../helpers/reporting';
import type { CardPaymentDetails, GoCardlessBillingDetails } from '../types/testData';

export type PaymentFrequency = 'annual' | 'monthly';
export type AnnualPaymentMethod = 'Card' | 'Direct Debit' | 'Pay by bank';
export type BankAuthMode = 'direct-debit' | 'pay-by-bank';

export class PaymentPage extends BasePage {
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

  // GoCardless Drop-in cross-origin iframe (dynamic id, stable host match)
  private readonly gcFrame: FrameLocator;
  private readonly gcActiveHeading: Locator;
  private readonly gcSessionExpiredHeading: Locator;
  private readonly gcEmailInput: Locator;
  private readonly gcCountrySelect: Locator;
  private readonly gcAddressLine1Input: Locator;
  private readonly gcAddressLine2Input: Locator;
  private readonly gcCityInput: Locator;
  private readonly gcPostcodeInput: Locator;
  private readonly gcConfirmAddressButton: Locator;
  private readonly gcContinueButton: Locator;
  private readonly gcSortCodeInput: Locator;
  private readonly gcAccountNumberInput: Locator;
  private readonly gcSubmitBankDetailsButton: Locator;
  private readonly gcConfirmDirectDebitButton: Locator;

  // GoCardless Bank Selection & Web Authorisation
  private readonly gcChooseBankButton: Locator;
  private readonly gcChangeBankButton: Locator;
  private readonly gcBankSearchInput: Locator;
  private readonly gcSuccessBankHeading: Locator;
  private readonly gcBankAuthLinkButton: Locator;
  private readonly gcCloseModalIcon: Locator;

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

    this.pageHeading = this.heading('Make a payment');
    this.setupDirectDebitButton = this.button('Set Up Direct Debit');
    this.monthlyDateHeading = this.heading('Choose your monthly payment date:');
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

    this.gcFrame = page.frameLocator('iframe[src*="gocardless.com"]');
    // Matches all GoCardless merchant flows: Monthly IBP+DD, Annual Mandate, and Annual Pay by Bank.
    this.gcActiveHeading = this.gcFrame
      .getByRole('heading', { level: 1 })
      .filter({ hasText: /Insure Your Paws/i });
    this.gcSessionExpiredHeading = this.gcFrame.getByRole('heading', {
      name: /Your session has expired/i,
    });
    this.gcEmailInput = this.gcFrame.getByRole('textbox', { name: /Email address/i });
    this.gcCountrySelect = this.gcFrame.getByRole('combobox', { name: /Country of residence/i });
    this.gcAddressLine1Input = this.gcFrame.getByRole('textbox', { name: /Billing address line 1/i });
    this.gcAddressLine2Input = this.gcFrame.getByRole('textbox', { name: /Billing address line 2/i });
    this.gcCityInput = this.gcFrame.getByRole('textbox', { name: /Town or City/i });
    this.gcPostcodeInput = this.gcFrame.getByRole('textbox', { name: /Postcode/i });
    this.gcConfirmAddressButton = this.gcFrame.getByRole('button', { name: /Confirm Address/i });
    this.gcContinueButton = this.gcFrame.getByRole('button', { name: /^Continue$/i });
    this.gcSortCodeInput = this.gcFrame.locator('[data-testid="branch_code"]');
    this.gcAccountNumberInput = this.gcFrame.locator('[data-testid="account_number"]');
    this.gcSubmitBankDetailsButton = this.gcFrame.locator('button[type="submit"]');
    this.gcConfirmDirectDebitButton = this.gcFrame.getByRole('button', {
      name: /Set up this Direct Debit/i,
    });

    // GoCardless uses data-testid (not Insure Your Paws' data-id), so match explicitly.
    this.gcChooseBankButton = this.gcFrame.locator('[data-testid="choose-bank-button"]');
    this.gcChangeBankButton = this.gcFrame.getByText('Change', { exact: true }).first();
    this.gcBankSearchInput = this.gcFrame.locator('[data-testid="institution-search-input"]');
    this.gcSuccessBankHeading = this.gcFrame.getByRole('heading', {
      name: /Success Bank/i,
    });
    this.gcBankAuthLinkButton = this.gcFrame.locator('[data-testid="bank-auth-link-button"]');
    this.gcCloseModalIcon = this.gcFrame.locator('span[aria-label="exit"]');

    this.referralModal = page.locator('#mmModalReferrerStage1');
    this.referralFrame = page.frameLocator('iframe#mmContentReferrerStage1');
    this.referralCloseButton = this.referralFrame.getByRole('button', { name: 'Close' });
    this.referralMask = page.locator('#mmMaskReferrerStage1');

    this.successHeading = this.heading("You're good to go!");
    this.policySetupText = page.getByText(/polic(y|ies) (is|are) all set up/i);
    this.policyNumberText = page.getByText(/Your policy number/i);
    this.emailDocsText = page.getByText(/email you your policy documents/i);
  }

  // ---------------------------------------------------------------------------
  // Dynamic Locators
  // ---------------------------------------------------------------------------

  private frequencyButton(frequency: PaymentFrequency): Locator {
    return this.page.getByTestId(frequency === 'annual' ? 'pay_annually_btn' : 'pay_monthly_btn');
  }

  private frequencyCardPrice(frequency: PaymentFrequency): Locator {
    const btn = this.frequencyButton(frequency);
    return this.page.locator('.payment-select-btn', { has: btn }).locator('.btn-price');
  }

  private annualMethodButton(method: AnnualPaymentMethod): Locator {
    return this.button(method, true);
  }

  private bankOptionByName(bankName: string | RegExp): Locator {
    return this.gcFrame.getByText(bankName).first();
  }

  // ---------------------------------------------------------------------------
  // Step Verification & Frequency / Method Selection
  // ---------------------------------------------------------------------------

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
      await expect(this.monthlyDateHeading).toBeVisible();
      await expect(this.reactSelectControl('monthlyPaymentDate')).toBeVisible();
    } else {
      await expect(this.annualMethodButton('Card')).toBeVisible();
      await expect(this.annualMethodButton('Direct Debit')).toBeVisible();
      await expect(this.annualMethodButton('Pay by bank')).toBeVisible();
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
  // Annual Card Payment (BluePayments / Global Payments)
  // ---------------------------------------------------------------------------

  async verifyCardFormVisible(): Promise<void> {
    await expect(this.cardTakenTodayText).toBeVisible();
    await expect(this.cardNumberInput).toBeVisible();
    await expect(this.cardExpiryInput).toBeVisible();
    await expect(this.cardSecurityCodeInput).toBeVisible();
    await expect(this.cardholderNameInput).toBeVisible();
    await expect(this.cardPayNowButton).toBeVisible();
  }

  /** Computes a future MM/YY expiry relative to today so test cards never expire. */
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
  // GoCardless Drop-in Initialization (Direct Debit & Pay by Bank)
  // ---------------------------------------------------------------------------

  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<void> {
    const apiPattern =
      frequency === 'monthly' ? /\/payment\/process/i : /\/payment\/setup-direct-debit/i;

    await this.launchGoCardlessDropin(
      this.setupDirectDebitButton,
      apiPattern,
      `GoCardless Direct Debit Drop-in (${frequency})`,
    );
  }

  async launchPayByBankDropin(): Promise<void> {
    await this.launchGoCardlessDropin(
      this.payByBankPayNowButton,
      /\/payment\/process/i,
      'GoCardless Pay by Bank Drop-in (annual)',
    );
  }

  private async launchGoCardlessDropin(
    triggerButton: Locator,
    apiPattern: RegExp,
    attachmentTitle: string,
  ): Promise<void> {
    await expect(triggerButton).toBeEnabled();

    const response = await this.runWithApiAndLoader(
      async () => {
        await triggerButton.click();
      },
      {
        urlPattern: apiPattern,
        method: 'POST',
        apiTimeout: 90000,
        timeout: 90000,
        appearTimeout: 1500,
      },
    );

    const payload = await response.json().catch(() => null);
    const iframeLocator = this.page.locator('iframe[src*="gocardless.com"]');
    await expect(iframeLocator).toBeVisible({ timeout: 45000 });
    const iframeSrc = (await iframeLocator.getAttribute('src')) ?? '';

    await attachJson(attachmentTitle, {
      endpoint: response.url(),
      status: response.status(),
      iframeSrc,
      apiResponse: payload,
    });

    await this.waitForGoCardlessReady();
  }

  async waitForGoCardlessReady(): Promise<void> {
    const outcome = await Promise.race([
      this.gcActiveHeading.waitFor({ state: 'visible', timeout: 60000 }).then(() => 'ready' as const),
      this.gcSessionExpiredHeading
        .waitFor({ state: 'visible', timeout: 60000 })
        .then(() => 'expired' as const),
    ]);

    if (outcome === 'expired') {
      throw new Error(
        'GoCardless Drop-in loaded with "Your session has expired" immediately after creating the Billing Request Flow.',
      );
    }
  }

  async verifyGoCardlessFormFields(): Promise<void> {
    await expect(this.gcActiveHeading).toBeVisible();
    await expect(this.gcCountrySelect).toBeVisible();
    await expect(this.gcEmailInput).toBeVisible();
    await expect(this.gcAddressLine1Input).toBeVisible();
    await expect(this.gcConfirmAddressButton.or(this.gcContinueButton).first()).toBeVisible();
  }

  async verifyGoCardlessQuotedAmount(expectedAmount: string): Promise<void> {
    const amount = expectedAmount.replace(/,/g, '');
    await expect(this.gcFrame.locator('main')).toContainText(amount, { timeout: 20000 });
  }

  // ---------------------------------------------------------------------------
  // GoCardless Billing Details & Bank Selection
  // ---------------------------------------------------------------------------

  async submitBillingDetails(details: GoCardlessBillingDetails): Promise<void> {
    if (details.country) {
      await expect(this.gcCountrySelect).toBeVisible();
      await this.gcCountrySelect.selectOption({ label: details.country });
    }

    await expect(this.gcEmailInput).toBeVisible();
    await this.gcEmailInput.fill(details.email);
    await this.gcAddressLine1Input.fill(details.addressLine1);

    if (details.addressLine2) {
      await this.gcAddressLine2Input.fill(details.addressLine2);
    }

    await this.gcCityInput.fill(details.city);
    await this.gcPostcodeInput.fill(details.postcode);

    const submitAddressBtn = this.gcConfirmAddressButton.or(this.gcContinueButton).first();
    await expect(submitAddressBtn).toBeEnabled();
    await submitAddressBtn.click();
  }

  /**
   * In GoCardless Instant Bank Pay (`Pay by bank`), submits the Billing Details
   * screen if GoCardless presents it before Bank Selection, or proceeds directly
   * if GoCardless opens straight on Bank Selection.
   */
  async submitBillingDetailsIfPresented(details: GoCardlessBillingDetails): Promise<void> {
    const screen = await Promise.race([
      this.gcEmailInput.waitFor({ state: 'visible', timeout: 20000 }).then(() => 'billing' as const),
      this.gcBankAuthLinkButton
        .or(this.gcChooseBankButton)
        .first()
        .waitFor({ state: 'visible', timeout: 20000 })
        .then(() => 'bank' as const),
    ]);

    if (screen === 'billing') {
      await this.verifyGoCardlessFormFields();
      await this.submitBillingDetails(details);
    }
  }

  async completeMandateBankDetailsAndConfirm(sortCode: string, accountNumber: string): Promise<void> {
    await expect(this.gcSortCodeInput).toBeVisible({ timeout: 20000 });
    await this.gcSortCodeInput.fill(sortCode);
    await this.gcAccountNumberInput.fill(accountNumber);
    await this.gcSubmitBankDetailsButton.click();

    await expect(this.gcConfirmDirectDebitButton).toBeVisible({ timeout: 20000 });
    await this.gcConfirmDirectDebitButton.click();
  }

  async verifySuccessBankPreselectedOrSelect(): Promise<void> {
    // Wait for GoCardless Screen 2 (either pre-selected Success Bank or Choose Bank button)
    await Promise.race([
      this.gcBankAuthLinkButton.waitFor({ state: 'visible', timeout: 45000 }),
      this.gcChooseBankButton.waitFor({ state: 'visible', timeout: 45000 }),
      this.gcSuccessBankHeading.waitFor({ state: 'visible', timeout: 45000 }),
    ]);

    if (await this.gcChooseBankButton.isVisible().catch(() => false)) {
      await this.selectSandboxBank(/Success Bank/i, 'success');
    }

    await expect(this.gcSuccessBankHeading).toBeVisible({ timeout: 30000 });
    await expect(this.gcBankAuthLinkButton).toBeVisible({ timeout: 30000 });
  }

  async selectSandboxBank(bankName: string | RegExp, searchQuery?: string): Promise<void> {
    await Promise.race([
      this.gcChooseBankButton.waitFor({ state: 'visible', timeout: 20000 }),
      this.gcChangeBankButton.waitFor({ state: 'visible', timeout: 20000 }),
    ]);

    if (await this.gcChooseBankButton.isVisible().catch(() => false)) {
      await this.gcChooseBankButton.click();
    } else {
      await this.gcChangeBankButton.click();
    }

    if (await this.gcBankSearchInput.isVisible().catch(() => false)) {
      const query =
        searchQuery ?? (typeof bankName === 'string' ? bankName : bankName.source.replace(/\\./g, ''));
      await this.gcBankSearchInput.fill(query.slice(0, 20));
    }

    const bankOption = this.bankOptionByName(bankName);
    await expect(bankOption).toBeVisible({ timeout: 15000 });
    await bankOption.click();
  }

  // ---------------------------------------------------------------------------
  // Bank Authorisation (New Tab Lifecycle) & Outcome Verification
  // ---------------------------------------------------------------------------

  async authoriseBankInNewTab(
    expectedEmail: string,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    await expect(this.gcBankAuthLinkButton).toBeVisible();
    await this.gcBankAuthLinkButton.scrollIntoViewIfNeeded();

    await this.withNewTab(
      async () => {
        await this.gcBankAuthLinkButton.click();
      },
      async (bankTab) => {
        await expect(bankTab).toHaveURL(/\/billing\/static\/success(?:\?|$)/, { timeout: 60000 });

        if (mode === 'direct-debit') {
          await expect(
            bankTab.getByRole('heading', { name: 'Payment and set up successful!' }),
          ).toBeVisible({ timeout: 30000 });
          await expect(
            bankTab.getByText(/successfully authorised today's payment and set up your Direct Debit/i),
          ).toBeVisible();
          await expect(bankTab.getByText(expectedEmail, { exact: true })).toBeVisible();
        } else {
          await expect(
            bankTab.getByRole('heading', { name: /Payment.*successful/i }),
          ).toBeVisible({ timeout: 30000 });
          await expect(bankTab.getByText(/successfully authorised/i)).toBeVisible();
        }
      },
      { timeout: 45000 },
    );
  }

  async closeGoCardlessModal(): Promise<void> {
    if (await this.gcCloseModalIcon.isVisible().catch(() => false)) {
      await this.gcCloseModalIcon.click();
    }
  }

  async dismissReferralPopupIfShown(): Promise<void> {
    const appeared = await this.referralModal
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false);

    if (!appeared) return;

    const closeBtnVisible = await this.referralCloseButton.isVisible().catch(() => false);
    if (closeBtnVisible) {
      await this.referralCloseButton.click();
    } else {
      await this.referralMask.click({ position: { x: 5, y: 5 } });
    }
    await expect(this.referralModal).toBeHidden();
  }

  async verifyPolicyIssuedSuccess(): Promise<void> {
    await expect(this.successHeading).toBeVisible({ timeout: 60000 });
    await this.dismissReferralPopupIfShown();
    await this.waitForLoadersToSettle({ appearTimeout: 500 });

    await expect(this.emailDocsText).toBeVisible({ timeout: 30000 });

    const hasPolicyNumber = await this.policyNumberText.isVisible().catch(() => false);
    if (hasPolicyNumber) {
      await expect(this.policyNumberText).toBeVisible();
    } else {
      await expect(this.policySetupText).toBeVisible();
    }
  }
}
