import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../../config/brands';
import { recordPolicyReceipt } from '../../../core/policyManifest';
import { recordParameters, step } from '../../../core/reporting';
import type { MvcPetDetailsPage } from '../pages/MvcPetDetailsPage';
import type { MvcYourDetailsPage } from '../pages/MvcYourDetailsPage';
import type { MvcCoverPage, SuperValuVetFeeTier } from '../pages/MvcCoverPage';
import type { MvcSummaryPaymentPage } from '../pages/MvcSummaryPaymentPage';
import type { DirectDebitPaymentData, PetScenario, UserScenario } from '../../../types/testData';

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
  ) {}

  async reachSummaryAndPayment(
    petsInput: PetScenario | PetScenario[],
    user: UserScenario,
    vetFeeTiersInput: SuperValuVetFeeTier | SuperValuVetFeeTier[] = '2000',
  ): Promise<{ petNames: string[] }> {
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

    await step(`Open ${this.brand.displayName} Step 1 and fill Pet 1: "${pets[0].name}"`, async () => {
      await this.petDetailsPage.goto(this.brand.entryPath);
      await this.petDetailsPage.fillPetDetails(pets[0]);
      await this.petDetailsPage.submitToNextStep('step2');
    });

    await step(`Fill policyholder details (${user.email}) on Step 2`, async () => {
      await this.yourDetailsPage.verifyLoaded();
      await this.yourDetailsPage.fillCustomerDetails(user);
      await this.yourDetailsPage.submitToCoverStep();
    });

    await step(`Select €${tiers[0] ?? '2000'} vet fee tier for "${pets[0].name}" on Step 3`, async () => {
      await this.coverPage.verifyLoaded(pets[0].name);
      await this.coverPage.selectVetFeeTier(tiers[0] ?? '2000');
    });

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

  async completeAndVerifyMonthlyDirectDebit(
    data: DirectDebitPaymentData,
    petNames: string[] = [],
  ): Promise<void> {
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
      expect(chosenDay).toMatch(new RegExp(data.monthlyPaymentDay, 'i'));
    });

    const launchResult = await step('Launch GoCardless Drop-in for Monthly Direct Debit', async () => {
      return await this.summaryPaymentPage.launchDirectDebitDropin('monthly');
    });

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

    const policyNumbers = await step('Verify SuperValu policy confirmation page', async () => {
      return await this.summaryPaymentPage.verifyPolicyIssuedSuccess();
    });

    await recordPolicyReceipt({
      timestamp: new Date().toISOString(),
      jiraStory: this.brand.jiraStory,
      brand: this.brand.key,
      paymentMethod: 'Monthly Direct Debit',
      frequency: 'monthly',
      petCount: Math.max(petNames.length, 1),
      petNames,
      amount: monthlyPrice || undefined,
      currency: this.brand.currency,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: policyNumbers.length > 0 ? policyNumbers : launchResult.policyNumbers,
    });
  }

  async completeAndVerifyAnnualDirectDebit(
    data: DirectDebitPaymentData,
    petNames: string[] = [],
  ): Promise<void> {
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

    const launchResult = await step('Launch GoCardless Drop-in for Annual Direct Debit', async () => {
      return await this.summaryPaymentPage.launchDirectDebitDropin('annual');
    });

    await step('Submit Irish billing details inside GoCardless Drop-in', async () => {
      await this.summaryPaymentPage.goCardless.submitBillingDetailsIfPresented(data.billingDetails);
    });

    await step('Enter bank account / SEPA IBAN details and confirm Direct Debit mandate', async () => {
      await this.summaryPaymentPage.goCardless.authoriseBankOrCompleteMandate(
        data.billingDetails.email,
        data.bankAccount,
        'direct-debit',
      );
    });

    const policyNumbers = await step('Verify SuperValu policy confirmation page', async () => {
      return await this.summaryPaymentPage.verifyPolicyIssuedSuccess();
    });

    await recordPolicyReceipt({
      timestamp: new Date().toISOString(),
      jiraStory: this.brand.jiraStory,
      brand: this.brand.key,
      paymentMethod: 'Annual Direct Debit',
      frequency: 'annual',
      petCount: Math.max(petNames.length, 1),
      petNames,
      amount: annualPrice || undefined,
      currency: this.brand.currency,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: policyNumbers.length > 0 ? policyNumbers : launchResult.policyNumbers,
    });
  }
}
