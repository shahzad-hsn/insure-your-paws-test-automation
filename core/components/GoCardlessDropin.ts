import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { BasePage } from '../BasePage';
import { attachJson } from '../reporting';
import type { BankAccountDetails, GoCardlessBillingDetails } from '../../types/testData';

export type BankAuthMode = 'direct-debit' | 'pay-by-bank';

export interface GoCardlessLaunchResult {
  iframeSrc: string;
  billingRequestFlowId?: string;
  billingRequestId?: string;
  policyNumbers?: string[];
  rawApiResponse: unknown;
}

/**
 * Shared GoCardless Drop-in component (`iframe[src*="gocardless.com"]`) reused across
 * all brands (IYP Direct, IYP via CTM, Pet Direct IE, SuperValu IE).
 *
 * Handles:
 * - Billing Request Flow iframe readiness & fail-fast session-expired detection
 * - Screen 1 Billing Details (Country, Email, Address, Confirm Address / Continue)
 * - Screen 2 UK Mandate Bank Details (Sort Code + Account Number) & IE SEPA Mandate (IBAN)
 * - Screen 2 Open Banking / Instant Bank Pay (Success Bank + New-Tab Bank Authorisation)
 */
export class GoCardlessDropin extends BasePage {
  private readonly frame: FrameLocator;
  private readonly iframeElement: Locator;
  private readonly activeHeading: Locator;
  private readonly sessionExpiredHeading: Locator;

  // Screen 1: Customer & Billing Details
  private readonly emailInput: Locator;
  private readonly countrySelect: Locator;
  private readonly addressLine1Input: Locator;
  private readonly addressLine2Input: Locator;
  private readonly cityInput: Locator;
  private readonly postcodeInput: Locator;
  private readonly confirmAddressButton: Locator;
  private readonly continueButton: Locator;

  // Screen 2A: Mandate-Only Bank Account Form (UK Sort Code/Account or IE SEPA IBAN)
  private readonly sortCodeInput: Locator;
  private readonly accountNumberInput: Locator;
  private readonly ibanInput: Locator;
  private readonly submitBankDetailsButton: Locator;
  private readonly confirmDirectDebitButton: Locator;

  // Screen 2B: Open Banking / Instant Bank Pay
  private readonly chooseBankButton: Locator;
  private readonly changeBankButton: Locator;
  private readonly bankSearchInput: Locator;
  private readonly successBankHeading: Locator;
  private readonly bankAuthLinkButton: Locator;
  private readonly closeModalIcon: Locator;

  constructor(page: Page) {
    super(page);

    this.iframeElement = page.locator('iframe[src*="gocardless.com"]');
    this.frame = page.frameLocator('iframe[src*="gocardless.com"]');

    // Active Drop-in H1 covers all Cover-More Blue / IYP / Pet Direct / SuperValu merchants
    this.activeHeading = this.frame
      .getByRole('heading', { level: 1 })
      .filter({ hasText: /Set up|Pay|Direct Debit|Insure Your Paws|SuperValu|Pet/i });
    this.sessionExpiredHeading = this.frame.getByRole('heading', {
      name: /Your session has expired/i,
    });

    this.emailInput = this.frame.getByRole('textbox', { name: /Email address/i });
    this.countrySelect = this.frame.getByRole('combobox', { name: /Country of residence/i });
    this.addressLine1Input = this.frame.getByRole('textbox', { name: /Billing address line 1/i });
    this.addressLine2Input = this.frame.getByRole('textbox', { name: /Billing address line 2/i });
    this.cityInput = this.frame.getByRole('textbox', { name: /Town or City/i });
    this.postcodeInput = this.frame.getByRole('textbox', { name: /Postcode|Eircode|Postal/i });
    this.confirmAddressButton = this.frame.getByRole('button', { name: /Confirm Address/i });
    this.continueButton = this.frame.getByRole('button', { name: /^Continue$/i });

    // GoCardless uses data-testid (not HaloLynx data-id), so match attribute explicitly.
    this.sortCodeInput = this.frame.locator('[data-testid="branch_code"]');
    this.accountNumberInput = this.frame.locator('[data-testid="account_number"]');
    this.ibanInput = this.frame.locator('[data-testid="iban"], input[name="iban"], #iban').first();
    this.submitBankDetailsButton = this.frame.locator('button[type="submit"]');
    this.confirmDirectDebitButton = this.frame.getByRole('button', {
      name: /Set up this Direct Debit/i,
    });

    this.chooseBankButton = this.frame.locator('[data-testid="choose-bank-button"]');
    this.changeBankButton = this.frame.getByText('Change', { exact: true }).first();
    this.bankSearchInput = this.frame.locator('[data-testid="institution-search-input"]');
    this.successBankHeading = this.frame.getByRole('heading', { name: /Success Bank/i });
    this.bankAuthLinkButton = this.frame.locator('[data-testid="bank-auth-link-button"]');
    this.closeModalIcon = this.frame.locator('span[aria-label="exit"]');
  }

