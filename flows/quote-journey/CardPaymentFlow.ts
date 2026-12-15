import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '@config/brands';
import { recordBrandPolicyReceipt } from '@utils/policyManifest';
import { recordParameters, step } from '@utils/reporting';
import { parsePriceAmount } from '@utils/stringUtils';
import type { IPaymentPage } from '@pages/quote-journey';
import type { CardPaymentDetails } from '@typings/testData';

/**
 * Brand-agnostic Quote Journey Annual Card payment checkout orchestrator.
 */
export class CardPaymentFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: IPaymentPage,
  ) {}

  /**
   * Executes Annual Card checkout on Step 4 via BluePayments: cross-checks Step 4 monthly
   * & annual prices against Step 3's quoted monthly total, submits card payment, verifies
   * 1 issued policy per pet, and appends the policy receipt to the run manifest.
   */
  async completeAndVerifyAnnualCard(
    card: CardPaymentDetails,
    options: { expectedQuotedMonthly?: string; petNames?: string[] } = {},
  ): Promise<void> {
    const maskedCard = `**** **** **** ${card.cardNumber.slice(-4)}`;
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];
    const expectedPetCount = Math.max(petNames.length, 1);

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Card',
      card: maskedCard,
      cardholder: card.cardholderName,
    });

    let annualPrice = '';

    await step(
      'Select Pay annually, verify price consistency, and initialise Card form',
      async () => {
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
        await this.paymentPage.selectAnnualMethod('Card');
      },
    );

    await step(`Fill card details (${maskedCard}) and submit payment`, async () => {
      const usedExpiry = await this.paymentPage.fillAndSubmitCardPayment(card);
      await recordParameters({ cardExpiry: usedExpiry });
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page (${expectedPetCount} policy/policies)`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(expectedPetCount),
    );

    await recordBrandPolicyReceipt(this.brand, {
      paymentMethod: 'Annual Card',
      frequency: 'annual',
      petNames,
      amount: annualPrice,
      policyNumbers: confirmationPolicies,
    });
  }
}
