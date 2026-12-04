import { test, expect } from '../fixtures/test';
import {
  cardDetailsData,
  personalDetailsData,
  petDetailsData,
  quoteDetailsData,
} from '../data';

const { singlePet, multiPets } = petDetailsData;
const { singlePetQuote, multiPetQuotes } = quoteDetailsData;
const { policyholder } = personalDetailsData;
const { validCard } = cardDetailsData;

test.describe('Annual Card Payment Flows', () => {
  test.describe('Single-Pet Card Payment (Global Payments)', () => {
    test(
      'Verify that Annual Card payment flow completes successfully for single pet',
      { tag: ['@smoke', '@card', '@single-pet'] },
      async ({ journey, cardPaymentFlow }) => {
        await journey.reachPaymentStep(singlePet, policyholder, singlePetQuote);
        await cardPaymentFlow.completeAndVerifyAnnualCard(validCard);
      },
    );
  });

  test.describe('Multi-Pet Card Payment (Global Payments)', () => {
    test(
      'Verify that Annual Card payment flow completes successfully for multiple pets',
      { tag: ['@smoke', '@card', '@multi-pet'] },
      async ({ journey, cardPaymentFlow }) => {
        expect(
          multiPets.length,
          'multiPets array in data/petDetails.json should contain 2+ pets',
        ).toBeGreaterThanOrEqual(2);

        await journey.reachPaymentStep(multiPets, policyholder, multiPetQuotes);
        await cardPaymentFlow.completeAndVerifyAnnualCard(validCard);
      },
    );
  });
});