  private bankOptionByName(bankName: string | RegExp): Locator {
    return this.frame.getByRole('button', { name: bankName }).first();
  }

  /**
   * Triggers `triggerAction`, awaits the backend endpoint creating the Billing Request Flow,
   * verifies the GoCardless iframe opens and is not expired, and attaches diagnostics to Allure.
   */
  async launchViaTrigger(
    triggerAction: () => Promise<void>,
    apiPattern: RegExp,
    attachmentTitle: string,
  ): Promise<GoCardlessLaunchResult> {
    const response = await this.runWithApiAndLoader(triggerAction, {
      urlPattern: apiPattern,
      method: 'POST',
      apiTimeout: 90000,
      timeout: 90000,
      appearTimeout: 1500,
    });

    const rawApiResponse = await response.json().catch(() => null);
    await expect(this.iframeElement).toBeVisible({ timeout: 45000 });
    const iframeSrc = (await this.iframeElement.getAttribute('src')) ?? '';

    const brfFromUrl = iframeSrc.match(/[?&]id=([^&]+)/)?.[1];
    const dataNode = (rawApiResponse as Record<string, unknown> | null)?.Data as
      | Record<string, unknown>
      | undefined;
    const billingRequestFlowId =
      (dataNode?.BillingRequestFlowID as string | undefined) ?? brfFromUrl;
    const billingRequestId = dataNode?.BillingRequestID as string | undefined;
    const policies = Array.isArray(dataNode?.Policies)
      ? (dataNode?.Policies as Array<{ PolicyNumber?: string }>)
          .map((p) => p.PolicyNumber)
          .filter((n): n is string => Boolean(n))
      : undefined;

    await attachJson(attachmentTitle, {
      endpoint: response.url(),
      status: response.status(),
      iframeSrc,
      billingRequestFlowId,
      billingRequestId,
      policyNumbers: policies,
      apiResponse: rawApiResponse,
    });

    await this.waitUntilReady();

    return {
      iframeSrc,
      billingRequestFlowId,
      billingRequestId,
      policyNumbers: policies,
      rawApiResponse,
    };
  }

  async waitUntilReady(): Promise<void> {
    const errorHeading = this.frame.getByRole('heading', {
      name: /Oh no! It looks like something has gone wrong/i,
    });

    const outcome = await Promise.race([
      this.activeHeading.waitFor({ state: 'visible', timeout: 60000 }).then(() => 'ready' as const),
      this.sessionExpiredHeading
        .waitFor({ state: 'visible', timeout: 60000 })
        .then(() => 'expired' as const),
      errorHeading.waitFor({ state: 'visible', timeout: 60000 }).then(() => 'error' as const),
    ]);

    if (outcome === 'expired') {
      throw new Error(
        'GoCardless Drop-in loaded with "Your session has expired" immediately after creating the Billing Request Flow.',
      );
    }

    if (outcome === 'error') {
      const refText = ((await this.frame.locator('main').innerText().catch(() => '')) ?? '').trim();
      throw new Error(`GoCardless Drop-in returned an internal error: ${refText}`);
    }
  }

  async verifyBillingFormFields(): Promise<void> {
    await expect(this.activeHeading).toBeVisible();
    await expect(this.countrySelect).toBeVisible();
    await expect(this.emailInput).toBeVisible();
    await expect(this.addressLine1Input).toBeVisible();
    await expect(this.confirmAddressButton.or(this.continueButton).first()).toBeVisible();
  }

