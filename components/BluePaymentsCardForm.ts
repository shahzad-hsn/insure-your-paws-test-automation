import { expect, type Locator, type Page } from '@playwright/test';
import type { CardPaymentDetails } from '../types/testData';

const BLUE_PAYMENTS_LOCATORS = {
  cardNumberInput: '#CardNumber',
  expiryInput: '#ExpiryDate',
  securityCodeInput: '#CVV',
  cardholderNameInput: '#CardHolderName',
  payNowButton: '#btnPayNow',
  errorMessage: '#bluePaymentsErrorMessage',
} as const;

/**
 * Reusable BluePayments / Global Payments inline card form component
 * (`#formSubmitPayment` on Quote Journey UK & IE payment pages).
 */
export class BluePaymentsCardForm {
  private readonly takenTodayText: Locator;
  private readonly cardNumberInput: Locator;
  private readonly expiryInput: Locator;
  private readonly securityCodeInput: Locator;
  private readonly cardholderNameInput: Locator;
  private readonly payNowButton: Locator;
  private readonly errorMessage: Locator;

  constructor(page: Page) {
    this.takenTodayText = page.getByText(/taken from your card today/i);
    this.cardNumberInput = page.locator(BLUE_PAYMENTS_LOCATORS.cardNumberInput);
    this.expiryInput = page.locator(BLUE_PAYMENTS_LOCATORS.expiryInput);
    this.securityCodeInput = page.locator(BLUE_PAYMENTS_LOCATORS.securityCodeInput);
    this.cardholderNameInput = page.locator(BLUE_PAYMENTS_LOCATORS.cardholderNameInput);
    this.payNowButton = page.locator(BLUE_PAYMENTS_LOCATORS.payNowButton);
    this.errorMessage = page.locator(BLUE_PAYMENTS_LOCATORS.errorMessage);
  }

  async verifyVisible(): Promise<void> {
    await expect(this.takenTodayText).toBeVisible();
    await expect(this.cardNumberInput).toBeVisible();
    await expect(this.expiryInput).toBeVisible();
    await expect(this.securityCodeInput).toBeVisible();
    await expect(this.cardholderNameInput).toBeVisible();
    await expect(this.payNowButton).toBeVisible();
  }

  /** Generates a future `MM/YY` card expiry string so test cards never expire over time. */
  getFutureExpiry(monthsAhead = 6): string {
    const date = new Date();
    date.setMonth(date.getMonth() + monthsAhead);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${mm}/${yy}`;
  }

  /** Fills all inline card form fields and returns the `MM/YY` expiry submitted. */
  async fillDetails(card: CardPaymentDetails): Promise<string> {
    const expiry = card.expiry ?? this.getFutureExpiry(card.expiryMonthsAhead ?? 6);
    await this.cardNumberInput.fill(card.cardNumber);
    await this.expiryInput.fill(expiry);
    await this.securityCodeInput.fill(card.securityCode);
    await this.cardholderNameInput.fill(card.cardholderName);
    return expiry;
  }

  /**
   * Submits the card form, runs the caller's loader settlement callback, and fails
   * immediately with the gateway text if BluePayments renders an inline decline error.
   */
  async submit(waitForLoaders: () => Promise<void>): Promise<void> {
    await expect(this.payNowButton).toBeEnabled();
    await this.payNowButton.click();
    await waitForLoaders();

    if (await this.errorMessage.isVisible().catch(() => false)) {
      const errorText = ((await this.errorMessage.textContent()) ?? '').trim();
      if (errorText) {
        throw new Error(`Card payment declined with gateway error: ${errorText}`);
      }
    }
  }
}
