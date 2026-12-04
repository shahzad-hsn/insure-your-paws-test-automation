import { expect } from '@playwright/test';
import { recordParameters, step } from './reporting';
import type { PaymentPage } from '../pages/PaymentPage';
import type { CardPaymentDetails } from '../types/testData';

/**
 * Orchestrates Annual Card payment checkout on the Payment step,
 * keeping reusable payment verification out of spec files.
 */
export class CardPaymentFlow {
  constructor(private readonly paymentPage: PaymentPage) {}

  async completeAndVerifyAnnualCard(card: CardPaymentDetails): Promise<void> {
    const maskedCard = `**** **** **** ${card.cardNumber.slice(-4)}`;
    await recordParameters({
      frequency: 'annual',
      paymentMethod: 'Card',
      card: maskedCard,
      cardholder: card.cardholderName,
    });

    await step('Select Pay annually and initialise Card payment form', async () => {
      const annualPrice = await this.paymentPage.getFrequencyPriceText('annual');
      expect(annualPrice).toMatch(/£[\d,]+\.\d{2}/);

      await this.paymentPage.selectFrequency('annual');
      await this.paymentPage.selectAnnualMethod('Card');
    });

    await step(`Fill card details (${maskedCard}) and submit payment`, async () => {
      const usedExpiry = await this.paymentPage.fillCardDetails(card);
      await recordParameters({ cardExpiry: usedExpiry });
      await this.paymentPage.submitCardPayment();
    });

    await step('Verify Insure Your Paws policy confirmation page', async () => {
      await this.paymentPage.verifyPolicyIssuedSuccess();
    });
  }
}