  async verifyQuotedAmount(expectedAmount: string): Promise<void> {
    const trimmed = expectedAmount.trim();
    const withoutCommas = trimmed.replace(/,/g, '');
    const escapeRegex = (val: string) => val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // GoCardless Drop-in omits thousands commas (e.g. "£1116.36") whereas IYP displays "£1,116.36".
    const amountPattern =
      trimmed === withoutCommas
        ? new RegExp(escapeRegex(trimmed))
        : new RegExp(`(?:${escapeRegex(trimmed)}|${escapeRegex(withoutCommas)})`);
    await expect(this.frame.locator('main')).toContainText(amountPattern, { timeout: 20000 });
  }

  /**
   * Asserts the quoted amount when GoCardless presents a "Pay today" instant-payment flow
   * (e.g. UK Monthly DD / Pay by Bank). For SEPA Mandate-only flows (e.g. Ireland EUR DD),
   * GoCardless displays "Your Direct Debit will be set up now" without a "Pay today" figure.
   */
  async verifyQuotedAmountOrMandateNotice(expectedAmount: string): Promise<void> {
    const mainText = ((await this.frame.locator('main').innerText().catch(() => '')) ?? '').trim();
    if (/Your Direct Debit will be set up now/i.test(mainText) && !/Pay today/i.test(mainText)) {
      await expect(this.frame.locator('main')).toContainText(
        /Your Direct Debit will be set up now/i,
      );
      return;
    }
    await this.verifyQuotedAmount(expectedAmount);
  }

  async submitBillingDetails(details: GoCardlessBillingDetails): Promise<void> {
    if (details.country && (await this.countrySelect.isVisible().catch(() => false))) {
      await this.countrySelect.selectOption({ label: details.country });
    }

    if (await this.emailInput.isVisible().catch(() => false)) {
      await this.emailInput.fill(details.email);
    }
    if (await this.addressLine1Input.isVisible().catch(() => false)) {
      await this.addressLine1Input.fill(details.addressLine1);
    }
    if (details.addressLine2 && (await this.addressLine2Input.isVisible().catch(() => false))) {
      await this.addressLine2Input.fill(details.addressLine2);
    }
    if (await this.cityInput.isVisible().catch(() => false)) {
      await this.cityInput.fill(details.city);
    }
    if (details.postcode && (await this.postcodeInput.isVisible().catch(() => false))) {
      await this.postcodeInput.fill(details.postcode);
    }

    const submitAddressBtn = this.confirmAddressButton.or(this.continueButton).first();
    await expect(submitAddressBtn).toBeEnabled();
    await submitAddressBtn.click();
  }

  /**
   * Submits Screen 1 Billing Details if GoCardless presents it before Bank Selection
   * or Bank Account details; proceeds directly if GoCardless opens on Screen 2.
   */
  async submitBillingDetailsIfPresented(details: GoCardlessBillingDetails): Promise<void> {
    const screen = await Promise.race([
      this.emailInput.waitFor({ state: 'visible', timeout: 20000 }).then(() => 'billing' as const),
      this.bankAuthLinkButton
        .or(this.chooseBankButton)
        .or(this.ibanInput)
        .or(this.sortCodeInput)
        .first()
        .waitFor({ state: 'visible', timeout: 20000 })
        .then(() => 'next' as const),
    ]);

    if (screen === 'billing') {
      if (await this.confirmAddressButton.or(this.continueButton).first().isVisible().catch(() => false)) {
        await this.submitBillingDetails(details);
      }
    }
  }

  /**
   * Completes GoCardless Mandate-only bank details (automatically handles either
   * UK Sort Code + Account Number OR Ireland SEPA IBAN) and clicks "Set up this Direct Debit".
   */
  async completeMandateBankDetailsAndConfirm(bank: BankAccountDetails): Promise<void> {
    const mode = await Promise.race([
      this.sortCodeInput.waitFor({ state: 'visible', timeout: 30000 }).then(() => 'uk' as const),
      this.ibanInput.waitFor({ state: 'visible', timeout: 30000 }).then(() => 'sepa' as const),
    ]);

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
      await expect(this.continueButton).toBeEnabled({ timeout: 15000 });
      await this.continueButton.click();
    } else {
      await this.submitBankDetailsButton.last().click();
    }

