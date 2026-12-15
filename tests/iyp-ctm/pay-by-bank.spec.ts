import { test } from '@fixtures/test';
import { ctmData } from '@data';

test.describe('Compare the Market Pay by Bank Checkout', () => {
  test.describe('Annual Pay by Bank', () => {
    test(
      'Verify that Annual Pay by Bank completes successfully for single pet',
      { tag: ['@smoke', '@ctm', '@pay-by-bank'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.singlePet,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualPayByBank(ctx, ctmData.payment.payByBank);
      },
    );

    test.skip(
      'Verify that Annual Pay by Bank completes successfully for multiple pets',
      { tag: ['@regression', '@ctm', '@pay-by-bank'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.multiPets,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualPayByBank(ctx, ctmData.payment.payByBank);
      },
    );
  });
});
