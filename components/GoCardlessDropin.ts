import { expect, type FrameLocator, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { attachJson } from '@utils/reporting';
import { escapeRegex } from '@utils/stringUtils';
import { runWithApiAndLoader, waitForAnyVisible } from '@utils/waits';
import type { GoCardlessBillingDetails } from '@typings/testData';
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
 * Uses composition (`utils/waits.ts` + `readonly bankAuth`) instead of extending `BasePage`.
 * Owns iframe launch, readiness/error checks, quoted amount assertions, and Screen 1 billing;
 * callers interact with Screen 2 bank flows directly via `goCardless.bankAuth`.
 */
export class GoCardlessDropin {
  readonly bankAuth: GoCardlessBankAuth;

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

  constructor(
    private readonly page: Page,
    private readonly hostLoaders: ReadonlyArray<Locator> = [],
  ) {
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
    const response = await runWithApiAndLoader(
      this.page,
      triggerAction,
      {
        urlPattern: apiPattern,
        method: 'POST',
        apiTimeout: TIMEOUTS.api,
        timeout: TIMEOUTS.loader,
        appearTimeout: TIMEOUTS.loaderAppearMedium,
      },
      this.hostLoaders,
    );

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
    const outcome = await waitForAnyVisible(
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
   * Intentionally adaptive (GoCardless sandbox displays either a "Pay today" amount
   * on UK instant-payment flows or a mandate-only notice on Ireland SEPA DD flows).
   * Verifies the quoted amount whenever "Pay today" is present, or asserts the
   * SEPA mandate notice otherwise.
   */
  async verifyQuotedAmountOrMandateNotice(expectedAmount: string): Promise<void> {
    const mainText = ((await this.mainContainer.innerText().catch(() => '')) ?? '').trim();
    if (/Your Direct Debit will be set up now/i.test(mainText) && !/Pay today/i.test(mainText)) {
      await expect(this.mainContainer).toContainText(/Your Direct Debit will be set up now/i);
      return;
    }
    await this.verifyQuotedAmount(expectedAmount);
  }

  /**
   * Strictly populates required Screen 1 billing fields inside the GoCardless iframe
   * (failing loudly if a required control is missing) and clicks Confirm Address / Continue.
   */
  async submitBillingDetails(details: GoCardlessBillingDetails): Promise<void> {
    if (details.country) {
      await expect(this.countrySelect).toBeVisible();
      await this.countrySelect.selectOption({ label: details.country });
    }
    await expect(this.emailInput).toBeVisible();
    await this.emailInput.fill(details.email);

    await expect(this.addressLine1Input).toBeVisible();
    await this.addressLine1Input.fill(details.addressLine1);

    if (details.addressLine2) {
      await expect(this.addressLine2Input).toBeVisible();
      await this.addressLine2Input.fill(details.addressLine2);
    }

    await expect(this.cityInput).toBeVisible();
    await this.cityInput.fill(details.city);

    if (details.postcode) {
      await expect(this.postcodeInput).toBeVisible();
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
    const screen = await waitForAnyVisible(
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

  /** Closes the GoCardless modal if its exit icon is currently visible. */
  async closeModal(): Promise<void> {
    if (await this.closeModalIcon.isVisible().catch(() => false)) {
      await this.closeModalIcon.click();
    }
  }
}
