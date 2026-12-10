import { test } from '../../fixtures/test';
import { supervaluData } from '../../data';

test.describe('SuperValu Ireland Direct Debit Checkout', () => {
  test.describe('Monthly Direct Debit', () => {
    test(
      'Verify that Monthly Direct Debit completes successfully for single pet',
      { tag: ['@smoke', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const { petNames } = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.singlePet,
          supervaluData.personal.policyholder,
          supervaluData.cover.singlePetVetFeeTier,
        );

        await supervaluFlow.completeAndVerifyMonthlyDirectDebit(
          supervaluData.payment.directDebit,
          petNames,
        );
      },
    );

    test(
      'Verify that Monthly Direct Debit completes successfully for multiple pets',
      { tag: ['@e2e', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const { petNames } = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.multiPets,
          supervaluData.personal.policyholder,
          supervaluData.cover.multiPetVetFeeTiers,
        );

        await supervaluFlow.completeAndVerifyMonthlyDirectDebit(
          supervaluData.payment.directDebit,
          petNames,
        );
      },
    );
  });

  test.describe('Annual Direct Debit', () => {
    test(
      'Verify that Annual Direct Debit completes successfully for single pet',
      { tag: ['@e2e', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const { petNames } = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.singlePet,
          supervaluData.personal.policyholder,
          supervaluData.cover.singlePetVetFeeTier,
        );

        await supervaluFlow.completeAndVerifyAnnualDirectDebit(
          supervaluData.payment.directDebit,
          petNames,
        );
      },
    );

    test(
      'Verify that Annual Direct Debit completes successfully for multiple pets',
      { tag: ['@e2e', '@supervalu', '@direct-debit'] },
      async ({ supervaluFlow }) => {
        const { petNames } = await supervaluFlow.reachSummaryAndPayment(
          supervaluData.pets.multiPets,
          supervaluData.personal.policyholder,
          supervaluData.cover.multiPetVetFeeTiers,
        );

        await supervaluFlow.completeAndVerifyAnnualDirectDebit(
          supervaluData.payment.directDebit,
          petNames,
        );
      },
    );
  });
});
