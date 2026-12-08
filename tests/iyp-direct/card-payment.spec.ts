import { test } from '../../fixtures/test';
import { iypData } from '../../data';

test.describe('Card Payment Checkout', () => {
  test.describe('Annual Card Payment', () => {
    test(
      'Verify that Annual Card payment completes successfully for single pet',
      { tag: ['@e2e', '@smoke', '@card'] },
      async ({ journey, cardPaymentFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          iypData.pets.singlePet,
          iypData.personal.policyholder,
          iypData.quotes.singlePetQuote,
        );

        await cardPaymentFlow.completeAndVerifyAnnualCard(iypData.card.validCard, { petNames });
      },
    );

    test(
      'Verify that Annual Card payment completes successfully for multiple pets',
      { tag: ['@e2e', '@regression', '@card'] },
      async ({ journey, cardPaymentFlow }) => {
        const { petNames } = await journey.reachPaymentStep(
          iypData.pets.multiPets,
          iypData.personal.policyholder,
          iypData.quotes.multiPetQuotes,
        );

        await cardPaymentFlow.completeAndVerifyAnnualCard(iypData.card.validCard, { petNames });
      },
    );
  });
});
