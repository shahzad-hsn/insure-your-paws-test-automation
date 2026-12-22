import { test } from '@fixtures/test';
import { iypData } from '@data';

test.describe('Customer Portal Login', () => {
  test.describe('Existing Customer Login', () => {
    test(
      'Verify that an existing customer can log in to the IYP UK portal and view active policies',
      { tag: ['@smoke', '@iyp', '@login'] },
      async ({ iypLoginFlow, iypPortalCredentials }) => {
        await iypLoginFlow.loginAsExistingCustomer(iypPortalCredentials);
      },
    );
  });

  test.describe('First-Time Customer Login', () => {
    test(
      'Verify that a first-time customer can retrieve their password via email, set it, and log in to view their new policy',
      { tag: ['@regression', '@iyp', '@login'] },
      async ({
        journey,
        directDebitFlow,
        iypLoginFlow,
        iypPortalCredentials,
        iypFirstTimeEmail,
      }) => {
        const newCustomer = { ...iypData.personal.policyholder, email: iypFirstTimeEmail };
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          newCustomer,
          iypData.quotes.singlePetQuote,
          { preserveEmail: true },
        );

        const issuedPolicies = await directDebitFlow.completeAndVerifyAnnual(
          iypData.payment.directDebit,
          {
            expectedQuotedMonthly: quotedMonthly,
            petNames,
          },
        );

        await iypLoginFlow.completeFirstTimeLoginFromEmail({
          email: iypFirstTimeEmail,
          newPassword: iypPortalCredentials.password,
          expectedPolicyNumber: issuedPolicies[0],
        });
      },
    );
  });
});
