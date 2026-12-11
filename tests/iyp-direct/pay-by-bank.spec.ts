import { test } from '@fixtures/test';
import { iypData } from '@data';

test.describe('Pay by Bank Checkout', () => {
  test.describe('Annual Pay by Bank', () => {
    test(
      'Verify that Annual Pay by Bank completes successfully for single pet',
      { tag: ['@smoke', '@iyp', '@pay-by-bank'] },
      async ({ journey, payByBankFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await payByBankFlow.completeAndVerifyAnnualPayByBank(iypData.payment.payByBank, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );

    test(
      'Verify that Annual Pay by Bank completes successfully for multiple pets',
      { tag: ['@regression', '@iyp', '@pay-by-bank'] },
      async ({ journey, payByBankFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await payByBankFlow.completeAndVerifyAnnualPayByBank(iypData.payment.payByBank, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );
  });
});
