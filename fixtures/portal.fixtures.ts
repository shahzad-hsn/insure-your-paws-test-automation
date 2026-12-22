import { IypHomePage } from '@pages/quote-journey';
import {
  IypForgotPasswordPage,
  IypLoginPage,
  IypPortalHomePage,
  IypResetPasswordPage,
} from '@pages/portal';
import { IypLoginFlow, type PortalCredentials } from '@flows/portal/IypLoginFlow';
import { createGmailAliasEmail, getGmailImapConfig } from '@utils/email';
import { baseTest } from './base.fixtures';

export type PortalFixtures = {
  iypLoginPage: IypLoginPage;
  iypForgotPasswordPage: IypForgotPasswordPage;
  iypResetPasswordPage: IypResetPasswordPage;
  iypPortalHomePage: IypPortalHomePage;
  iypLoginFlow: IypLoginFlow;
  iypPortalCredentials: PortalCredentials;
  iypFirstTimeEmail: string;
};

/** Reads IYP UK Customer Portal credentials from `.env` (never committed to source control). */
export function getIypPortalCredentials(): PortalCredentials {
  const email = process.env.IYP_PORTAL_EMAIL?.trim();
  const password = process.env.IYP_PORTAL_PASSWORD;

  if (!email || !password) {
    throw new Error(
      'Missing IYP_PORTAL_EMAIL or IYP_PORTAL_PASSWORD in .env. Populate your staging portal credentials before running IYP login tests.',
    );
  }

  return { email, password };
}

export const portalTest = baseTest.extend<PortalFixtures>({
  iypLoginPage: async ({ page }, use) => {
    await use(new IypLoginPage(page));
  },
  iypForgotPasswordPage: async ({ page }, use) => {
    await use(new IypForgotPasswordPage(page));
  },
  iypResetPasswordPage: async ({ page }, use) => {
    await use(new IypResetPasswordPage(page));
  },
  iypPortalHomePage: async ({ page }, use) => {
    await use(new IypPortalHomePage(page));
  },
  iypLoginFlow: async (
    { page, brand, iypLoginPage, iypForgotPasswordPage, iypResetPasswordPage, iypPortalHomePage },
    use,
  ) => {
    await use(
      new IypLoginFlow(
        brand,
        new IypHomePage(page),
        iypLoginPage,
        iypForgotPasswordPage,
        iypResetPasswordPage,
        iypPortalHomePage,
      ),
    );
  },
  iypPortalCredentials: async ({}, use) => {
    await use(getIypPortalCredentials());
  },
  iypFirstTimeEmail: async ({ testRunTag }, use) => {
    const { user } = getGmailImapConfig();
    await use(createGmailAliasEmail(user, testRunTag));
  },
});
