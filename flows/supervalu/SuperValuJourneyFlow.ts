import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../config/brands';
import { recordBrandPolicyReceipt } from '../../utils/policyManifest';
import { recordParameters, step } from '../../utils/reporting';
import { literalRegex } from '../../utils/stringUtils';
import { withIsolatedBillingEmail, withIsolatedUserEmail } from '../../utils/testDataFactory';
import type {
  MvcCoverPage,
  MvcPaymentFrequency,
  MvcPetDetailsPage,
  MvcSummaryPaymentPage,
  MvcYourDetailsPage,
  SuperValuVetFeeTier,
} from '../../pages/supervalu';
import type { DirectDebitPaymentData, PetScenario, UserScenario } from '../../types/testData';

/**
 * End-to-end SuperValu Pet Insurance (Ireland, PetQuote MVC) orchestrator.
 * Handles the ASP.NET MVC multi-pet loop (Step 3 "Add Pet" -> Step 1 -> Step 3, skipping Step 2)
 * and shared GoCardless Direct Debit checkout on Step 4.
 */
export class SuperValuJourneyFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly petDetailsPage: MvcPetDetailsPage,
    private readonly yourDetailsPage: MvcYourDetailsPage,
    private readonly coverPage: MvcCoverPage,
    private readonly summaryPaymentPage: MvcSummaryPaymentPage,
    private readonly testRunTag?: string,
  ) {}

  /**
   * Walks SuperValu PetQuote Steps 1 -> 2 -> 3 (looping via Step 3 "Add Pet" for Pet 2..N,
   * where PetQuote skips Step 2 automatically) -> Step 4 and accepts declarations.
   */
  async reachSummaryAndPayment(
    petsInput: PetScenario | PetScenario[],
    user: UserScenario,
    vetFeeTiersInput: SuperValuVetFeeTier | SuperValuVetFeeTier[] = '2000',
  ): Promise<{ petNames: string[] }> {
    const isolatedUser = withIsolatedUserEmail(user, this.testRunTag);
    const pets = Array.isArray(petsInput) ? petsInput : [petsInput];
    const tiers = Array.isArray(vetFeeTiersInput) ? vetFeeTiersInput : [vetFeeTiersInput];
    const petNames = pets.map((p) => p.name);

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      currency: this.brand.currency,
      petCount: pets.length,
      pets: pets.map((p) => `${p.name} (${p.type})`).join(', '),
    });

    await step(
      `Open ${this.brand.displayName} Step 1 and fill Pet 1: "${pets[0].name}"`,
      async () => {
        await this.petDetailsPage.goto(this.brand.entryPath);
        await this.petDetailsPage.fillPetDetails(pets[0]);
        await this.petDetailsPage.submitToNextStep('step2');
      },
    );

    await step(`Fill policyholder details (${isolatedUser.email}) on Step 2`, async () => {
      await this.yourDetailsPage.verifyLoaded();
      await this.yourDetailsPage.fillCustomerDetails(isolatedUser);
      await this.yourDetailsPage.submitToCoverStep();
    });

    await step(
      `Select €${tiers[0] ?? '2000'} vet fee tier for "${pets[0].name}" on Step 3`,
      async () => {
        await this.coverPage.verifyLoaded(pets[0].name);
        await this.coverPage.selectVetFeeTier(tiers[0] ?? '2000');
      },
    );

    for (let index = 1; index < pets.length; index++) {
      const pet = pets[index];
      const tier = tiers[index] ?? tiers[0] ?? '2000';

      await step(`Add Pet ${index + 1} ("${pet.name}") via Step 3 Add Pet loop`, async () => {
        await this.coverPage.clickAddPet();
        await this.petDetailsPage.verifyLoaded();
        await this.petDetailsPage.fillPetDetails(pet);
        await this.petDetailsPage.submitToNextStep('step3');
        await this.coverPage.verifyLoaded(pet.name);
        await this.coverPage.selectVetFeeTier(tier);
      });
    }

    await step('Proceed to Step 4 Summary & Payment and accept policy declarations', async () => {
      await this.coverPage.proceedToSummary();
      await this.summaryPaymentPage.verifyLoaded(petNames);
      await this.summaryPaymentPage.acceptDeclarations();
    });

    return { petNames };
  }

  /** Completes Step 4 Monthly Direct Debit via GoCardless and records the policy receipt. */
  async completeAndVerifyMonthlyDirectDebit(
    rawData: DirectDebitPaymentData,
    petNames: string[] = [],
  ): Promise<void> {
    const data = withIsolatedBillingEmail(rawData, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    let monthlyPrice = '';

    await recordParameters({
      frequency: 'monthly',
      paymentMethod: 'Direct Debit',
      paymentDayOption: data.monthlyPaymentDay,
    });

    await step(`Select Pay monthly and payment day (${data.monthlyPaymentDay})`, async () => {
      monthlyPrice = await this.summaryPaymentPage.getFrequencyDisplayedPrice('monthly');
      if (monthlyPrice) {
        expect(monthlyPrice).toMatch(currencyPattern);
      }
      const chosenDay = await this.summaryPaymentPage.selectMonthlyDirectDebit(
        data.monthlyPaymentDay,
      );
      expect(chosenDay).toMatch(literalRegex(data.monthlyPaymentDay));
    });

    await this.completeGoCardlessDirectDebit('monthly', data, petNames, monthlyPrice);
  }

  /** Completes Step 4 Annual Direct Debit via GoCardless and records the policy receipt. */
  async completeAndVerifyAnnualDirectDebit(
    rawData: DirectDebitPaymentData,
    petNames: string[] = [],
  ): Promise<void> {
    const data = withIsolatedBillingEmail(rawData, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    let annualPrice = '';

    await recordParameters({
      frequency: 'annual',
      paymentMethod: 'Direct Debit',
    });

    await step('Select Pay annually and choose Direct Debit method', async () => {
      annualPrice = await this.summaryPaymentPage.getFrequencyDisplayedPrice('annual');
      if (annualPrice) {
        expect(annualPrice).toMatch(currencyPattern);
      }
      await this.summaryPaymentPage.selectAnnualDirectDebit();
    });

    await this.completeGoCardlessDirectDebit('annual', data, petNames, annualPrice);
  }

  /**
   * Shared Step 4 GoCardless SEPA Direct Debit checkout sequence for both Monthly and Annual
   * SuperValu flows: launch drop-in -> submit Irish billing details -> complete SEPA mandate ->
   * verify policy confirmation -> record policy receipt.
   */
  private async completeGoCardlessDirectDebit(
    frequency: MvcPaymentFrequency,
    data: DirectDebitPaymentData,
    petNames: string[],
    displayedAmount: string,
  ): Promise<void> {
    const label = frequency === 'monthly' ? 'Monthly Direct Debit' : 'Annual Direct Debit';

    const launchResult = await step(
      `Launch GoCardless Drop-in for ${label}`,
      async () => await this.summaryPaymentPage.launchDirectDebitDropin(frequency),
    );

    await step('Submit Irish billing details inside GoCardless Drop-in', async () => {
      await this.summaryPaymentPage.goCardless.submitBillingDetailsIfPresented(data.billingDetails);
    });

    await step('Complete Direct Debit bank authorisation / SEPA mandate', async () => {
      await this.summaryPaymentPage.goCardless.authoriseBankOrCompleteMandate(
        data.billingDetails.email,
        data.bankAccount,
        'direct-debit',
      );
    });

    const policyNumbers = await step(
      'Verify SuperValu policy confirmation page',
      async () => await this.summaryPaymentPage.verifyPolicyIssuedSuccess(),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: label,
      frequency,
      petNames,
      amount: displayedAmount || undefined,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: policyNumbers.length > 0 ? policyNumbers : launchResult.policyNumbers,
    });
  }
}
