import { test } from '../../fixtures/test';
import { petDirectData } from '../../data';

test.describe('Pet Direct Ireland Direct Debit Checkout', () => {
  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@smoke', '@pet-direct', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          petDirectData.pets.singlePet,
          petDirectData.personal.policyholder,
          petDirectData.quotes.singlePetQuote,
        );

        await directDebitFlow.completeAndVerifyMonthly(petDirectData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );

    test(
      'Verify that Monthly Direct Debit completes successfully for multiple pets',
      { tag: ['@e2e', '@pet-direct', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          petDirectData.pets.multiPets,
          petDirectData.personal.policyholder,
          petDirectData.quotes.multiPetQuotes,
        );

        await directDebitFlow.completeAndVerifyMonthly(petDirectData.payment.directDebit, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );
  });

  test.describe('Annual Direct Debit', () => {
    test(
      'Verify that Annual Direct Debit completes successfully for single pet',
      { tag: ['@e2e', '@pet-direct', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          petDirectData.pets.singlePet,
          petDirectData.personal.policyholder,
          petDirectData.quotes.singlePetQuote,
        );

        await directDebitFlow.completeAndVerifyAnnual(petDirectData.payment.directDebit, {
          petNames,
        });
      },
    );

    test(
      'Verify that Annual Direct Debit completes successfully for multiple pets',
      { tag: ['@e2e', '@pet-direct', '@direct-debit'] },
      async ({ journey, directDebitFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          petDirectData.pets.multiPets,
          petDirectData.personal.policyholder,
          petDirectData.quotes.multiPetQuotes,
        );

        await directDebitFlow.completeAndVerifyAnnual(petDirectData.payment.directDebit, {
          petNames,
        });
      },
    );
  });
});
