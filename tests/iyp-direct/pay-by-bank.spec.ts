import { test } from '../../fixtures/test';
import { iypData } from '../../data';

test.describe('Pay by Bank Checkout', () => {
  test.describe('Annual Pay by Bank', () => {
    test(
      'Verify that Annual Pay by Bank completes successfully for single pet',
      { tag: ['@e2e', '@smoke', '@pay-by-bank'] },
      async ({ journey, payByBankFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await payByBankFlow.completeAndVerifyAnnualPayByBank(iypData.payment.payByBank!, {
          petNames,
        });
      },
    );

    test(
      'Verify that Annual Pay by Bank completes successfully for multiple pets',
      { tag: ['@e2e', '@regression', '@pay-by-bank'] },
      async ({ journey, payByBankFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await payByBankFlow.completeAndVerifyAnnualPayByBank(iypData.payment.payByBank!, {
          petNames,
        });
      },
    );
  });
});
