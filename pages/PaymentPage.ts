import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';
import { attachJson } from '../helpers/reporting';
import type { GoCardlessBillingDetails } from '../types/testData';

export type PaymentFrequency = 'annual' | 'monthly';
export type AnnualPaymentMethod = 'Card' | 'Direct Debit' | 'Pay by bank';

export class PaymentPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly setupDirectDebitButton: Locator;
  private readonly monthlyDateHeading: Locator;
  private readonly paymentScheduleText: Locator;

  // GoCardless Drop-in cross-origin iframe (dynamic id, stable host match)
  private readonly gcFrame: FrameLocator;
  private readonly gcSetupHeading: Locator;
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

    this.gcFrame = page.frameLocator('iframe[src*="gocardless.com"]');
    this.gcSetupHeading = this.gcFrame.getByRole('heading', {
      name: /Set up (?:payments|a Direct Debit) with Insure Your Paws/i,
    });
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
  // Step Verification & Frequency Selection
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
    await methodBtn.click();

    if (method === 'Direct Debit') {
      await expect(this.setupDirectDebitButton).toBeVisible();
      await expect(this.setupDirectDebitButton).toBeEnabled();
    }
  }

  // ---------------------------------------------------------------------------
  // GoCardless Drop-in Initialization (API + Iframe Synchronized)
  // ---------------------------------------------------------------------------

  /**
   * Clicks "Set Up Direct Debit", awaits the corresponding backend payment API
   * (`payment/process` for monthly or `payment/setup-direct-debit` for annual),
   * attaches the Billing Request Flow ID to Allure, and waits for GoCardless
   * Drop-in screen state.
   */
  async launchDirectDebitDropin(frequency: PaymentFrequency): Promise<void> {
    const apiPattern =
      frequency === 'monthly' ? /\/payment\/process/i : /\/payment\/setup-direct-debit/i;

    await expect(this.setupDirectDebitButton).toBeEnabled();

    const response = await this.runWithApiAndLoader(
      async () => {
        await this.setupDirectDebitButton.click();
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

    await attachJson('GoCardless Billing Request Drop-in', {
      frequency,
      endpoint: response.url(),
      status: response.status(),
      iframeSrc,
      apiResponse: payload,
    });

    await this.waitForGoCardlessReady();
  }

  /**
   * Waits for either the active GoCardless setup form OR a GoCardless
   * session-expired screen, failing fast with an explicit diagnostic if
   * staging GoCardless returned an expired Billing Request Flow.
   */
  async waitForGoCardlessReady(): Promise<void> {
    const outcome = await Promise.race([
      this.gcSetupHeading.waitFor({ state: 'visible', timeout: 60000 }).then(() => 'ready' as const),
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
    await expect(this.gcSetupHeading).toBeVisible();
    await expect(this.gcCountrySelect).toBeVisible();
    await expect(this.gcEmailInput).toBeVisible();
    await expect(this.gcAddressLine1Input).toBeVisible();
    await expect(this.gcConfirmAddressButton.or(this.gcContinueButton).first()).toBeVisible();
  }

  async verifyGoCardlessQuotedAmount(expectedAmount: string): Promise<void> {
    await expect(this.gcFrame.locator('main')).toContainText(expectedAmount, { timeout: 20000 });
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
   * Completes the GoCardless Mandate-only bank details + confirmation screens
   * used by Annual Direct Debit (`setup-direct-debit`).
   */
  async completeMandateBankDetailsAndConfirm(sortCode: string, accountNumber: string): Promise<void> {
    await expect(this.gcSortCodeInput).toBeVisible({ timeout: 20000 });
    await this.gcSortCodeInput.fill(sortCode);
    await this.gcAccountNumberInput.fill(accountNumber);
    await this.gcSubmitBankDetailsButton.click();

    await expect(this.gcConfirmDirectDebitButton).toBeVisible({ timeout: 20000 });
    await this.gcConfirmDirectDebitButton.click();
  }

  async verifySuccessBankPreselectedOrSelect(): Promise<void> {
    const authButtonReady = await this.gcBankAuthLinkButton
      .waitFor({ state: 'visible', timeout: 15000 })
      .then(() => true)
      .catch(() => false);

    if (!authButtonReady && (await this.gcChooseBankButton.isVisible().catch(() => false))) {
      await this.selectSandboxBank(/Success Bank/i, 'success');
    }

    await expect(this.gcSuccessBankHeading).toBeVisible({ timeout: 20000 });
    await expect(this.gcBankAuthLinkButton).toBeVisible();
  }

  async selectSandboxBank(bankName: string | RegExp, searchQuery?: string): Promise<void> {
    // Wait dynamically for either "Choose bank" or "Change" (when a default bank is preselected)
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

  /**
   * Clicks "Continue to web bank login", handles the newly opened GoCardless
   * bank authorisation tab with `withNewTab`, verifies `/billing/static/success`,
   * closes the authorisation tab cleanly, and returns focus to `/journey/step4`.
   */
  async authoriseBankInNewTab(expectedEmail: string): Promise<void> {
    await expect(this.gcBankAuthLinkButton).toBeVisible();
    await this.gcBankAuthLinkButton.scrollIntoViewIfNeeded();

    await this.withNewTab(
      async () => {
        await this.gcBankAuthLinkButton.click();
      },
      async (bankTab) => {
        await expect(bankTab).toHaveURL(/\/billing\/static\/success(?:\?|$)/, { timeout: 60000 });
        await expect(
          bankTab.getByRole('heading', { name: 'Payment and set up successful!' }),
        ).toBeVisible({ timeout: 30000 });
        await expect(
          bankTab.getByText(/successfully authorised today's payment and set up your Direct Debit/i),
        ).toBeVisible();
        await expect(bankTab.getByText(expectedEmail, { exact: true })).toBeVisible();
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
