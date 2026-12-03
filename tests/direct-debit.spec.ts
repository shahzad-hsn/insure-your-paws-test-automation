import { test, expect } from '../fixtures/test';
import {
  paymentDetailsData,
  personalDetailsData,
  petDetailsData,
  quoteDetailsData,
} from '../data';
import { applyAllureMetadata } from '../helpers/reporting';

const { singlePet, multiPets } = petDetailsData;
const { singlePetQuote, multiPetQuotes } = quoteDetailsData;
const { policyholder } = personalDetailsData;
const { directDebit } = paymentDetailsData;

test.describe('Direct Debit Payment Flows', () => {
  test.describe('Single-Pet Direct Debit (GoCardless)', () => {
    test('@smoke Complete Single-Pet Monthly Direct Debit flow: Quote customisation, schedule, date selection, GoCardless price & form, new-tab bank auth, and policy confirmation', async ({
      journey,
      directDebitFlow,
    }) => {
      test.setTimeout(300000);

      await applyAllureMetadata({
        parentSuite: 'Payment Automation',
        suite: 'Direct Debit',
        subSuite: 'Single-Pet Direct Debit',
        epic: 'Insure Your Paws - Quote & Buy',
        feature: 'Direct Debit Payments',
        story: 'Single-Pet Monthly Direct Debit E2E Purchase',
        severity: 'blocker',
        layer: 'e2e',
        tags: ['smoke', 'e2e', 'direct-debit', 'monthly', 'single-pet', 'quote-customisation'],
        description:
          'Single-pet quote customised dynamically from quoteDetails.json through Pay monthly Direct Debit: schedule & date check, GoCardless Drop-in form & end-to-end price consistency, new-tab bank authorisation, and policy issuance.',
        parameters: {
          frequency: 'monthly',
          petCount: 1,
          pet: singlePet.name,
          vetFees: singlePetQuote.vetFees ?? 'default',
          excess: singlePetQuote.excess ?? 'default',
          billShare: singlePetQuote.billShare ?? 'default',
          optionalExtras: (singlePetQuote.optionalExtras ?? []).join(', ') || 'none',
          paymentDayOption: directDebit.monthlyPaymentDay,
          bank: directDebit.sandboxBank,
        },
      });

      const { quotedMonthly } = await journey.reachPaymentStep(
        singlePet,
        policyholder,
        singlePetQuote,
      );
      await directDebitFlow.completeAndVerifyMonthly(directDebit, quotedMonthly);
    });

    test('@smoke Complete Single-Pet Annual Direct Debit flow: Quote customisation, annual options, GoCardless mandate form, bank setup, and policy confirmation', async ({
      journey,
      directDebitFlow,
    }) => {
      test.setTimeout(300000);

      await applyAllureMetadata({
        parentSuite: 'Payment Automation',
        suite: 'Direct Debit',
        subSuite: 'Single-Pet Direct Debit',
        epic: 'Insure Your Paws - Quote & Buy',
        feature: 'Direct Debit Payments',
        story: 'Single-Pet Annual Direct Debit E2E Purchase',
        severity: 'blocker',
        layer: 'e2e',
        tags: ['smoke', 'e2e', 'direct-debit', 'annual', 'single-pet', 'quote-customisation'],
        description:
          'Single-pet quote customised dynamically from quoteDetails.json through Pay annually Direct Debit: annual options & price, GoCardless mandate form, UK bank details, mandate confirmation, and policy issuance.',
        parameters: {
          frequency: 'annual',
          petCount: 1,
          pet: singlePet.name,
          vetFees: singlePetQuote.vetFees ?? 'default',
          excess: singlePetQuote.excess ?? 'default',
          billShare: singlePetQuote.billShare ?? 'default',
          optionalExtras: (singlePetQuote.optionalExtras ?? []).join(', ') || 'none',
          sortCode: directDebit.bankAccount.sortCode,
        },
      });

      await journey.reachPaymentStep(singlePet, policyholder, singlePetQuote);
      await directDebitFlow.completeAndVerifyAnnual(directDebit);
    });
  });

  test.describe('Multi-Pet Direct Debit (GoCardless)', () => {
    test('@smoke Complete Multi-Pet Monthly Direct Debit flow: dynamic pet addition, per-pet Quote customisation, schedule, date selection, GoCardless price & form, new-tab bank auth, and policy confirmation', async ({
      journey,
      directDebitFlow,
    }) => {
      test.setTimeout(300000);

      await applyAllureMetadata({
        parentSuite: 'Payment Automation',
        suite: 'Direct Debit',
        subSuite: 'Multi-Pet Direct Debit',
        epic: 'Insure Your Paws - Quote & Buy',
        feature: 'Direct Debit Payments',
        story: 'Multi-Pet Monthly Direct Debit E2E Purchase',
        severity: 'blocker',
        layer: 'e2e',
        tags: ['smoke', 'e2e', 'direct-debit', 'monthly', 'multi-pet', 'quote-customisation'],
        description:
          'Dynamically adds all pets from petDetails.json, customises each pet accordion on Quote from quoteDetails.json, verifies repriced total across Summary -> Payment -> GoCardless, and completes Pay monthly Direct Debit with new-tab bank authorisation.',
        parameters: {
          frequency: 'monthly',
          petCount: multiPets.length,
          pets: multiPets.map((p) => `${p.name} (${p.type})`).join(', '),
          paymentDayOption: directDebit.monthlyPaymentDay,
          bank: directDebit.sandboxBank,
        },
      });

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
    });

    test('@smoke Complete Multi-Pet Annual Direct Debit flow: dynamic pet addition, per-pet Quote customisation, annual options, GoCardless mandate form, bank setup, and policy confirmation', async ({
      journey,
      directDebitFlow,
    }) => {
      test.setTimeout(300000);

      await applyAllureMetadata({
        parentSuite: 'Payment Automation',
        suite: 'Direct Debit',
        subSuite: 'Multi-Pet Direct Debit',
        epic: 'Insure Your Paws - Quote & Buy',
        feature: 'Direct Debit Payments',
        story: 'Multi-Pet Annual Direct Debit E2E Purchase',
        severity: 'blocker',
        layer: 'e2e',
        tags: ['smoke', 'e2e', 'direct-debit', 'annual', 'multi-pet', 'quote-customisation'],
        description:
          'Dynamically adds all pets from petDetails.json, customises each pet accordion on Quote from quoteDetails.json, verifies Summary carry-over, and completes Pay annually Direct Debit mandate setup and policy confirmation.',
        parameters: {
          frequency: 'annual',
          petCount: multiPets.length,
          pets: multiPets.map((p) => `${p.name} (${p.type})`).join(', '),
          sortCode: directDebit.bankAccount.sortCode,
        },
      });

      expect(
        multiPets.length,
        'multiPets array in data/petDetails.json should contain 2+ pets',
      ).toBeGreaterThanOrEqual(2);

      await journey.reachPaymentStep(multiPets, policyholder, multiPetQuotes);
      await directDebitFlow.completeAndVerifyAnnual(directDebit);
    });
  });
});
