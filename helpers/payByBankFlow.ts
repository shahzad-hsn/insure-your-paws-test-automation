import { expect } from '@playwright/test';
import { recordParameters, step } from './reporting';
import type { PaymentPage } from '../pages/PaymentPage';
import type { PayByBankPaymentData } from '../types/testData';

/**
 * Orchestrates Annual Pay by Bank (GoCardless Instant Bank Pay) checkout on the Payment step,
 * keeping reusable payment verification out of spec files.
 */
export class PayByBankFlow {
  constructor(private readonly paymentPage: PaymentPage) {}

  async completeAndVerifyAnnualPayByBank(data: PayByBankPaymentData): Promise<void> {
    const { sandboxBank, billingDetails } = data;
    await recordParameters({
      frequency: 'annual',
      paymentMethod: 'Pay by bank',
      bank: sandboxBank,
    });

    let annualPrice = '';

    await step('Select Pay annually and choose Pay by bank method', async () => {
      annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(/£[\d,]+\.\d{2}/);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Pay by bank');
    });

    await step('Launch GoCardless Pay by Bank Drop-in and verify quoted annual amount', async () => {
      await this.paymentPage.launchPayByBankDropin();
      await this.paymentPage.verifyGoCardlessQuotedAmount(annualPrice);
    });

    await step('Complete billing details if presented inside GoCardless Drop-in', async () => {
      await this.paymentPage.submitBillingDetailsIfPresented(billingDetails);
    });

    await step(`Verify ${sandboxBank} is selected and authorise payment in new tab`, async () => {
      await this.paymentPage.verifySuccessBankPreselectedOrSelect();
      await this.paymentPage.authoriseBankInNewTab(billingDetails.email, 'pay-by-bank');
    });

    await step('Verify Insure Your Paws policy confirmation page', async () => {
      await this.paymentPage.verifyPolicyIssuedSuccess();
    });
  }
}
