import { test } from '@fixtures/test';
import { iypData } from '@data';

test.describe('Card Payment Checkout', () => {
  test.describe('Annual Card Payment', () => {
    test(
      'Verify that Annual Card payment completes successfully for single pet',
      { tag: ['@smoke', '@iyp', '@card'] },
      async ({ journey, cardPaymentFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await cardPaymentFlow.completeAndVerifyAnnualCard(iypData.card.validCard, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );

    test(
      'Verify that Annual Card payment completes successfully for multiple pets',
      { tag: ['@regression', '@iyp', '@card'] },
      async ({ journey, cardPaymentFlow }) => {
        const { quotedMonthly, petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await cardPaymentFlow.completeAndVerifyAnnualCard(iypData.card.validCard, {
          expectedQuotedMonthly: quotedMonthly,
          petNames,
        });
      },
    );
  });
});
