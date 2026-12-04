import { test, expect } from '../fixtures/test';
import {
  paymentDetailsData,
  personalDetailsData,
  petDetailsData,
  quoteDetailsData,
} from '../data';

const { singlePet, multiPets } = petDetailsData;
const { singlePetQuote, multiPetQuotes } = quoteDetailsData;
const { policyholder } = personalDetailsData;
const { directDebit } = paymentDetailsData;

test.describe('Direct Debit Payment Flows', () => {
  test.describe('Single-Pet Direct Debit (GoCardless)', () => {
    test(
      'Verify that Monthly Direct Debit flow completes successfully for single pet',
      { tag: ['@smoke', '@monthly', '@single-pet'] },
      async ({ journey, directDebitFlow }) => {
        const { quotedMonthly } = await journey.reachPaymentStep(
          singlePet,
          policyholder,
          singlePetQuote,
        );
        await directDebitFlow.completeAndVerifyMonthly(directDebit, quotedMonthly);
      },
    );

    test(
      'Verify that Annual Direct Debit flow completes successfully for single pet',
      { tag: ['@smoke', '@annual', '@single-pet'] },
      async ({ journey, directDebitFlow }) => {
        await journey.reachPaymentStep(singlePet, policyholder, singlePetQuote);
        await directDebitFlow.completeAndVerifyAnnual(directDebit);
      },
    );
  });

  test.describe('Multi-Pet Direct Debit (GoCardless)', () => {
    test(
      'Verify that Monthly Direct Debit flow completes successfully for multiple pets',
      { tag: ['@smoke', '@monthly', '@multi-pet'] },
      async ({ journey, directDebitFlow }) => {
        expect(
          multiPets.length,
          'multiPets array in data/petDetails.json should contain 2+ pets',
        ).toBeGreaterThanOrEqual(2);

        const { quotedMonthly } = await journey.reachPaymentStep(
          multiPets,
          policyholder,
          multiPetQuotes,
        );
        await directDebitFlow.completeAndVerifyMonthly(directDebit, quotedMonthly);
      },
    );

    test(
      'Verify that Annual Direct Debit flow completes successfully for multiple pets',
      { tag: ['@smoke', '@annual', '@multi-pet'] },
      async ({ journey, directDebitFlow }) => {
        expect(
          multiPets.length,
          'multiPets array in data/petDetails.json should contain 2+ pets',
        ).toBeGreaterThanOrEqual(2);

        await journey.reachPaymentStep(multiPets, policyholder, multiPetQuotes);
        await directDebitFlow.completeAndVerifyAnnual(directDebit);
      },
    );
  });
});
