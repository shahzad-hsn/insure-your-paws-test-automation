import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../config/brands';
import { recordBrandPolicyReceipt } from '../../utils/policyManifest';
import { recordParameters, step } from '../../utils/reporting';
import { withIsolatedBillingEmail } from '../../utils/testDataFactory';
import type { PaymentPage } from '../../pages/quote-journey';
import type { PayByBankPaymentData } from '../../types/testData';

/**
 * Brand-agnostic Quote Journey Annual Pay by Bank (GoCardless Instant Bank Pay) orchestrator.
 */
export class PayByBankFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: PaymentPage,
    private readonly testRunTag?: string,
  ) {}

  /**
   * Executes Annual Pay by Bank on Step 4: selects Pay Annually -> Pay by bank,
   * verifies the GoCardless Instant Bank Pay amount, completes Open Banking authorisation
   * in a new tab, verifies policy confirmation, and records the policy receipt.
   */
  async completeAndVerifyAnnualPayByBank(
    data: PayByBankPaymentData,
    options: { petNames?: string[] } = {},
  ): Promise<void> {
    const { sandboxBank, billingDetails } = withIsolatedBillingEmail(data, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Pay by bank',
      bank: sandboxBank,
    });

    let annualPrice = '';

    await step('Select Pay annually and choose Pay by bank method', async () => {
      annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(currencyPattern);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Pay by bank');
    });

    const launchResult = await step(
      'Launch GoCardless Pay by Bank Drop-in and verify quoted annual amount',
      async () => {
        const result = await this.paymentPage.launchPayByBankDropin();
        await this.paymentPage.goCardless.verifyQuotedAmount(annualPrice);
        return result;
      },
    );

    await step('Complete billing details if presented inside GoCardless Drop-in', async () => {
      await this.paymentPage.goCardless.submitBillingDetailsIfPresented(billingDetails);
    });

    await step(`Verify ${sandboxBank} is selected and authorise payment in new tab`, async () => {
      await this.paymentPage.goCardless.verifySuccessBankPreselectedOrSelect();
      await this.paymentPage.goCardless.authoriseBankInNewTab(billingDetails.email, 'pay-by-bank');
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: 'Annual Pay by Bank',
      frequency: 'annual',
      petNames,
      amount: annualPrice,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers:
        confirmationPolicies.length > 0 ? confirmationPolicies : launchResult.policyNumbers,
    });
  }
}
