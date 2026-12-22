import type { BrandConfig } from '@config/brands';
import type { IypHomePage } from '@pages/quote-journey';
import type {
  IypForgotPasswordPage,
  IypLoginPage,
  IypPortalHomePage,
  IypResetPasswordPage,
} from '@pages/portal';
import { waitForPasswordResetEmail } from '@utils/email';
import { attachJson, recordParameters, step } from '@utils/reporting';

export interface PortalCredentials {
  email: string;
  password: string;
}

export interface FirstTimeLoginOptions {
  email: string;
  newPassword: string;
  expectedPolicyNumber?: string;
}

export interface PortalLoginSummary {
  email: string;
  dashboardUrl: string;
  activePolicyNumbers: string[];
}

/**
 * Orchestrates Insure Your Paws UK Customer Portal login journeys:
 * - Existing customer sign-in (`YourPolicy` -> `YourPolicyHome`)
 * - First-time customer account setup (`Retrieve your password` -> Gmail IMAP -> `ResetPassword` -> `YourPolicyHome`)
 *
 * Keeps spec files completely free of page locators, IMAP plumbing, and Allure imports.
 */
export class IypLoginFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly homePage: IypHomePage,
    private readonly loginPage: IypLoginPage,
    private readonly forgotPasswordPage: IypForgotPasswordPage,
    private readonly resetPasswordPage: IypResetPasswordPage,
    private readonly portalHomePage: IypPortalHomePage,
  ) {}

  /**
   * Opens the IYP UK homepage, navigates via header "Log in" to `/YourPolicy/`, signs in with
   * an existing customer account, and verifies the "Your Policy" dashboard, active policies,
   * and authenticated account menu.
   */
  async loginAsExistingCustomer(credentials: PortalCredentials): Promise<PortalLoginSummary> {
    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      portalEmail: credentials.email,
      loginType: 'existing-customer',
    });

    await step('Open IYP Direct (UK) homepage and navigate to Customer Portal Login', async () => {
      await this.homePage.goto(this.brand.entryPath);
      await this.homePage.clickLogin();
      await this.loginPage.verifyLoaded();
    });

    await step(`Sign in to Your Paws portal as ${credentials.email}`, async () => {
      await this.loginPage.login(credentials.email, credentials.password);
    });

    const activePolicyNumbers = await step(
      'Verify Your Policy dashboard, active policies, and authenticated account menu',
      async () => {
        await this.portalHomePage.verifyDashboardLoaded();
        const policyNumbers = await this.portalHomePage.verifyAtLeastOneActivePolicyVisible();
        await this.portalHomePage.verifyAccountMenuLinksVisible();
        return policyNumbers;
      },
    );

    const summary: PortalLoginSummary = {
      email: credentials.email,
      dashboardUrl: this.portalHomePage.page.url().split('?')[0],
      activePolicyNumbers,
    };

    await attachJson('Customer Portal Login Summary', summary);
    return summary;
  }

  /**
   * Completes the first-time customer login flow for a newly created policy account:
   * opens "Retrieve your password", requests the reset email, fetches the "Login to Your Paws"
   * link from Gmail via IMAP, sets the initial password, signs in, and verifies the newly
   * issued policy appears on the "Your Policy" dashboard.
   */
  async completeFirstTimeLoginFromEmail(
    options: FirstTimeLoginOptions,
  ): Promise<PortalLoginSummary> {
    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      portalEmail: options.email,
      loginType: 'first-time-email-reset',
      ...(options.expectedPolicyNumber ? { expectedPolicy: options.expectedPolicyNumber } : {}),
    });

    let portalLoginUrl = '';
    let portalOrigin = '';

    await step('Open Customer Portal Login and navigate to Retrieve Your Password', async () => {
      await this.homePage.goto(this.brand.entryPath);
      await this.homePage.clickLogin();
      await this.loginPage.verifyLoaded();

      portalLoginUrl = this.loginPage.page.url();
      portalOrigin = new URL(portalLoginUrl).origin;

      await this.loginPage.openRetrievePassword();
      await this.forgotPasswordPage.verifyLoaded();
    });

    const requestedAt = new Date();
    await step(`Request first-time password email for ${options.email}`, async () => {
      await this.forgotPasswordPage.requestPasswordReset(options.email);
    });

    const emailResult = await step(
      'Wait for "Reset your Insure Your Paws password" email via Gmail IMAP',
      async () => {
        const result = await waitForPasswordResetEmail({
          recipientEmail: options.email,
          since: requestedAt,
        });
        await attachJson('Password Retrieval Email Metadata', {
          subject: result.subject,
          from: result.from,
          receivedAt: result.receivedAt,
          linkHost: new URL(result.resetUrl).origin,
        });
        return result;
      },
    );

    const resetOutcome = await step(
      'Open emailed reset link and set initial portal password',
      async () => {
        await this.resetPasswordPage.openFromEmailLink(emailResult.resetUrl, portalOrigin);
        return await this.resetPasswordPage.setNewPassword(options.newPassword);
      },
    );

    if (resetOutcome !== 'dashboard') {
      await step(`Sign in to Your Paws portal as ${options.email} with new password`, async () => {
        if (resetOutcome === 'confirmed') {
          await this.loginPage.goto(portalLoginUrl);
        } else {
          await this.loginPage.verifyLoaded();
        }
        await this.loginPage.login(options.email, options.newPassword);
      });
    }

    const activePolicyNumbers = await step(
      'Verify Your Policy dashboard and newly purchased policy visibility',
      async () => {
        await this.portalHomePage.verifyDashboardLoaded();
        if (options.expectedPolicyNumber) {
          await this.portalHomePage.verifyPolicyVisible(options.expectedPolicyNumber);
        }
        const policyNumbers = await this.portalHomePage.verifyAtLeastOneActivePolicyVisible();
        await this.portalHomePage.verifyAccountMenuLinksVisible();
        return policyNumbers;
      },
    );

    const summary: PortalLoginSummary = {
      email: options.email,
      dashboardUrl: this.portalHomePage.page.url().split('?')[0],
      activePolicyNumbers,
    };

    await attachJson('First-Time Customer Portal Login Summary', summary);
    return summary;
  }
}
