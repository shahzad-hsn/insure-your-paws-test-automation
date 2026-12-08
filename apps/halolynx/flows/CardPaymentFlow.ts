import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../../config/brands';
import { recordPolicyReceipt } from '../../../core/policyManifest';
import { recordParameters, step } from '../../../core/reporting';
import type { HaloLynxPaymentPage } from '../pages/PaymentPage';
import type { CardPaymentDetails } from '../../../types/testData';

/**
 * Brand-agnostic HaloLynx Annual Card payment checkout orchestrator.
 */
export class HaloLynxCardPaymentFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: HaloLynxPaymentPage,
  ) {}

  async completeAndVerifyAnnualCard(
    card: CardPaymentDetails,
    options: { petNames?: string[] } = {},
  ): Promise<void> {
    const maskedCard = `**** **** **** ${card.cardNumber.slice(-4)}`;
    const currencyPattern = priceRegex(this.brand.currencySymbol);
    const petNames = options.petNames ?? [];

    await recordParameters({
      brand: this.brand.key,
      jiraStory: this.brand.jiraStory,
      frequency: 'annual',
      paymentMethod: 'Card',
      card: maskedCard,
      cardholder: card.cardholderName,
    });

    let annualPrice = '';

    await step('Select Pay annually and initialise Card payment form', async () => {
      annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(currencyPattern);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Card');
    });

    await step(`Fill card details (${maskedCard}) and submit payment`, async () => {
      const usedExpiry = await this.paymentPage.fillCardDetails(card);
      await recordParameters({ cardExpiry: usedExpiry });
      await this.paymentPage.submitCardPayment();
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(),
    );

    await recordPolicyReceipt({
      timestamp: new Date().toISOString(),
      jiraStory: this.brand.jiraStory,
      brand: this.brand.key,
      paymentMethod: 'Annual Card',
      frequency: 'annual',
      petCount: Math.max(petNames.length, 1),
      petNames,
      amount: annualPrice,
      currency: this.brand.currency,
      policyNumbers: confirmationPolicies,
    });
  }
}
