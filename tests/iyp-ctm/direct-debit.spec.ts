import { test } from '@fixtures/test';
import { ctmData } from '@data';

test.describe('Compare the Market Direct Debit Checkout', () => {
  test.skip(
    !process.env.RUN_CTM && !process.env.CTM_HANDOFF_URL,
    'PET-2529: Blocked by Compare the Market Cloudflare WAF on automated sessions. Set CTM_HANDOFF_URL or RUN_CTM=1 to run.',
  );

  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@smoke', '@ctm', '@direct-debit'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.singlePet,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeMonthlyDirectDebit(ctx, ctmData.payment.directDebit);
      },
    );

    test(
      'Verify that Monthly Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@ctm', '@direct-debit'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.multiPets,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeMonthlyDirectDebit(ctx, ctmData.payment.directDebit);
      },
    );
  });

  test.describe('Annual Direct Debit', () => {
    test(
      'Verify that Annual Direct Debit completes successfully for single pet',
      { tag: ['@regression', '@ctm', '@direct-debit'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.singlePet,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualDirectDebit(ctx, ctmData.payment.directDebit);
      },
    );

    test(
      'Verify that Annual Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@ctm', '@direct-debit'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.multiPets,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualDirectDebit(ctx, ctmData.payment.directDebit);
      },
    );
  });
});
