import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '../config/timeouts';
import { BasePage } from '../pages/BasePage';
import { attachJson } from '../utils/reporting';
import { escapeRegex } from '../utils/stringUtils';
import type { BankAccountDetails, GoCardlessBillingDetails } from '../types/testData';
import { GoCardlessBankAuth, type BankAuthMode } from './GoCardlessBankAuth';

export type { BankAuthMode };

export interface GoCardlessLaunchResult {
  iframeSrc: string;
  billingRequestFlowId?: string;
  billingRequestId?: string;
  policyNumbers?: string[];
  rawApiResponse: unknown;
}

const GOCARDLESS_DROPIN_LOCATORS = {
  iframe: 'iframe[src*="gocardless.com"]',
  main: 'main',
  closeModalIcon: 'span[aria-label="exit"]',
} as const;

/**
 * Shared GoCardless Drop-in component (`iframe[src*="gocardless.com"]`) reused across
 * all 4 brands (IYP Direct, IYP via CTM, Pet Direct IE, SuperValu IE).
 *
 * Owns iframe launch, readiness/error checks, quoted amount assertions, and Screen 1 billing;
 * delegates Screen 2 bank mandate & Open Banking auth to `GoCardlessBankAuth`.
 */
export class GoCardlessDropin extends BasePage {
  private readonly iframeElement: Locator;
  private readonly frame: FrameLocator;
  private readonly mainContainer: Locator;
  private readonly activeHeading: Locator;
  private readonly sessionExpiredHeading: Locator;
  private readonly internalErrorHeading: Locator;

  // Screen 1: Customer & Billing Details
  private readonly emailInput: Locator;
  private readonly countrySelect: Locator;
  private readonly addressLine1Input: Locator;
  private readonly addressLine2Input: Locator;
  private readonly cityInput: Locator;
  private readonly postcodeInput: Locator;
  private readonly confirmAddressButton: Locator;
  private readonly continueButton: Locator;
  private readonly closeModalIcon: Locator;

  private readonly bankAuth: GoCardlessBankAuth;

  constructor(page: Page) {
    super(page);

    this.iframeElement = page.locator(GOCARDLESS_DROPIN_LOCATORS.iframe);
    this.frame = page.frameLocator(GOCARDLESS_DROPIN_LOCATORS.iframe);
    this.mainContainer = this.frame.locator(GOCARDLESS_DROPIN_LOCATORS.main);

    this.activeHeading = this.frame
      .getByRole('heading', { level: 1 })
      .filter({ hasText: /Set up|Pay|Direct Debit|Insure Your Paws|SuperValu|Pet/i });
    this.sessionExpiredHeading = this.frame.getByRole('heading', {
      name: /Your session has expired/i,
    });
    this.internalErrorHeading = this.frame.getByRole('heading', {
      name: /Oh no! It looks like something has gone wrong/i,
    });

    this.emailInput = this.frame.getByRole('textbox', { name: /Email address/i });
    this.countrySelect = this.frame.getByRole('combobox', { name: /Country of residence/i });
    this.addressLine1Input = this.frame.getByRole('textbox', { name: /Billing address line 1/i });
    this.addressLine2Input = this.frame.getByRole('textbox', { name: /Billing address line 2/i });
    this.cityInput = this.frame.getByRole('textbox', { name: /Town or City/i });
    this.postcodeInput = this.frame.getByRole('textbox', { name: /Postcode|Eircode|Postal/i });
    this.confirmAddressButton = this.frame.getByRole('button', { name: /Confirm Address/i });
    this.continueButton = this.frame.getByRole('button', { name: /^Continue$/i });
    this.closeModalIcon = this.frame.locator(GOCARDLESS_DROPIN_LOCATORS.closeModalIcon);

    this.bankAuth = new GoCardlessBankAuth(page, this.frame);
  }