    await expect(this.confirmDirectDebitButton).toBeVisible({ timeout: 30000 });
    await this.confirmDirectDebitButton.click();
  }

  async verifySuccessBankPreselectedOrSelect(): Promise<void> {
    await Promise.race([
      this.bankAuthLinkButton.waitFor({ state: 'visible', timeout: 45000 }),
      this.chooseBankButton.waitFor({ state: 'visible', timeout: 45000 }),
      this.successBankHeading.waitFor({ state: 'visible', timeout: 45000 }),
    ]);

    const alreadyPreselected =
      (await this.successBankHeading.isVisible().catch(() => false)) &&
      (await this.bankAuthLinkButton.isVisible().catch(() => false));

    if (!alreadyPreselected && (await this.chooseBankButton.isVisible().catch(() => false))) {
      await this.selectSandboxBank(/Success Bank/i, 'success');
    }

    await expect(this.successBankHeading).toBeVisible({ timeout: 30000 });
    await expect(this.bankAuthLinkButton).toBeVisible({ timeout: 30000 });
  }

  async selectSandboxBank(bankName: string | RegExp, searchQuery?: string): Promise<void> {
    await Promise.race([
      this.chooseBankButton.waitFor({ state: 'visible', timeout: 20000 }),
      this.changeBankButton.waitFor({ state: 'visible', timeout: 20000 }),
    ]);

    if (await this.chooseBankButton.isVisible().catch(() => false)) {
      await this.chooseBankButton.click();
    } else {
      await this.changeBankButton.click();
    }

    if (await this.bankSearchInput.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
      const query =
        searchQuery ?? (typeof bankName === 'string' ? bankName : bankName.source.replace(/\\./g, ''));
      await this.bankSearchInput.fill(query.slice(0, 20));
    }

    const bankOption = this.bankOptionByName(bankName);
    await expect(bankOption).toBeVisible({ timeout: 15000 });
    await bankOption.click();
  }

  /**
   * Completes either Open Banking new-tab authorisation (UK / IBP) OR falls back
   * cleanly to SEPA IBAN mandate if GoCardless IE presents IBAN entry instead of Open Banking.
   */
  async authoriseBankOrCompleteMandate(
    expectedEmail: string,
    bank: BankAccountDetails,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    const nextScreen = await Promise.race([
      this.bankAuthLinkButton.waitFor({ state: 'visible', timeout: 45000 }).then(() => 'open-banking' as const),
      this.chooseBankButton.waitFor({ state: 'visible', timeout: 45000 }).then(() => 'choose-bank' as const),
      this.ibanInput.waitFor({ state: 'visible', timeout: 45000 }).then(() => 'mandate' as const),
      this.sortCodeInput.waitFor({ state: 'visible', timeout: 45000 }).then(() => 'mandate' as const),
    ]);

    if (nextScreen === 'mandate') {
      await this.completeMandateBankDetailsAndConfirm(bank);
      return;
    }

    const alreadyPreselected =
      (await this.successBankHeading.isVisible().catch(() => false)) &&
      (await this.bankAuthLinkButton.isVisible().catch(() => false));

    if (nextScreen === 'choose-bank' && !alreadyPreselected) {
      await this.selectSandboxBank(/Success Bank/i, 'success');
    }

    await expect(this.successBankHeading).toBeVisible({ timeout: 30000 });
    await this.authoriseBankInNewTab(expectedEmail, mode);
  }

  async authoriseBankInNewTab(
    expectedEmail: string,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    await expect(this.bankAuthLinkButton).toBeVisible();
    await this.bankAuthLinkButton.scrollIntoViewIfNeeded();

    await this.withNewTab(
      async () => {
        await this.bankAuthLinkButton.click();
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

  async closeModal(): Promise<void> {
    if (await this.closeModalIcon.isVisible().catch(() => false)) {
      await this.closeModalIcon.click();
    }
  }
}
