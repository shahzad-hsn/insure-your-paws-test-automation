import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { waitForAnyVisible, withNewTab } from '@utils/waits';
import type { BankAccountDetails } from '@typings/testData';

export type BankAuthMode = 'direct-debit' | 'pay-by-bank';

const GOCARDLESS_BANK_LOCATORS = {
  // GoCardless uses `data-testid` (not Quote Journey `data-id`), so match attribute explicitly.
  sortCodeInput: '[data-testid="branch_code"]',
  accountNumberInput: '[data-testid="account_number"]',
  ibanInput: '[data-testid="iban"], input[name="iban"], #iban',
  submitButton: 'button[type="submit"]',
  chooseBankButton: '[data-testid="choose-bank-button"]',
  bankSearchInput: '[data-testid="institution-search-input"]',
  bankAuthLinkButton: '[data-testid="bank-auth-link-button"]',

  // Sandbox bank authorisation popup confirmation expectations
  bankAuthSuccessUrl: /\/billing\/static\/success(?:\?|$)/,
  ddSuccessHeading: 'Payment and set up successful!',
  ddSuccessMessage: /successfully authorised today's payment and set up your Direct Debit/i,
  pbbSuccessHeading: /Payment.*successful/i,
  pbbSuccessMessage: /successfully authorised/i,
} as const;

/**
 * Handles GoCardless Drop-in Screen 2 flows using composition (`utils/waits.ts`):
 * - Screen 2A: Mandate-only Bank Details (UK Sort Code + Account Number OR Ireland SEPA IBAN)
 * - Screen 2B: Open Banking / Instant Bank Pay (Success Bank selection + New-Tab authorisation)
 */
export class GoCardlessBankAuth {
  private readonly sortCodeInput: Locator;
  private readonly accountNumberInput: Locator;
  private readonly ibanInput: Locator;
  private readonly continueButton: Locator;
  private readonly submitBankDetailsButton: Locator;
  private readonly confirmDirectDebitButton: Locator;

  private readonly chooseBankButton: Locator;
  private readonly changeBankButton: Locator;
  private readonly bankSearchInput: Locator;
  private readonly successBankHeading: Locator;
  private readonly bankAuthLinkButton: Locator;

  constructor(
    private readonly page: Page,
    private readonly frame: FrameLocator,
  ) {
    this.sortCodeInput = frame.locator(GOCARDLESS_BANK_LOCATORS.sortCodeInput);
    this.accountNumberInput = frame.locator(GOCARDLESS_BANK_LOCATORS.accountNumberInput);
    this.ibanInput = frame.locator(GOCARDLESS_BANK_LOCATORS.ibanInput).first();
    this.continueButton = frame.getByRole('button', { name: /^Continue$/i });
    this.submitBankDetailsButton = frame.locator(GOCARDLESS_BANK_LOCATORS.submitButton);
    this.confirmDirectDebitButton = frame.getByRole('button', {
      name: /Set up this Direct Debit/i,
    });

    this.chooseBankButton = frame.locator(GOCARDLESS_BANK_LOCATORS.chooseBankButton);
    this.changeBankButton = frame.getByText('Change', { exact: true }).first();
    this.bankSearchInput = frame.locator(GOCARDLESS_BANK_LOCATORS.bankSearchInput);
    this.successBankHeading = frame.getByRole('heading', { name: /Success Bank/i });
    this.bankAuthLinkButton = frame.locator(GOCARDLESS_BANK_LOCATORS.bankAuthLinkButton);
  }

  /** Combined locator used by `GoCardlessDropin` to detect whether Screen 2 is already active. */
  get anyScreen2Control(): Locator {
    return this.bankAuthLinkButton
      .or(this.chooseBankButton)
      .or(this.ibanInput)
      .or(this.sortCodeInput)
      .first();
  }

  private bankOptionByName(bankName: string | RegExp): Locator {
    return this.frame.getByRole('button', { name: bankName }).first();
  }

  /**
   * Ensures GoCardless Sandbox "Success Bank" is selected before Open Banking auth.
   * Skips the bank picker when GoCardless has already preselected Success Bank.
   */
  private async ensureSuccessBankSelected(): Promise<void> {
    const alreadyPreselected =
      (await this.successBankHeading.isVisible().catch(() => false)) &&
      (await this.bankAuthLinkButton.isVisible().catch(() => false));

    if (!alreadyPreselected && (await this.chooseBankButton.isVisible().catch(() => false))) {
      await this.selectSandboxBank(/Success Bank/i, 'success');
    }
  }

  /**
   * Completes GoCardless mandate-only bank entry for either UK BACS (Sort Code + Account Number)
   * or Ireland SEPA (IBAN), explicitly clicking `Continue` (so sandbox "Autofill test bank details"
   * submit buttons are never triggered by mistake), and confirms "Set up this Direct Debit".
   */
  async completeMandateBankDetailsAndConfirm(bank: BankAccountDetails): Promise<void> {
    const mode = await waitForAnyVisible(
      [
        { key: 'uk', locator: this.sortCodeInput },
        { key: 'sepa', locator: this.ibanInput },
      ],
      TIMEOUTS.paymentUi,
    );

    if (mode === 'uk') {
      if (!bank.sortCode || !bank.accountNumber) {
        throw new Error('UK Direct Debit mandate requires sortCode and accountNumber.');
      }
      await this.sortCodeInput.fill(bank.sortCode);
      await this.accountNumberInput.fill(bank.accountNumber);
    } else {
      if (!bank.iban) {
        throw new Error('SEPA / Ireland Direct Debit mandate requires an IBAN.');
      }
      await this.ibanInput.fill(bank.iban);
    }

    if (await this.continueButton.isVisible().catch(() => false)) {
      await expect(this.continueButton).toBeEnabled({ timeout: TIMEOUTS.ui });
      await this.continueButton.click();
    } else {
      await this.submitBankDetailsButton.last().click();
    }

    await expect(this.confirmDirectDebitButton).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await this.confirmDirectDebitButton.click();
  }

