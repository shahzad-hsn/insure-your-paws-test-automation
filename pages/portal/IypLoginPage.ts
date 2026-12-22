import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { BasePage } from '@pages/BasePage';

const IYP_LOGIN_LOCATORS = {
  pageTitle: 'h1.page_title',
  emailInput: 'input[name="email"]',
  passwordInput: 'input[name="password"]',
  submitButton: 'input.btnLogin[type="submit"]',
  retrievePasswordLink: 'a.aLoginPage',
  forbiddenHeading: 'h2',
} as const;

/**
 * Insure Your Paws UK Customer Portal Login page (`https://staging-v2.insureyourpaws.co.uk/YourPolicy/`).
 * Handles OneTrust consent overlays, VPN 403 fail-fast detection, credential login,
 * and navigation to `/YourPolicy/ForgotPassword` ("Retrieve your password").
 */
export class IypLoginPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly emailInput: Locator;
  private readonly passwordInput: Locator;
  private readonly submitButton: Locator;
  private readonly retrievePasswordLink: Locator;
  private readonly forbiddenHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = page
      .locator(IYP_LOGIN_LOCATORS.pageTitle)
      .filter({ hasText: /Welcome to Your Paws/i });
    this.emailInput = page.locator(IYP_LOGIN_LOCATORS.emailInput);
    this.passwordInput = page.locator(IYP_LOGIN_LOCATORS.passwordInput);
    this.submitButton = page.locator(IYP_LOGIN_LOCATORS.submitButton);
    this.retrievePasswordLink = page
      .locator(IYP_LOGIN_LOCATORS.retrievePasswordLink)
      .filter({ hasText: /Retrieve your password/i });
    this.forbiddenHeading = page
      .locator(IYP_LOGIN_LOCATORS.forbiddenHeading)
      .filter({ hasText: /403\s*-\s*Forbidden/i });
  }

  /** Opens the Customer Portal login URL directly (e.g. after completing a password reset). */
  async goto(portalLoginUrl: string): Promise<void> {
    await this.navigate(portalLoginUrl);
    await this.verifyLoaded();
  }

  /** Verifies the Customer Portal login page loaded cleanly (failing fast if VPN is disconnected). */
  async verifyLoaded(): Promise<void> {
    if (await this.forbiddenHeading.isVisible().catch(() => false)) {
      throw new Error(
        `IYP Customer Portal returned HTTP 403 Forbidden on ${this.page.url()}. Connect to the corporate VPN and retry.`,
      );
    }

    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/YourPolicy\/?$/i, { timeout: TIMEOUTS.paymentUi });
    await expect(this.pageHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.emailInput).toBeVisible();
    await expect(this.passwordInput).toBeVisible();
    await expect(this.submitButton).toBeVisible();
    await expect(this.retrievePasswordLink).toBeVisible();
  }

  /** Fills customer email & password and submits the login form. */
  async login(email: string, password: string): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await expect(this.emailInput).toBeVisible();
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await expect(this.submitButton).toBeEnabled();
    await this.submitButton.click({ timeout: TIMEOUTS.navigation });
  }

  /** Opens `/YourPolicy/ForgotPassword` ("Retrieve your password") for first-time account setup or password reset. */
  async openRetrievePassword(): Promise<void> {
    await this.dismissCookieConsentIfPresent();
    await expect(this.retrievePasswordLink).toBeVisible();
    await this.retrievePasswordLink.click({ timeout: TIMEOUTS.navigation });
    await expect(this.page).toHaveURL(/\/YourPolicy\/ForgotPassword/i, {
      timeout: TIMEOUTS.navigation,
    });
  }
}