  /**
   * Triggers the host page's payment CTA, captures the backend Billing Request Flow response,
   * attaches diagnostic payload metadata to Allure, waits for the GoCardless iframe to mount
   * and render cleanly, and returns extracted Billing Request / Policy identifiers.
   */
  async launchViaTrigger(
    triggerAction: () => Promise<void>,
    apiPattern: RegExp,
    attachmentTitle: string,
  ): Promise<GoCardlessLaunchResult> {
    const response = await this.runWithApiAndLoader(triggerAction, {
      urlPattern: apiPattern,
      method: 'POST',
      apiTimeout: TIMEOUTS.api,
      timeout: TIMEOUTS.loader,
      appearTimeout: TIMEOUTS.loaderAppearMedium,
    });

    const rawApiResponse = await response.json().catch(() => null);
    await expect(this.iframeElement).toBeVisible({ timeout: TIMEOUTS.dropinAppear });
    const iframeSrc = (await this.iframeElement.getAttribute('src')) ?? '';

    const brfFromUrl = iframeSrc.match(/[?&]id=([^&]+)/)?.[1];
    const dataNode = (rawApiResponse as Record<string, unknown> | null)?.Data as
      Record<string, unknown> | undefined;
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

  /**
   * Waits for the GoCardless iframe to settle into an active state and fails immediately
   * with a clear diagnostic message if GoCardless renders a session-expired or internal-error screen.
   */
  async waitUntilReady(): Promise<void> {
    const outcome = await this.waitForAnyVisible(
      [
        { key: 'expired', locator: this.sessionExpiredHeading },
        { key: 'error', locator: this.internalErrorHeading },
        { key: 'ready', locator: this.activeHeading },
      ],
      TIMEOUTS.dropinReady,
    );

    if (outcome === 'expired') {
      throw new Error(
        'GoCardless Drop-in loaded with "Your session has expired" immediately after creating the Billing Request Flow.',
      );
    }

    if (outcome === 'error') {
      const refText = ((await this.mainContainer.innerText().catch(() => '')) ?? '').trim();
      throw new Error(`GoCardless Drop-in returned an internal error: ${refText}`);
    }
  }

  /** Verifies Screen 1 billing controls are visible inside the GoCardless iframe. */
  async verifyBillingFormFields(): Promise<void> {
    await expect(this.activeHeading).toBeVisible();
    await expect(this.countrySelect).toBeVisible();
    await expect(this.emailInput).toBeVisible();
    await expect(this.addressLine1Input).toBeVisible();
    await expect(this.confirmAddressButton.or(this.continueButton).first()).toBeVisible();
  }

  /**
   * Asserts that the GoCardless modal displays `expectedAmount`, tolerating GoCardless
   * omitting thousands commas (e.g. matching either `£1,116.36` or `£1116.36`).
   */
  async verifyQuotedAmount(expectedAmount: string): Promise<void> {
    const trimmed = expectedAmount.trim();
    const withoutCommas = trimmed.replace(/,/g, '');
    const amountPattern =
      trimmed === withoutCommas
        ? new RegExp(escapeRegex(trimmed))
        : new RegExp(`(?:${escapeRegex(trimmed)}|${escapeRegex(withoutCommas)})`);
    await expect(this.mainContainer).toContainText(amountPattern, { timeout: TIMEOUTS.uiSlow });
  }

  /**
   * Asserts the quoted amount on UK "Pay today" instant-payment flows, or verifies
   * the SEPA mandate-only notice on Ireland EUR Direct Debit flows (which omit a "Pay today" amount).
   */
  async verifyQuotedAmountOrMandateNotice(expectedAmount: string): Promise<void> {
    const mainText = ((await this.mainContainer.innerText().catch(() => '')) ?? '').trim();
    if (/Your Direct Debit will be set up now/i.test(mainText) && !/Pay today/i.test(mainText)) {
      await expect(this.mainContainer).toContainText(/Your Direct Debit will be set up now/i);
      return;
    }
    await this.verifyQuotedAmount(expectedAmount);
  }

  /** Populates visible Screen 1 customer & billing address fields and clicks Confirm/Continue. */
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
   * Submits Screen 1 billing details only if GoCardless presents the billing form;
   * skips cleanly when pre-filled metadata jumps straight to Screen 2 (bank auth / mandate).
   */
  async submitBillingDetailsIfPresented(details: GoCardlessBillingDetails): Promise<void> {
    const screen = await this.waitForAnyVisible(
      [
        { key: 'billing', locator: this.emailInput },
        { key: 'next', locator: this.bankAuth.anyScreen2Control },
      ],
      TIMEOUTS.uiSlow,
    );

    if (
      screen === 'billing' &&
      (await this.confirmAddressButton
        .or(this.continueButton)
        .first()
        .isVisible()
        .catch(() => false))
    ) {
      await this.submitBillingDetails(details);
    }
  }

  // ---------------------------------------------------------------------------
  // Delegated Screen 2 Bank Mandate & Open Banking Flows
  // ---------------------------------------------------------------------------

  async completeMandateBankDetailsAndConfirm(bank: BankAccountDetails): Promise<void> {
    await this.bankAuth.completeMandateBankDetailsAndConfirm(bank);
  }

  async verifySuccessBankPreselectedOrSelect(): Promise<void> {
    await this.bankAuth.verifySuccessBankPreselectedOrSelect();
  }

  async selectSandboxBank(bankName: string | RegExp, searchQuery?: string): Promise<void> {
    await this.bankAuth.selectSandboxBank(bankName, searchQuery);
  }

  async authoriseBankOrCompleteMandate(
    expectedEmail: string,
    bank: BankAccountDetails,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    await this.bankAuth.authoriseBankOrCompleteMandate(expectedEmail, bank, mode);
  }

  async authoriseBankInNewTab(
    expectedEmail: string,
    mode: BankAuthMode = 'direct-debit',
  ): Promise<void> {
    await this.bankAuth.authoriseBankInNewTab(expectedEmail, mode);
  }

  /** Closes the GoCardless modal if its exit icon is currently visible. */
  async closeModal(): Promise<void> {
    if (await this.closeModalIcon.isVisible().catch(() => false)) {
      await this.closeModalIcon.click();
    }
  }
}
