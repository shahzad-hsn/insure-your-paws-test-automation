import { test } from '@fixtures/test';
import { supervaluData } from '@data';

test.describe('SuperValu Ireland Direct Debit Checkout', () => {
  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@smoke', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const context = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.singlePet,
          supervaluData.personal.policyholder,
          supervaluData.cover.singlePetVetFeeTier,
        );

        await supervaluFlow.completeAndVerifyMonthlyDirectDebit(
          supervaluData.payment.directDebit,
          context,
        );
      },
    );

    test(
      'Verify that Monthly Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const context = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.multiPets,
          supervaluData.personal.policyholder,
          supervaluData.cover.multiPetVetFeeTiers,
        );

        await supervaluFlow.completeAndVerifyMonthlyDirectDebit(
          supervaluData.payment.directDebit,
          context,
        );
      },
    );
  });

  test.describe('Annual Direct Debit', () => {
    test(
      'Verify that Annual Direct Debit completes successfully for single pet',
      { tag: ['@regression', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const context = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.singlePet,
          supervaluData.personal.policyholder,
          supervaluData.cover.singlePetVetFeeTier,
        );

        await supervaluFlow.completeAndVerifyAnnualDirectDebit(
          supervaluData.payment.directDebit,
          context,
        );
      },
    );

    test(
      'Verify that Annual Direct Debit completes successfully for multiple pets',
      { tag: ['@regression', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const context = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.multiPets,
          supervaluData.personal.policyholder,
          supervaluData.cover.multiPetVetFeeTiers,
        );

        await supervaluFlow.completeAndVerifyAnnualDirectDebit(
          supervaluData.payment.directDebit,
          context,
        );
      },
    );
  });
});