  /**
   * Waits for Screen 2 Open Banking controls, selects sandbox "Success Bank" if not
   * already preselected, and verifies both the bank heading and auth CTA are visible.
   */
  async verifySuccessBankPreselectedOrSelect(): Promise<void> {
    await waitForAnyVisible(
      [
        { key: 'auth-link', locator: this.bankAuthLinkButton },
        { key: 'choose-bank', locator: this.chooseBankButton },
        { key: 'heading', locator: this.successBankHeading },
      ],
      TIMEOUTS.dropinAppear,
    );

    await this.ensureSuccessBankSelected();
    await expect(this.successBankHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.bankAuthLinkButton).toBeVisible({ timeout: TIMEOUTS.paymentUi });
  }

  /** Opens the GoCardless institution picker, filters by `searchQuery`, and clicks `bankName`. */
  async selectSandboxBank(bankName: string | RegExp, searchQuery?: string): Promise<void> {
    const trigger = await waitForAnyVisible(
      [
        { key: 'choose', locator: this.chooseBankButton },
        { key: 'change', locator: this.changeBankButton },
      ],
      TIMEOUTS.uiSlow,
    );

    if (trigger === 'choose') {
      await this.chooseBankButton.click();
    } else {
      await this.changeBankButton.click();
    }

    if (
      await this.bankSearchInput
        .waitFor({ state: 'visible', timeout: TIMEOUTS.shortUi })
        .then(() => true)
        .catch(() => false)
    ) {
      const query =
        searchQuery ??
        (typeof bankName === 'string' ? bankName : bankName.source.replace(/\\./g, ''));
      await this.bankSearchInput.fill(query.slice(0, 20));
    }

    const bankOption = this.bankOptionByName(bankName);
    await expect(bankOption).toBeVisible({ timeout: TIMEOUTS.ui });
    await bankOption.click();
  }

  /**
   * Intentionally adaptive to whichever Screen 2 GoCardless sandbox presents (sandbox flows
   * can vary between Open Banking and mandate entry depending on merchant/region configuration):
   * - Direct mandate form (UK BACS or Ireland SEPA IBAN) -> completes bank details + confirms.
   * - Open Banking / Instant Bank Pay -> ensures Success Bank is selected and completes new-tab auth.
   */
  async authoriseBankOrCompleteMandate(
    expectedEmail: string,
    bank: BankAccountDetails,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    const nextScreen = await waitForAnyVisible(
      [
        { key: 'open-banking', locator: this.bankAuthLinkButton },
        { key: 'choose-bank', locator: this.chooseBankButton },
        { key: 'mandate', locator: this.ibanInput },
        { key: 'mandate', locator: this.sortCodeInput },
      ],
      TIMEOUTS.dropinAppear,
    );

    if (nextScreen === 'mandate') {
      await this.completeMandateBankDetailsAndConfirm(bank);
      return;
    }

    await this.ensureSuccessBankSelected();
    await expect(this.successBankHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await this.authoriseBankInNewTab(expectedEmail, mode);
  }

  /**
   * Launches GoCardless Sandbox Open Banking in a new tab, verifies the sandbox success
   * screen (and email echo on Direct Debit flows), then closes the tab via `withNewTab`.
   */
  async authoriseBankInNewTab(
    expectedEmail: string,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    await expect(this.bankAuthLinkButton).toBeVisible();
    await this.bankAuthLinkButton.scrollIntoViewIfNeeded();

    await withNewTab(
      this.page,
      async () => {
        await this.bankAuthLinkButton.click();
      },
      async (bankTab) => {
        await expect(bankTab).toHaveURL(GOCARDLESS_BANK_LOCATORS.bankAuthSuccessUrl, {
          timeout: TIMEOUTS.dropinReady,
        });

        if (mode === 'direct-debit') {
          await expect(
            bankTab.getByRole('heading', { name: GOCARDLESS_BANK_LOCATORS.ddSuccessHeading }),
          ).toBeVisible({ timeout: TIMEOUTS.paymentUi });
          await expect(bankTab.getByText(GOCARDLESS_BANK_LOCATORS.ddSuccessMessage)).toBeVisible();
          await expect(bankTab.getByText(expectedEmail, { exact: true })).toBeVisible();
        } else {
          await expect(
            bankTab.getByRole('heading', { name: GOCARDLESS_BANK_LOCATORS.pbbSuccessHeading }),
          ).toBeVisible({ timeout: TIMEOUTS.paymentUi });
          await expect(bankTab.getByText(GOCARDLESS_BANK_LOCATORS.pbbSuccessMessage)).toBeVisible();
        }
      },
      { timeout: TIMEOUTS.dropinAppear },
    );
  }
}
