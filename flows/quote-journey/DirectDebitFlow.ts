import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '@config/brands';
import { recordBrandPolicyReceipt } from '@utils/policyManifest';
import { recordParameters, step } from '@utils/reporting';
import { literalRegex, parsePriceAmount } from '@utils/stringUtils';
import { withIsolatedBillingEmail } from '@utils/testDataFactory';
import type { IPaymentPage } from '@pages/quote-journey';
import type { DirectDebitPaymentData } from '@typings/testData';

/**
 * Brand-agnostic Quote Journey Monthly & Annual Direct Debit checkout orchestrator.
 * Supports UK (GBP, Open Banking + Sort Code/Account) and Ireland (EUR, SEPA IBAN).
 */
export class DirectDebitFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: IPaymentPage,
    private readonly testRunTag?: string,
  ) {}

  /**
   * Executes Monthly Direct Debit on Step 4: verifies quoted monthly price & schedule,
   * chooses payment day, launches GoCardless Drop-in, submits billing & bank authorisation,
   * verifies 1 issued policy number per pet, and records the receipt to `policy-manifest.jsonl`.
   */
  async completeAndVerifyMonthly(
    data: DirectDebitPaymentData,
    options: { expectedQuotedMonthly?: string; petNames?: string[] } = {},
  ): Promise<string[]> {
    const { monthlyPaymentDay, sandboxBank, billingDetails, bankAccount } =
      withIsolatedBillingEmail(data, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];
    const expectedPetCount = Math.max(petNames.length, 1);

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'monthly',
      paymentMethod: 'Direct Debit',
      paymentDayOption: monthlyPaymentDay,
      bank: sandboxBank,
    });

    let monthlyPrice = '';

    await step('Select Pay monthly and verify instalment schedule', async () => {
      monthlyPrice = await this.paymentPage.getFrequencyPriceText('monthly');
      expect(monthlyPrice).toMatch(currencyPattern);
      if (options.expectedQuotedMonthly) {
        expect(monthlyPrice).toBe(options.expectedQuotedMonthly);
      }

      await this.paymentPage.selectFrequency('monthly');
      await this.paymentPage.verifyMonthlyScheduleMatches(monthlyPrice);
    });

    await step(`Choose monthly payment date (${monthlyPaymentDay})`, async () => {
      const paymentDayPattern = literalRegex(monthlyPaymentDay);
      const chosenDate = await this.paymentPage.selectMonthlyPaymentDate(paymentDayPattern);
      expect(chosenDate).toMatch(paymentDayPattern);
    });

    const launchResult = await step(
      'Launch GoCardless Drop-in and verify billing form & quoted monthly amount',
      async () => {
        const result = await this.paymentPage.launchDirectDebitDropin('monthly');
        await this.paymentPage.goCardless.verifyBillingFormFields();
        await this.paymentPage.goCardless.verifyQuotedAmountOrMandateNotice(monthlyPrice);
        return result;
      },
    );

    await step('Submit billing details inside GoCardless Drop-in', async () => {
      await this.paymentPage.goCardless.submitBillingDetails(billingDetails);
    });

    await step(`Authorise ${sandboxBank} or complete Direct Debit mandate`, async () => {
      await this.paymentPage.goCardless.bankAuth.authoriseBankOrCompleteMandate(
        billingDetails.email,
        bankAccount,
        'direct-debit',
      );
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page (${expectedPetCount} policy/policies)`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(expectedPetCount),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: 'Monthly Direct Debit',
      frequency: 'monthly',
      petNames,
      amount: monthlyPrice,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: confirmationPolicies,
    });

    return confirmationPolicies;
  }

  /**
   * Executes Annual Direct Debit on Step 4: cross-checks Step 4 monthly & annual prices
   * against Step 3's quoted monthly total (annual ≈ 12 × monthly within rounding),
   * completes GoCardless mandate billing & bank account entry (UK BACS or Ireland SEPA),
   * verifies 1 issued policy number per pet, and records the receipt to `policy-manifest.jsonl`.
   */
  async completeAndVerifyAnnual(
    data: DirectDebitPaymentData,
    options: { expectedQuotedMonthly?: string; petNames?: string[] } = {},
  ): Promise<string[]> {
    const { billingDetails, bankAccount } = withIsolatedBillingEmail(data, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];
    const expectedPetCount = Math.max(petNames.length, 1);

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Direct Debit',
      ...(bankAccount.sortCode ? { sortCode: bankAccount.sortCode } : {}),
      ...(bankAccount.iban ? { iban: `${bankAccount.iban.slice(0, 6)}...` } : {}),
    });

    let annualPrice = '';

    await step('Select Pay annually and verify annual price against quoted monthly', async () => {
      const monthlyPrice = await this.paymentPage.getFrequencyPriceText('monthly');
      annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(monthlyPrice).toMatch(currencyPattern);
      expect(annualPrice).toMatch(currencyPattern);

      if (options.expectedQuotedMonthly) {
        expect(monthlyPrice).toBe(options.expectedQuotedMonthly);
      }
      expect(
        Math.abs(parsePriceAmount(annualPrice) - parsePriceAmount(monthlyPrice) * 12),
        `Expected annual price (${annualPrice}) to match 12 × monthly (${monthlyPrice}) within rounding.`,
      ).toBeLessThanOrEqual(0.25);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Direct Debit');
    });

    const launchResult = await step(
      'Launch GoCardless Drop-in and verify mandate form & amount/notice',
      async () => {
        const result = await this.paymentPage.launchDirectDebitDropin('annual');
        await this.paymentPage.goCardless.verifyBillingFormFields();
        await this.paymentPage.goCardless.verifyQuotedAmountOrMandateNotice(annualPrice);
        return result;
      },
    );

    await step('Submit billing details inside GoCardless Drop-in', async () => {
      await this.paymentPage.goCardless.submitBillingDetails(billingDetails);
    });

    await step('Enter bank account details and confirm Direct Debit mandate', async () => {
      await this.paymentPage.goCardless.bankAuth.completeMandateBankDetailsAndConfirm(bankAccount);
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page (${expectedPetCount} policy/policies)`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(expectedPetCount),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: 'Annual Direct Debit',
      frequency: 'annual',
      petNames,
      amount: annualPrice,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: confirmationPolicies,
    });

    return confirmationPolicies;
  }
}
