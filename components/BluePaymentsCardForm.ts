import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import type { CardPaymentDetails } from '@typings/testData';
import { getFutureCardExpiry } from '@utils/dates';
import { waitForLoadersToSettle } from '@utils/waits';

const BLUE_PAYMENTS_LOCATORS = {
  cardNumberInput: '#CardNumber',
  expiryInput: '#ExpiryDate',
  securityCodeInput: '#CVV',
  cardholderNameInput: '#CardHolderName',
  payNowButton: '#btnPayNow',
  countdownTimer: '#bluPaymentsTimeCountdown',
  overlayLoader: '#bluePaymentsOverlayElement',
  errorMessage: '#bluePaymentsErrorMessage',
} as const;

/**
 * Reusable BluePayments / Global Payments inline card form component
 * (`#formSubmitPayment` on Quote Journey UK & IE payment pages).
 */
export class BluePaymentsCardForm {
  /** Visible, non-empty BluePayments gateway error banner (`#bluePaymentsErrorMessage`). */
  readonly errorBanner: Locator;

  private readonly takenTodayText: Locator;
  private readonly cardNumberInput: Locator;
  private readonly expiryInput: Locator;
  private readonly securityCodeInput: Locator;
  private readonly cardholderNameInput: Locator;
  private readonly payNowButton: Locator;
  private readonly countdownTimer: Locator;
  private readonly overlayLoader: Locator;

  constructor(page: Page) {
    this.takenTodayText = page.getByText(/taken from your card today/i);
    this.cardNumberInput = page.locator(BLUE_PAYMENTS_LOCATORS.cardNumberInput);
    this.expiryInput = page.locator(BLUE_PAYMENTS_LOCATORS.expiryInput);
    this.securityCodeInput = page.locator(BLUE_PAYMENTS_LOCATORS.securityCodeInput);
    this.cardholderNameInput = page.locator(BLUE_PAYMENTS_LOCATORS.cardholderNameInput);
    this.payNowButton = page.locator(BLUE_PAYMENTS_LOCATORS.payNowButton);
    this.countdownTimer = page.locator(BLUE_PAYMENTS_LOCATORS.countdownTimer);
    this.overlayLoader = page.locator(BLUE_PAYMENTS_LOCATORS.overlayLoader);
    this.errorBanner = page.locator(BLUE_PAYMENTS_LOCATORS.errorMessage).filter({ hasText: /\S/ });
  }

  /**
   * Verifies the BluePayments card inputs are visible and waits for `window.BluePayments.init()`
   * to complete (countdown timer populated and BluePayments' internal overlay hidden) before
   * entering card details.
   */
  async verifyVisible(): Promise<void> {
    await expect(this.takenTodayText).toBeVisible();
    await expect(this.cardNumberInput).toBeVisible();
    await expect(this.expiryInput).toBeVisible();
    await expect(this.securityCodeInput).toBeVisible();
    await expect(this.cardholderNameInput).toBeVisible();
    await expect(this.payNowButton).toBeVisible();
    await expect(this.payNowButton).toBeEnabled();

    if ((await this.countdownTimer.count()) > 0) {
      await expect(this.countdownTimer).toHaveText(/\d{1,2}:\d{2}/, { timeout: TIMEOUTS.ui });
    }
    await expect(this.overlayLoader).toBeHidden({ timeout: TIMEOUTS.ui });
  }

  /** Fills all inline card form fields and returns the `MM/YY` expiry submitted. */
  async fillDetails(card: CardPaymentDetails): Promise<string> {
    const expiry = card.expiry ?? getFutureCardExpiry(card.expiryMonthsAhead ?? 6);
    await this.cardNumberInput.fill(card.cardNumber);
    await this.expiryInput.fill(expiry);
    await this.securityCodeInput.fill(card.securityCode);
    await this.cardholderNameInput.fill(card.cardholderName);
    await this.cardholderNameInput.blur();
    return expiry;
  }

  /**
   * Submits the card form, waiting for BluePayments' async card validation ("Validating card...")
   * to re-enable `#btnPayNow`, settling both BluePayments' own overlay and the host page loaders,
   * and failing immediately if BluePayments renders an inline decline.
   */
  async submit(waitForLoaders: () => Promise<void>): Promise<void> {
    await expect(this.payNowButton).toBeEnabled({ timeout: TIMEOUTS.dropinAppear });
    await this.payNowButton.click();
    await waitForLoadersToSettle([this.overlayLoader], {
      appearTimeout: TIMEOUTS.loaderAppearMedium,
      timeout: TIMEOUTS.loader,
    });
    await waitForLoaders();

    if (await this.errorBanner.isVisible().catch(() => false)) {
      const errorText = ((await this.errorBanner.textContent()) ?? '').trim();
      if (errorText) {
        throw new Error(`Card payment declined with gateway error: ${errorText}`);
      }
    }
  }
}
