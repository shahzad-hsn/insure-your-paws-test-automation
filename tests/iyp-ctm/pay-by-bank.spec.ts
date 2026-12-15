import { test } from '@fixtures/test';
import { ctmData } from '@data';

test.describe('Compare the Market Pay by Bank Checkout', () => {
  test.skip(
    !process.env.RUN_CTM && !process.env.CTM_HANDOFF_URL,
    'PET-2529: Blocked by Compare the Market Cloudflare WAF on automated sessions. Set CTM_HANDOFF_URL or RUN_CTM=1 to run.',
  );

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

    test(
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
