import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '@config/brands';
import { recordBrandPolicyReceipt } from '@utils/policyManifest';
import { recordParameters, step } from '@utils/reporting';
import { literalRegex, parsePriceAmount } from '@utils/stringUtils';
import { withIsolatedBillingEmail, withIsolatedUserEmail } from '@utils/testDataFactory';
import type {
  MvcCoverPage,
  MvcPetDetailsPage,
  MvcSummaryPaymentPage,
  MvcYourDetailsPage,
} from '@pages/supervalu';
import type { PaymentFrequency, SuperValuVetFeeTier } from '@typings/domain';
import type { DirectDebitPaymentData, PetScenario, UserScenario } from '@typings/testData';

export interface SuperValuJourneyContext {
  petNames: string[];
  /** Captured from Step 3 on single-pet quotes (Step 3 shows per-pet prices on multi-pet). */
  quotedMonthly?: string;
  quotedAnnual?: string;
}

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
   * where PetQuote skips Step 2 automatically) -> Step 4, captures Step 3 prices, and accepts declarations.
   */
  async reachSummaryAndPayment(
    petsInput: PetScenario | PetScenario[],
    user: UserScenario,
    vetFeeTiersInput: SuperValuVetFeeTier | SuperValuVetFeeTier[] = '2000',
  ): Promise<SuperValuJourneyContext> {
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

    let singlePetMonthly: string | undefined;
    let singlePetAnnual: string | undefined;

    await step(
      `Select €${tiers[0] ?? '2000'} vet fee tier for "${pets[0].name}" on Step 3`,
      async () => {
        await this.coverPage.verifyLoaded(pets[0].name);
        await this.coverPage.selectVetFeeTier(tiers[0] ?? '2000');
        if (pets.length === 1) {
          singlePetMonthly = await this.coverPage.getDisplayedMonthlyPrice();
          singlePetAnnual = await this.coverPage.getDisplayedAnnualPrice();
        }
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

    return {
      petNames,
      quotedMonthly: singlePetMonthly,
      quotedAnnual: singlePetAnnual,
    };
  }

  /** Completes Step 4 Monthly Direct Debit via GoCardless and records the policy receipt. */
  async completeAndVerifyMonthlyDirectDebit(
    rawData: DirectDebitPaymentData,
    context: SuperValuJourneyContext,
  ): Promise<void> {
    const data = withIsolatedBillingEmail(rawData, this.testRunTag);
    let monthlyPrice = '';

    await recordParameters({
      frequency: 'monthly',
      paymentMethod: 'Direct Debit',
      paymentDayOption: data.monthlyPaymentDay,
    });

    await step(`Select Pay monthly and payment day (${data.monthlyPaymentDay})`, async () => {
      const prices = await this.verifyStep4Prices(context);
      monthlyPrice = prices.monthlyPrice;

      const chosenDay = await this.summaryPaymentPage.selectMonthlyDirectDebit(
        data.monthlyPaymentDay,
      );
      expect(chosenDay).toMatch(literalRegex(data.monthlyPaymentDay));
    });

    await this.completeGoCardlessDirectDebit('monthly', data, context.petNames, monthlyPrice);
  }

  /** Completes Step 4 Annual Direct Debit via GoCardless and records the policy receipt. */
  async completeAndVerifyAnnualDirectDebit(
    rawData: DirectDebitPaymentData,
    context: SuperValuJourneyContext,
  ): Promise<void> {
    const data = withIsolatedBillingEmail(rawData, this.testRunTag);
    let annualPrice = '';

    await recordParameters({
      frequency: 'annual',
      paymentMethod: 'Direct Debit',
    });

    await step('Select Pay annually and choose Direct Debit method', async () => {
      const prices = await this.verifyStep4Prices(context);
      annualPrice = prices.annualPrice;

      await this.summaryPaymentPage.selectAnnualDirectDebit();
    });

    await this.completeGoCardlessDirectDebit('annual', data, context.petNames, annualPrice);
  }

  /**
   * Unconditionally verifies Step 4 monthly & annual EUR prices (zero conditional skips):
   * - Both prices must match the currency regex.
   * - Single-pet quotes must match Step 3's captured monthly & annual totals exactly.
   * - Annual total must reconcile to `12 × monthly` within rounding tolerance (`€0.25`).
   */
  private async verifyStep4Prices(
    context: SuperValuJourneyContext,
  ): Promise<{ monthlyPrice: string; annualPrice: string }> {
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const monthlyPrice = await this.summaryPaymentPage.getFrequencyDisplayedPrice('monthly');
    const annualPrice = await this.summaryPaymentPage.getFrequencyDisplayedPrice('annual');

    expect(monthlyPrice).toMatch(currencyPattern);
    expect(annualPrice).toMatch(currencyPattern);

    if (context.quotedMonthly) {
      expect(monthlyPrice).toBe(context.quotedMonthly);
    }
    if (context.quotedAnnual) {
      expect(annualPrice).toBe(context.quotedAnnual);
    }

    expect(
      Math.abs(parsePriceAmount(annualPrice) - parsePriceAmount(monthlyPrice) * 12),
      `Expected SuperValu annual price (${annualPrice}) to match 12 × monthly (${monthlyPrice}) within rounding.`,
    ).toBeLessThanOrEqual(0.25);

    return { monthlyPrice, annualPrice };
  }

  /**
   * Shared Step 4 GoCardless SEPA Direct Debit checkout sequence for both Monthly and Annual
   * SuperValu flows: launch drop-in -> verify amount/mandate notice -> submit Irish billing ->
   * complete SEPA mandate -> verify 1 policy per pet on `/DirectDebit/Confirmation` -> record receipt.
   */
  private async completeGoCardlessDirectDebit(
    frequency: PaymentFrequency,
    data: DirectDebitPaymentData,
    petNames: string[],
    displayedAmount: string,
  ): Promise<void> {
    const label = frequency === 'monthly' ? 'Monthly Direct Debit' : 'Annual Direct Debit';
    const expectedPetCount = Math.max(petNames.length, 1);

    const launchResult = await step(
      `Launch GoCardless Drop-in for ${label} and verify amount / mandate notice`,
      async () => {
        const result = await this.summaryPaymentPage.launchDirectDebitDropin(frequency);
        await this.summaryPaymentPage.goCardless.verifyQuotedAmountOrMandateNotice(displayedAmount);
        return result;
      },
    );

    await step('Submit Irish billing details inside GoCardless Drop-in', async () => {
      await this.summaryPaymentPage.goCardless.submitBillingDetailsIfPresented(data.billingDetails);
    });

    await step('Complete Direct Debit bank authorisation / SEPA mandate', async () => {
      await this.summaryPaymentPage.goCardless.bankAuth.authoriseBankOrCompleteMandate(
        data.billingDetails.email,
        data.bankAccount,
        'direct-debit',
      );
    });

    const policyNumbers = await step(
      `Verify SuperValu policy confirmation page (${expectedPetCount} policy/policies)`,
      async () => await this.summaryPaymentPage.verifyPolicyIssuedSuccess(expectedPetCount),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: label,
      frequency,
      petNames,
      amount: displayedAmount,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers,
    });
  }
}
