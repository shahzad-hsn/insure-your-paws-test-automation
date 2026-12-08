import { test } from '../../fixtures/test';
import { ctmData } from '../../data';

test.describe('Compare the Market to IYP Checkout', () => {
  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@e2e', '@ctm', '@direct-debit'] },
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
      { tag: ['@e2e', '@ctm', '@direct-debit'] },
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
      { tag: ['@e2e', '@ctm', '@direct-debit'] },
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
      { tag: ['@e2e', '@ctm', '@direct-debit'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.multiPets,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualDirectDebit(ctx, ctmData.payment.directDebit);
      },
    );
  });

  test.describe('Annual Pay by Bank', () => {
    test(
      'Verify that Annual Pay by Bank completes successfully for single pet',
      { tag: ['@e2e', '@ctm', '@pay-by-bank'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.singlePet,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualPayByBank(ctx, ctmData.payment.payByBank!);
      },
    );

    test(
      'Verify that Annual Pay by Bank completes successfully for multiple pets',
      { tag: ['@e2e', '@ctm', '@pay-by-bank'] },
      async ({ ctmFlow }) => {
        const ctx = await ctmFlow.completeCtmAndReachIypPayment(
          ctmData.scenarios.multiPets,
          ctmData.personal.policyholder,
        );

        await ctmFlow.completeAnnualPayByBank(ctx, ctmData.payment.payByBank!);
      },
    );
  });
});
