import { expect } from '@playwright/test';
import { recordParameters, step } from './reporting';
import type { PaymentPage } from '../pages/PaymentPage';
import type { DirectDebitPaymentData } from '../types/testData';

/**
 * Orchestrates Monthly and Annual Direct Debit checkout flows on the Payment step,
 * keeping reusable multi-step payment verification out of spec files.
 */
export class DirectDebitFlow {
  constructor(private readonly paymentPage: PaymentPage) {}

  async completeAndVerifyMonthly(
    data: DirectDebitPaymentData,
    expectedQuotedMonthly?: string,
  ): Promise<void> {
    const { monthlyPaymentDay, sandboxBank, billingDetails } = data;
    await recordParameters({
      frequency: 'monthly',
      paymentDayOption: monthlyPaymentDay,
      bank: sandboxBank,
    });
    let monthlyPrice = '';

    await step('Select Pay monthly and verify instalment schedule', async () => {
      monthlyPrice = await this.paymentPage.getFrequencyPriceText('monthly');
      expect(monthlyPrice).toMatch(/£[\d,]+\.\d{2}/);
      if (expectedQuotedMonthly) {
        expect(monthlyPrice).toBe(expectedQuotedMonthly);
      }

      await this.paymentPage.selectFrequency('monthly');
      await this.paymentPage.verifyMonthlyScheduleMatches(monthlyPrice);
    });

    await step(
      `Choose monthly payment date (${monthlyPaymentDay}) from react-select dropdown`,
      async () => {
        const paymentDayPattern = new RegExp(monthlyPaymentDay, 'i');
        const chosenDate = await this.paymentPage.selectMonthlyPaymentDate(paymentDayPattern);
        expect(chosenDate).toMatch(paymentDayPattern);
      },
    );

    await step('Launch GoCardless Drop-in and verify form fields & quoted monthly amount', async () => {
      await this.paymentPage.launchDirectDebitDropin('monthly');
      await this.paymentPage.verifyGoCardlessFormFields();
      await this.paymentPage.verifyGoCardlessQuotedAmount(monthlyPrice);
    });

    await step('Submit billing details inside GoCardless Drop-in', async () => {
      await this.paymentPage.submitBillingDetails(billingDetails);
    });

    await step(`Verify ${sandboxBank} is selected and authorise in new tab`, async () => {
      await this.paymentPage.verifySuccessBankPreselectedOrSelect();
      await this.paymentPage.authoriseBankInNewTab(billingDetails.email);
    });

    await step('Verify Insure Your Paws policy confirmation page', async () => {
      await this.paymentPage.verifyPolicyIssuedSuccess();
    });
  }

  async completeAndVerifyAnnual(data: DirectDebitPaymentData): Promise<void> {
    const { billingDetails, bankAccount } = data;
    await recordParameters({
      frequency: 'annual',
      sortCode: bankAccount.sortCode,
    });

    await step('Select Pay annually and choose Direct Debit method', async () => {
      const annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(/£[\d,]+\.\d{2}/);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Direct Debit');
    });

    await step('Launch GoCardless Drop-in and verify mandate form fields', async () => {
      await this.paymentPage.launchDirectDebitDropin('annual');
      await this.paymentPage.verifyGoCardlessFormFields();
    });

    await step('Submit billing details inside GoCardless Drop-in', async () => {
      await this.paymentPage.submitBillingDetails(billingDetails);
    });

    await step('Enter UK bank details and confirm Direct Debit mandate', async () => {
      await this.paymentPage.completeMandateBankDetailsAndConfirm(
        bankAccount.sortCode,
        bankAccount.accountNumber,
      );
    });

    await step('Verify Insure Your Paws policy confirmation page', async () => {
      await this.paymentPage.verifyPolicyIssuedSuccess();
    });
  }
}
