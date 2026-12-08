import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../../config/brands';
import { recordPolicyReceipt } from '../../../core/policyManifest';
import { recordParameters, step } from '../../../core/reporting';
import type { HaloLynxPaymentPage } from '../pages/PaymentPage';
import type { DirectDebitPaymentData } from '../../../types/testData';

/**
 * Brand-agnostic HaloLynx Monthly & Annual Direct Debit checkout orchestrator.
 * Supports UK (GBP, Open Banking + Sort Code/Account) and Ireland (EUR, SEPA IBAN / Open Banking).
 */
export class HaloLynxDirectDebitFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: HaloLynxPaymentPage,
  ) {}

  async completeAndVerifyMonthly(
    data: DirectDebitPaymentData,
    options: { expectedQuotedMonthly?: string; petNames?: string[] } = {},
  ): Promise<void> {
    const { monthlyPaymentDay, sandboxBank, billingDetails, bankAccount } = data;
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];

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
      const paymentDayPattern = new RegExp(monthlyPaymentDay, 'i');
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
      await this.paymentPage.goCardless.authoriseBankOrCompleteMandate(
        billingDetails.email,
        bankAccount,
        'direct-debit',
      );
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(),
    );

    await recordPolicyReceipt({
      timestamp: new Date().toISOString(),
      jiraStory: this.brand.jiraStory,
      brand: this.brand.key,
      paymentMethod: 'Monthly Direct Debit',
      frequency: 'monthly',
      petCount: Math.max(petNames.length, 1),
      petNames,
      amount: monthlyPrice,
      currency: this.brand.currency,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers:
        confirmationPolicies.length > 0 ? confirmationPolicies : launchResult.policyNumbers,
    });
  }

  async completeAndVerifyAnnual(
    data: DirectDebitPaymentData,
    options: { petNames?: string[] } = {},
  ): Promise<void> {
    const { billingDetails, bankAccount } = data;
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Direct Debit',
      ...(bankAccount.sortCode ? { sortCode: bankAccount.sortCode } : {}),
      ...(bankAccount.iban ? { iban: `${bankAccount.iban.slice(0, 6)}...` } : {}),
    });

    let annualPrice = '';

    await step('Select Pay annually and choose Direct Debit method', async () => {
      annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(currencyPattern);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Direct Debit');
    });

    const launchResult = await step(
      'Launch GoCardless Drop-in and verify mandate form fields',
      async () => {
        const result = await this.paymentPage.launchDirectDebitDropin('annual');
        await this.paymentPage.goCardless.verifyBillingFormFields();
        return result;
      },
    );

    await step('Submit billing details inside GoCardless Drop-in', async () => {
      await this.paymentPage.goCardless.submitBillingDetails(billingDetails);
    });

    await step('Enter bank account details and confirm Direct Debit mandate', async () => {
      await this.paymentPage.goCardless.completeMandateBankDetailsAndConfirm(bankAccount);
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(),
    );

    await recordPolicyReceipt({
      timestamp: new Date().toISOString(),
      jiraStory: this.brand.jiraStory,
      brand: this.brand.key,
      paymentMethod: 'Annual Direct Debit',
      frequency: 'annual',
      petCount: Math.max(petNames.length, 1),
      petNames,
      amount: annualPrice,
      currency: this.brand.currency,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers:
        confirmationPolicies.length > 0 ? confirmationPolicies : launchResult.policyNumbers,
    });
  }
}
