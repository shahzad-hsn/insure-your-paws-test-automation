import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { BasePage } from '@pages/BasePage';

const IYP_FORGOT_PASSWORD_LOCATORS = {
  pageTitle: 'h1.page_title',
  emailInput: 'input[name="email"]',
  sendButton: 'input[type="submit"][value="Send"]',
  confirmationBanner: '#container-table span.has-form',
} as const;

/**
 * Insure Your Paws UK "Retrieve Your Password" page
 * (`https://staging-v2.insureyourpaws.co.uk/YourPolicy/ForgotPassword`).
 * Used by first-time customers to trigger their initial password-creation email.
 */
export class IypForgotPasswordPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly emailInput: Locator;
  private readonly sendButton: Locator;
  private readonly confirmationBanner: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = page
      .locator(IYP_FORGOT_PASSWORD_LOCATORS.pageTitle)
      .filter({ hasText: /Retrieve Your Password/i });
    this.emailInput = page.locator(IYP_FORGOT_PASSWORD_LOCATORS.emailInput);
    this.sendButton = page.locator(IYP_FORGOT_PASSWORD_LOCATORS.sendButton);
    this.confirmationBanner = page.locator(IYP_FORGOT_PASSWORD_LOCATORS.confirmationBanner);
  }

  /** Verifies the Retrieve Your Password form loaded. */
  async verifyLoaded(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/YourPolicy\/ForgotPassword/i, {
      timeout: TIMEOUTS.paymentUi,
    });
    await expect(this.pageHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.emailInput).toBeVisible();
    await expect(this.sendButton).toBeVisible();
  }

  /** Submits `email` to trigger the "Reset your Insure Your Paws password" email and asserts confirmation. */
  async requestPasswordReset(email: string): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await expect(this.emailInput).toBeVisible();
    await this.emailInput.fill(email);
    await expect(this.sendButton).toBeEnabled();
    await this.sendButton.click({ timeout: TIMEOUTS.navigation });

    await expect(this.confirmationBanner).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.confirmationBanner).toContainText(
      /sent you an email to reset your password/i,
    );
  }
}
