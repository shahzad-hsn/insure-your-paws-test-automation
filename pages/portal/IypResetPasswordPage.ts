import { expect, type Locator, type Page } from '@playwright/test';
import { TIMEOUTS } from '@config/timeouts';
import { BasePage } from '@pages/BasePage';

const IYP_RESET_PASSWORD_LOCATORS = {
  pageTitle: 'h1.page_title',
  newPasswordInput: 'input[name="NewPassword"]',
  confirmPasswordInput: 'input[name="ConfirmPassword"]',
  updatePasswordButton: 'input[type="submit"][value="Update Password"]',
  forbiddenHeading: 'h2',
  confirmationText: '#container-table span.has-form',
} as const;

export type ResetPasswordOutcome = 'dashboard' | 'login' | 'confirmed';

/**
 * Insure Your Paws UK "Reset Password" page (`/YourPolicy/ResetPassword?key=...&valid=...`).
 * Reached via the "Login to Your Paws" SendGrid link in the Password Retrieval email.
 */
export class IypResetPasswordPage extends BasePage {
  private readonly pageHeading: Locator;
  private readonly newPasswordInput: Locator;
  private readonly confirmPasswordInput: Locator;
  private readonly updatePasswordButton: Locator;
  private readonly forbiddenHeading: Locator;
  private readonly confirmationText: Locator;

  constructor(page: Page) {
    super(page);
    this.pageHeading = page
      .locator(IYP_RESET_PASSWORD_LOCATORS.pageTitle)
      .filter({ hasText: /Reset Password/i });
    this.newPasswordInput = page.locator(IYP_RESET_PASSWORD_LOCATORS.newPasswordInput);
    this.confirmPasswordInput = page.locator(IYP_RESET_PASSWORD_LOCATORS.confirmPasswordInput);
    this.updatePasswordButton = page.locator(IYP_RESET_PASSWORD_LOCATORS.updatePasswordButton);
    this.forbiddenHeading = page
      .locator(IYP_RESET_PASSWORD_LOCATORS.forbiddenHeading)
      .filter({ hasText: /403\s*-\s*Forbidden/i });
    this.confirmationText = page.locator(IYP_RESET_PASSWORD_LOCATORS.confirmationText);
  }

  /**
   * Opens the emailed password-reset link (following any SendGrid click-tracking redirect).
   * If staging's email template redirects to `staging.insureyourpaws.co.uk/YourPolicy/ResetPassword`
   * (returning IIS 403 Forbidden because the portal is hosted on `staging-v2.insureyourpaws.co.uk`),
   * rewrites only the host to `portalOrigin` while preserving the exact path and `?key=&valid=` tokens.
   */
  async openFromEmailLink(resetUrl: string, portalOrigin: string): Promise<string> {
    await this.navigate(resetUrl);

    const currentUrl = new URL(this.page.url());
    const expectedOrigin = new URL(portalOrigin).origin;
    const isForbidden = await this.forbiddenHeading.isVisible().catch(() => false);

    if (
      isForbidden &&
      /\/YourPolicy\/ResetPassword/i.test(currentUrl.pathname) &&
      currentUrl.origin !== expectedOrigin
    ) {
      const normalizedUrl = `${expectedOrigin}${currentUrl.pathname}${currentUrl.search}`;
      await this.navigate(normalizedUrl);
    }

    await this.verifyLoaded();
    return this.page.url().split('?')[0];
  }

  /** Verifies the Reset Password form inputs and submit button are visible. */
  async verifyLoaded(): Promise<void> {
    if (await this.forbiddenHeading.isVisible().catch(() => false)) {
      throw new Error(
        `IYP Reset Password page returned HTTP 403 Forbidden on ${this.page.url()}. Check VPN connectivity and portal host.`,
      );
    }

    await this.dismissCookieConsentIfPresent();
    await expect(this.page).toHaveURL(/\/YourPolicy\/ResetPassword/i, {
      timeout: TIMEOUTS.paymentUi,
    });
    await expect(this.pageHeading).toBeVisible({ timeout: TIMEOUTS.paymentUi });
    await expect(this.newPasswordInput).toBeVisible();
    await expect(this.confirmPasswordInput).toBeVisible();
    await expect(this.updatePasswordButton).toBeVisible();
  }

  /**
   * Sets and confirms the customer's new password, then reports whether the portal redirected
   * straight into `YourPolicyHome`, redirected to `/YourPolicy/` login, or rendered an inline
   * confirmation banner on `/YourPolicy/ResetPassword`.
   */
  async setNewPassword(newPassword: string): Promise<ResetPasswordOutcome> {
    await this.dismissCookieConsentIfPresent();
    await this.newPasswordInput.fill(newPassword);
    await this.confirmPasswordInput.fill(newPassword);
    await expect(this.updatePasswordButton).toBeEnabled();
    await this.updatePasswordButton.click({ timeout: TIMEOUTS.navigation });
    await this.page.waitForLoadState('domcontentloaded');

    if (/\/YourPolicy\/YourPolicyHome/i.test(this.page.url())) {
      return 'dashboard';
    }

    if (/\/YourPolicy\/?$/i.test(this.page.url())) {
      return 'login';
    }

    await expect(this.confirmationText.or(this.pageHeading).first()).toBeVisible({
      timeout: TIMEOUTS.paymentUi,
    });
    return 'confirmed';
  }
}
