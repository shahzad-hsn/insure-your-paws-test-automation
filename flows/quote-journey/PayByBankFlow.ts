import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '@config/brands';
import { recordBrandPolicyReceipt } from '@utils/policyManifest';
import { recordParameters, step } from '@utils/reporting';
import { parsePriceAmount } from '@utils/stringUtils';
import { withIsolatedBillingEmail } from '@utils/testDataFactory';
import type { IPaymentPage } from '@pages/quote-journey';
import type { PayByBankPaymentData } from '@typings/testData';

/**
 * Brand-agnostic Quote Journey Annual Pay by Bank (GoCardless Instant Bank Pay) orchestrator.
 */
export class PayByBankFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: IPaymentPage,
    private readonly testRunTag?: string,
  ) {}

  /**
   * Executes Annual Pay by Bank on Step 4: cross-checks Step 4 monthly & annual prices
   * against Step 3's quoted monthly total, verifies the GoCardless Instant Bank Pay amount,
   * completes Open Banking authorisation in a new tab, verifies 1 issued policy per pet,
   * and records the policy receipt.
   */
  async completeAndVerifyAnnualPayByBank(
    data: PayByBankPaymentData,
    options: { expectedQuotedMonthly?: string; petNames?: string[] } = {},
  ): Promise<void> {
    const { sandboxBank, billingDetails } = withIsolatedBillingEmail(data, this.testRunTag);
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];
    const expectedPetCount = Math.max(petNames.length, 1);

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Pay by bank',
      bank: sandboxBank,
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
      await this.paymentPage.goCardless.bankAuth.verifySuccessBankPreselectedOrSelect();
      await this.paymentPage.goCardless.bankAuth.authoriseBankInNewTab(
        billingDetails.email,
        'pay-by-bank',
      );
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page (${expectedPetCount} policy/policies)`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(expectedPetCount),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: 'Annual Pay by Bank',
      frequency: 'annual',
      petNames,
      amount: annualPrice,
      billingRequestId: launchResult.billingRequestId,
      billingRequestFlowId: launchResult.billingRequestFlowId,
      policyNumbers: confirmationPolicies,
    });
  }
}
