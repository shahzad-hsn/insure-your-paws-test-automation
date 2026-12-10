import { expect } from '@playwright/test';
import { priceRegex, type BrandConfig } from '../../config/brands';
import { recordBrandPolicyReceipt } from '../../utils/policyManifest';
import { recordParameters, step } from '../../utils/reporting';
import type { PaymentPage } from '../../pages/quote-journey';
import type { CardPaymentDetails } from '../../types/testData';

/**
 * Brand-agnostic Quote Journey Annual Card payment checkout orchestrator.
 */
export class CardPaymentFlow {
  constructor(
    private readonly brand: BrandConfig,
    private readonly paymentPage: PaymentPage,
  ) {}

  /**
   * Executes Annual Card checkout on Step 4 via BluePayments, verifies policy issuance,
   * and appends the policy receipt to the run manifest.
   */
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
      const usedExpiry = await this.paymentPage.fillAndSubmitCardPayment(card);
      await recordParameters({ cardExpiry: usedExpiry });
    });

    const confirmationPolicies = await step(
      `Verify ${this.brand.displayName} policy confirmation page`,
      async () => await this.paymentPage.verifyPolicyIssuedSuccess(),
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
