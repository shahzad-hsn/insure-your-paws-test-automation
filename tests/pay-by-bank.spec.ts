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
const { payByBank } = paymentDetailsData;

test.describe('Annual Pay by Bank Flows', () => {
  test.describe('Single-Pet Pay by Bank (GoCardless)', () => {
    test(
      'Verify that Annual Pay by Bank flow completes successfully for single pet',
      { tag: ['@smoke', '@pay-by-bank', '@single-pet'] },
      async ({ journey, payByBankFlow }) => {
        await journey.reachPaymentStep(singlePet, policyholder, singlePetQuote);
        await payByBankFlow.completeAndVerifyAnnualPayByBank(payByBank);
      },
    );
  });

  test.describe('Multi-Pet Pay by Bank (GoCardless)', () => {
    test(
      'Verify that Annual Pay by Bank flow completes successfully for multiple pets',
      { tag: ['@smoke', '@pay-by-bank', '@multi-pet'] },
      async ({ journey, payByBankFlow }) => {
        expect(
          multiPets.length,
          'multiPets array in data/petDetails.json should contain 2+ pets',
        ).toBeGreaterThanOrEqual(2);

        await journey.reachPaymentStep(multiPets, policyholder, multiPetQuotes);
        await payByBankFlow.completeAndVerifyAnnualPayByBank(payByBank);
      },
    );
  });
});
