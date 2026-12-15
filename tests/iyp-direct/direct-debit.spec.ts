import { test } from '@fixtures/test';
import { iypData } from '@data';

test.describe('Direct Debit Checkout', () => {
  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@smoke', '@iyp', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await directDebitFlow.completeAndVerifyMonthly(iypData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );

    test(
      'Verify that Monthly Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@iyp', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await directDebitFlow.completeAndVerifyMonthly(iypData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );
  });

  test.describe('Annual Direct Debit', () => {
    test(
      'Verify that Annual Direct Debit completes successfully for single pet',
      { tag: ['@regression', '@iyp', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await directDebitFlow.completeAndVerifyAnnual(iypData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );

    test(
      'Verify that Annual Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@iyp', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await directDebitFlow.completeAndVerifyAnnual(iypData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );
  });
});
